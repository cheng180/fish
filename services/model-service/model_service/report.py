"""报告生成：严格按 ``packages/contracts`` 的 ReportSchema（schemaVersion=report-1.0）。

口径（与协议文档一致）：
- ``counts.averageFishPerFrame``：抽帧单帧检测数均值，**不是**视频内鱼的个体数；
- ``counts.trackCount``：跟踪轨迹去重后的个体数。当前运行时没有跟踪模块，固定 0，
  并在 ``counts.note`` / ``limitations`` 里写清楚，绝不把两个指标混用；
- ``size.unit`` 只允许 ``pixel``（未标定不允许输出物理单位）；
- ``health``：活/死二分类权重未部署，全部计入 ``uncertain``，不臆造 normal/suspectedDead；
- ``risks``：低置信度段、连续无检测段，便于人工复核；
- ``limitations``：明确写清校准、跟踪、健康判断的限制。

本模块自带一个轻量 ``validate_report``（无需 zod），与 ReportSchema 字段对齐，
提交前先自检，避免后端 409/500。
"""

from __future__ import annotations

import math
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Callable, Mapping, Sequence

from .ffmpeg import VideoInfo
from .inference import Detection
from .labels import CLASSES, CLASSES_ZH

REPORT_SCHEMA_VERSION = "report-1.0"

#: 低于该置信度的时间段会写入 risks。
LOW_CONFIDENCE_RISK = 0.4

#: 检测框长边像素分桶（size.distribution）。
SIZE_BUCKETS: tuple[tuple[float, float | None, str], ...] = (
    (0.0, 32.0, "<32px"),
    (32.0, 64.0, "32-64px"),
    (64.0, 128.0, "64-128px"),
    (128.0, 256.0, "128-256px"),
    (256.0, None, ">=256px"),
)

REQUIRED_KEYS = (
    "schemaVersion",
    "jobId",
    "videoId",
    "generatedAt",
    "video",
    "processing",
    "counts",
    "species",
    "size",
    "health",
    "risks",
)


class ReportValidationError(RuntimeError):
    """报告不符合 ReportSchema 约定。"""


@dataclass(frozen=True)
class FrameRecord:
    """一个采样帧的推理结果。"""

    frame_index: int
    timestamp_ms: int
    detections: list[Detection] = field(default_factory=list)

    @property
    def max_confidence(self) -> float:
        if not self.detections:
            return 0.0
        return max(detection.score for detection in self.detections)


@dataclass
class ReportInput:
    job_id: str
    video_id: str
    attempt_id: str
    file_name: str
    model_name: str
    model_version: str
    video_info: VideoInfo
    sample_fps: float
    conf_threshold: float
    iou_threshold: float
    overlay_enabled: bool
    model_input_width: int
    model_input_height: int
    frames: list[FrameRecord]
    processing_duration_ms: int
    artifacts: dict[str, str] = field(default_factory=dict)
    extra_limitations: list[str] = field(default_factory=list)


def utc_now_iso() -> str:
    """``2026-12-04T15:20:00.123Z``（zod z.string().datetime() 可解析）。"""
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _round(value: float, digits: int = 2) -> float:
    return round(float(value), digits)


def _merge_consecutive(frames: list[FrameRecord], predicate) -> list[list[FrameRecord]]:  # noqa: ANN001
    segments: list[list[FrameRecord]] = []
    current: list[FrameRecord] = []
    for frame in frames:
        if predicate(frame):
            current.append(frame)
        elif current:
            segments.append(current)
            current = []
    if current:
        segments.append(current)
    return segments


def _build_risks(frames: list[FrameRecord]) -> list[dict[str, Any]]:
    risks: list[dict[str, Any]] = []
    # 1) 连续无检测段。
    for segment in _merge_consecutive(frames, lambda frame: not frame.detections):
        risks.append(
            {
                "type": "NO_DETECTION",
                "startMs": int(segment[0].timestamp_ms),
                "endMs": int(segment[-1].timestamp_ms),
                "note": f"连续 {len(segment)} 个采样帧未检测到鱼（可能空场、遮挡或漏检），建议人工复核",
            },
        )
    # 2) 有检测但最高置信度偏低的段。
    low_segments = _merge_consecutive(
        frames,
        lambda frame: bool(frame.detections) and frame.max_confidence < LOW_CONFIDENCE_RISK,
    )
    for segment in low_segments:
        confidence = sum(frame.max_confidence for frame in segment) / len(segment)
        risks.append(
            {
                "type": "LOW_CONFIDENCE",
                "startMs": int(segment[0].timestamp_ms),
                "endMs": int(segment[-1].timestamp_ms),
                "confidence": _round(confidence, 4),
                "note": (
                    f"连续 {len(segment)} 个采样帧的最高检测置信度低于 {LOW_CONFIDENCE_RISK:.2f}，"
                    "鱼种判定可信度低，建议人工复核"
                ),
            },
        )
    risks.sort(key=lambda item: (item["startMs"], item["type"]))
    return risks


def _build_species(frames: list[FrameRecord]) -> tuple[list[dict[str, Any]], int]:
    counts: Counter[int] = Counter()
    confidence_sums: Counter[int] = Counter()
    total = 0
    for frame in frames:
        for detection in frame.detections:
            counts[detection.class_id] += 1
            confidence_sums[detection.class_id] += detection.score
            total += 1
    species: list[dict[str, Any]] = []
    for class_id, count in sorted(counts.items(), key=lambda item: (-item[1], item[0])):
        english = CLASSES[class_id] if 0 <= class_id < len(CLASSES) else f"class_{class_id}"
        species.append(
            {
                "label": CLASSES_ZH.get(english, english),
                "count": int(count),
                "ratio": _round(count / total, 4) if total else 0.0,
                "averageConfidence": _round(confidence_sums[class_id] / count, 4) if count else 0.0,
            },
        )
    return species, total


def _average(values: list[float]) -> float:
    return sum(values) / len(values) if values else 0.0


def _polygon_area(points: tuple[tuple[float, float], ...]) -> float:
    """鞋带公式计算分割多边形面积（原图像素²）。"""
    if len(points) < 3:
        return 0.0
    total = 0.0
    for index, (x1, y1) in enumerate(points):
        x2, y2 = points[(index + 1) % len(points)]
        total += x1 * y2 - x2 * y1
    return abs(total) / 2.0


def _measure_detection(
    detection: Detection,
    image_width: int | None,
    image_height: int | None,
) -> dict[str, float | None]:
    """实例的像素与相对尺寸；有 mask 时面积使用 mask 面积。"""
    width = detection.width
    height = detection.height
    has_mask = bool(detection.mask and len(detection.mask) >= 3)
    area = _polygon_area(detection.mask) if detection.mask else detection.area
    length = max(width, height)
    if image_width and image_height and image_width > 0 and image_height > 0:
        relative_length: float | None = length / max(image_width, image_height)
        relative_area: float | None = area / (image_width * image_height)
    else:
        relative_length = None
        relative_area = None
    return {
        "pixels": area,
        "widthPixels": width,
        "heightPixels": height,
        "lengthPixels": length,
        "relativeLength": relative_length,
        "relativeArea": relative_area,
        "hasMask": 1.0 if has_mask else 0.0,
    }


def _size_block(measurements: list[dict[str, float | None]]) -> dict[str, Any]:
    if not measurements:
        return {}
    relative_lengths = [
        float(item["relativeLength"])
        for item in measurements
        if item.get("relativeLength") is not None
    ]
    relative_areas = [
        float(item["relativeArea"])
        for item in measurements
        if item.get("relativeArea") is not None
    ]
    block: dict[str, Any] = {
        "averagePixels": _round(_average([float(item["pixels"]) for item in measurements]), 1),
        "averageWidthPixels": _round(
            _average([float(item["widthPixels"]) for item in measurements]), 1
        ),
        "averageHeightPixels": _round(
            _average([float(item["heightPixels"]) for item in measurements]), 1
        ),
        "averageLengthPixels": _round(
            _average([float(item["lengthPixels"]) for item in measurements]), 1
        ),
    }
    if relative_lengths:
        block["averageRelativeLength"] = _round(_average(relative_lengths), 4)
    if relative_areas:
        block["averageRelativeArea"] = _round(_average(relative_areas), 4)
    return block


def _build_size(
    frames: list[FrameRecord],
    image_width: int | None = None,
    image_height: int | None = None,
) -> dict[str, Any]:
    """尺寸统计：像素 + 相对画面；当前基于检测框，不声称厘米。"""
    all_measurements: list[dict[str, float | None]] = []
    by_class: dict[int, list[dict[str, float | None]]] = {}
    buckets: Counter[str] = Counter()
    for frame in frames:
        for detection in frame.detections:
            measurement = _measure_detection(detection, image_width, image_height)
            all_measurements.append(measurement)
            by_class.setdefault(detection.class_id, []).append(measurement)
            long_side = float(measurement["lengthPixels"])
            for low, high, label in SIZE_BUCKETS:
                if long_side >= low and (high is None or long_side < high):
                    buckets[label] += 1
                    break

    overall = _size_block(all_measurements)
    mask_count = sum(1 for item in all_measurements if item.get("hasMask"))
    method = "mask" if mask_count else "box"
    per_class: list[dict[str, Any]] = []
    for class_id, measurements in sorted(
        by_class.items(), key=lambda item: (-len(item[1]), item[0])
    ):
        english = CLASSES[class_id] if 0 <= class_id < len(CLASSES) else f"class_{class_id}"
        block = _size_block(measurements)
        per_class.append(
            {
                "label": CLASSES_ZH.get(english, english),
                "count": len(measurements),
                **block,
            }
        )

    distribution = [
        {"bucket": label, "count": int(buckets.get(label, 0))}
        for _, _, label in SIZE_BUCKETS
        if buckets.get(label, 0) > 0
    ]
    result: dict[str, Any] = {
        "unit": "pixel",
        "method": method,
        **overall,
        "distribution": distribution,
        "note": (
            "pixel 单位：averagePixels=检测框面积均值，averageWidth/HeightPixels=框宽高均值，"
            "averageLengthPixels=框长边均值；averageRelativeLength=长边/画面长边，"
            "averageRelativeArea=框面积/画面面积。相对值不是厘米；无相机标定/景深校正时不换物理单位。"
            f"当前 method={method}（{'实例掩码' if method == 'mask' else '检测框'}）；"
            "面积口径与 method 一致，不把框面积和 mask 面积混用。"
        ),
    }
    if per_class:
        result["perClass"] = per_class
    return result


def _default_limitations(report_input: ReportInput, total_detections: int, frame_count: int) -> list[str]:
    limitations = [
        "健康状态不可用：活/死二分类模块（cls）的权重未部署到运行时，health 全部计为 uncertain，"
        "不能据此判断死亡数量或死亡率。",
        "未启用多目标跟踪：trackCount 固定为 0，无法给出视频内去重后的个体数；"
        "averageFishPerFrame 只是抽帧单帧检测数均值，两者不可混用。",
        "size 单位为 pixel/相对画面比例；有实例掩码时面积使用 mask（method=mask），无 mask 时使用检测框。未做相机标定与景深校正，不能换算厘米、体重等物理尺寸；mask 只表示轮廓，不改变这个边界。",
        (
            f"按 {report_input.sample_fps:g} fps 抽帧共 {frame_count} 帧"
            f"（视频时长 {report_input.video_info.duration_ms / 1000.0:.2f}s），非逐帧全量分析；"
            "快速游动、重叠遮挡、画面边缘可能漏检。"
        ),
        (
            f"分割模型实际 ONNX 输入为 {report_input.model_input_width}×{report_input.model_input_height}"
            "（以模型文件 shape 为准，不硬编码 640）；同源测试集指标不代表真实水下场景。"
        ),
        "报告为辅助统计结果，低置信度/无检测时间段已写入 risks，仍需人工复核原视频。",
    ]
    if total_detections == 0:
        limitations.append("本次抽帧没有检测到任何鱼；若原视频确实有鱼，优先怀疑跨域漏检或画面质量。")
    seen: set[str] = set()
    merged: list[str] = []
    for item in [*limitations, *report_input.extra_limitations]:
        if item and item not in seen:
            seen.add(item)
            merged.append(item)
    return merged


def build_report(report_input: ReportInput) -> dict[str, Any]:
    """生成符合 ReportSchema 的报告 dict。"""
    frames = report_input.frames
    frame_count = len(frames)
    total_detections = sum(len(frame.detections) for frame in frames)
    average_fish = total_detections / frame_count if frame_count else 0.0
    species, total = _build_species(frames)
    if total != total_detections:  # pragma: no cover - 防御性检查
        raise ReportValidationError("species 统计与检测总数不一致")
    health = {
        "normal": 0,
        "suspectedDead": 0,
        "uncertain": int(total_detections),
    }
    report: dict[str, Any] = {
        "schemaVersion": REPORT_SCHEMA_VERSION,
        "jobId": str(report_input.job_id),
        "videoId": str(report_input.video_id),
        "generatedAt": utc_now_iso(),
        "video": {
            "fileName": report_input.file_name,
            "durationMs": int(report_input.video_info.duration_ms),
            "width": int(report_input.video_info.width),
            "height": int(report_input.video_info.height),
        },
        "processing": {
            "modelName": report_input.model_name,
            "modelVersion": report_input.model_version,
            "durationMs": int(max(0, report_input.processing_duration_ms)),
            "parameters": {
                "sampleFps": float(report_input.sample_fps),
                "overlay": bool(report_input.overlay_enabled),
                "confidenceThreshold": float(report_input.conf_threshold),
                "extra": {
                    "iouThreshold": float(report_input.iou_threshold),
                    "modelInputWidth": int(report_input.model_input_width),
                    "modelInputHeight": int(report_input.model_input_height),
                    "sampledFrames": int(frame_count),
                },
            },
            "attemptId": str(report_input.attempt_id),
        },
        "counts": {
            "averageFishPerFrame": _round(average_fish, 3),
            "trackCount": 0,
            "note": (
                f"averageFishPerFrame=抽帧（{report_input.sample_fps:g} fps，共 {frame_count} 帧）"
                "单帧检测数均值；trackCount=0 表示本次运行未启用多目标跟踪，"
                "无法统计视频内去重个体数，两个指标不可混用。"
            ),
        },
        "species": species,
        "size": _build_size(frames, report_input.video_info.width, report_input.video_info.height),
        "health": health,
        "risks": _build_risks(frames),
        "limitations": _default_limitations(report_input, total_detections, frame_count),
    }
    if report_input.artifacts:
        report["artifacts"] = {
            key: value for key, value in report_input.artifacts.items() if value
        }
    validate_report(report)
    return report


# ---------------------------------------------------------------- 自检（对齐 ReportSchema）


def _check_number(value: Any, *, minimum: float | None = None, maximum: float | None = None) -> bool:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    number = float(value)
    if not math.isfinite(number):
        return False
    if minimum is not None and number < minimum:
        return False
    if maximum is not None and number > maximum:
        return False
    return True


def _validate_species_items(
    items: list[Any],
    prefix: str,
    error: Callable[[str], None],
) -> None:
    """校验 ``SpeciesStat[]``（视频报告的 species 与照片报告的 photos[].species 共用）。"""
    for index, item in enumerate(items):
        if not isinstance(item, Mapping):
            error(f"{prefix}[{index}] 必须是对象")
            continue
        if not isinstance(item.get("label"), str) or not item.get("label"):
            error(f"{prefix}[{index}].label 必须是非空字符串")
        if isinstance(item.get("count"), bool) or not isinstance(item.get("count"), int) or item["count"] < 0:
            error(f"{prefix}[{index}].count 必须是非负整数")
        if not _check_number(item.get("ratio"), minimum=0, maximum=1):
            error(f"{prefix}[{index}].ratio 必须在 [0,1]")
        if "averageConfidence" in item and not _check_number(
            item["averageConfidence"],
            minimum=0,
            maximum=1,
        ):
            error(f"{prefix}[{index}].averageConfidence 必须在 [0,1]")


def validate_report(report: Mapping[str, Any]) -> None:
    """按 ReportSchema 做最小自检；不通过抛 ReportValidationError（附全部错误）。"""
    errors: list[str] = []

    def error(message: str) -> None:
        errors.append(message)

    if not isinstance(report, Mapping):
        raise ReportValidationError("报告必须是 JSON 对象")
    for key in REQUIRED_KEYS:
        if key not in report:
            error(f"缺少必填字段 {key}")
    if report.get("schemaVersion") != REPORT_SCHEMA_VERSION:
        error(f"schemaVersion 必须是 {REPORT_SCHEMA_VERSION!r}")
    media_type = report.get("mediaType")
    if media_type is not None and media_type not in {"VIDEO", "PHOTO"}:
        error("mediaType 只能是 VIDEO/PHOTO")
    for key in ("jobId", "videoId"):
        value = report.get(key)
        if not isinstance(value, str) or not value:
            error(f"{key} 必须是非空字符串")
    generated_at = report.get("generatedAt")
    if not isinstance(generated_at, str) or not generated_at:
        error("generatedAt 必须是 ISO 时间字符串")
    else:
        try:
            datetime.fromisoformat(generated_at.replace("Z", "+00:00"))
        except ValueError:
            error(f"generatedAt 不是合法 ISO 时间：{generated_at!r}")

    video = report.get("video")
    if not isinstance(video, Mapping):
        error("video 必须是对象")
    else:
        if not isinstance(video.get("fileName"), str) or not video.get("fileName"):
            error("video.fileName 必须是非空字符串")
        for key in ("durationMs",):
            if key in video and (isinstance(video[key], bool) or not isinstance(video[key], int) or video[key] < 0):
                error(f"video.{key} 必须是非负整数")
        for key in ("width", "height"):
            if key in video and (isinstance(video[key], bool) or not isinstance(video[key], int) or video[key] <= 0):
                error(f"video.{key} 必须是正整数")

    processing = report.get("processing")
    if not isinstance(processing, Mapping):
        error("processing 必须是对象")
    else:
        for key in ("modelName", "modelVersion"):
            value = processing.get(key)
            if not isinstance(value, str) or not value:
                error(f"processing.{key} 必须是非空字符串")
        if "durationMs" in processing and (
            isinstance(processing["durationMs"], bool)
            or not isinstance(processing["durationMs"], int)
            or processing["durationMs"] < 0
        ):
            error("processing.durationMs 必须是非负整数")
        parameters = processing.get("parameters")
        if parameters is not None and not isinstance(parameters, Mapping):
            error("processing.parameters 必须是对象")

    counts = report.get("counts")
    if not isinstance(counts, Mapping):
        error("counts 必须是对象")
    else:
        if not _check_number(counts.get("averageFishPerFrame"), minimum=0):
            error("counts.averageFishPerFrame 必须是非负数")
        if (
            isinstance(counts.get("trackCount"), bool)
            or not isinstance(counts.get("trackCount"), int)
            or counts["trackCount"] < 0
        ):
            error("counts.trackCount 必须是非负整数")
        if "note" in counts and not isinstance(counts["note"], str):
            error("counts.note 必须是字符串")

    species = report.get("species")
    if not isinstance(species, list):
        error("species 必须是数组")
    else:
        for index, item in enumerate(species):
            if not isinstance(item, Mapping):
                error(f"species[{index}] 必须是对象")
                continue
            if not isinstance(item.get("label"), str) or not item.get("label"):
                error(f"species[{index}].label 必须是非空字符串")
            if isinstance(item.get("count"), bool) or not isinstance(item.get("count"), int) or item["count"] < 0:
                error(f"species[{index}].count 必须是非负整数")
            if not _check_number(item.get("ratio"), minimum=0, maximum=1):
                error(f"species[{index}].ratio 必须在 [0,1]")
            if "averageConfidence" in item and not _check_number(
                item["averageConfidence"],
                minimum=0,
                maximum=1,
            ):
                error(f"species[{index}].averageConfidence 必须在 [0,1]")

    photos = report.get("photos")
    if photos is not None:
        if not isinstance(photos, list):
            error("photos 必须是数组")
        else:
            for index, item in enumerate(photos):
                prefix = f"photos[{index}]"
                if not isinstance(item, Mapping):
                    error(f"{prefix} 必须是对象")
                    continue
                if (
                    isinstance(item.get("index"), bool)
                    or not isinstance(item.get("index"), int)
                    or item["index"] < 0
                ):
                    error(f"{prefix}.index 必须是非负整数")
                if not isinstance(item.get("fileName"), str) or not item.get("fileName"):
                    error(f"{prefix}.fileName 必须是非空字符串")
                for key in ("width", "height"):
                    value = item.get(key)
                    if isinstance(value, bool) or not isinstance(value, int) or value <= 0:
                        error(f"{prefix}.{key} 必须是正整数")
                if (
                    isinstance(item.get("fishCount"), bool)
                    or not isinstance(item.get("fishCount"), int)
                    or item["fishCount"] < 0
                ):
                    error(f"{prefix}.fishCount 必须是非负整数")
                if "averageConfidence" in item and not _check_number(
                    item["averageConfidence"],
                    minimum=0,
                    maximum=1,
                ):
                    error(f"{prefix}.averageConfidence 必须在 [0,1]")
                photo_species = item.get("species")
                if not isinstance(photo_species, list):
                    error(f"{prefix}.species 必须是数组")
                else:
                    _validate_species_items(photo_species, f"{prefix}.species", error)
                if "annotatedImageKey" in item and (
                    not isinstance(item["annotatedImageKey"], str) or not item["annotatedImageKey"]
                ):
                    error(f"{prefix}.annotatedImageKey 必须是非空字符串")
                if "note" in item and not isinstance(item["note"], str):
                    error(f"{prefix}.note 必须是字符串")

    size = report.get("size")
    if not isinstance(size, Mapping):
        error("size 必须是对象")
    else:
        if size.get("unit") not in {"pixel", "relative"}:
            error("size.unit 只能是 pixel/relative")
        if "method" in size and size["method"] not in {"box", "mask"}:
            error("size.method 只能是 box/mask")
        for key in (
            "averagePixels",
            "averageWidthPixels",
            "averageHeightPixels",
            "averageLengthPixels",
        ):
            if key in size and not _check_number(size[key], minimum=0):
                error(f"size.{key} 必须是非负数")
        for key in ("averageRelativeLength", "averageRelativeArea"):
            if key in size and not _check_number(size[key], minimum=0, maximum=1):
                error(f"size.{key} 必须在 [0,1]")
        per_class = size.get("perClass")
        if per_class is not None:
            if not isinstance(per_class, list):
                error("size.perClass 必须是数组")
            else:
                for index, item in enumerate(per_class):
                    if not isinstance(item, Mapping):
                        error(f"size.perClass[{index}] 必须是对象")
                        continue
                    if not isinstance(item.get("label"), str) or not item.get("label"):
                        error(f"size.perClass[{index}].label 必须是非空字符串")
                    count = item.get("count")
                    if isinstance(count, bool) or not isinstance(count, int) or count < 0:
                        error(f"size.perClass[{index}].count 必须是非负整数")
                    for key in (
                        "averagePixels",
                        "averageWidthPixels",
                        "averageHeightPixels",
                        "averageLengthPixels",
                    ):
                        if key in item and not _check_number(item[key], minimum=0):
                            error(f"size.perClass[{index}].{key} 必须是非负数")
                    for key in ("averageRelativeLength", "averageRelativeArea"):
                        if key in item and not _check_number(item[key], minimum=0, maximum=1):
                            error(f"size.perClass[{index}].{key} 必须在 [0,1]")
        distribution = size.get("distribution")
        if distribution is not None:
            if not isinstance(distribution, list):
                error("size.distribution 必须是数组")
            else:
                for index, item in enumerate(distribution):
                    if (
                        not isinstance(item, Mapping)
                        or not isinstance(item.get("bucket"), str)
                        or isinstance(item.get("count"), bool)
                        or not isinstance(item.get("count"), int)
                        or item["count"] < 0
                    ):
                        error(f"size.distribution[{index}] 字段非法")

    health = report.get("health")
    if not isinstance(health, Mapping):
        error("health 必须是对象")
    else:
        for key in ("normal", "suspectedDead", "uncertain"):
            if isinstance(health.get(key), bool) or not isinstance(health.get(key), int) or health[key] < 0:
                error(f"health.{key} 必须是非负整数")
        if "deadAverageConfidence" in health and not _check_number(
            health["deadAverageConfidence"],
            minimum=0,
            maximum=1,
        ):
            error("health.deadAverageConfidence 必须在 [0,1]")

    risks = report.get("risks")
    if not isinstance(risks, list):
        error("risks 必须是数组")
    else:
        for index, item in enumerate(risks):
            if not isinstance(item, Mapping):
                error(f"risks[{index}] 必须是对象")
                continue
            if not isinstance(item.get("type"), str) or not item.get("type"):
                error(f"risks[{index}].type 必须是非空字符串")
            if (
                isinstance(item.get("startMs"), bool)
                or not isinstance(item.get("startMs"), int)
                or item["startMs"] < 0
            ):
                error(f"risks[{index}].startMs 必须是非负整数")
            if "endMs" in item and (
                isinstance(item["endMs"], bool) or not isinstance(item["endMs"], int) or item["endMs"] < 0
            ):
                error(f"risks[{index}].endMs 必须是非负整数")
            if "confidence" in item and not _check_number(item["confidence"], minimum=0, maximum=1):
                error(f"risks[{index}].confidence 必须在 [0,1]")
            if "note" in item and not isinstance(item["note"], str):
                error(f"risks[{index}].note 必须是字符串")

    limitations = report.get("limitations")
    if limitations is not None:
        if not isinstance(limitations, list) or any(not isinstance(item, str) for item in limitations):
            error("limitations 必须是字符串数组")

    artifacts = report.get("artifacts")
    if artifacts is not None:
        if not isinstance(artifacts, Mapping):
            error("artifacts 必须是对象")
        else:
            for key, value in artifacts.items():
                if key not in {"overlayVideoKey", "framesKey", "resultJsonKey", "annotatedPhotosKey"}:
                    error(f"artifacts.{key} 不是 ReportSchema 字段")
                if not isinstance(value, str) or not value:
                    error(f"artifacts.{key} 必须是非空字符串")

    if errors:
        raise ReportValidationError("报告不符合 ReportSchema：" + "；".join(errors))


def result_json_payload(
    *,
    job_id: str,
    video_id: str,
    attempt_id: str,
    model_name: str,
    model_version: str,
    model_input_width: int,
    model_input_height: int,
    video_info: VideoInfo,
    sample_fps: float,
    frames: Sequence[FrameRecord],
) -> dict[str, Any]:
    """逐帧结构化结果（可选产物 result.json）。"""
    return {
        "schemaVersion": "result-1.0",
        "jobId": job_id,
        "videoId": video_id,
        "attemptId": attempt_id,
        "generatedAt": utc_now_iso(),
        "model": {
            "name": model_name,
            "version": model_version,
            "inputWidth": int(model_input_width),
            "inputHeight": int(model_input_height),
            "classes": list(CLASSES),
        },
        "video": {
            "fileName": video_info.path.name,
            "durationMs": int(video_info.duration_ms),
            "width": int(video_info.width),
            "height": int(video_info.height),
            "frameRate": float(video_info.frame_rate),
            "codec": video_info.codec,
        },
        "sampling": {
            "sampleFps": float(sample_fps),
            "framesProcessed": len(frames),
        },
        "frames": [
            {
                "frameIndex": int(frame.frame_index),
                "timestampMs": int(frame.timestamp_ms),
                "detections": [
                    detection.to_dict(
                        CLASSES[detection.class_id]
                        if 0 <= detection.class_id < len(CLASSES)
                        else f"class_{detection.class_id}",
                        CLASSES_ZH.get(
                            CLASSES[detection.class_id]
                            if 0 <= detection.class_id < len(CLASSES)
                            else f"class_{detection.class_id}",
                            f"class_{detection.class_id}",
                        ),
                    )
                    for detection in frame.detections
                ],
            }
            for frame in frames
        ],
    }
