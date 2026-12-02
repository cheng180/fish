"""按划分采集预测：用 Ultralytics 跑一遍 predict，拼成「图 + 真值 + 预测」记录。

``fish_train.engine.evaluate`` 只给汇总指标（mAP / P / R），而阈值曲线和场景分层
需要逐图预测，所以在评估之外再跑一遍 ``predict``。代价是验证集上多一次前向
（RAS-MortDB val 400 张，4090 上约数秒），换来「每个数字都能追到具体图像」。

只在这里 import ultralytics，其它模块可以在没有 GPU 的机器上 import 本文件。
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Mapping, Sequence

from .dataset import class_names, load_split_records, read_data_yaml

#: 采集阈值刻意压到很低，让阈值扫描有足够的数据点；网格从 0.05 才开始。
PREDICT_CONF = 0.001
#: 一次前向的图像数，控制显存；不改变结果。
PREDICT_BATCH = 16


def collect_predictions(
    config: Any,
    weights: str | Path,
    split: str | None = None,
    *,
    batch: int = PREDICT_BATCH,
) -> list[dict[str, Any]]:
    """在 ``split`` 上跑 predict，返回带 ``pred`` 的逐图记录。"""
    from ultralytics import YOLO

    split = split or config.eval.split
    yaml_path = Path(config.data.yaml_path)
    data = read_data_yaml(yaml_path)
    names = class_names(data)
    records = load_split_records(yaml_path, split, num_classes=len(names))

    model = YOLO(str(weights))
    images = [record["image"] for record in records]
    results: list[Any] = []
    for start in range(0, len(images), max(1, batch)):
        chunk = images[start : start + max(1, batch)]
        results.extend(
            model.predict(
                source=chunk,
                imgsz=int(config.model.imgsz),
                conf=PREDICT_CONF,
                iou=float(config.eval.iou),
                device=str(config.train.device),
                verbose=False,
                stream=False,
            )
        )

    if len(results) != len(records):
        raise RuntimeError(
            f"预测结果数 {len(results)} 与图像数 {len(records)} 不一致，predict 的返回顺序不可信"
        )
    for record, result in zip(records, results):
        record["pred"] = _detections(result)
    return records


def _detections(result: Any) -> list[dict[str, Any]]:
    boxes = getattr(result, "boxes", None)
    if boxes is None or len(boxes) == 0:
        return []
    xyxy = boxes.xyxy.cpu().numpy()
    cls = boxes.cls.cpu().numpy()
    conf = boxes.conf.cpu().numpy()
    return [
        {
            "cls": int(cls[index]),
            "conf": float(conf[index]),
            "box": [float(value) for value in xyxy[index]],
        }
        for index in range(len(xyxy))
    ]


def save_records(records: Sequence[Mapping[str, Any]], path: str | Path) -> Path:
    """逐图记录落盘（JSONL），供没有 GPU 的机器重算报告。"""
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("w", encoding="utf-8") as handle:
        for record in records:
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")
    return target


def load_records(path: str | Path) -> list[dict[str, Any]]:
    """读回 ``save_records`` 写的 JSONL。"""
    source = Path(path)
    if not source.is_file():
        raise FileNotFoundError(f"逐图记录不存在：{source}")
    records: list[dict[str, Any]] = []
    for line in source.read_text(encoding="utf-8").splitlines():
        text = line.strip()
        if text:
            records.append(json.loads(text))
    return records
