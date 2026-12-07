"""YOLO ONNX 推理：letterbox 前处理 → onnxruntime → 置信度过滤 + 类别 NMS。

设计要点（对导出格式保持宽容）：

- **先检查模型输入/输出 shape**，不硬编码 640；本仓库 seg-002-fish10 的 ONNX 实际是
  ``images [1,3,416,416]``、输出 ``[1,14,3549]``（4+10 类，N=3549），
  与部分旧文档写的 640 不同，因此以模型文件为准；
- 兼容 ``[1,4+nc,N]``、``[1,N,4+nc]``、带 objectness 的 ``5+nc``、
  以及已做 NMS 的 ``[1,300,6]``/``[N,6]``（x1,y1,x2,y2,score,cls）；
- 类别置信度若明显是原始 logits（<0 或 >1）自动补 sigmoid；
- NMS 用 numpy 实现（class-aware offset），不依赖 opencv / torchvision。
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

LOGGER = logging.getLogger(__name__)

#: letterbox 填充灰度（Ultralytics 惯例）。
PAD_VALUE = 114


class ModelLoadError(RuntimeError):
    """模型文件缺失/格式不支持/onnxruntime 缺席。"""


class InferenceError(RuntimeError):
    """前处理或推理执行失败。"""


@dataclass(frozen=True)
class Detection:
    """单个鱼类实例；box 必须有，mask 为可选的原始图像素多边形。

    当前 seg 模型产生 box + mask；无 mask 的检测模型仍可走 box fallback。
    两者坐标都是原视频像素，mask 不参与类别 id 或置信度语义。
    """

    class_id: int
    score: float
    box: tuple[float, float, float, float]  # x1, y1, x2, y2
    #: 原图像素坐标的多边形（至少 3 个点）；检测模型不产生 mask。
    mask: tuple[tuple[float, float], ...] | None = None

    @property
    def width(self) -> float:
        return max(0.0, self.box[2] - self.box[0])

    @property
    def height(self) -> float:
        return max(0.0, self.box[3] - self.box[1])

    @property
    def area(self) -> float:
        return self.width * self.height

    def to_dict(self, label: str, label_zh: str) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "classId": int(self.class_id),
            "label": label,
            "labelZh": label_zh,
            "confidence": round(float(self.score), 4),
            "box": [round(float(value), 1) for value in self.box],
        }
        if self.mask and len(self.mask) >= 3:
            payload["mask"] = {
                "format": "polygon",
                "points": [[round(float(x), 1), round(float(y), 1)] for x, y in self.mask],
            }
        return payload


# ---------------------------------------------------------------- 几何/后处理


def letterbox(
    image_rgb: np.ndarray,
    target_width: int,
    target_height: int,
) -> tuple[np.ndarray, float, int, int]:
    """等比缩放 + 灰边填充到模型输入尺寸。

    返回 ``(canvas, ratio, pad_x, pad_y)``；反算坐标用：
    ``x_original = (x_canvas - pad_x) / ratio``。
    """
    source_height, source_width = image_rgb.shape[:2]
    if source_width <= 0 or source_height <= 0:
        raise InferenceError("输入图像尺寸非法")
    ratio = min(target_width / source_width, target_height / source_height)
    new_width = max(1, int(round(source_width * ratio)))
    new_height = max(1, int(round(source_height * ratio)))
    resized = np.asarray(
        Image.fromarray(np.ascontiguousarray(image_rgb)).resize(
            (new_width, new_height),
            Image.BILINEAR,
        ),
    )
    canvas = np.full((target_height, target_width, 3), PAD_VALUE, dtype=np.uint8)
    pad_x = (target_width - new_width) // 2
    pad_y = (target_height - new_height) // 2
    canvas[pad_y : pad_y + new_height, pad_x : pad_x + new_width] = resized
    return canvas, float(ratio), int(pad_x), int(pad_y)


def _sigmoid(array: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-array.astype(np.float32)))


def _ensure_probabilities(scores: np.ndarray) -> np.ndarray:
    """Ultralytics 导出一般已带 sigmoid；少数自定义导出是 logits，这里做兜底。"""
    if scores.size and (np.min(scores) < 0.0 or np.max(scores) > 1.0):
        return _sigmoid(scores)
    return scores


def nms(boxes: np.ndarray, scores: np.ndarray, iou_threshold: float) -> np.ndarray:
    """numpy 版 NMS，返回保留下标（按分数降序）。"""
    if boxes.size == 0:
        return np.zeros((0,), dtype=int)
    order = scores.argsort()[::-1]
    keep: list[int] = []
    while order.size > 0:
        current = int(order[0])
        keep.append(current)
        if order.size == 1:
            break
        rest = order[1:]
        xx1 = np.maximum(boxes[current, 0], boxes[rest, 0])
        yy1 = np.maximum(boxes[current, 1], boxes[rest, 1])
        xx2 = np.minimum(boxes[current, 2], boxes[rest, 2])
        yy2 = np.minimum(boxes[current, 3], boxes[rest, 3])
        inter = np.maximum(0.0, xx2 - xx1) * np.maximum(0.0, yy2 - yy1)
        area_current = max(0.0, boxes[current, 2] - boxes[current, 0]) * max(
            0.0,
            boxes[current, 3] - boxes[current, 1],
        )
        area_rest = np.maximum(0.0, boxes[rest, 2] - boxes[rest, 0]) * np.maximum(
            0.0,
            boxes[rest, 3] - boxes[rest, 1],
        )
        iou = inter / np.maximum(area_current + area_rest - inter, 1e-9)
        order = rest[iou <= iou_threshold]
    return np.asarray(keep, dtype=int)


def _resolve_raw_matrix(raw: np.ndarray) -> np.ndarray:
    """把输出压成 (rows, cols) 的 2 维矩阵。"""
    array = np.asarray(raw, dtype=np.float32)
    while array.ndim > 2:
        array = array[0]
    if array.ndim != 2:
        raise InferenceError(f"无法解析模型输出 shape={np.asarray(raw).shape}，期望 2 或 3 维")
    return array


def _decode_end2end(
    matrix: np.ndarray,
    *,
    input_width: int,
    input_height: int,
    source_width: int,
    source_height: int,
    ratio: float,
    pad_x: int,
    pad_y: int,
    conf_threshold: float,
    num_classes: int,
) -> list[Detection]:
    """``[N,6] = x1,y1,x2,y2,score,class`` 的已 NMS 输出。"""
    boxes = matrix[:, :4].astype(np.float32)
    scores = matrix[:, 4].astype(np.float32)
    class_ids = matrix[:, 5].astype(np.int32)
    if scores.size and (scores < 0).any():  # 极端格式兜底
        scores = _sigmoid(scores)
    # 少数导出会输出 0~1 归一化坐标。
    if boxes.size and float(np.max(boxes)) <= 2.0 and input_width > 2:
        boxes = boxes * np.array([input_width, input_height, input_width, input_height], dtype=np.float32)
    keep = scores >= conf_threshold
    boxes, scores, class_ids = boxes[keep], scores[keep], class_ids[keep]
    detections: list[Detection] = []
    for box, score, class_id in zip(boxes, scores, class_ids):
        if not (0 <= int(class_id) < num_classes):
            continue
        x1, y1, x2, y2 = _undo_letterbox_xyxy(
            float(box[0]),
            float(box[1]),
            float(box[2]),
            float(box[3]),
            ratio=ratio,
            pad_x=pad_x,
            pad_y=pad_y,
            source_width=source_width,
            source_height=source_height,
        )
        if x2 - x1 < 1.0 or y2 - y1 < 1.0:
            continue
        detections.append(Detection(class_id=int(class_id), score=float(score), box=(x1, y1, x2, y2)))
    detections.sort(key=lambda item: item.score, reverse=True)
    return detections


def _undo_letterbox_xyxy(
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    *,
    ratio: float,
    pad_x: int,
    pad_y: int,
    source_width: int,
    source_height: int,
) -> tuple[float, float, float, float]:
    ratio = max(ratio, 1e-9)
    x1 = (x1 - pad_x) / ratio
    y1 = (y1 - pad_y) / ratio
    x2 = (x2 - pad_x) / ratio
    y2 = (y2 - pad_y) / ratio
    x1 = float(np.clip(x1, 0.0, source_width))
    y1 = float(np.clip(y1, 0.0, source_height))
    x2 = float(np.clip(x2, 0.0, source_width))
    y2 = float(np.clip(y2, 0.0, source_height))
    return x1, y1, x2, y2


def decode_predictions(
    raw: np.ndarray,
    *,
    input_width: int,
    input_height: int,
    source_width: int,
    source_height: int,
    ratio: float,
    pad_x: int,
    pad_y: int,
    num_classes: int,
    conf_threshold: float,
    iou_threshold: float,
    max_detections: int = 300,
) -> tuple[list[Detection], str]:
    """把模型原始输出解码成原图像素坐标的 Detection 列表。

    返回 ``(detections, layout)``，layout 仅用于日志/自检（如 ``yolo_4plus[1,14,3549]``）。
    """
    matrix = _resolve_raw_matrix(raw)
    rows, cols = matrix.shape
    layout = ""
    data: np.ndarray | None = None
    has_objectness = False

    # 1) 优先按已知类别数匹配 YOLO 原始输出布局（rows/cols 其中一维是 4+nc 或 5+nc）。
    # 约定：matrix 为 (rows, cols)；若 rows 是特征维而 cols 是候选框数 N，
    # 则转置成 (N, features) 再解码；反之直接用。
    if rows == 4 + num_classes and cols > rows:
        data = matrix.T
        layout = f"yolo_4plus[{rows},{cols}](transposed)"
    elif rows == 5 + num_classes and cols > rows:
        data = matrix.T
        layout = f"yolo_5plus[{rows},{cols}](transposed)"
        has_objectness = True
    elif cols == 4 + num_classes and rows > cols:
        data = matrix
        layout = f"yolo_4plus[{rows},{cols}]"
    elif cols == 5 + num_classes and rows > cols:
        data = matrix
        layout = f"yolo_5plus[{rows},{cols}]"
        has_objectness = True

    # 2) 已做 NMS 的导出：[N,6] = x1,y1,x2,y2,score,cls（含转置形态）。
    if data is None and cols == 6 and rows != 6:
        detections = _decode_end2end(
            matrix,
            input_width=input_width,
            input_height=input_height,
            source_width=source_width,
            source_height=source_height,
            ratio=ratio,
            pad_x=pad_x,
            pad_y=pad_y,
            conf_threshold=conf_threshold,
            num_classes=num_classes,
        )
        return detections[:max_detections], f"end2end[{rows},{cols}]"
    if data is None and rows == 6 and cols != 6:
        detections = _decode_end2end(
            matrix.T,
            input_width=input_width,
            input_height=input_height,
            source_width=source_width,
            source_height=source_height,
            ratio=ratio,
            pad_x=pad_x,
            pad_y=pad_y,
            conf_threshold=conf_threshold,
            num_classes=num_classes,
        )
        return detections[:max_detections], f"end2end[{rows},{cols}](transposed)"

    # 3) 类别数与配置不一致时，按 4+nc 动态推断特征维（便于换模型时给出可读日志）。
    if data is None:
        if rows > 5 and cols > rows:
            data = matrix.T
            layout = f"yolo_dynamic[{rows},{cols}](transposed)"
        elif cols > 5 and rows > cols:
            data = matrix
            layout = f"yolo_dynamic[{rows},{cols}]"
        else:
            raise InferenceError(
                f"不支持的模型输出 shape={matrix.shape}；"
                f"已配置类别数={num_classes}，期望 [1,{4 + num_classes},N] / "
                f"[1,N,{4 + num_classes}] / [N,6]",
            )

    boxes_xywh = data[:, :4].astype(np.float32)
    if has_objectness:
        objectness = _ensure_probabilities(data[:, 4].astype(np.float32))
        class_scores = _ensure_probabilities(data[:, 5:].astype(np.float32))
        class_ids = np.argmax(class_scores, axis=1)
        scores = objectness * class_scores[np.arange(class_scores.shape[0]), class_ids]
    else:
        class_scores = _ensure_probabilities(data[:, 4:].astype(np.float32))
        class_ids = np.argmax(class_scores, axis=1)
        scores = class_scores[np.arange(class_scores.shape[0]), class_ids]
    class_ids = class_ids.astype(np.int32)

    keep = scores >= conf_threshold
    boxes_xywh, scores, class_ids = boxes_xywh[keep], scores[keep], class_ids[keep]
    if scores.size == 0:
        return [], layout

    # class-aware NMS：不同类别框不互相抑制。
    offset = max(source_width, source_height) + 1.0
    boxes_xyxy = np.empty_like(boxes_xywh)
    boxes_xyxy[:, 0] = boxes_xywh[:, 0] - boxes_xywh[:, 2] / 2.0
    boxes_xyxy[:, 1] = boxes_xywh[:, 1] - boxes_xywh[:, 3] / 2.0
    boxes_xyxy[:, 2] = boxes_xywh[:, 0] + boxes_xywh[:, 2] / 2.0
    boxes_xyxy[:, 3] = boxes_xywh[:, 1] + boxes_xywh[:, 3] / 2.0
    boxes_xyxy = boxes_xyxy - np.array([pad_x, pad_y, pad_x, pad_y], dtype=np.float32)
    boxes_xyxy /= max(ratio, 1e-9)
    boxes_xyxy[:, [0, 2]] = boxes_xyxy[:, [0, 2]].clip(0.0, source_width)
    boxes_xyxy[:, [1, 3]] = boxes_xyxy[:, [1, 3]].clip(0.0, source_height)
    widths = boxes_xyxy[:, 2] - boxes_xyxy[:, 0]
    heights = boxes_xyxy[:, 3] - boxes_xyxy[:, 1]
    valid = (widths >= 1.0) & (heights >= 1.0)
    boxes_xyxy, scores, class_ids = boxes_xyxy[valid], scores[valid], class_ids[valid]
    if scores.size == 0:
        return [], layout

    offsets = class_ids.astype(np.float32)[:, None] * offset
    keep_indices = nms(boxes_xyxy + offsets, scores, iou_threshold)

    detections = [
        Detection(
            class_id=int(class_ids[index]),
            score=float(scores[index]),
            box=tuple(float(value) for value in boxes_xyxy[index]),
        )
        for index in keep_indices
    ]
    detections.sort(key=lambda item: item.score, reverse=True)
    return detections[:max_detections], layout


# ---------------------------------------------------------------- 分割解码


def _trace_outer_contour(binary: np.ndarray) -> list[tuple[int, int]]:
    """Moore 邻域边界跟踪，返回 (x,y) 轮廓点；只取外轮廓。

    掩码已经是检测框裁剪后的局部图，因此每个实例最多一个主要游走轮廓。
    """
    padded = np.pad(binary.astype(bool), 1)
    ys, xs = np.nonzero(padded)
    if ys.size == 0:
        return []
    order = np.lexsort((xs, ys))
    start = (int(ys[order[0]]), int(xs[order[0]]))
    directions = [(-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1)]
    current = start
    backtrack = (start[0], start[1] - 1)
    contour: list[tuple[int, int]] = [current]
    for _ in range(max(64, int(binary.size))):
        delta = (backtrack[0] - current[0], backtrack[1] - current[1])
        try:
            direction_index = directions.index(delta)
        except ValueError:
            direction_index = 6
        found: tuple[int, int] | None = None
        for step in range(1, 9):
            direction = directions[(direction_index + step) % 8]
            candidate = (current[0] + direction[0], current[1] + direction[1])
            if padded[candidate]:
                found = candidate
                break
        if found is None:
            break
        if found == start and len(contour) > 2:
            break
        contour.append(found)
        backtrack, current = current, found
    # 去掉 1px padding，并去掉可能重复的连续点。
    cleaned: list[tuple[int, int]] = []
    for y, x in contour:
        point = (x - 1, y - 1)
        if not cleaned or point != cleaned[-1]:
            cleaned.append(point)
    return cleaned


def _mask_polygon(
    mask_logits: np.ndarray,
    *,
    box_input: tuple[float, float, float, float],
    proto_width: int,
    proto_height: int,
    input_width: int,
    input_height: int,
    ratio: float,
    pad_x: int,
    pad_y: int,
    source_width: int,
    source_height: int,
    threshold: float = 0.5,
) -> tuple[tuple[float, float], ...] | None:
    """把 mask prototype 系数解成原图像素多边形；失败返回 None。"""
    mask = _sigmoid(mask_logits).reshape(proto_height, proto_width)
    scale_x = proto_width / max(input_width, 1)
    scale_y = proto_height / max(input_height, 1)
    x1, y1, x2, y2 = box_input
    left = max(0, min(proto_width - 1, int(np.floor(x1 * scale_x))))
    top = max(0, min(proto_height - 1, int(np.floor(y1 * scale_y))))
    right = max(left + 1, min(proto_width, int(np.ceil(x2 * scale_x))))
    bottom = max(top + 1, min(proto_height, int(np.ceil(y2 * scale_y))))
    local = np.zeros_like(mask, dtype=bool)
    local[top:bottom, left:right] = mask[top:bottom, left:right] >= threshold
    if not local.any():
        return None
    contour = _trace_outer_contour(local)
    if len(contour) < 3:
        return None
    points: list[tuple[float, float]] = []
    for x, y in contour:
        input_x = (x + 0.5) / max(scale_x, 1e-9)
        input_y = (y + 0.5) / max(scale_y, 1e-9)
        source_x = (input_x - pad_x) / max(ratio, 1e-9)
        source_y = (input_y - pad_y) / max(ratio, 1e-9)
        points.append(
            (
                float(np.clip(source_x, 0.0, source_width)),
                float(np.clip(source_y, 0.0, source_height)),
            )
        )
    # 控制 JSON 体积：轮廓太长时均匀抽样；保留首尾闭合语义。
    limit = 160
    if len(points) > limit:
        indexes = np.linspace(0, len(points) - 1, limit).round().astype(int)
        points = [points[int(index)] for index in indexes]
    return tuple(points)


def decode_segmentation_predictions(
    raw: np.ndarray,
    proto: np.ndarray,
    *,
    input_width: int,
    input_height: int,
    source_width: int,
    source_height: int,
    ratio: float,
    pad_x: int,
    pad_y: int,
    num_classes: int,
    conf_threshold: float,
    iou_threshold: float,
    max_detections: int = 300,
) -> tuple[list[Detection], str]:
    """解码 Ultralytics YOLO-seg 输出：检测框 + mask prototype 系数。

    典型输出：
    - ``raw`` = ``[1, 4+nc+32, N]``；
    - ``proto`` = ``[1, 32, H/4, W/4]``。
    """
    matrix = _resolve_raw_matrix(raw)
    proto_array = np.asarray(proto, dtype=np.float32)
    while proto_array.ndim > 3:
        proto_array = proto_array[0]
    if proto_array.ndim != 3:
        raise InferenceError(f"分割 prototype 输出应为 3 维，实际 shape={np.asarray(proto).shape}")
    mask_dim, proto_height, proto_width = proto_array.shape
    rows, cols = matrix.shape
    features = 4 + int(num_classes) + int(mask_dim)
    if rows == features and cols > rows:
        data = matrix.T
        layout = f"yolo_seg[{rows},{cols}](transposed)+proto[{mask_dim},{proto_height},{proto_width}]"
    elif cols == features and rows > cols:
        data = matrix
        layout = f"yolo_seg[{rows},{cols}]+proto[{mask_dim},{proto_height},{proto_width}]"
    else:
        raise InferenceError(
            f"不支持的 seg 输出 shape={matrix.shape}，期望特征维 {features}"
            f"=4+{num_classes}+{mask_dim}；proto shape={proto_array.shape}",
        )

    boxes_xywh = data[:, :4].astype(np.float32)
    class_scores = _ensure_probabilities(data[:, 4 : 4 + num_classes].astype(np.float32))
    mask_coeffs = data[:, 4 + num_classes :].astype(np.float32)
    class_ids = np.argmax(class_scores, axis=1).astype(np.int32)
    scores = class_scores[np.arange(class_scores.shape[0]), class_ids]
    keep = scores >= conf_threshold
    boxes_xywh, scores, class_ids, mask_coeffs = (
        boxes_xywh[keep],
        scores[keep],
        class_ids[keep],
        mask_coeffs[keep],
    )
    if scores.size == 0:
        return [], layout

    boxes_xyxy_input = np.empty_like(boxes_xywh)
    boxes_xyxy_input[:, 0] = boxes_xywh[:, 0] - boxes_xywh[:, 2] / 2.0
    boxes_xyxy_input[:, 1] = boxes_xywh[:, 1] - boxes_xywh[:, 3] / 2.0
    boxes_xyxy_input[:, 2] = boxes_xywh[:, 0] + boxes_xywh[:, 2] / 2.0
    boxes_xyxy_input[:, 3] = boxes_xywh[:, 1] + boxes_xywh[:, 3] / 2.0
    boxes_xyxy_source = boxes_xyxy_input.copy()
    boxes_xyxy_source = boxes_xyxy_source - np.array([pad_x, pad_y, pad_x, pad_y], dtype=np.float32)
    boxes_xyxy_source /= max(ratio, 1e-9)
    boxes_xyxy_source[:, [0, 2]] = boxes_xyxy_source[:, [0, 2]].clip(0.0, source_width)
    boxes_xyxy_source[:, [1, 3]] = boxes_xyxy_source[:, [1, 3]].clip(0.0, source_height)
    widths = boxes_xyxy_source[:, 2] - boxes_xyxy_source[:, 0]
    heights = boxes_xyxy_source[:, 3] - boxes_xyxy_source[:, 1]
    valid = (widths >= 1.0) & (heights >= 1.0)
    boxes_xyxy_input = boxes_xyxy_input[valid]
    boxes_xyxy_source = boxes_xyxy_source[valid]
    scores, class_ids, mask_coeffs = scores[valid], class_ids[valid], mask_coeffs[valid]
    if scores.size == 0:
        return [], layout

    offset = max(source_width, source_height) + 1.0
    offsets = class_ids.astype(np.float32)[:, None] * offset
    keep_indices = nms(boxes_xyxy_source + offsets, scores, iou_threshold)
    proto_flat = proto_array.reshape(mask_dim, -1).T
    detections: list[Detection] = []
    for index in keep_indices:
        box_input = tuple(float(value) for value in boxes_xyxy_input[index])
        mask = _mask_polygon(
            mask_coeffs[index] @ proto_flat.T,
            box_input=box_input,
            proto_width=proto_width,
            proto_height=proto_height,
            input_width=input_width,
            input_height=input_height,
            ratio=ratio,
            pad_x=pad_x,
            pad_y=pad_y,
            source_width=source_width,
            source_height=source_height,
        )
        detections.append(
            Detection(
                class_id=int(class_ids[index]),
                score=float(scores[index]),
                box=tuple(float(value) for value in boxes_xyxy_source[index]),
                mask=mask,
            )
        )
    detections.sort(key=lambda item: item.score, reverse=True)
    return detections[:max_detections], layout


# ---------------------------------------------------------------- 检测器


def _as_int_dimension(value: Any) -> int | None:
    return int(value) if isinstance(value, (int, np.integer)) and int(value) > 0 else None


class YoloOnnxDetector:
    """YOLO ONNX 检测器（懒加载，可被多个任务复用）。"""

    def __init__(
        self,
        model_path: str | Path,
        *,
        num_classes: int,
        conf_threshold: float = 0.25,
        iou_threshold: float = 0.45,
        image_size: int | None = None,
        intra_op_threads: int = 0,
    ) -> None:
        self.model_path = Path(model_path)
        self.num_classes = int(num_classes)
        self.conf_threshold = float(conf_threshold)
        self.iou_threshold = float(iou_threshold)
        self.image_size = image_size
        self.intra_op_threads = int(intra_op_threads)
        self._session: Any = None
        self._input_name = ""
        self._input_width = 0
        self._input_height = 0
        self._input_layout = "NCHW"
        self._output_names: list[str] = []
        self._raw_output_shape: tuple[Any, ...] = ()
        self._last_layout = ""
        self._segmentation = False
        self._seg_raw_output_name = ""
        self._seg_proto_output_name = ""
        self._seg_proto_shape: tuple[Any, ...] = ()
        self._seg_mask_dim = 0

    # ---------- 加载与自检 ----------

    def load(self) -> "YoloOnnxDetector":
        if self._session is not None:
            return self
        if not self.model_path.is_file():
            raise ModelLoadError(f"模型文件不存在：{self.model_path}")
        if self.model_path.suffix.lower() == ".pt":
            raise ModelLoadError(
                "运行时只加载 ONNX；请用 training/control/run.py 的 export 动作导出 ONNX 后配置 MODEL_PATH",
            )
        try:
            import onnxruntime as ort
        except ImportError as exc:  # pragma: no cover - 依赖缺失时给出可读错误
            raise ModelLoadError("缺少 onnxruntime：请 pip install -r requirements.txt") from exc

        options = ort.SessionOptions()
        options.log_severity_level = 3
        if self.intra_op_threads > 0:
            options.intra_op_num_threads = self.intra_op_threads
        try:
            session = ort.InferenceSession(
                str(self.model_path),
                sess_options=options,
                providers=["CPUExecutionProvider"],
            )
        except Exception as exc:
            raise ModelLoadError(f"onnxruntime 加载模型失败：{exc}") from exc

        inputs = session.get_inputs()
        if not inputs:
            raise ModelLoadError("ONNX 模型没有输入节点")
        input_meta = inputs[0]
        shape = list(input_meta.shape)
        if len(shape) != 4:
            raise ModelLoadError(f"只支持 4 维图像输入，实际输入 shape={shape}")
        if _as_int_dimension(shape[1]) == 3:  # NCHW
            self._input_layout = "NCHW"
            height, width = _as_int_dimension(shape[2]), _as_int_dimension(shape[3])
        elif _as_int_dimension(shape[3]) == 3:  # NHWC
            self._input_layout = "NHWC"
            height, width = _as_int_dimension(shape[1]), _as_int_dimension(shape[2])
        else:
            raise ModelLoadError(f"无法识别输入布局（期望 NCHW/NHWC）：shape={shape}")
        fallback = self.image_size or 640
        self._input_width = width or fallback
        self._input_height = height or fallback
        self._input_name = input_meta.name
        outputs = session.get_outputs()
        self._output_names = [output.name for output in outputs]
        if not self._output_names:
            raise ModelLoadError("ONNX 模型没有输出节点")

        # Ultralytics YOLO-seg：一个 3D 预测输出 + 一个 4D mask prototype 输出。
        three_d = [output for output in outputs if len(output.shape or ()) == 3]
        four_d = [output for output in outputs if len(output.shape or ()) == 4]
        if len(outputs) >= 2 and three_d and four_d:
            raw_output = three_d[0]
            proto_output = four_d[0]
            proto_shape = tuple(proto_output.shape or ())
            mask_dim = _as_int_dimension(proto_shape[1]) if len(proto_shape) == 4 else None
            if mask_dim:
                self._segmentation = True
                self._seg_raw_output_name = raw_output.name
                self._seg_proto_output_name = proto_output.name
                self._seg_proto_shape = proto_shape
                self._seg_mask_dim = mask_dim
                self._raw_output_shape = tuple(raw_output.shape or ())
            else:
                self._raw_output_shape = tuple(outputs[0].shape or ())
        else:
            self._raw_output_shape = tuple(outputs[0].shape or ())
        self._session = session
        LOGGER.info(
            "模型已加载：%s；输入 %s [%d,%d]；task=%s；输出 %s %s；类别数 %d；CPU provider",
            self.model_path,
            self._input_layout,
            self._input_width,
            self._input_height,
            "segment" if self._segmentation else "detect",
            self._output_names[0],
            self._raw_output_shape,
            self.num_classes,
        )
        if self._segmentation:
            LOGGER.info(
                "分割输出：raw=%s %s；proto=%s %s；maskDim=%d",
                self._seg_raw_output_name,
                self._raw_output_shape,
                self._seg_proto_output_name,
                self._seg_proto_shape,
                self._seg_mask_dim,
            )
        return self

    @property
    def info(self) -> dict[str, Any]:
        self.load()
        return {
            "path": str(self.model_path),
            "inputName": self._input_name,
            "inputWidth": self._input_width,
            "inputHeight": self._input_height,
            "inputLayout": self._input_layout,
            "rawOutputShape": list(self._raw_output_shape),
            "lastDecodeLayout": self._last_layout,
            "classes": self.num_classes,
            "task": "segment" if self._segmentation else "detect",
            **(
                {
                    "maskDim": self._seg_mask_dim,
                    "protoOutputShape": list(self._seg_proto_shape),
                }
                if self._segmentation
                else {}
            ),
        }

    # ---------- 推理 ----------

    def detect(self, rgb: np.ndarray) -> list[Detection]:
        """对一帧 RGB 做检测，返回原图像素坐标的框。"""
        self.load()
        if rgb.ndim != 3 or rgb.shape[2] != 3:
            raise InferenceError(f"输入帧应为 HxWx3 RGB，实际 shape={rgb.shape}")
        source_height, source_width = int(rgb.shape[0]), int(rgb.shape[1])
        canvas, ratio, pad_x, pad_y = letterbox(rgb, self._input_width, self._input_height)
        tensor = canvas.astype(np.float32) / 255.0
        if self._input_layout == "NCHW":
            tensor = np.transpose(tensor, (2, 0, 1))
        tensor = np.ascontiguousarray(tensor)[None]
        try:
            outputs = self._session.run(self._output_names, {self._input_name: tensor})
        except Exception as exc:
            raise InferenceError(f"onnxruntime 推理失败：{exc}") from exc
        if not outputs:
            raise InferenceError("模型没有返回输出")
        output_map = dict(zip(self._output_names, outputs))
        if self._segmentation:
            detections, layout = decode_segmentation_predictions(
                output_map[self._seg_raw_output_name],
                output_map[self._seg_proto_output_name],
                input_width=self._input_width,
                input_height=self._input_height,
                source_width=source_width,
                source_height=source_height,
                ratio=ratio,
                pad_x=pad_x,
                pad_y=pad_y,
                num_classes=self.num_classes,
                conf_threshold=self.conf_threshold,
                iou_threshold=self.iou_threshold,
            )
        else:
            detections, layout = decode_predictions(
                outputs[0],
                input_width=self._input_width,
                input_height=self._input_height,
                source_width=source_width,
                source_height=source_height,
                ratio=ratio,
                pad_x=pad_x,
                pad_y=pad_y,
                num_classes=self.num_classes,
                conf_threshold=self.conf_threshold,
                iou_threshold=self.iou_threshold,
            )
        self._last_layout = layout
        return detections
