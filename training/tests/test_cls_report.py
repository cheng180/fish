"""评估报告组装、Markdown 渲染和 PNG 输出。"""

from __future__ import annotations

import json

import pytest

from modules.classification.src.report import (
    SCHEMA_VERSION,
    build_report,
    plot_curves,
    plot_strata,
    to_markdown,
    write_outputs,
)

CLASSES = ("live_fish", "dead_fish")


def quality():
    return {
        "width": 416,
        "height": 416,
        "brightness": 0.5,
        "contrast": 60.0,
        "sharpness": 400.0,
        "saturation": 0.3,
    }


def make_records(count=12):
    records = []
    for index in range(count):
        gt = [{"cls": 0, "box": [0, 0, 40, 40]}]
        pred = [{"cls": 0, "conf": 0.9, "box": [0, 0, 40, 40]}]
        if index % 5 == 0:
            gt = [{"cls": 1, "box": [0, 0, 40, 40]}]
        if index % 3 == 0 and index % 5 != 0:
            pred = [{"cls": 1, "conf": 0.8, "box": [0, 0, 40, 40]}]
        if index % 4 == 1:
            pred = []
        records.append(
            {"image": f"img{index}.jpg", "quality": quality(), "gt": gt, "pred": pred}
        )
    return records


def base_result(tmp_path):
    return {
        "schemaVersion": "eval-2.0",
        "task": "detect",
        "split": "val",
        "classes": list(CLASSES),
        "box": {
            "map50": 0.91,
            "map50_95": 0.63,
            "map75": 0.7,
            "precision": 0.87,
            "recall": 0.85,
            "perClass": {"live_fish": 0.62, "dead_fish": 0.64},
        },
        "weights": {"path": "runs/cls/best.pt", "sha256": "abc123"},
        "valOutputDir": str(tmp_path / "val-run"),
    }


def test_build_report_shape(tmp_path):
    report = build_report(base_result(tmp_path), make_records(), CLASSES)
    assert report["schemaVersion"] == SCHEMA_VERSION
    assert report["classes"] == list(CLASSES)
    assert report["counts"]["images"] == 12
    assert report["dataset"]["images"] == 12
    assert report["operatingPoint"]["threshold"] in report["sweep"]["thresholds"]
    assert report["confusion"]["atOperatingPoint"]["perClass"]["live_fish"]["tp"] >= 0
    assert report["ultralytics"]["map50"] == 0.91
    assert report["cuts"]["brightnessLow"] > 0
    assert report["sweep"]["f1Optimal"]["threshold"] in report["sweep"]["thresholds"]
    assert set(report["sweep"]["perClassOperatingPoint"]) == {"dead_fish", "live_fish"}
    assert "limitations" in report


def test_build_report_rejects_empty_records(tmp_path):
    with pytest.raises(ValueError):
        build_report(base_result(tmp_path), [], CLASSES)


def test_markdown_has_required_sections(tmp_path):
    report = build_report(base_result(tmp_path), make_records(), CLASSES)
    text = to_markdown(report)
    for section in (
        "## 1. 数据与样本量",
        "## 2. Ultralytics 汇总指标",
        "## 3. 工作点与类别级指标",
        "### 死鱼专项",
        "## 4. 阈值扫描",
        "## 5. 场景分层",
        "## 6. 口径与限制",
    ):
        assert section in text
    assert "死鱼漏检" in text
    assert "死鱼误报" in text
    assert "对照（不看 recall 约束的 F1 最大点）" in text
    assert "n/a" not in text.split("对照（不看 recall 约束的 F1 最大点）")[1].splitlines()[0]


def test_write_outputs_creates_all_files(tmp_path):
    report = build_report(base_result(tmp_path), make_records(), CLASSES)
    paths = write_outputs(report, tmp_path / "out")
    for key in ("json", "markdown", "curves", "strata"):
        assert paths[key], f"缺少 {key}"
    payload = json.loads(open(paths["json"], encoding="utf-8").read())
    assert payload["schemaVersion"] == SCHEMA_VERSION
    for key in ("curves", "strata"):
        from pathlib import Path

        assert Path(paths[key]).stat().st_size > 2000


def test_plot_curves_requires_sweep(tmp_path):
    with pytest.raises(ValueError):
        plot_curves({"classes": list(CLASSES), "sweep": {"points": []}}, tmp_path / "x.png")


def test_plot_strata_requires_mortality(tmp_path):
    with pytest.raises(ValueError):
        plot_strata({"strata": {"dimensions": []}}, tmp_path / "x.png")


def test_report_survives_missing_quality(tmp_path):
    records = make_records()
    for record in records:
        record.pop("quality", None)
    report = build_report(base_result(tmp_path), records, CLASSES)
    assert report["cuts"] == {}
    for dimension in report["strata"]["dimensions"]:
        assert dimension["unlabeledImages"] == len(records)
        assert dimension["strata"] == []
