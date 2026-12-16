"""循环 worker 主循环：claim → probe/progress（心跳） → 推理/渲染 → result。

与 TypeScript 后端的协议见 ``docs/design/model-service-protocol.md``：

    POST /internal/worker/jobs/claim
    POST /internal/worker/videos/probe
    POST /internal/worker/jobs/{jobId}/progress   # 兼心跳，默认每 5s 一次
    POST /internal/worker/jobs/{jobId}/result     # SUCCEEDED + Report / FAILED + errorCode

本地联调：

    python -m model_service.run_worker --once

从 ``apps/api/.env`` 自动读取 WORKER_TOKEN / STORAGE_DIR，不需要额外复制配置。
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
import threading
import time
from dataclasses import replace
from pathlib import Path
from typing import Any, Callable

from .api_client import WorkerApiError, WorkerClient
from .config import ConfigError, Settings
from .ffmpeg import (
    FrameDecodeError,
    OverlayEncodeError,
    VideoFileMissingError,
    VideoProbeError,
)
from .inference import InferenceError, ModelLoadError, YoloOnnxDetector
from .labels import CLASSES
from .photo_pipeline import (
    ImageDecodeError,
    PhotoFile,
    PhotoInputError,
    PhotoJobSpec,
    PhotoPipelineError,
    PhotoPipelineOutput,
    process_photo_job,
)
from .pipeline import JobSpec, PipelineOutput, process_job
from .report import ReportValidationError

LOGGER = logging.getLogger("model_service.worker")

ProgressCallback = Callable[[str, float, int | None, int | None], None]


class ModelSelectionError(RuntimeError):
    """任务指定的模型没有对应的本地权重文件。"""


def _resolve_job_settings(settings: Settings, requested: str | None) -> Settings:
    """按任务 modelVersion 选择本地 ONNX。

    约定：``name:version`` 对应 ``MODEL_PATH.parent/<name>.onnx``；不传/``default``
    或与部署默认版本相同时使用 ``MODEL_PATH``。找不到文件时明确失败，禁止悄悄回退默认模型。
    """
    requested_value = str(requested or "").strip()
    if not requested_value or requested_value == "default":
        return settings
    if requested_value == settings.model_version:
        return settings
    name = requested_value.rsplit(":", 1)[0] if ":" in requested_value else requested_value
    if (
        not name
        or name in {".", ".."}
        or any(separator in name for separator in ("/", "\\"))
    ):
        raise ModelSelectionError(f"非法模型版本名称：{requested_value}")
    candidate = settings.model_path.parent / f"{name}.onnx"
    if not candidate.is_file():
        raise ModelSelectionError(
            f"模型 {requested_value} 的权重文件不存在：{candidate}",
        )
    return replace(
        settings,
        model_path=candidate,
        model_name=f"{name} (YOLO26n-seg ONNX)",
        model_version=requested_value,
    )


def _configure_stdio() -> None:
    if sys.platform == "win32":
        for stream in (sys.stdout, sys.stderr):
            try:
                stream.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
            except Exception:  # pragma: no cover - 老终端不支持
                pass


class ProgressReporter:
    """进度上报 + 租约心跳。

    - ``update`` 由推理循环每帧调用，按 ``interval`` 节流；
    - 后台线程每 ``interval`` 秒发一次 ``heartbeatOnly``，保证长任务不掉租约；
    - 上报失败只告警不打断推理（最终 result 提交才是关键路径）。
    """

    def __init__(
        self,
        client: WorkerClient,
        job_id: str,
        attempt_id: str,
        *,
        interval: float = 5.0,
    ) -> None:
        self.client = client
        self.job_id = job_id
        self.attempt_id = attempt_id
        self.interval = max(0.5, float(interval))
        self._last_sent = 0.0
        self._lock = threading.Lock()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        if self._thread is not None:
            return
        self._thread = threading.Thread(
            target=self._heartbeat_loop,
            name=f"heartbeat-{self.job_id[:8]}",
            daemon=True,
        )
        self._thread.start()

    def update(
        self,
        stage: str,
        percent: float,
        processed_frames: int | None = None,
        total_frames: int | None = None,
        *,
        force: bool = False,
    ) -> None:
        now = time.monotonic()
        # 收尾阶段（>=95%）强制上报，保证后端看到的 processedFrames 是最终值。
        force = force or percent >= 95.0
        with self._lock:
            if not force and now - self._last_sent < self.interval:
                return
            self._last_sent = now
        try:
            self.client.progress(
                self.job_id,
                self.attempt_id,
                stage=stage,
                percent=percent,
                processed_frames=processed_frames,
                total_frames=total_frames,
            )
        except WorkerApiError as exc:
            LOGGER.warning("进度上报失败（job=%s stage=%s）：%s", self.job_id, stage, exc)

    def _heartbeat_loop(self) -> None:
        while not self._stop.wait(self.interval):
            try:
                self.client.progress(
                    self.job_id,
                    self.attempt_id,
                    stage="HEARTBEAT",
                    percent=0.0,
                    heartbeat_only=True,
                    timeout=15.0,
                )
                LOGGER.debug("心跳已发送 job=%s", self.job_id)
            except WorkerApiError as exc:
                LOGGER.warning("心跳发送失败（job=%s）：%s", self.job_id, exc)
            except Exception:  # pragma: no cover - 心跳线程不能把主流程带崩
                LOGGER.warning("心跳线程异常", exc_info=True)

    def stop(self) -> None:
        self._stop.set()
        if self._thread is not None:
            self._thread.join(timeout=2.0)
            self._thread = None


def classify_error(exc: BaseException) -> str:
    """把内部异常映射成后端可读的 errorCode（<=64 字符）。"""
    if isinstance(exc, VideoFileMissingError):
        return "VIDEO_MISSING"
    if isinstance(exc, (VideoProbeError, FrameDecodeError)):
        return "DECODE_FAILED"
    if isinstance(exc, PhotoInputError):
        return "PHOTO_INPUT_FAILED"
    if isinstance(exc, ImageDecodeError):
        return "IMAGE_DECODE_FAILED"
    if isinstance(exc, PhotoPipelineError):
        return "PHOTO_INPUT_FAILED"
    if isinstance(exc, ModelSelectionError):
        return "MODEL_VERSION_UNAVAILABLE"
    if isinstance(exc, ModelLoadError):
        return "MODEL_LOAD_FAILED"
    if isinstance(exc, InferenceError):
        return "INFERENCE_FAILED"
    if isinstance(exc, OverlayEncodeError):
        return "ENCODE_FAILED"
    if isinstance(exc, ReportValidationError):
        return "REPORT_INVALID"
    if isinstance(exc, ConfigError):
        return "INVALID_PARAMETERS"
    if isinstance(exc, WorkerApiError):
        return "WORKER_API_ERROR"
    return "WORKER_FAILED"


def _job_local_path(settings: Settings, job: dict[str, Any]) -> Path:
    video = job.get("video") or {}
    storage_key = video.get("storageKey")
    if not storage_key:
        raise VideoFileMissingError("任务 payload 缺少 video.storageKey，worker 无法映射本地路径")
    return settings.storage_path(str(storage_key))


PHOTO_MEDIA_TYPE = "PHOTO"


def resolve_media_type(job: dict[str, Any], parameters: dict[str, Any] | None = None) -> str:
    """判断任务媒体类型：payload 顶层 ``mediaType`` 优先，其次 ``parameters.extra.mediaType``。"""
    raw = job.get("mediaType")
    if not raw and isinstance(parameters, dict):
        extra = parameters.get("extra")
        if isinstance(extra, dict):
            raw = extra.get("mediaType")
    if isinstance(raw, str) and raw.strip().upper() == PHOTO_MEDIA_TYPE:
        return PHOTO_MEDIA_TYPE
    return "VIDEO"


def _photo_files_from_payload(settings: Settings, job: dict[str, Any]) -> list[PhotoFile]:
    """把 payload ``photos[]`` 的 storageKey 映射为本地路径（照片任务专用）。"""
    raw_photos = job.get("photos")
    if not isinstance(raw_photos, list) or not raw_photos:
        raise PhotoInputError("照片任务 payload 缺少 photos 列表（至少需要 1 个图片或 ZIP）")
    photos: list[PhotoFile] = []
    for index, item in enumerate(raw_photos):
        if not isinstance(item, dict):
            raise PhotoInputError(f"photos[{index}] 必须是对象")
        storage_key = item.get("storageKey")
        if not isinstance(storage_key, str) or not storage_key:
            raise PhotoInputError(f"photos[{index}] 缺少 storageKey")
        try:
            path = settings.storage_path(storage_key)
        except ConfigError as exc:
            raise PhotoInputError(f"photos[{index}] storageKey 非法：{exc}") from exc
        file_name = item.get("fileName")
        size_bytes = item.get("sizeBytes")
        photos.append(
            PhotoFile(
                file_name=str(file_name) if file_name else path.name,
                path=path,
                storage_key=storage_key,
                mime_type=str(item["mimeType"]) if item.get("mimeType") else None,
                size_bytes=int(size_bytes) if isinstance(size_bytes, (int, float)) else None,
            ),
        )
    return photos


def _run_video_task(
    client: WorkerClient,
    settings: Settings,
    detector: YoloOnnxDetector,
    job: dict[str, Any],
    *,
    reporter: ProgressReporter,
    job_id: str,
    attempt_id: str,
    model_version: str,
    parameters: dict[str, Any],
    extra_limitations: list[str],
) -> tuple[PipelineOutput, JobSpec]:
    """视频任务分支（行为与照片功能加入前保持一致）。"""
    video = job.get("video") or {}
    # 本地路径映射也在 try 内：storageKey 非法/文件缺失同样要提交 FAILED。
    local_path = _job_local_path(settings, job)
    result_dir = settings.results_dir / job_id / attempt_id
    artifact_prefix = f"results/{job_id}/{attempt_id}"
    spec = JobSpec(
        job_id=job_id,
        video_id=str(video.get("videoId") or ""),
        attempt_id=attempt_id,
        file_name=str(video.get("fileName") or local_path.name),
        video_path=local_path,
        model_version=model_version,
        parameters=parameters,
        storage_key=str(video.get("storageKey") or ""),
        extra_limitations=extra_limitations,
    )
    LOGGER.info(
        "开始处理任务 job=%s attempt=%s video=%s(%s) modelVersion=%s",
        job_id,
        attempt_id,
        spec.file_name,
        local_path,
        model_version,
    )
    output = process_job(
        spec,
        settings,
        result_dir=result_dir,
        artifact_prefix=artifact_prefix,
        detector=detector,
        on_probe=lambda metadata: client.probe(attempt_id, metadata),
        on_progress=lambda stage, percent, processed, total: reporter.update(
            stage,
            percent,
            processed,
            total,
        ),
    )
    return output, spec


def _run_photo_task(
    settings: Settings,
    detector: YoloOnnxDetector,
    job: dict[str, Any],
    *,
    reporter: ProgressReporter,
    job_id: str,
    attempt_id: str,
    model_version: str,
    parameters: dict[str, Any],
    extra_limitations: list[str],
) -> tuple[PhotoPipelineOutput, PhotoJobSpec]:
    """照片任务分支：不 probe 视频，按 payload.photos 逐张检测。"""
    video = job.get("video") or {}
    photos = _photo_files_from_payload(settings, job)
    extra = parameters.get("extra")
    extra = extra if isinstance(extra, dict) else {}
    video_id = str(video.get("videoId") or "") or job_id
    batch_name = str(
        video.get("fileName")
        or extra.get("batchName")
        or (photos[0].file_name if len(photos) == 1 else f"照片批次（{len(photos)} 个文件）"),
    )
    result_dir = settings.results_dir / job_id / attempt_id
    artifact_prefix = f"results/{job_id}/{attempt_id}"
    spec = PhotoJobSpec(
        job_id=job_id,
        video_id=video_id,
        attempt_id=attempt_id,
        batch_name=batch_name,
        model_version=model_version,
        photos=photos,
        parameters=parameters,
        extra_limitations=extra_limitations,
    )
    LOGGER.info(
        "开始处理照片任务 job=%s attempt=%s batch=%s files=%d modelVersion=%s",
        job_id,
        attempt_id,
        batch_name,
        len(photos),
        model_version,
    )
    output = process_photo_job(
        spec,
        settings,
        result_dir=result_dir,
        artifact_prefix=artifact_prefix,
        detector=detector,
        on_progress=lambda stage, percent, processed, total: reporter.update(
            stage,
            percent,
            processed,
            total,
        ),
    )
    return output, spec


def process_one_job(
    client: WorkerClient,
    settings: Settings,
    detector: YoloOnnxDetector,
    job: dict[str, Any],
) -> dict[str, Any]:
    """处理一个已领取的任务；失败时先提交 FAILED 再向上抛。

    视频任务与照片任务共用 claim/progress/result 协议：

    - ``mediaType == "PHOTO"``（或 ``parameters.extra.mediaType == "PHOTO"``）时走
      ``photo_pipeline.process_photo_job``，不调用 ``probe``；
    - 其余保持原视频流水线行为不变。
    """
    job_id = str(job["jobId"])
    attempt_id = str(job["attemptId"])
    requested_model_version = str(job.get("modelVersion") or settings.model_version)
    job_settings = _resolve_job_settings(settings, requested_model_version)
    model_version = job_settings.model_version
    parameters = job.get("parameters")
    if not isinstance(parameters, dict):
        parameters = {}
    media_type = resolve_media_type(job, parameters)

    extra_limitations: list[str] = []

    # 默认模型复用主循环预加载的 detector；选了其他模型时为该任务加载对应 ONNX。
    job_detector = detector
    if job_settings.model_path != settings.model_path:
        job_detector = YoloOnnxDetector(
            job_settings.model_path,
            num_classes=len(CLASSES),
            conf_threshold=job_settings.conf_threshold,
            iou_threshold=job_settings.iou_threshold,
            intra_op_threads=job_settings.onnx_threads,
        )

    reporter = ProgressReporter(
        client,
        job_id,
        attempt_id,
        interval=settings.progress_interval_seconds,
    )
    reporter.start()
    started_at = time.monotonic()
    try:
        if media_type == PHOTO_MEDIA_TYPE:
            photo_output, photo_spec = _run_photo_task(
                job_settings,
                job_detector,
                job,
                reporter=reporter,
                job_id=job_id,
                attempt_id=attempt_id,
                model_version=model_version,
                parameters=parameters,
                extra_limitations=extra_limitations,
            )
            output = None
        else:
            output, spec = _run_video_task(
                client,
                job_settings,
                job_detector,
                job,
                reporter=reporter,
                job_id=job_id,
                attempt_id=attempt_id,
                model_version=model_version,
                parameters=parameters,
                extra_limitations=extra_limitations,
            )
    except BaseException as exc:  # noqa: BLE001 - 任何异常都要转 FAILED，不能静默退出
        reporter.stop()
        error_code = classify_error(exc)
        error_message = f"{type(exc).__name__}: {exc}"[:2000]
        LOGGER.error(
            "任务处理失败 job=%s attempt=%s code=%s：%s",
            job_id,
            attempt_id,
            error_code,
            error_message,
            exc_info=True,
        )
        try:
            client.result(
                job_id,
                attempt_id,
                status="FAILED",
                error_code=error_code,
                error_message=error_message,
            )
        except Exception as submit_exc:  # noqa: BLE001 - 提交失败只能等租约回收
            LOGGER.error("提交 FAILED 结果失败（job=%s）：%s", job_id, submit_exc)
        raise

    reporter.stop()
    elapsed_ms = int(round((time.monotonic() - started_at) * 1000))
    if media_type == PHOTO_MEDIA_TYPE:
        LOGGER.info(
            "提报成功照片结果 job=%s photos=%d detections=%d avg=%.3f elapsed=%dms",
            job_id,
            photo_output.photo_count,
            photo_output.total_detections,
            photo_output.average_fish_per_photo,
            elapsed_ms,
        )
        client.result(job_id, attempt_id, status="SUCCEEDED", report=photo_output.report)
        return {
            "jobId": job_id,
            "attemptId": attempt_id,
            "videoId": photo_spec.video_id,
            "mediaType": PHOTO_MEDIA_TYPE,
            "photosProcessed": photo_output.photo_count,
            "totalDetections": photo_output.total_detections,
            "averageFishPerPhoto": round(photo_output.average_fish_per_photo, 3),
            "elapsedMs": elapsed_ms,
            "annotatedPhotosDir": str(photo_output.annotated_photos_dir),
            "report": str(photo_output.report_path),
        }

    LOGGER.info(
        "提报成功结果 job=%s frames=%d detections=%d avg=%.3f elapsed=%dms",
        job_id,
        len(output.frames),
        output.total_detections,
        output.average_fish_per_frame,
        elapsed_ms,
    )
    client.result(job_id, attempt_id, status="SUCCEEDED", report=output.report)
    return {
        "jobId": job_id,
        "attemptId": attempt_id,
        "videoId": spec.video_id,
        "framesProcessed": len(output.frames),
        "totalDetections": output.total_detections,
        "averageFishPerFrame": round(output.average_fish_per_frame, 3),
        "elapsedMs": elapsed_ms,
        "overlayVideo": str(output.overlay_path) if output.overlay_path else None,
        "report": str(output.report_path),
    }


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Fish Vision 模型服务 worker：从后端 claim 任务并处理",
    )
    parser.add_argument("--once", action="store_true", help="只 claim 一次，处理完（或队列为空）退出")
    parser.add_argument("--max-jobs", type=int, default=0, help="最多处理多少个任务后退出（0=不限制）")
    parser.add_argument("--api-base-url", default=None, help="后端 API 根地址（默认 http://127.0.0.1:3001/api/v1）")
    parser.add_argument("--storage-dir", default=None, help="STORAGE_DIR 绝对路径（默认从 apps/api/.env 读取）")
    parser.add_argument("--model-path", default=None, help="ONNX 模型路径")
    parser.add_argument("--worker-id", default=None, help="worker 标识（默认 主机名-model-service）")
    parser.add_argument("--sample-fps", type=float, default=None, help="默认抽帧率（任务参数优先）")
    parser.add_argument("--conf", type=float, default=None, help="默认置信度阈值（任务参数优先）")
    parser.add_argument("--iou", type=float, default=None, help="默认 NMS IoU 阈值")
    parser.add_argument("--poll-interval", type=float, default=None, help="无任务时的轮询间隔（秒）")
    parser.add_argument("--no-overlay", action="store_true", help="默认不生成叠加视频（任务参数优先）")
    parser.add_argument("--verbose", action="store_true", help="输出 DEBUG 日志")
    return parser


def _build_overrides(args: argparse.Namespace) -> dict[str, object]:
    overrides: dict[str, object] = {}
    if args.api_base_url:
        overrides["api_base_url"] = str(args.api_base_url).rstrip("/")
    if args.storage_dir:
        overrides["storage_dir"] = Path(args.storage_dir).expanduser().resolve()
    if args.model_path:
        overrides["model_path"] = Path(args.model_path).expanduser().resolve()
    if args.worker_id:
        overrides["worker_id"] = args.worker_id
    if args.sample_fps is not None:
        overrides["sample_fps"] = args.sample_fps
    if args.conf is not None:
        overrides["conf_threshold"] = args.conf
    if args.iou is not None:
        overrides["iou_threshold"] = args.iou
    if args.poll_interval is not None:
        overrides["poll_interval_seconds"] = args.poll_interval
    if args.no_overlay:
        overrides["overlay_enabled"] = False
    return overrides


def main(argv: list[str] | None = None) -> int:
    _configure_stdio()
    args = build_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )

    try:
        settings = Settings.load(_build_overrides(args))
        settings.require_worker()
    except ConfigError as exc:
        print(f"配置错误：{exc}", file=sys.stderr)
        return 2
    if not settings.model_path.is_file():
        print(
            f"模型文件不存在：{settings.model_path}\n"
            "请确认 training/modules/segmentation/weights/seg-002-fish10/best.onnx 存在，"
            "或用 MODEL_PATH/--model-path 指定。",
            file=sys.stderr,
        )
        return 2

    client = WorkerClient(
        settings.api_base_url,
        settings.worker_token,
        timeout=settings.api_timeout_seconds,
        retries=2,
    )
    detector = YoloOnnxDetector(
        settings.model_path,
        num_classes=len(CLASSES),
        conf_threshold=settings.conf_threshold,
        iou_threshold=settings.iou_threshold,
        intra_op_threads=settings.onnx_threads,
    )
    LOGGER.info(
        "worker 启动：id=%s api=%s storage=%s model=%s sampleFps=%g conf=%.2f iou=%.2f heartbeat=%.1fs",
        settings.worker_id,
        settings.api_base_url,
        settings.storage_dir,
        settings.model_path,
        settings.sample_fps,
        settings.conf_threshold,
        settings.iou_threshold,
        settings.progress_interval_seconds,
    )

    success = 0
    failed = 0
    while True:
        if args.max_jobs and (success + failed) >= args.max_jobs:
            LOGGER.info("已达到 --max-jobs=%d，退出", args.max_jobs)
            break
        try:
            jobs = client.claim(settings.worker_id, 1)
        except WorkerApiError as exc:
            if exc.status in (401, 403):
                LOGGER.error("worker 鉴权失败（检查 WORKER_TOKEN）：%s", exc)
                return 2
            LOGGER.error("claim 失败：%s", exc)
            if args.once:
                return 1
            time.sleep(settings.poll_interval_seconds)
            continue

        if not jobs:
            if args.once:
                LOGGER.info("当前没有排队任务，--once 退出")
                break
            time.sleep(settings.poll_interval_seconds)
            continue

        job = jobs[0]
        try:
            summary = process_one_job(client, settings, detector, job)
            success += 1
            LOGGER.info("任务成功：%s", json.dumps(summary, ensure_ascii=False))
        except KeyboardInterrupt:
            LOGGER.warning("收到中断，退出")
            break
        except Exception:  # noqa: BLE001 - FAILED 已提交，继续处理下一个任务
            failed += 1
            LOGGER.exception("任务失败（已提交 FAILED 结果）")
            if args.once:
                break
        if args.once:
            break

    LOGGER.info("worker 退出：success=%d failed=%d", success, failed)
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
