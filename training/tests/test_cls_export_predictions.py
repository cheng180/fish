"""固定样例逐帧预测导出（交接给 model-service 的契约）。"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from modules.classification.src.export_predictions import (
    SCHEMA_VERSION,
    build_frames,
    load_thresholds,
    map_health,
    summarize,
    write_outputs,
)

CLASSES = ("live_fish", "dead_fish")


def metrics_payload(dead=0.55, live=0.40):
    return {
        "operatingPoint": {"threshold": 0.50},
        "sweep": {
            "perClassOperatingPoint": {
                "dead_fish": {"threshold": dead},
                "live_fish": {"threshold": live},
            }
        },
    }


def write_metrics(tmp_path, payload) -> Path:
    path = tmp_path / "cls-metrics.json"
    path.write_text(json.dumps(payload), encoding="utf-8")
    return path


def records():
    return [
        {
            "image": "frame-000.jpg",
            "gt": [],
            "pred": [
                {"cls": 1, "conf": 0.93, "box": [10, 10, 60, 60]},
                {"cls": 0, "conf": 0.42, "box": [100, 100, 150, 150]},
                {"cls": 1, "conf": 0.20, "box": [200, 200, 250, 250]},
                {"cls": 1, "conf": 0.02, "box": [0, 0, 5, 5]},
            ],
        },
        {"image": "frame-001.jpg", "gt": [], "pred": []},
    ]


def test_load_thresholds_from_metrics(tmp_path):
    path = write_metrics(tmp_path, metrics_payload())
    thresholds = load_thresholds(path)
    assert thresholds["dead"] == pytest.approx(0.55)
    assert thresholds["live"] == pytest.approx(0.40)
    assert thresholds["low"] == pytest.approx(0.10)
    assert thresholds["source"] == str(path)


def test_load_thresholds_falls_back_to_global_point(tmp_path):
    payload = {"operatingPoint": {"threshold": 0.35}, "sweep": {}}
    thresholds = load_thresholds(write_metrics(tmp_path, payload))
    assert thresholds["dead"] == pytest.approx(0.35)
    assert thresholds["live"] == pytest.approx(0.35)


def test_load_thresholds_prefers_explicit_override(tmp_path):
    path = write_metrics(tmp_path, metrics_payload())
    thresholds = load_thresholds(path, dead=0.70, live=0.30)
    assert thresholds["dead"] == pytest.approx(0.70)
    assert thresholds["live"] == pytest.approx(0.30)


def test_load_thresholds_rejects_missing_metrics():
    with pytest.raises(ValueError):
        load_thresholds(None)


def test_load_thresholds_validates_low_band():
    with pytest.raises(ValueError):
        load_thresholds(None, dead=0.5, live=0.4, low=0.45)


def test_map_health_three_outcomes():
    thresholds = {"dead": 0.55, "live": 0.40, "low": 0.10}
    assert map_health(0.93, "dead_fish", thresholds) == ("SUSPECTED_DEAD", False)
    assert map_health(0.42, "live_fish", thresholds) == ("LIVE", False)
    assert map_health(0.42, "dead_fish", thresholds) == ("UNCERTAIN", True)
    assert map_health(0.05, "dead_fish", thresholds) is None


def test_map_health_rejects_unknown_class():
    with pytest.raises(ValueError):
        map_health(0.5, "turtle", {"dead": 0.5, "live": 0.4, "low": 0.1})


def test_build_frames_contract_and_counts(tmp_path):
    thresholds = load_thresholds(write_metrics(tmp_path, metrics_payload()))
    report = build_frames(records(), CLASSES, thresholds, job_id="job-1", attempt_id="att-1")
    assert report["schemaVersion"] == SCHEMA_VERSION
    assert report["jobId"] == "job-1" and report["attemptId"] == "att-1"
    first = report["frames"][0]["detections"]
    # 0.93 dead -> SUSPECTED_DEAD；0.42 live -> LIVE；0.20 dead -> UNCERTAIN；0.02 被丢弃
    assert [d["health"] for d in first] == ["SUSPECTED_DEAD", "LIVE", "UNCERTAIN"]
    assert first[2]["needsReview"] is True
    assert report["frames"][1]["detections"] == []
    counts = summarize(report)
    assert counts == {"frames": 2, "SUSPECTED_DEAD": 1, "LIVE": 1, "UNCERTAIN": 1}


def test_write_outputs_json_and_csv(tmp_path):
    thresholds = load_thresholds(write_metrics(tmp_path, metrics_payload()))
    report = build_frames(records(), CLASSES, thresholds, job_id="j", attempt_id="a")
    paths = write_outputs(report, tmp_path / "out")
    payload = json.loads(Path(paths["json"]).read_text(encoding="utf-8"))
    assert payload["schemaVersion"] == SCHEMA_VERSION
    csv_lines = Path(paths["csv"]).read_text(encoding="utf-8").splitlines()
    assert csv_lines[0].startswith("frameIndex,image,class,score")
    assert len(csv_lines) == 1 + 3  # 表头 + 3 个保留框


def test_cli_export_predictions(tmp_path, capsys):
    from modules.classification.src import cli

    records_path = tmp_path / "records.jsonl"
    records_path.write_text(
        "\n".join(json.dumps(r) for r in records()), encoding="utf-8"
    )
    metrics_path = write_metrics(tmp_path, metrics_payload())
    out = tmp_path / "out"
    code = cli.main([
        "export-predictions",
        "--records", str(records_path),
        "--metrics", str(metrics_path),
        "--job-id", "job-x",
        "--attempt-id", "att-x",
        "--out", str(out),
    ])
    assert code == 0
    assert (out / "cls-frames.json").is_file()
    assert (out / "cls-frames.csv").is_file()
    payload = json.loads((out / "cls-frames.json").read_text(encoding="utf-8"))
    assert payload["jobId"] == "job-x"
    assert payload["frames"][0]["detections"][0]["health"] == "SUSPECTED_DEAD"
