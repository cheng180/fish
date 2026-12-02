"""逐图预测采集：用假的 ultralytics 模块验证接线与顺序。

真实推理要 GPU，这里只钉三件事：返回顺序必须与图像列表一致、空检测要变成空列表、
结果数量对不上要直接报错（不能把错位的数据写进报告）。
"""

from __future__ import annotations

import sys
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
from PIL import Image

from modules.classification.src.collect import collect_predictions

CLASSES = ["live_fish", "dead_fish"]


class _Tensor:
    def __init__(self, array):
        self._array = np.asarray(array, dtype=float)

    def cpu(self):
        return self

    def numpy(self):
        return self._array


class _Boxes:
    def __init__(self, rows):
        self.xyxy = _Tensor([row[2] for row in rows] or np.zeros((0, 4)))
        self.cls = _Tensor([row[0] for row in rows])
        self.conf = _Tensor([row[1] for row in rows])

    def __len__(self):
        return len(self.cls._array)


class FakeYOLO:
    """偶数序号给一个 live 框，奇数序号给空检测。"""

    def __init__(self, weights):
        self.weights = weights
        self.calls = 0

    def predict(self, source, **kwargs):
        self.calls += 1
        results = []
        for index, _ in enumerate(source):
            if index % 2 == 0:
                results.append(
                    SimpleNamespace(boxes=_Boxes([(0, 0.9, [0.0, 0.0, 10.0, 10.0])]))
                )
            else:
                results.append(SimpleNamespace(boxes=_Boxes([])))
        return results


class ShortYOLO(FakeYOLO):
    def predict(self, source, **kwargs):
        return super().predict(source, **kwargs)[:-1]


def make_dataset(root: Path, count: int = 4) -> Path:
    image_dir = root / "images" / "val"
    label_dir = root / "labels" / "val"
    image_dir.mkdir(parents=True)
    label_dir.mkdir(parents=True)
    for index in range(count):
        name = f"img{index}"
        Image.new("RGB", (64, 64), (30, 40, 50)).save(image_dir / f"{name}.jpg")
        (label_dir / f"{name}.txt").write_text("0 0.5 0.5 0.25 0.25\n", encoding="utf-8")
    (root / "data.yaml").write_text(
        "path: .\ntrain: images/val\nval: images/val\nnames:\n  0: live_fish\n  1: dead_fish\n",
        encoding="utf-8",
    )
    return root / "data.yaml"


def config(yaml_path: Path):
    return SimpleNamespace(
        model=SimpleNamespace(imgsz=416),
        eval=SimpleNamespace(iou=0.6, split="val"),
        train=SimpleNamespace(device="cpu"),
        data=SimpleNamespace(yaml_path=yaml_path, classes=CLASSES),
    )


def test_collect_preserves_order_and_empty_detections(tmp_path, monkeypatch):
    yaml_path = make_dataset(tmp_path / "ds", count=4)
    monkeypatch.setitem(sys.modules, "ultralytics", SimpleNamespace(YOLO=FakeYOLO))

    records = collect_predictions(config(yaml_path), "weights.pt", "val")

    assert [record["image"].rsplit("\\", 1)[-1].rsplit("/", 1)[-1] for record in records] == [
        "img0.jpg",
        "img1.jpg",
        "img2.jpg",
        "img3.jpg",
    ]
    assert [len(record["pred"]) for record in records] == [1, 0, 1, 0]
    first = records[0]["pred"][0]
    assert first["cls"] == 0
    assert first["conf"] == pytest.approx(0.9)
    assert first["box"] == [0.0, 0.0, 10.0, 10.0]
    assert records[0]["gt"][0]["cls"] == 0


def test_collect_rejects_short_result_list(tmp_path, monkeypatch):
    yaml_path = make_dataset(tmp_path / "ds", count=4)
    monkeypatch.setitem(sys.modules, "ultralytics", SimpleNamespace(YOLO=ShortYOLO))
    with pytest.raises(RuntimeError):
        collect_predictions(config(yaml_path), "weights.pt", "val")
