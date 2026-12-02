"""``api.evaluate`` 的接入：框架评估 + 逐图采集 + 报告落盘。

用假的框架评估和假的预测采集，证明「接线」本身正确；真实推理在 GPU 上由
``training/control/run.py --module cls --action evaluate`` 覆盖。
"""

from __future__ import annotations

from pathlib import Path

import pytest

import fish_train.engine as engine
import modules.classification.api as api
import modules.classification.src.collect as collect
from fish_train.config import load_config

CONFIG = (
    Path(__file__).resolve().parents[1]
    / "modules/classification/configs/exp-001-ras-mortdb.yaml"
)


def records():
    return [
        {
            "image": f"img{index}.jpg",
            "width": 416,
            "height": 416,
            "quality": {
                "width": 416,
                "height": 416,
                "brightness": 0.5,
                "contrast": 60.0,
                "sharpness": 400.0,
                "saturation": 0.3,
            },
            "gt": [{"cls": 1 if index % 4 == 0 else 0, "box": [0, 0, 40, 40]}],
            "pred": [{"cls": 1 if index % 4 == 0 else 0, "conf": 0.9, "box": [0, 0, 40, 40]}],
        }
        for index in range(8)
    ]


def test_evaluate_attaches_full_report(tmp_path, monkeypatch):
    def fake_evaluate(config, weights, split=None):
        return {
            "schemaVersion": "eval-2.0",
            "task": "detect",
            "split": split or "val",
            "classes": ["live_fish", "dead_fish"],
            "box": {
                "map50": 0.9,
                "map50_95": 0.6,
                "map75": 0.7,
                "precision": 0.8,
                "recall": 0.8,
                "perClass": {"live_fish": 0.6, "dead_fish": 0.6},
            },
            "weights": {"path": "unit/best.pt", "sha256": "deadbeef"},
            "valOutputDir": str(tmp_path / "val-run"),
        }

    monkeypatch.setattr(engine, "evaluate", fake_evaluate)
    monkeypatch.setattr(collect, "collect_predictions", lambda *a, **k: records())

    config = load_config(
        CONFIG,
        overrides={
            "run.output_dir": str(tmp_path / "runs"),
            "run.name": "unit",
            "eval.split": "val",
        },
    )
    result = api.evaluate(config, "unit/best.pt", "val")

    assert result["box"]["map50"] == 0.9
    cls_block = result["cls"]
    assert cls_block["schemaVersion"] == "cls-eval-1.0"
    assert cls_block["operatingPoint"]["threshold"] > 0
    assert cls_block["counts"]["images"] == 8
    assert cls_block["deadFish"]["livePredictedAsDead"] >= 0

    out = tmp_path / "runs" / "unit-val" / "cls-eval"
    for name in ("cls-metrics.json", "cls-report.md", "cls-curves.png", "cls-strata.png", "cls-records.jsonl"):
        assert (out / name).is_file(), f"缺少 {name}"
    assert Path(cls_block["paths"]["records"]).is_file()


def test_load_records_roundtrip(tmp_path):
    path = collect.save_records(records(), tmp_path / "records.jsonl")
    loaded = collect.load_records(path)
    assert len(loaded) == 8
    assert loaded[0]["pred"][0]["conf"] == pytest.approx(0.9)


def test_load_records_rejects_missing_file(tmp_path):
    with pytest.raises(FileNotFoundError):
        collect.load_records(tmp_path / "nope.jsonl")
