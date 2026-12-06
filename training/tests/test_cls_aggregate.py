"""多种子汇总：合并 N 次训练的 cls-metrics.json。"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from modules.classification.src.aggregate import aggregate, build, flatten, load_run, to_markdown


def metrics(map50_95: float, dead_map: float, dead_fp: int, zero_fp: int, live: float = 0.75):
    return {
        "ultralytics": {
            "map50": map50_95 + 0.2,
            "map50_95": map50_95,
            "perClassMap50_95": {"live_fish": live, "dead_fish": dead_map},
        },
        "confusion": {
            "atOperatingPoint": {
                "perClass": {
                    "dead_fish": {"precision": 0.7, "recall": 0.9, "fp": dead_fp},
                }
            }
        },
        "strata": {
            "dimensions": [
                {
                    "dimension": "mortality",
                    "strata": [{"name": "zero", "perClass": {"dead_fish": {"fp": zero_fp}}}],
                }
            ]
        },
    }


def make_run(tmp_path: Path, name: str, val: dict, test: dict) -> Path:
    prefix = tmp_path / name
    for split, payload in (("val", val), ("test", test)):
        target = Path(f"{prefix}-{split}") / "cls-eval"
        target.mkdir(parents=True)
        (target / "cls-metrics.json").write_text(
            json.dumps(payload, ensure_ascii=False), encoding="utf-8"
        )
    return prefix


def test_flatten_extracts_fixed_columns(tmp_path):
    run = make_run(tmp_path, "seed0", metrics(0.70, 0.64, 275, 56), metrics(0.65, 0.63, 455, 15))
    flat = flatten(load_run(run))
    assert flat["map50_95"] == pytest.approx(0.70)
    assert flat["dead_map50_95"] == pytest.approx(0.64)
    assert flat["dead_false_positives"] == pytest.approx(275)
    assert flat["test_dead_map50_95"] == pytest.approx(0.63)


def test_aggregate_computes_mean_and_std(tmp_path):
    runs = [
        make_run(tmp_path, f"seed{i}", metrics(0.70 + i * 0.01, 0.64, 275 + i, 56 - i),
                 metrics(0.65, 0.63, 455, 15))
        for i in range(3)
    ]
    rows = [load_run(run) for run in runs]
    agg = aggregate(rows)
    assert agg["map50_95"]["n"] == 3
    assert agg["map50_95"]["mean"] == pytest.approx(0.71)
    assert agg["map50_95"]["min"] == pytest.approx(0.70)
    assert agg["map50_95"]["max"] == pytest.approx(0.72)
    assert agg["map50_95"]["std"] > 0
    assert agg["val_zero_mortality_fp"]["mean"] == pytest.approx(55)


def test_single_run_std_is_zero(tmp_path):
    run = make_run(tmp_path, "seed0", metrics(0.70, 0.64, 275, 56), metrics(0.65, 0.63, 455, 15))
    agg = aggregate([load_run(run)])
    assert agg["map50_95"]["n"] == 1
    assert agg["map50_95"]["std"] == 0.0


def test_missing_metrics_file_is_explicit(tmp_path):
    with pytest.raises(FileNotFoundError) as info:
        load_run(tmp_path / "nope")
    assert "nope-val" in str(info.value)


def test_build_produces_markdown_and_rows(tmp_path):
    runs = [
        make_run(tmp_path, f"seed{i}", metrics(0.70, 0.64, 275, 56), metrics(0.65, 0.63, 455, 15))
        for i in range(2)
    ]
    report = build(runs)
    assert len(report["runs"]) == 2
    assert "map50_95" in report["aggregate"]
    text = report["markdown"]
    assert "| run |" in text
    assert "mean" in text
    assert "0.7000" in text
    assert to_markdown([load_run(run) for run in runs], report["aggregate"]) == text


def test_zero_mortality_missing_returns_none(tmp_path):
    payload = metrics(0.7, 0.64, 275, 56)
    payload["strata"] = {"dimensions": []}
    run = make_run(tmp_path, "seed0", payload, metrics(0.65, 0.63, 455, 15))
    assert flatten(load_run(run))["map50_95"] == pytest.approx(0.7)


def test_aggregate_rejects_empty_input():
    with pytest.raises(ValueError):
        aggregate([])
