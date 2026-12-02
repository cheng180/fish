"""训练前自检：环境、类别顺序、划分统计、泄漏与配置一致性。"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from PIL import Image

import modules.classification.src.preflight as preflight
from modules.classification.src.split_builder import write_grouped_dataset

PATTERN = r"(tl_\d+)_\d+_(\d{8})"


def make_package(root: Path) -> Path:
    layout = {
        "train": [
            "tl_0001_0001_20221022_000000_jpg.rf.aaa",
            "tl_0001_0002_20221022_000030_jpg.rf.bbb",
            "tl_0002_0001_20221022_000060_jpg.rf.ccc",
        ],
        "valid": ["tl_0003_0001_20221023_000000_jpg.rf.ddd"],
        "test": [
            "tl_0004_0001_20221024_000000_jpg.rf.eee",
            "tl_0004_0002_20221024_000030_jpg.rf.fff",
        ],
    }
    for split, names in layout.items():
        (root / "dataset" / split / "images").mkdir(parents=True, exist_ok=True)
        (root / "dataset" / split / "labels").mkdir(parents=True, exist_ok=True)
        for name in names:
            Image.new("RGB", (416, 416), (60, 80, 100)).save(
                root / "dataset" / split / "images" / f"{name}.jpg"
            )
            (root / "dataset" / split / "labels" / f"{name}.txt").write_text(
                "1 0.5 0.5 0.5 0.5\n", encoding="utf-8"
            )
    return root


def grouped(tmp_path: Path) -> Path:
    package = make_package(tmp_path / "raw")
    out = tmp_path / "grouped"
    write_grouped_dataset(package, out, seed=0, pattern=PATTERN)
    return out / "data.yaml"


def fake_env(**overrides):
    env = {
        "python": "3.12.0",
        "platform": "test",
        "torch": "2.15.0+cpu",
        "cudaAvailable": True,
        "gpu": "Tesla T4",
        "vramGb": 15.0,
        "ultralytics": "8.4.225",
    }
    env.update(overrides)
    return env


def test_clean_dataset_passes(tmp_path, monkeypatch):
    monkeypatch.setattr(preflight, "env_info", lambda: fake_env())
    data_yaml = grouped(tmp_path)
    result = preflight.build_preflight(
        data_yaml, groups={"total": 4, "train": 4, "val": 1, "test": 1}, pattern=PATTERN
    )
    assert result["ok"] is True
    assert result["errors"] == []
    assert result["checks"]["groups"]["count"] == 4
    assert result["checks"]["leakage"]["clean"] is True
    assert "PREFLIGHT OK" in preflight.summarize(result)


def test_cpu_only_warns_but_does_not_fail(tmp_path, monkeypatch):
    monkeypatch.setattr(preflight, "env_info", lambda: fake_env(cudaAvailable=False))
    data_yaml = grouped(tmp_path)
    result = preflight.build_preflight(
        data_yaml, groups={"total": 4, "train": 4, "val": 1, "test": 1}, pattern=PATTERN
    )
    assert result["ok"] is True
    assert any("CUDA 不可用" in item for item in result["warnings"])


def test_missing_torch_is_an_error(tmp_path, monkeypatch):
    monkeypatch.setattr(preflight, "env_info", lambda: fake_env(torch=None, cudaAvailable=False))
    data_yaml = grouped(tmp_path)
    result = preflight.build_preflight(
        data_yaml, groups={"total": 4, "train": 4, "val": 1, "test": 1}, pattern=PATTERN
    )
    assert result["ok"] is False
    assert any("torch" in item for item in result["errors"])


def test_leakage_blocks_training(tmp_path, monkeypatch):
    monkeypatch.setattr(preflight, "env_info", lambda: fake_env())
    data_yaml = grouped(tmp_path)
    root = data_yaml.parent
    train_images = sorted((root / "images" / "train").iterdir())
    val_images = sorted((root / "images" / "val").iterdir())
    val_images[0].unlink()
    (root / "images" / "val" / train_images[0].name).write_bytes(train_images[0].read_bytes())
    result = preflight.build_preflight(
        data_yaml, groups={"total": 4, "train": 4, "val": 1, "test": 1}, pattern=PATTERN
    )
    assert result["ok"] is False
    assert any("泄漏" in item for item in result["errors"])


def test_wrong_class_order_blocks_training(tmp_path, monkeypatch):
    monkeypatch.setattr(preflight, "env_info", lambda: fake_env())
    data_yaml = grouped(tmp_path)
    data_yaml.write_text(
        data_yaml.read_text(encoding="utf-8")
        .replace("0: live_fish", "0: __tmp__")
        .replace("1: dead_fish", "0: dead_fish")
        .replace("0: __tmp__", "1: live_fish"),
        encoding="utf-8",
    )
    result = preflight.build_preflight(
        data_yaml, groups={"total": 4, "train": 4, "val": 1, "test": 1}, pattern=PATTERN
    )
    assert result["ok"] is False
    assert any("类别顺序" in item for item in result["errors"])


def test_config_root_and_device_checks(tmp_path, monkeypatch):
    monkeypatch.setattr(preflight, "env_info", lambda: fake_env(cudaAvailable=False))
    data_yaml = grouped(tmp_path)
    config = tmp_path / "cfg.yaml"
    config.write_text(
        "run:\n  name: unit\ntrain:\n  device: '0'\n  epochs: 10\n"
        "model:\n  imgsz: 416\n  weights: yolo26n.pt\n"
        "data:\n  root: /content/does-not-exist\n  classes:\n   - live_fish\n   - dead_fish\n",
        encoding="utf-8",
    )
    result = preflight.build_preflight(
        data_yaml,
        config_path=config,
        groups={"total": 4, "train": 4, "val": 1, "test": 1},
        pattern=PATTERN,
    )
    assert result["ok"] is False
    assert any("data.root 不存在" in item for item in result["errors"])
    assert any("CUDA 不可用" in item for item in result["errors"])


def test_result_is_json_serialisable(tmp_path, monkeypatch):
    monkeypatch.setattr(preflight, "env_info", lambda: fake_env())
    data_yaml = grouped(tmp_path)
    result = preflight.build_preflight(
        data_yaml, groups={"total": 4, "train": 4, "val": 1, "test": 1}, pattern=PATTERN
    )
    json.dumps(result, ensure_ascii=False)
