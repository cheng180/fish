"""模型卡与 ``cli export-model``：部署产物的元信息。"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pytest

from modules.classification.src.model_card import (
    SCHEMA_VERSION,
    build_card,
    sha256_file,
    write_card,
)


def fake_metrics(tmp_path: Path) -> Path:
    path = tmp_path / "cls-metrics.json"
    path.write_text(
        json.dumps(
            {
                "operatingPoint": {"threshold": 0.5},
                "sweep": {
                    "perClassOperatingPoint": {
                        "dead_fish": {"threshold": 0.55},
                        "live_fish": {"threshold": 0.40},
                    }
                },
            }
        ),
        encoding="utf-8",
    )
    return path


def thresholds(dead=0.55, live=0.40, low=0.10, source="cls-metrics.json"):
    return {"dead": dead, "live": live, "low": low, "source": source}


def test_sha256_file_matches_hashlib(tmp_path):
    path = tmp_path / "x.bin"
    path.write_bytes(b"fish")
    assert sha256_file(path) == hashlib.sha256(b"fish").hexdigest()


def test_build_card_core_fields(tmp_path):
    weights = tmp_path / "best.pt"
    weights.write_bytes(b"weights")
    onnx = {"path": "/tmp/model.onnx", "bytes": 123, "sha256": "abc", "opset": 17, "dynamic": False}
    card = build_card(
        model_id="cls-exp006-seed0",
        classes=["live_fish", "dead_fish"],
        imgsz=416,
        onnx=onnx,
        weights_path=weights,
        thresholds=thresholds(),
        metrics_path=fake_metrics(tmp_path),
    )
    assert card["schemaVersion"] == SCHEMA_VERSION
    assert card["classes"] == ["live_fish", "dead_fish"]
    assert card["thresholds"]["dead"] == pytest.approx(0.55)
    assert card["weights"]["sha256"] == sha256_file(weights)
    assert card["metrics"]["sha256"]
    assert card["healthStates"] == ["LIVE", "SUSPECTED_DEAD", "UNCERTAIN"]


def test_build_card_without_metrics_has_no_metrics_block(tmp_path):
    weights = tmp_path / "best.pt"
    weights.write_bytes(b"w")
    card = build_card(
        model_id="m", classes=["live_fish", "dead_fish"], imgsz=416,
        onnx={"path": "x", "sha256": "y"}, weights_path=weights, thresholds=thresholds(),
    )
    assert "metrics" not in card


def test_write_card_roundtrip(tmp_path):
    path = write_card({"schemaVersion": SCHEMA_VERSION}, tmp_path / "card.json")
    assert json.loads(path.read_text(encoding="utf-8"))["schemaVersion"] == SCHEMA_VERSION


def test_cli_export_model_writes_card(tmp_path, monkeypatch):
    from modules.classification import api
    from modules.classification.src import cli

    weights = tmp_path / "best.pt"
    weights.write_bytes(b"weights-bytes")
    onnx_out = tmp_path / "out" / "model.onnx"

    def fake_export(weights_path, output, **kwargs):
        target = Path(output)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(b"onnx-bytes")
        return {
            "path": str(target),
            "bytes": target.stat().st_size,
            "sha256": hashlib.sha256(b"onnx-bytes").hexdigest(),
            "opset": kwargs.get("opset", 17),
            "dynamic": False,
        }

    monkeypatch.setattr(api, "export", fake_export)
    code = cli.main([
        "export-model",
        "--weights", str(weights),
        "--out", str(onnx_out),
        "--metrics", str(fake_metrics(tmp_path)),
        "--model-id", "cls-demo",
    ])
    assert code == 0
    card = json.loads((onnx_out.with_suffix(".card.json")).read_text(encoding="utf-8"))
    assert card["modelId"] == "cls-demo"
    assert card["onnx"]["sha256"] == hashlib.sha256(b"onnx-bytes").hexdigest()
    assert card["thresholds"]["dead"] == pytest.approx(0.55)
    assert card["weights"]["sha256"] == sha256_file(weights)
