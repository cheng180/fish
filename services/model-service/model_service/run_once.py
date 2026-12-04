"""离线单视频模式：不依赖 TypeScript 后端，直接产出 report.json + overlay.mp4。

用法：

    python -m model_service.run_once --video "D:\\path\\sample.mp4" --out-dir test-output/offline-sample

产物（与在线 worker 的存储约定一致）：

    <out-dir>/results/<jobId>/<attemptId>/overlay.mp4
    <out-dir>/results/<jobId>/<attemptId>/result.json
    <out-dir>/results/<jobId>/<attemptId>/report.json
    <out-dir>/report.json            # 额外拷一份到输出根目录，便于查看

在线 worker 模式见 ``python -m model_service.run_worker``。
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import sys
from pathlib import Path

from .config import ConfigError, Settings
from .pipeline import JobSpec, process_job

LOGGER = logging.getLogger("model_service.run_once")


def _configure_stdio() -> None:
    if sys.platform == "win32":
        for stream in (sys.stdout, sys.stderr):
            try:
                stream.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
            except Exception:  # pragma: no cover - 老终端不支持
                pass


def derive_offline_ids(video_path: Path) -> tuple[str, str]:
    """离线模式没有后端 uuid，用视频路径摘要生成稳定 id（同一视频可复现）。"""
    digest = hashlib.sha1(str(video_path.resolve()).encode("utf-8")).hexdigest()[:12]
    return f"offline-{digest}", f"offline-video-{digest}"


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="离线跑单个视频并生成 report.json + overlay.mp4（不依赖后端）",
    )
    parser.add_argument("--video", required=True, help="输入视频路径")
    parser.add_argument(
        "--out-dir",
        default=str(Path(__file__).resolve().parents[1] / "test-output" / "offline-sample"),
        help="输出根目录（默认 services/model-service/test-output/offline-sample）",
    )
    parser.add_argument("--job-id", default=None, help="离线任务 id，默认按视频路径摘要生成")
    parser.add_argument("--attempt-id", default="attempt-1", help="attempt id，默认 attempt-1")
    parser.add_argument("--model-path", default=None, help="ONNX 模型路径（默认取配置/仓库权重）")
    parser.add_argument("--model-version", default=None, help="报告中记录的模型版本标签")
    parser.add_argument("--sample-fps", type=float, default=None, help="抽帧率，默认取 SAMPLE_FPS 配置")
    parser.add_argument("--conf", type=float, default=None, help="置信度阈值，默认取 CONF_THRESHOLD")
    parser.add_argument("--iou", type=float, default=None, help="NMS IoU 阈值，默认取 IOU_THRESHOLD")
    parser.add_argument("--max-frames", type=int, default=None, help="最多处理多少个采样帧（调试用）")
    parser.add_argument("--no-overlay", action="store_true", help="只出报告，不编码 overlay.mp4")
    parser.add_argument("--quiet", action="store_true", help="只打印最终 JSON 摘要")
    return parser


def _build_overrides(args: argparse.Namespace) -> dict[str, object]:
    overrides: dict[str, object] = {}
    if args.model_path:
        overrides["model_path"] = Path(args.model_path).expanduser().resolve()
    if args.sample_fps is not None:
        overrides["sample_fps"] = args.sample_fps
    if args.conf is not None:
        overrides["conf_threshold"] = args.conf
    if args.iou is not None:
        overrides["iou_threshold"] = args.iou
    if args.max_frames is not None:
        overrides["max_frames"] = args.max_frames
    if args.no_overlay:
        overrides["overlay_enabled"] = False
    return overrides


def main(argv: list[str] | None = None) -> int:
    _configure_stdio()
    args = build_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.WARNING if args.quiet else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )

    try:
        settings = Settings.load(_build_overrides(args))
    except ConfigError as exc:
        print(f"配置错误：{exc}", file=sys.stderr)
        return 2

    video_path = Path(args.video).expanduser().resolve()
    if not video_path.is_file():
        print(f"视频不存在：{video_path}", file=sys.stderr)
        return 2
    if not settings.model_path.is_file():
        print(f"模型不存在：{settings.model_path}（可用 --model-path 指定 ONNX）", file=sys.stderr)
        return 2

    out_dir = Path(args.out_dir).expanduser().resolve()
    default_job_id, default_video_id = derive_offline_ids(video_path)
    job_id = args.job_id or default_job_id
    attempt_id = args.attempt_id
    video_id = default_video_id if job_id == default_job_id else f"offline-video-{job_id}"
    model_version = args.model_version or settings.model_version

    result_dir = out_dir / "results" / job_id / attempt_id
    artifact_prefix = f"results/{job_id}/{attempt_id}"

    spec = JobSpec(
        job_id=job_id,
        video_id=video_id,
        attempt_id=attempt_id,
        file_name=video_path.name,
        video_path=video_path,
        model_version=model_version,
        parameters={
            "sampleFps": settings.sample_fps,
            "overlay": settings.overlay_enabled,
            "confidenceThreshold": settings.conf_threshold,
            "extra": {"iouThreshold": settings.iou_threshold},
        },
    )

    LOGGER.info(
        "离线推理开始：video=%s out=%s sampleFps=%g conf=%.2f iou=%.2f model=%s",
        video_path,
        out_dir,
        settings.sample_fps,
        settings.conf_threshold,
        settings.iou_threshold,
        settings.model_path,
    )
    try:
        output = process_job(
            spec,
            settings,
            result_dir=result_dir,
            artifact_prefix=artifact_prefix,
        )
    except Exception as exc:  # noqa: BLE001 - CLI 需要把错误变成可读输出
        LOGGER.exception("离线推理失败")
        print(
            json.dumps(
                {
                    "ok": False,
                    "errorType": type(exc).__name__,
                    "error": str(exc)[:2000],
                    "resultDir": str(result_dir),
                },
                ensure_ascii=False,
                indent=2,
            ),
            file=sys.stderr,
        )
        return 1

    # 额外拷一份报告到输出根目录，方便直接用编辑器/脚本查看。
    report_copy = out_dir / "report.json"
    report_copy.write_text(
        json.dumps(output.report, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    summary = {
        "ok": True,
        "jobId": job_id,
        "attemptId": attempt_id,
        "videoId": video_id,
        "video": str(video_path),
        "framesProcessed": len(output.frames),
        "sampleFps": output.sample_fps,
        "totalDetections": output.total_detections,
        "averageFishPerFrame": round(output.average_fish_per_frame, 3),
        "topSpecies": [
            {
                "label": item.get("label"),
                "count": item.get("count"),
                "ratio": item.get("ratio"),
                "averageConfidence": item.get("averageConfidence"),
            }
            for item in output.top_species
        ],
        "risks": len(output.report.get("risks", [])),
        "limitations": len(output.report.get("limitations", [])),
        "overlayVideo": str(output.overlay_path) if output.overlay_path else None,
        "overlaySizeBytes": output.overlay_path.stat().st_size if output.overlay_path else 0,
        "report": str(report_copy),
        "reportInResultDir": str(output.report_path),
        "resultJson": str(output.result_json_path),
        "elapsedMs": output.elapsed_ms,
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    LOGGER.info("离线推理完成：%s", output.report_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
