"""任务处理编排：探测 → 抽帧推理 → 叠加编码 → result.json → report.json。

离线 ``run_once`` 与在线 worker 复用同一条流水线，区别只在：
- 视频来自本地参数（离线）还是 ``storageKey`` 映射（在线）；
- 是否有 probe/progress/result 回调（在线）。
"""

from __future__ import annotations

import json
import logging
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

from .config import ConfigError, Settings
from .ffmpeg import (
    FrameReader,
    OverlayWriter,
    VideoFileMissingError,
    VideoInfo,
    probe_video,
)
from .inference import YoloOnnxDetector
from .labels import CLASSES
from .overlay import FrameAnnotator
from .report import (
    FrameRecord,
    ReportInput,
    build_report,
    result_json_payload,
)

LOGGER = logging.getLogger(__name__)

ProgressCallback = Callable[[str, float, int | None, int | None], None]
ProbeCallback = Callable[[dict[str, Any]], None]


@dataclass
class JobSpec:
    """一次推理任务的最小上下文（在线/离线通用）。"""

    job_id: str
    video_id: str
    attempt_id: str
    file_name: str
    video_path: Path
    model_version: str
    parameters: dict[str, Any] = field(default_factory=dict)
    storage_key: str | None = None
    extra_limitations: list[str] = field(default_factory=list)


@dataclass
class ProcessingOptions:
    sample_fps: float
    conf_threshold: float
    iou_threshold: float
    overlay: bool


@dataclass
class PipelineOutput:
    report: dict[str, Any]
    frames: list[FrameRecord]
    result_json_path: Path
    report_path: Path
    overlay_path: Path | None
    elapsed_ms: int
    total_detections: int
    average_fish_per_frame: float
    sample_fps: float
    top_species: list[dict[str, Any]]


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    """先写临时文件再 rename，避免进程中断留下半截 JSON。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    temporary.replace(path)


def resolve_processing_options(spec: JobSpec, settings: Settings) -> ProcessingOptions:
    """任务参数快照 > 服务默认值；参数非法时直接失败（不猜）。"""
    parameters = spec.parameters or {}
    sample_fps_raw = parameters.get("sampleFps")
    sample_fps = float(settings.sample_fps if sample_fps_raw is None else sample_fps_raw)
    conf_raw = parameters.get("confidenceThreshold")
    conf_threshold = float(settings.conf_threshold if conf_raw is None else conf_raw)
    overlay_raw = parameters.get("overlay")
    overlay = bool(settings.overlay_enabled if overlay_raw is None else overlay_raw)
    iou_threshold = float(settings.iou_threshold)
    extra = parameters.get("extra")
    if isinstance(extra, dict) and extra.get("iouThreshold") is not None:
        iou_threshold = float(extra["iouThreshold"])

    if not (0 < sample_fps <= 120):
        raise ConfigError(f"任务参数 sampleFps 必须在 (0,120] 区间，当前 {sample_fps}")
    if not (0 <= conf_threshold <= 1):
        raise ConfigError(f"任务参数 confidenceThreshold 必须在 [0,1] 区间，当前 {conf_threshold}")
    if not (0 <= iou_threshold <= 1):
        raise ConfigError(f"任务参数 iouThreshold 必须在 [0,1] 区间，当前 {iou_threshold}")
    return ProcessingOptions(
        sample_fps=sample_fps,
        conf_threshold=conf_threshold,
        iou_threshold=iou_threshold,
        overlay=overlay,
    )


def _estimate_sampled_frames(video_info: VideoInfo, sample_fps: float, max_frames: int) -> int:
    expected = max(1, int(round(video_info.duration_ms / 1000.0 * sample_fps)))
    if max_frames > 0:
        expected = min(expected, max_frames)
    return expected


def process_job(
    spec: JobSpec,
    settings: Settings,
    *,
    result_dir: Path,
    artifact_prefix: str,
    detector: YoloOnnxDetector | None = None,
    on_probe: ProbeCallback | None = None,
    on_progress: ProgressCallback | None = None,
) -> PipelineOutput:
    """执行一个完整任务，返回报告与产物路径；异常向上抛给 worker 转 FAILED。"""
    started_at = time.perf_counter()
    progress = on_progress or (lambda *args, **kwargs: None)

    video_path = Path(spec.video_path)
    if not video_path.is_file():
        raise VideoFileMissingError(f"待处理视频不存在：{video_path}")

    progress("PROBING", 1.0, 0, None)
    video_info = probe_video(video_path, settings.ffmpeg_path)
    LOGGER.info(
        "视频探测完成：%s duration=%dms %dx%d fps=%.3f codec=%s",
        video_path.name,
        video_info.duration_ms,
        video_info.width,
        video_info.height,
        video_info.frame_rate,
        video_info.codec,
    )
    if on_probe is not None:
        on_probe(video_info.probe_metadata())

    options = resolve_processing_options(spec, settings)
    expected_frames = _estimate_sampled_frames(video_info, options.sample_fps, settings.max_frames)
    progress("PROBING", 4.0, 0, expected_frames)

    if detector is None:
        detector = YoloOnnxDetector(
            settings.model_path,
            num_classes=len(CLASSES),
            conf_threshold=options.conf_threshold,
            iou_threshold=options.iou_threshold,
            intra_op_threads=settings.onnx_threads,
        )
    detector.conf_threshold = options.conf_threshold
    detector.iou_threshold = options.iou_threshold
    progress("MODEL", 6.0, 0, expected_frames)
    detector.load()
    model_info = detector.info

    result_dir.mkdir(parents=True, exist_ok=True)
    result_json_path = result_dir / "result.json"
    report_path = result_dir / "report.json"
    overlay_path = result_dir / "overlay.mp4" if options.overlay else None

    annotator: FrameAnnotator | None = None
    extra_limitations = list(spec.extra_limitations)
    if options.overlay:
        annotator = FrameAnnotator(
            video_info.width,
            video_info.height,
            font_path=settings.font_path,
            show_hud=model_info.get("task") != "segment",
        )
        if annotator.font_path is None:
            extra_limitations.append(
                "叠加视频未找到中文字体，框上类别名以英文显示（报告统计仍使用中文名）。",
            )

    frames: list[FrameRecord] = []
    reader = FrameReader(
        video_info,
        sample_fps=options.sample_fps,
        ffmpeg=settings.ffmpeg_path,
        max_frames=settings.max_frames,
    )
    writer: OverlayWriter | None = None
    if overlay_path is not None:
        writer = OverlayWriter(
            overlay_path,
            width=video_info.width,
            height=video_info.height,
            fps=options.sample_fps,
            ffmpeg=settings.ffmpeg_path,
            codec=settings.overlay_codec,
        )

    try:
        writer_started = writer.start() if writer is not None else None
        reader.start()
        for sampled in reader:
            detections = detector.detect(sampled.rgb)
            frames.append(
                FrameRecord(
                    frame_index=sampled.frame_index,
                    timestamp_ms=sampled.timestamp_ms,
                    detections=detections,
                ),
            )
            if writer_started is not None and annotator is not None:
                annotated = annotator.annotate(
                    sampled.rgb,
                    detections,
                    frame_number=sampled.index + 1,
                    timestamp_ms=sampled.timestamp_ms,
                )
                writer_started.write(annotated)
            processed = len(frames)
            percent = 8.0 + 82.0 * min(1.0, processed / max(1, expected_frames))
            progress("INFER", round(percent, 1), processed, expected_frames)
    except BaseException:
        reader.close()
        if writer is not None:
            writer.abort()
        result_json_path.unlink(missing_ok=True)
        report_path.unlink(missing_ok=True)
        raise
    finally:
        reader.close()

    # 结果视频必须在写报告之前完成并校验；ffmpeg 关闭管道/收尾编码也计入这一阶段。
    progress("RENDERING", 92.0, len(frames), expected_frames)
    if writer is not None:
        writer.close()
    if overlay_path is not None:
        if not overlay_path.is_file() or overlay_path.stat().st_size <= 0:
            raise OverlayEncodeError(
                f"结果视频生成失败：{overlay_path.name} 不存在或为空；不会在缺少结果视频时继续生成报告",
            )
        progress("RENDERING", 95.0, len(frames), expected_frames)

    elapsed_ms = int(round((time.perf_counter() - started_at) * 1000))
    artifacts: dict[str, str] = {
        "resultJsonKey": f"{artifact_prefix}/result.json",
    }
    if overlay_path is not None and overlay_path.is_file() and overlay_path.stat().st_size > 0:
        artifacts["overlayVideoKey"] = f"{artifact_prefix}/overlay.mp4"

    _write_json(
        result_json_path,
        result_json_payload(
            job_id=spec.job_id,
            video_id=spec.video_id,
            attempt_id=spec.attempt_id,
            model_name=settings.model_name,
            model_version=spec.model_version,
            model_input_width=model_info["inputWidth"],
            model_input_height=model_info["inputHeight"],
            video_info=video_info,
            sample_fps=options.sample_fps,
            frames=frames,
        ),
    )
    progress("REPORTING", 96.0, len(frames), expected_frames)

    report = build_report(
        ReportInput(
            job_id=spec.job_id,
            video_id=spec.video_id,
            attempt_id=spec.attempt_id,
            file_name=spec.file_name,
            model_name=settings.model_name,
            model_version=spec.model_version,
            video_info=video_info,
            sample_fps=options.sample_fps,
            conf_threshold=options.conf_threshold,
            iou_threshold=options.iou_threshold,
            overlay_enabled=overlay_path is not None,
            model_input_width=model_info["inputWidth"],
            model_input_height=model_info["inputHeight"],
            frames=frames,
            processing_duration_ms=elapsed_ms,
            artifacts=artifacts,
            extra_limitations=extra_limitations,
        ),
    )
    _write_json(report_path, report)
    progress("REPORTING", 98.0, len(frames), expected_frames)

    total_detections = sum(len(frame.detections) for frame in frames)
    average = total_detections / len(frames) if frames else 0.0
    output = PipelineOutput(
        report=report,
        frames=frames,
        result_json_path=result_json_path,
        report_path=report_path,
        overlay_path=overlay_path if overlay_path and overlay_path.is_file() else None,
        elapsed_ms=int((time.perf_counter() - started_at) * 1000),
        total_detections=total_detections,
        average_fish_per_frame=average,
        sample_fps=options.sample_fps,
        top_species=list(report.get("species", []))[:5],
    )
    LOGGER.info(
        "任务处理完成：job=%s attempt=%s frames=%d detections=%d avg=%.3f elapsed=%dms",
        spec.job_id,
        spec.attempt_id,
        len(frames),
        total_detections,
        average,
        output.elapsed_ms,
    )
    return output
