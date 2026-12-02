"""场景分层的代理指标：用能从图像本身算出来的量，替没有标签的场景分层。

设计文档要求按「静止活鱼、遮挡鱼、低照度、反光、浑浊、密集鱼群、空帧」分层，
但 RAS-MortDB 只给了检测框，没有光照 / 浑浊 / 遮挡标签，所以本文件只做
**可计算、可复查**的代理口径，并在报告里明确写「代理，不是人工场景标注」：

====================  ==================================================
维度                  代理量
====================  ==================================================
亮度 ``illumination`` luma 均值（0..1）→ ``low`` / ``normal`` / ``high``
对比度 ``contrast``   luma 标准差（0..255）→ 浑浊代理，``low`` / ``normal``
清晰度 ``clarity``    拉普拉斯方差（0..255 灰度）→ ``blurry`` / ``sharp``
密度 ``density``      该图真值框数 → ``empty`` / ``sparse`` / ``dense``
大小 ``size``         真值框面积占图像面积的中位数 → ``small`` / ``normal``
死亡率 ``mortality``  该图死鱼真值框数 → ``zero`` / ``low``(1–2) / ``high``(≥3)
====================  ==================================================

``mortality`` 不是代理：RAS-MortDB 的 README 自己就用 ``Zero`` / ``Low``(<3) / ``High``(≥3)
给死亡率分档，这里直接沿用它的口径，按每图 ``dead_fish`` 框数划桶。
「遮挡」「静止」「反光」需要时序或人工判断，不在本文件范围；报告里要写明这一限制。
分层切点默认值针对 416×416 的 8-bit 图像，必须用**真实划分**上的分位数标定
（``calibrate_cuts``），标定结果写进评估 JSON 的 ``cuts`` 字段，别让切点变成暗知识。
"""

from __future__ import annotations

from typing import Any, Mapping, Sequence

import numpy as np
from PIL import Image

from .matching import confusion_matrix, counts
from .metrics import calculate_metrics

#: 默认切点。**未标定时只是占位**，报告里的 ``cuts`` 必须来自 ``calibrate_cuts``。
DEFAULT_CUTS: dict[str, float] = {
    "brightnessLow": 0.30,
    "brightnessHigh": 0.65,
    "contrastLow": 40.0,
    "sharpnessLow": 100.0,
    "densityDenseAt": 6,
    "sizeSmallBelow": 0.01,
}

DIMENSIONS: tuple[str, ...] = (
    "illumination",
    "contrast",
    "clarity",
    "density",
    "size",
    "mortality",
)

#: 死鱼框数分档沿用 RAS-MortDB README 的口径：0 / 1–2 / ≥3。
MORTALITY_LOW_MAX = 2


def _luma(image: Image.Image) -> np.ndarray:
    rgb = np.asarray(image.convert("RGB"), dtype=np.float32)
    return rgb[..., 0] * 0.299 + rgb[..., 1] * 0.587 + rgb[..., 2] * 0.114


def laplacian_variance(gray: np.ndarray) -> float:
    """3×3 拉普拉斯响应的方差，越大越清晰（OpenCV 同名指标的 numpy 版）。"""
    data = np.asarray(gray, dtype=np.float32)
    if data.ndim != 2:
        raise ValueError(f"gray 必须是二维数组，收到 {data.shape}")
    if data.shape[0] < 3 or data.shape[1] < 3:
        return 0.0
    kernel = np.array([[0, 1, 0], [1, -4, 1], [0, 1, 0]], dtype=np.float32)
    windows = np.lib.stride_tricks.sliding_window_view(data, (3, 3))
    response = np.einsum("ijkl,kl->ij", windows, kernel)
    return float(response.var())


def image_quality(path: Any, *, max_side: int | None = 640) -> dict[str, Any]:
    """读一张图，返回亮度 / 对比度 / 清晰度 / 饱和度。

    ``max_side`` 只用于加速：清晰度会随分辨率变化，所以同一批数据必须用同一个
    缩放规则，默认把长边缩到 640（RAS-MortDB 原图 416，实际不缩放）。
    """
    with Image.open(path) as handle:
        image = handle.convert("RGB")
        if max_side and max(image.size) > max_side:
            scale = max_side / max(image.size)
            image = image.resize(
                (max(1, round(image.width * scale)), max(1, round(image.height * scale))),
                Image.Resampling.BILINEAR,
            )
        gray = _luma(image)
        rgb = np.asarray(image, dtype=np.float32)
        top = rgb.max(axis=2)
        bottom = rgb.min(axis=2)
        saturation = np.where(top > 0, (top - bottom) / np.maximum(top, 1e-6), 0.0)
        return {
            "width": int(image.width),
            "height": int(image.height),
            "brightness": float(gray.mean() / 255.0),
            "contrast": float(gray.std()),
            "sharpness": laplacian_variance(gray),
            "saturation": float(np.asarray(saturation, dtype=np.float32).mean()),
        }


def calibrate_cuts(stats: Sequence[Mapping[str, Any]]) -> dict[str, float]:
    """用一批图像的分位数标定切点：亮度 P20/P80、对比度 P20、清晰度 P20。"""
    if not stats:
        raise ValueError("没有图像统计，无法标定切点")
    brightness = np.array([float(item["brightness"]) for item in stats])
    contrast = np.array([float(item["contrast"]) for item in stats])
    sharpness = np.array([float(item["sharpness"]) for item in stats])
    return {
        "brightnessLow": round(float(np.percentile(brightness, 20)), 4),
        "brightnessHigh": round(float(np.percentile(brightness, 80)), 4),
        "contrastLow": round(float(np.percentile(contrast, 20)), 2),
        "sharpnessLow": round(float(np.percentile(sharpness, 20)), 2),
        "densityDenseAt": DEFAULT_CUTS["densityDenseAt"],
        "sizeSmallBelow": DEFAULT_CUTS["sizeSmallBelow"],
    }


def strata_tags(
    quality: Mapping[str, Any],
    gt_boxes: Sequence[Mapping[str, Any]],
    *,
    cuts: Mapping[str, float] | None = None,
    dead_index: int = 1,
) -> dict[str, str]:
    """把一张图的统计量映射成各维度的分层标签。"""
    values = dict(DEFAULT_CUTS)
    if cuts:
        values.update({key: float(value) for key, value in cuts.items()})

    brightness = float(quality["brightness"])
    if brightness < values["brightnessLow"]:
        illumination = "low"
    elif brightness > values["brightnessHigh"]:
        illumination = "high"
    else:
        illumination = "normal"

    contrast = "low" if float(quality["contrast"]) < values["contrastLow"] else "normal"
    clarity = "blurry" if float(quality["sharpness"]) < values["sharpnessLow"] else "sharp"

    count = len(gt_boxes)
    if count == 0:
        density = "empty"
    elif count >= int(values["densityDenseAt"]):
        density = "dense"
    else:
        density = "sparse"

    if count == 0:
        size = "empty"
    else:
        width = float(quality.get("width") or 0)
        height = float(quality.get("height") or 0)
        area = width * height
        ratios = []
        for box in gt_boxes:
            x1, y1, x2, y2 = (float(value) for value in box["box"])
            if area > 0:
                ratios.append((x2 - x1) * (y2 - y1) / area)
        median = float(np.median(ratios)) if ratios else 0.0
        size = "small" if median < values["sizeSmallBelow"] else "normal"

    dead_boxes = sum(1 for box in gt_boxes if int(box["cls"]) == dead_index)
    if dead_boxes == 0:
        mortality = "zero"
    elif dead_boxes <= MORTALITY_LOW_MAX:
        mortality = "low"
    else:
        mortality = "high"

    return {
        "illumination": illumination,
        "contrast": contrast,
        "clarity": clarity,
        "density": density,
        "size": size,
        "mortality": mortality,
    }


def summarize(
    records: Sequence[Mapping[str, Any]],
    classes: Sequence[str],
    dimension: str,
    *,
    iou_threshold: float,
    score_threshold: float,
    cuts: Mapping[str, float] | None = None,
    dead_index: int = 1,
) -> dict[str, Any]:
    """按一个维度分组，分别算类别级指标。"""
    if dimension not in DIMENSIONS:
        raise ValueError(f"未知分层维度 {dimension!r}，可用 {list(DIMENSIONS)}")

    grouped: dict[str, list[Mapping[str, Any]]] = {}
    unlabeled = 0
    for record in records:
        quality = record.get("quality")
        if not quality:
            unlabeled += 1
            continue
        tags = record.get("strata") or strata_tags(
            quality,
            record.get("gt") or [],
            cuts=cuts,
            dead_index=dead_index,
        )
        grouped.setdefault(str(tags[dimension]), []).append(record)

    order = {
        "illumination": ("low", "normal", "high"),
        "contrast": ("low", "normal"),
        "clarity": ("blurry", "sharp"),
        "density": ("empty", "sparse", "dense"),
        "size": ("empty", "small", "normal"),
        "mortality": ("zero", "low", "high"),
    }[dimension]

    rows: list[dict[str, Any]] = []
    for name in order:
        subset = grouped.pop(name, [])
        if not subset:
            continue
        matrix = confusion_matrix(
            subset,
            len(classes),
            iou_threshold=iou_threshold,
            score_threshold=score_threshold,
        )
        stats = calculate_metrics(matrix, classes)
        rows.append(
            {
                "name": name,
                "images": len(subset),
                "counts": counts(subset, score_threshold=score_threshold),
                "perClass": stats["perClass"],
                "deadFish": stats.get("deadFish"),
            }
        )
    for name in sorted(grouped):
        subset = grouped[name]
        matrix = confusion_matrix(
            subset,
            len(classes),
            iou_threshold=iou_threshold,
            score_threshold=score_threshold,
        )
        stats = calculate_metrics(matrix, classes)
        rows.append(
            {
                "name": name,
                "images": len(subset),
                "counts": counts(subset, score_threshold=score_threshold),
                "perClass": stats["perClass"],
                "deadFish": stats.get("deadFish"),
            }
        )

    return {
        "dimension": dimension,
        "proxy": dimension != "density",
        "unlabeledImages": unlabeled,
        "strata": rows,
    }


def stratify(
    records: Sequence[Mapping[str, Any]],
    classes: Sequence[str],
    *,
    iou_threshold: float,
    score_threshold: float,
    cuts: Mapping[str, float] | None = None,
    dimensions: Sequence[str] = DIMENSIONS,
    dead_index: int = 1,
) -> dict[str, Any]:
    """对所有维度做分层统计。"""
    return {
        "cuts": dict(cuts or DEFAULT_CUTS),
        "note": "代理指标分层（mortality 沿用数据集自身口径），不是人工场景标注；遮挡/静止/反光未覆盖",
        "dimensions": [
            summarize(
                records,
                classes,
                dimension,
                iou_threshold=iou_threshold,
                score_threshold=score_threshold,
                cuts=cuts,
                dead_index=dead_index,
            )
            for dimension in dimensions
        ],
    }
