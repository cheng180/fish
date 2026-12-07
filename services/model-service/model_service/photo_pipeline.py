"""照片批量分析流水线：图片/ZIP 输入 → 逐张检测 → 标注图 → result.json / report.json。

与视频流水线（``pipeline.py``）的区别：

- **没有时间维度**：每张照片独立检测一次，不做抽帧、不做跟踪；
- **进度口径**：``processedFrames/totalFrames`` 表示"已处理照片数/照片总数"，
  阶段为 ``STARTING → MODEL → INFER（逐张） → REPORTING``；
- **报告向后兼容**：仍用 ``report-1.0``，追加可选 ``mediaType="PHOTO"`` 与
  ``photos[]``（见 ``packages/contracts`` 的 ``ReportSchema`` / ``PhotoFindingSchema``）；
- **不依赖 ffmpeg**：图片由 PIL 解码，ZIP 用标准库 ``zipfile`` 解压到
  ``result_dir/sources/``（拒绝绝对路径与 ``..``，防 zip slip）。

统计口径复用 ``report.py`` 的 helper（``_build_species`` / ``_build_size``），
保证照片报告与视频报告的鱼种/尺寸字段一致；``counts.averageFishPerFrame``
在照片报告里表示"平均每张照片检测到的鱼数"。
"""

from __future__ import annotations

import json
import logging
import re
import shutil
import time
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

import numpy as np
from PIL import Image, ImageDraw, ImageOps, UnidentifiedImageError

from .config import ConfigError, Settings
from .inference import Detection, YoloOnnxDetector
from .labels import CLASSES, CLASSES_ZH
from .overlay import FrameAnnotator
from .report import (
    LOW_CONFIDENCE_RISK,
    FrameRecord,
    ReportValidationError,
    _build_size,
    _build_species,
    utc_now_iso,
    validate_report,
)

LOGGER = logging.getLogger(__name__)

ProgressCallback = Callable[[str, float, int | None, int | None], None]

#: 允许直接读取/从 ZIP 解出的图片扩展名（小写比较）。
IMAGE_SUFFIXES: frozenset[str] = frozenset({".jpg", ".jpeg", ".png", ".webp", ".bmp"})

#: 标注图 JPEG 质量。
JPEG_QUALITY = 92

#: 进度百分比（与视频流水线保持一致的分段：INFER 8→90，REPORTING 95/98）。
INFER_START_PERCENT = 8.0
INFER_END_PERCENT = 90.0
REPORTING_START_PERCENT = 95.0
REPORTING_END_PERCENT = 98.0

#: ZIP 成员名里不允许出现的 Windows 非法文件名字符（避免解压到本机失败）。
_ILLEGAL_NAME_CHARS = re.compile(r'[<>:"|?*\x00-\x1f]')
_DRIVE_PREFIX = re.compile(r"^[A-Za-z]:")


class PhotoPipelineError(RuntimeError):
    """照片流水线基类异常。"""


class PhotoInputError(PhotoPipelineError):
    """照片输入非法：payload 缺失、文件不存在、ZIP 损坏、没有可处理图片等。"""


class ImageDecodeError(PhotoPipelineError):
    """单张图片无法被 PIL 解码（损坏、截断、伪装扩展名等）。"""


# ---------------------------------------------------------------- 数据模型


@dataclass(frozen=True)
class PhotoFile:
    """payload ``photos[]`` 的一项（已由调用方把 storageKey 映射成本地路径）。"""

    file_name: str
    path: Path
    storage_key: str = ""
    mime_type: str | None = None
    size_bytes: int | None = None


@dataclass
class PhotoJobSpec:
    """一次照片批次任务的最小上下文。"""

    job_id: str
    video_id: str
    attempt_id: str
    batch_name: str
    model_version: str
    photos: list[PhotoFile] = field(default_factory=list)
    parameters: dict[str, Any] = field(default_factory=dict)
    extra_limitations: list[str] = field(default_factory=list)


@dataclass
class PhotoRecord:
    """一张照片的处理结果（内存态，落盘后对应 photos/<index>.jpg）。"""

    index: int  # 1-based，与标注图文件名 0001.jpg 保持一致
    file_name: str
    source: str  # 来源描述：直接文件用文件名，ZIP 内用 "zip名:成员路径"
    width: int
    height: int
    detections: list[Detection] = field(default_factory=list)
    annotated_path: Path | None = None
    note: str | None = None

    @property
    def fish_count(self) -> int:
        return len(self.detections)

    @property
    def average_confidence(self) -> float:
        if not self.detections:
            return 0.0
        return sum(detection.score for detection in self.detections) / len(self.detections)

    @property
    def max_confidence(self) -> float:
        if not self.detections:
            return 0.0
        return max(detection.score for detection in self.detections)

    def to_frame_record(self) -> FrameRecord:
        """转成 ``report.py`` 统计 helper 需要的帧记录（照片没有时间维度）。"""
        return FrameRecord(frame_index=self.index, timestamp_ms=0, detections=list(self.detections))


@dataclass
class PhotoPipelineOutput:
    """照片流水线产物（与 ``pipeline.PipelineOutput`` 字段尽量对齐）。"""

    report: dict[str, Any]
    photos: list[PhotoRecord]
    result_json_path: Path
    report_path: Path
    annotated_photos_dir: Path
    elapsed_ms: int
    total_detections: int
    average_fish_per_photo: float
    photo_count: int
    top_species: list[dict[str, Any]]


@dataclass
class _PhotoSource:
    """展开后的单张待处理图片。"""

    file_name: str
    path: Path
    origin: str


@dataclass
class _SourceStats:
    """输入展开统计，用于写 limitations 与日志。"""

    input_files: int = 0
    zip_files: int = 0
    direct_images: int = 0
    ignored_zip_entries: int = 0
    rejected_zip_entries: int = 0


# ---------------------------------------------------------------- 输入展开（图片 / ZIP）


def _is_image_name(name: str) -> bool:
    return Path(name).suffix.lower() in IMAGE_SUFFIXES


def _looks_like_image_file(path: Path, mime_type: str | None) -> bool:
    if path.suffix.lower() in IMAGE_SUFFIXES:
        return True
    normalized_mime = (mime_type or "").strip().lower()
    return normalized_mime.startswith("image/")


def _safe_zip_member_parts(name: str) -> tuple[str, ...] | None:
    """把 ZIP 成员名拆成安全的相对路径片段；非法（绝对路径/``..``）返回 None。"""
    normalized = name.replace("\\", "/")
    if not normalized or normalized.endswith("/"):
        return None
    if normalized.startswith("/") or _DRIVE_PREFIX.match(normalized):
        return None
    parts = [part for part in normalized.split("/") if part not in {"", "."}]
    if not parts or any(part == ".." for part in parts):
        return None
    if any(_ILLEGAL_NAME_CHARS.search(part) for part in parts):
        return None
    return tuple(parts)


def _safe_directory_name(raw: str, fallback: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", raw).strip("._")
    return cleaned[:48] or fallback


def _extract_zip_images(
    archive: Path,
    display_name: str,
    sources_dir: Path,
    zip_index: int,
    stats: _SourceStats,
) -> list[_PhotoSource]:
    """解压 ZIP 中的图片到 ``sources_dir``；只取白名单扩展名，按文件名排序。"""
    destination = sources_dir / f"zip-{zip_index:02d}-{_safe_directory_name(archive.stem, 'archive')}"
    if destination.exists():
        shutil.rmtree(destination, ignore_errors=True)
    destination.mkdir(parents=True, exist_ok=True)
    extracted: list[_PhotoSource] = []
    try:
        with zipfile.ZipFile(archive) as handle:
            for info in handle.infolist():
                if info.is_dir():
                    continue
                if not _is_image_name(info.filename):
                    stats.ignored_zip_entries += 1
                    LOGGER.debug("ZIP 内非图片条目已忽略：%s!%s", display_name, info.filename)
                    continue
                parts = _safe_zip_member_parts(info.filename)
                if parts is None:
                    stats.rejected_zip_entries += 1
                    LOGGER.warning("ZIP 内非法路径条目已拒绝（zip slip 防护）：%s!%s", display_name, info.filename)
                    continue
                # 额外校验：最终落点必须仍在 destination 之内（双保险）。
                target = destination.joinpath(*parts)
                destination_resolved = destination.resolve()
                target_resolved = target.resolve()
                if (
                    target_resolved != destination_resolved
                    and destination_resolved not in target_resolved.parents
                ):
                    stats.rejected_zip_entries += 1
                    LOGGER.warning("ZIP 条目越出解压目录，已拒绝：%s!%s", display_name, info.filename)
                    continue
                target.parent.mkdir(parents=True, exist_ok=True)
                with handle.open(info) as source_handle, target.open("wb") as target_handle:
                    shutil.copyfileobj(source_handle, target_handle)
                extracted.append(
                    _PhotoSource(
                        file_name=Path(parts[-1]).name,
                        path=target,
                        origin=f"{display_name}:{info.filename}",
                    ),
                )
    except zipfile.BadZipFile as exc:
        raise PhotoInputError(f"ZIP 压缩包损坏或不是有效 ZIP：{display_name}（{exc}）") from exc
    except (OSError, RuntimeError) as exc:
        raise PhotoInputError(f"ZIP 解压失败：{display_name}（{exc}）") from exc

    # "按文件名排序"：先按 basename（忽略大小写），同名再按 ZIP 内完整路径兜底。
    extracted.sort(key=lambda item: (item.file_name.lower(), item.origin.lower()))
    LOGGER.info(
        "ZIP 解压完成：%s 图片 %d 张（忽略非图片 %d 项，拒绝非法路径 %d 项）",
        display_name,
        len(extracted),
        stats.ignored_zip_entries,
        stats.rejected_zip_entries,
    )
    return extracted


def _expand_sources(photos: list[PhotoFile], sources_dir: Path) -> tuple[list[_PhotoSource], _SourceStats]:
    """按 payload 顺序展开图片与 ZIP；返回（按顺序排列的图片，统计）。"""
    stats = _SourceStats(input_files=len(photos))
    sources: list[_PhotoSource] = []
    zip_index = 0
    for photo in photos:
        path = Path(photo.path)
        if not path.is_file():
            raise PhotoInputError(f"照片文件不存在：{photo.file_name}（{path}）")
        suffix = path.suffix.lower()
        if suffix == ".zip":
            zip_index += 1
            stats.zip_files += 1
            sources.extend(_extract_zip_images(path, photo.file_name, sources_dir, zip_index, stats))
        elif _looks_like_image_file(path, photo.mime_type):
            stats.direct_images += 1
            sources.append(_PhotoSource(file_name=photo.file_name or path.name, path=path, origin=photo.file_name))
        else:
            LOGGER.warning("非图片/非 ZIP 文件已忽略：%s（%s）", photo.file_name, path)
    return sources, stats


# ---------------------------------------------------------------- 图片解码 / 标注


def _load_image_rgb(source: _PhotoSource) -> np.ndarray:
    """PIL 打开 + EXIF 方向校正 + 转 RGB；失败抛 ``ImageDecodeError``。"""
    try:
        with Image.open(source.path) as image:
            transposed = ImageOps.exif_transpose(image)
            if transposed is None:  # 极老 Pillow 无 EXIF 时可能返回 None
                transposed = image
            rgb = transposed.convert("RGB")
            array = np.array(rgb, dtype=np.uint8)
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as exc:
        raise ImageDecodeError(f"图片解码失败：{source.file_name}（{exc}）") from exc
    if array.ndim != 3 or array.shape[2] != 3 or array.shape[0] <= 0 or array.shape[1] <= 0:
        raise ImageDecodeError(f"图片解码结果不是有效 RGB 图像：{source.file_name}（shape={array.shape}）")
    return array


class _PhotoHudAnnotator(FrameAnnotator):
    """复用 ``FrameAnnotator`` 画框/中文标签，只把左上角 HUD 换成照片文案。

    HUD 写成 ``photo 0001 | fish 3``（与视频的 frame/timestamp 文案区分）。
    """

    def annotate(  # type: ignore[override]
        self,
        rgb: np.ndarray,
        detections: list[Detection],
        *,
        frame_number: int,
        timestamp_ms: int = 0,
    ) -> np.ndarray:
        # 分割 mask 模式保持和视频一致的干净画面：不叠加照片 HUD。
        if any(detection.mask and len(detection.mask) >= 3 for detection in detections):
            return super().annotate(
                rgb,
                detections,
                frame_number=frame_number,
                timestamp_ms=timestamp_ms,
            )
        annotated = super().annotate(
            rgb,
            detections,
            frame_number=frame_number,
            timestamp_ms=timestamp_ms,
        )
        if not self.show_hud:
            return annotated
        image = Image.fromarray(np.ascontiguousarray(annotated)).convert("RGB")
        draw = ImageDraw.Draw(image)
        # 先用与 FrameAnnotator 完全相同的字体/文本估算旧 HUD 尺寸，整块盖掉再画新文案，
        # 避免旧 "frame ... | 0.00s | fish N" 残留。
        old_hud = f"frame {frame_number:04d} | {timestamp_ms / 1000.0:6.2f}s | fish {len(detections)}"
        _, _, old_right, old_bottom = draw.textbbox((0, 0), old_hud, font=self._hud_font)
        draw.rectangle([0, 0, old_right + 16, old_bottom + 12], fill=(0, 0, 0))
        hud = f"photo {frame_number:04d} | fish {len(detections)}"
        draw.text(
            (8, 4),
            hud,
            font=self._hud_font,
            fill=(255, 255, 255),
            stroke_width=1,
            stroke_fill=(0, 0, 0),
        )
        return np.asarray(image)


class _AnnotatorCache:
    """按图片尺寸缓存标注器，避免每张照片重复解析/加载中文字体。"""

    def __init__(self, font_path: str | Path | None, *, show_hud: bool = True) -> None:
        self._font_path = font_path
        self._show_hud = bool(show_hud)
        self._annotators: dict[tuple[int, int], _PhotoHudAnnotator] = {}
        self.font_fallback = False

    def get(self, width: int, height: int) -> _PhotoHudAnnotator:
        key = (int(width), int(height))
        annotator = self._annotators.get(key)
        if annotator is None:
            annotator = _PhotoHudAnnotator(
                key[0],
                key[1],
                font_path=self._font_path,
                show_hud=self._show_hud,
            )
            self._annotators[key] = annotator
        if annotator.font_path is None:
            self.font_fallback = True
        return annotator


def _save_annotated(annotated: np.ndarray, path: Path) -> None:
    """保存 JPEG 标注图（quality≈92）；失败转成流水线异常。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        Image.fromarray(np.ascontiguousarray(annotated)).save(
            path,
            format="JPEG",
            quality=JPEG_QUALITY,
        )
    except (OSError, ValueError) as exc:
        raise PhotoPipelineError(f"标注图保存失败：{path}（{exc}）") from exc


# ---------------------------------------------------------------- 报告生成


def _detection_dict(detection: Detection) -> dict[str, Any]:
    english = CLASSES[detection.class_id] if 0 <= detection.class_id < len(CLASSES) else f"class_{detection.class_id}"
    return detection.to_dict(english, CLASSES_ZH.get(english, english))


def _photo_note(record: PhotoRecord) -> str | None:
    """无检测 / 低置信度照片的人工复核提示（照片没有时间段，逐张写 note）。"""
    if not record.detections:
        return "未检测到鱼：可能为空场、目标过小、遮挡或跨域漏检，建议人工复核原图"
    if record.max_confidence < LOW_CONFIDENCE_RISK:
        return (
            f"最高检测置信度 {record.max_confidence:.2f} 低于 {LOW_CONFIDENCE_RISK:.2f}，"
            "鱼种判定可信度低，建议人工复核"
        )
    return None


def _resolve_photo_options(spec: PhotoJobSpec, settings: Settings) -> tuple[float, float]:
    """照片任务只用到置信度/IoU：任务参数优先，非法直接失败（不猜）。"""
    parameters = spec.parameters or {}
    conf_raw = parameters.get("confidenceThreshold")
    conf_threshold = float(settings.conf_threshold if conf_raw is None else conf_raw)
    iou_threshold = float(settings.iou_threshold)
    extra = parameters.get("extra")
    if isinstance(extra, dict) and extra.get("iouThreshold") is not None:
        iou_threshold = float(extra["iouThreshold"])
    if not (0 <= conf_threshold <= 1):
        raise ConfigError(f"任务参数 confidenceThreshold 必须在 [0,1] 区间，当前 {conf_threshold}")
    if not (0 <= iou_threshold <= 1):
        raise ConfigError(f"任务参数 iouThreshold 必须在 [0,1] 区间，当前 {iou_threshold}")
    return conf_threshold, iou_threshold


def _model_input_size(model_info: dict[str, Any]) -> tuple[int, int]:
    width = int(model_info.get("inputWidth") or 0)
    height = int(model_info.get("inputHeight") or 0)
    return width, height


def _batch_name(spec: PhotoJobSpec, records: list[PhotoRecord]) -> str:
    if spec.batch_name:
        return spec.batch_name
    return f"照片批次（{len(records)} 张）"


def _result_json_payload(
    spec: PhotoJobSpec,
    settings: Settings,
    model_info: dict[str, Any],
    records: list[PhotoRecord],
    *,
    stats: _SourceStats,
) -> dict[str, Any]:
    """逐张结构化结果（result.json）：文件名/宽高/检测框，坐标沿用 Detection.to_dict。"""
    input_width, input_height = _model_input_size(model_info)
    return {
        "schemaVersion": "result-1.0",
        "jobId": spec.job_id,
        "videoId": spec.video_id,
        "attemptId": spec.attempt_id,
        "generatedAt": utc_now_iso(),
        "mediaType": "PHOTO",
        "model": {
            "name": settings.model_name,
            "version": spec.model_version,
            "inputWidth": input_width,
            "inputHeight": input_height,
            "classes": list(CLASSES),
        },
        "batch": {
            "fileName": _batch_name(spec, records),
            "inputFiles": stats.input_files,
            "photoCount": len(records),
            "zipFiles": stats.zip_files,
            "ignoredZipEntries": stats.ignored_zip_entries,
            "rejectedZipEntries": stats.rejected_zip_entries,
        },
        "photos": [
            {
                "index": record.index,
                "fileName": record.file_name,
                "source": record.source,
                "width": record.width,
                "height": record.height,
                "fishCount": record.fish_count,
                "detections": [_detection_dict(detection) for detection in record.detections],
            }
            for record in records
        ],
    }


def _photo_limitations(
    spec: PhotoJobSpec,
    records: list[PhotoRecord],
    *,
    stats: _SourceStats,
    model_input_width: int,
    model_input_height: int,
    total_detections: int,
    font_fallback: bool,
) -> list[str]:
    limitations = [
        "照片分析是逐张单帧检测，没有视频时间维度：未启用多目标跟踪（trackCount=0），"
        "counts.averageFishPerFrame 表示“平均每张照片检测到的鱼数”，不是鱼群去重个体数，"
        "也不能与视频跟踪结果混用。",
        "健康状态不可用：活/死二分类（cls）模块权重未部署到运行时，health 全部计为 uncertain，"
        "不能据此判断死亡数量或死亡率。",
        "size 单位为 pixel；有实例掩码时面积使用 mask（method=mask），无 mask 时使用检测框。未做相机标定与景深校正，不能换算厘米、体重等物理量。",
        (
            f"本批次共 {len(records)} 张照片（来自 {stats.input_files} 个上传文件），每张照片独立检测一次；"
            "ZIP 内非 jpg/jpeg/png/webp/bmp 条目、目录项与绝对路径/.. 等非法路径条目已忽略，"
            "压缩包内图片按文件名排序后处理。"
        ),
        (
            f"分割模型实际 ONNX 输入为 {model_input_width}×{model_input_height}"
            "（以模型文件 shape 为准，不硬编码 640）；同源测试集指标不代表真实水下场景。"
        ),
        "照片分辨率/拍摄距离不一致，目标过小或跨域时可能漏检；无检测/低置信度照片已在 photos[].note 标注人工复核提示，仍需人工核对原图。",
        "报告为辅助统计结果，不能作为死亡诊断或养殖决策的唯一依据。",
    ]
    if total_detections == 0:
        limitations.append("本批次所有照片都没有检测到任何鱼；若原图确实有鱼，优先怀疑跨域漏检或画面质量。")
    if stats.rejected_zip_entries:
        limitations.append(
            f"ZIP 中有 {stats.rejected_zip_entries} 个条目因绝对路径/目录穿越等非法路径被拒绝解压。",
        )
    if font_fallback:
        limitations.append("标注图未找到中文字体，框上类别名以英文显示（报告统计仍使用中文名）。")
    seen: set[str] = set()
    merged: list[str] = []
    for item in [*limitations, *spec.extra_limitations]:
        if item and item not in seen:
            seen.add(item)
            merged.append(item)
    return merged


def _build_report(
    spec: PhotoJobSpec,
    settings: Settings,
    records: list[PhotoRecord],
    model_info: dict[str, Any],
    *,
    elapsed_ms: int,
    artifact_prefix: str,
    conf_threshold: float,
    iou_threshold: float,
    stats: _SourceStats,
    font_fallback: bool,
) -> dict[str, Any]:
    """按 ``ReportSchema`` 生成照片批次报告（report-1.0 + 可选 photos[]）。"""
    if not records:
        raise PhotoInputError("照片任务没有可处理的图片，无法生成报告")
    frame_records = [record.to_frame_record() for record in records]
    species, total = _build_species(frame_records)
    total_detections = sum(record.fish_count for record in records)
    if total != total_detections:  # pragma: no cover - 防御性检查
        raise ReportValidationError("species 统计与检测总数不一致")
    average_fish = total_detections / len(records)
    model_input_width, model_input_height = _model_input_size(model_info)
    first = records[0]
    photo_findings: list[dict[str, Any]] = []
    for record in records:
        photo_species, photo_total = _build_species([record.to_frame_record()])
        if photo_total != record.fish_count:  # pragma: no cover - 防御性检查
            raise ReportValidationError(f"第 {record.index} 张照片的 species 统计与检测数不一致")
        finding: dict[str, Any] = {
            # 跨模块契约：报告 photos[].index 统一 0-based（第一张=0），
            # 与前端数组下标一致；标注图文件名仍用 1-based（0001.jpg）。
            "index": record.index - 1,
            "fileName": record.file_name,
            "width": int(record.width),
            "height": int(record.height),
            "fishCount": record.fish_count,
            "averageConfidence": round(record.average_confidence, 4),
            "species": photo_species,
            # 跨模块约定：后端 result-photo 下载接口只接受 basename（如 0001.jpg），
            # 目录用 artifacts.annotatedPhotosKey 表示。
            "annotatedImageKey": record.annotated_path.name if record.annotated_path else "",
        }
        if record.note:
            finding["note"] = record.note
        photo_findings.append(finding)

    report: dict[str, Any] = {
        "schemaVersion": "report-1.0",
        "jobId": str(spec.job_id),
        "videoId": str(spec.video_id),
        "generatedAt": utc_now_iso(),
        "mediaType": "PHOTO",
        "video": {
            "fileName": _batch_name(spec, records),
            # 照片批次没有时长概念；旧 schema 的 video 字段必填，这里填 0/首图尺寸。
            "durationMs": 0,
            "width": int(first.width),
            "height": int(first.height),
        },
        "processing": {
            "modelName": settings.model_name,
            "modelVersion": spec.model_version,
            "durationMs": int(max(0, elapsed_ms)),
            "parameters": {
                "overlay": True,  # 照片批次总是输出标注图
                "confidenceThreshold": float(conf_threshold),
                "extra": {
                    "mediaType": "PHOTO",
                    "photoCount": len(records),
                    "inputFileCount": len(spec.photos),
                    "annotatedPhotoCount": len(records),
                    "iouThreshold": float(iou_threshold),
                    "modelInputWidth": int(model_input_width),
                    "modelInputHeight": int(model_input_height),
                },
            },
            "attemptId": str(spec.attempt_id),
        },
        "counts": {
            "averageFishPerFrame": round(average_fish, 3),
            # 照片批次没有轨迹语义，沿用旧字段固定 0。
            "trackCount": 0,
            "note": (
                f"averageFishPerFrame=本批次平均每张照片检测到的鱼数（共 {len(records)} 张照片，媒体类型 PHOTO）；"
                "trackCount=0 表示照片单帧分析未启用多目标跟踪，无法统计鱼群去重个体数，两个指标不可混用。"
            ),
        },
        "species": species,
        "photos": photo_findings,
        "size": _build_size(frame_records),
        "health": {
            "normal": 0,
            "suspectedDead": 0,
            "uncertain": int(total_detections),
        },
        # 照片没有视频时间段语义：不生成 risks，逐张提示写在 photos[].note。
        "risks": [],
        "artifacts": {
            "resultJsonKey": f"{artifact_prefix}/result.json",
            "annotatedPhotosKey": f"{artifact_prefix}/photos",
        },
        "limitations": _photo_limitations(
            spec,
            records,
            stats=stats,
            model_input_width=model_input_width,
            model_input_height=model_input_height,
            total_detections=total_detections,
            font_fallback=font_fallback,
        ),
    }
    validate_report(report)
    return report


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    """先写临时文件再 rename，避免进程中断留下半截 JSON。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    temporary.replace(path)


# ---------------------------------------------------------------- 主流水线


def process_photo_job(
    spec: PhotoJobSpec,
    settings: Settings,
    *,
    result_dir: Path,
    artifact_prefix: str,
    detector: YoloOnnxDetector | None = None,
    on_progress: ProgressCallback | None = None,
) -> PhotoPipelineOutput:
    """执行一个照片批次任务，返回报告与产物路径；异常向上抛给 worker 转 FAILED。

    - ``result_dir``：``<STORAGE_DIR>/results/<jobId>/<attemptId>``；
    - ``artifact_prefix``：``results/<jobId>/<attemptId>``（写进 report.artifacts 的相对 key）；
    - ``detector``：已加载/未加载均可；为 None 时按 settings 懒加载 ONNX；
    - ``on_progress``：``(stage, percent, processed_photos, total_photos)``。
    """
    started_at = time.perf_counter()
    progress = on_progress or (lambda *args, **kwargs: None)
    if not spec.photos:
        raise PhotoInputError("照片任务 payload 缺少 photos 列表（至少需要 1 个图片或 ZIP）")

    result_dir = Path(result_dir)
    photos_dir = result_dir / "photos"
    sources_dir = result_dir / "sources"
    result_json_path = result_dir / "result.json"
    report_path = result_dir / "report.json"

    progress("STARTING", 1.0, 0, len(spec.photos))
    try:
        result_dir.mkdir(parents=True, exist_ok=True)
        sources_dir.mkdir(parents=True, exist_ok=True)
        sources, stats = _expand_sources(spec.photos, sources_dir)
        if not sources:
            raise PhotoInputError(
                "照片任务没有可处理的图片：payload 中没有图片，ZIP 内也没有 jpg/jpeg/png/webp/bmp 文件",
            )
        total = len(sources)
        progress("MODEL", 6.0, 0, total)

        conf_threshold, iou_threshold = _resolve_photo_options(spec, settings)
        if detector is None:
            detector = YoloOnnxDetector(
                settings.model_path,
                num_classes=len(CLASSES),
                conf_threshold=conf_threshold,
                iou_threshold=iou_threshold,
                intra_op_threads=settings.onnx_threads,
            )
        detector.conf_threshold = conf_threshold
        detector.iou_threshold = iou_threshold
        detector.load()
        model_info = detector.info
        LOGGER.info(
            "照片批次开始推理：job=%s attempt=%s photos=%d（input=%s）",
            spec.job_id,
            spec.attempt_id,
            total,
            spec.batch_name,
        )

        photos_dir.mkdir(parents=True, exist_ok=True)
        annotators = _AnnotatorCache(settings.font_path, show_hud=model_info.get("task") != "segment")
        records: list[PhotoRecord] = []
        for offset, source in enumerate(sources):
            rgb = _load_image_rgb(source)
            height, width = int(rgb.shape[0]), int(rgb.shape[1])
            detections = list(detector.detect(np.asarray(rgb)))
            annotator = annotators.get(width, height)
            annotated = annotator.annotate(
                rgb,
                detections,
                frame_number=offset + 1,
                timestamp_ms=0,
            )
            annotated_path = photos_dir / f"{offset + 1:04d}.jpg"
            _save_annotated(annotated, annotated_path)
            record = PhotoRecord(
                index=offset + 1,
                file_name=source.file_name,
                source=source.origin,
                width=width,
                height=height,
                detections=detections,
                annotated_path=annotated_path,
            )
            record.note = _photo_note(record)
            records.append(record)
            processed = offset + 1
            percent = INFER_START_PERCENT + (INFER_END_PERCENT - INFER_START_PERCENT) * processed / total
            progress("INFER", round(percent, 1), processed, total)

        progress("REPORTING", REPORTING_START_PERCENT, len(records), total)
        elapsed_ms = int(round((time.perf_counter() - started_at) * 1000))
        _write_json(
            result_json_path,
            _result_json_payload(spec, settings, model_info, records, stats=stats),
        )
        report = _build_report(
            spec,
            settings,
            records,
            model_info,
            elapsed_ms=elapsed_ms,
            artifact_prefix=artifact_prefix,
            conf_threshold=conf_threshold,
            iou_threshold=iou_threshold,
            stats=stats,
            font_fallback=annotators.font_fallback,
        )
        _write_json(report_path, report)
        progress("REPORTING", REPORTING_END_PERCENT, len(records), total)
    except BaseException:
        # 半成品 JSON 不留下（标注图保留用于排障；重试会写新的 attempt 目录）。
        result_json_path.unlink(missing_ok=True)
        report_path.unlink(missing_ok=True)
        raise

    total_detections = sum(record.fish_count for record in records)
    average_fish = total_detections / len(records) if records else 0.0
    elapsed_ms = int(round((time.perf_counter() - started_at) * 1000))
    output = PhotoPipelineOutput(
        report=report,
        photos=records,
        result_json_path=result_json_path,
        report_path=report_path,
        annotated_photos_dir=photos_dir,
        elapsed_ms=elapsed_ms,
        total_detections=total_detections,
        average_fish_per_photo=average_fish,
        photo_count=len(records),
        top_species=list(report.get("species", []))[:5],
    )
    LOGGER.info(
        "照片批次处理完成：job=%s attempt=%s photos=%d detections=%d avg=%.3f elapsed=%dms",
        spec.job_id,
        spec.attempt_id,
        len(records),
        total_detections,
        average_fish,
        output.elapsed_ms,
    )
    return output


__all__ = [
    "IMAGE_SUFFIXES",
    "JPEG_QUALITY",
    "ImageDecodeError",
    "PhotoFile",
    "PhotoInputError",
    "PhotoJobSpec",
    "PhotoPipelineError",
    "PhotoPipelineOutput",
    "PhotoRecord",
    "process_photo_job",
]
