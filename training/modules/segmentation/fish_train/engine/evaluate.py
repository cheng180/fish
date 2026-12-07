"""评估入口：把 Ultralytics 的指标对象归一化成仓库统一的 eval JSON。

归一化的目的不是重算指标，而是让检测实验和分割实验的输出长得一样，
报告和前端只认一种结构。所有数字都来自 ``model.val()``，这里不做二次统计。
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Sequence

from ..config import Config
from .run import sha256_file

EVAL_SCHEMA_VERSION = "eval-2.0"


def _number(value: Any) -> float | None:
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _names(metrics: Any, fallback: Sequence[str]) -> dict[int, str]:
    names = getattr(metrics, "names", None)
    if isinstance(names, dict):
        return {int(key): str(value) for key, value in names.items()}
    if isinstance(names, (list, tuple)):
        return {index: str(value) for index, value in enumerate(names)}
    return {index: name for index, name in enumerate(fallback)}


def _metric_block(metric: Any, names: dict[int, str]) -> dict[str, Any] | None:
    if metric is None:
        return None
    per_class: dict[str, Any] = {}
    maps = getattr(metric, "maps", None)
    class_index = getattr(metric, "ap_class_index", None)
    if maps is not None and class_index is not None:
        values = list(maps)
        for class_id in list(class_index):
            try:
                per_class[names.get(int(class_id), str(class_id))] = _number(
                    values[int(class_id)]
                )
            except (IndexError, TypeError):
                continue
    elif maps is not None:
        for position, value in enumerate(list(maps)):
            per_class[names.get(position, str(position))] = _number(value)
    return {
        "map50_95": _number(getattr(metric, "map", None)),
        "map50": _number(getattr(metric, "map50", None)),
        "map75": _number(getattr(metric, "map75", None)),
        "precision": _number(getattr(metric, "mp", None)),
        "recall": _number(getattr(metric, "mr", None)),
        "perClass": per_class,
    }


def normalize_metrics(
    metrics: Any,
    *,
    task: str,
    split: str,
    weights_path: str | Path | None = None,
    classes: Sequence[str] = (
        "caoyu",
        "heiyu",
        "jiyu",
        "lianyu",
        "luofeiyu",
        "luyu",
        "nianyu",
        "qingdaofu",
        "xiahuyu",
        "xunyu",
        "yongyu",
        "ziyu",
    ),
) -> dict[str, Any]:
    names = _names(metrics, classes)
    boxes = _metric_block(getattr(metrics, "box", None), names)
    masks = _metric_block(getattr(metrics, "seg", None), names)
    if task == "detect":
        masks = None
    speed = getattr(metrics, "speed", None) or {}
    result: dict[str, Any] = {
        "schemaVersion": EVAL_SCHEMA_VERSION,
        "task": task,
        "split": split,
        "classes": [names[index] for index in sorted(names)],
        "box": boxes,
        "mask": masks,
        "speedMs": {str(key): _number(value) for key, value in dict(speed).items()},
    }
    if weights_path is not None:
        path = Path(weights_path)
        result["weights"] = {
            "path": str(path),
            "sha256": sha256_file(path) if path.is_file() else None,
        }
    return result


def evaluate(
    config: Config,
    weights: str | Path,
    split: str | None = None,
    output: str | Path | None = None,
) -> dict[str, Any]:
    from ultralytics import YOLO

    split = split or config.eval.split
    model = YOLO(str(weights))
    metrics = model.val(
        data=str(config.data.yaml_path),
        split=split,
        imgsz=config.model.imgsz,
        conf=config.eval.conf,
        iou=config.eval.iou,
        augment=config.eval.tta,
        device=config.train.device,
        project=config.run.output_dir,
        name=f"{config.run.name}-{split}",
        exist_ok=True,
        plots=True,
    )
    result = normalize_metrics(
        metrics,
        task=config.task,
        split=split,
        weights_path=weights,
        classes=config.data.classes,
    )
    result["valOutputDir"] = str(getattr(metrics, "save_dir", ""))
    if output is not None:
        target = Path(output)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(
            json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    return result


def format_summary(result: dict[str, Any]) -> str:
    def show(value: float | None) -> str:
        return "n/a" if value is None else f"{value:.4f}"

    parts = [f"task={result['task']}", f"split={result['split']}"]
    box = result.get("box") or {}
    parts.append(f"box/mAP50={show(box.get('map50'))}")
    parts.append(f"box/mAP50-95={show(box.get('map50_95'))}")
    mask = result.get("mask")
    if mask:
        parts.append(f"mask/mAP50={show(mask.get('map50'))}")
        parts.append(f"mask/mAP50-95={show(mask.get('map50_95'))}")
    else:
        parts.append("mask=n/a")
    return " ".join(parts)
