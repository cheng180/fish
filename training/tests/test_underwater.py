"""水下数据模块：退化算子、数据版本配置与物化流程。

不依赖 ultralytics / GPU，可在本机直接跑：``python -m pytest training/tests/test_underwater.py``。
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import cv2
import numpy as np
import pytest
import yaml

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from modules.underwater import api  # noqa: E402
from modules.underwater.src import operators  # noqa: E402
from modules.underwater.src.build import build_dataset_version, sha256_file  # noqa: E402
from modules.underwater.src.version_config import (  # noqa: E402
    DataVersionError,
    build_config,
    load_data_config,
)

CLASSES = ("live_fish", "dead_fish")


def _synthetic_image(h: int = 48, w: int = 64, value: int = 150) -> np.ndarray:
    """一张有明暗层次的小图：纯色图会让所有退化都看不出来。"""
    yy = np.linspace(40, value, h, dtype=np.uint8)[:, None]
    xx = np.linspace(0, 60, w, dtype=np.uint8)[None, :]
    base = np.clip(yy.astype(np.int16) + xx.astype(np.int16), 0, 255).astype(np.uint8)
    return np.stack([base, np.full_like(base, value - 30), np.full_like(base, value - 60)], axis=2)


def test_strength_zero_is_identity() -> None:
    img = _synthetic_image()
    params = operators.sample_params(np.random.default_rng(7), 0.0)
    out = operators.apply(img, params)
    assert np.array_equal(img, out)


def test_strength_monotonic_darkens_red_channel() -> None:
    """同一组随机数、只缩放强度：强度越高，红通道掉得越多（水下偏青绿的物理结果）。"""
    img = _synthetic_image()
    means = []
    for strength in operators.STRENGTH_LEVELS:
        params = operators.sample_params(np.random.default_rng(20261201), strength)
        out = operators.apply(img, params)
        means.append(float(out[..., 0].mean()))
    assert all(later <= earlier + 1e-6 for earlier, later in zip(means, means[1:])), means
    assert means[0] > means[-1] + 5.0, means


def test_same_seed_same_image() -> None:
    img = _synthetic_image()
    first = operators.apply(img, operators.sample_params(np.random.default_rng(99), 0.8))
    second = operators.apply(img, operators.sample_params(np.random.default_rng(99), 0.8))
    assert np.array_equal(first, second)


def test_apply_rejects_bad_input() -> None:
    params = operators.sample_params(np.random.default_rng(1), 0.5)
    with pytest.raises(ValueError):
        operators.apply(np.zeros((10, 10), dtype=np.uint8), params)
    with pytest.raises(ValueError):
        operators.apply(np.zeros((10, 10, 3), dtype=np.float32), params)


def test_config_rejects_unknown_field() -> None:
    with pytest.raises(DataVersionError, match="未知字段"):
        build_config(
            {
                "version": "v",
                "source": {"root": "a"},
                "output": {"root": "b"},
                "degrade": {"family": "underwater-physical", "strenght": [0.2, 0.5]},
            }
        )


def test_config_rejects_degrading_val() -> None:
    with pytest.raises(DataVersionError, match="只允许对"):
        build_config(
            {
                "version": "v",
                "source": {"root": "a"},
                "output": {"root": "b"},
                "splits": {"degrade": ["train", "val"], "frozen": ["test"]},
            }
        )


def test_config_rejects_bad_strength_range() -> None:
    with pytest.raises(DataVersionError):
        build_config(
            {
                "version": "v",
                "source": {"root": "a"},
                "output": {"root": "b"},
                "degrade": {"strength": [0.9, 0.2]},
            }
        )


def test_default_config_loads_and_overrides() -> None:
    config = api.load_config()
    assert config.version == "data-001-ras-mortdb-uw"
    assert config.splits["frozen"] == ["val", "test"]
    wider = api.load_config(overrides=["degrade.strength=0.5,0.9"])
    assert wider.degrade.strength == (0.5, 0.9)
    with pytest.raises(DataVersionError, match="未知配置路径"):
        api.load_config(overrides=["degrade.nope=1"])


def test_api_contract() -> None:
    info = api.describe()
    assert info["status"] == "implemented"
    assert info["owner"] == "潘禹恒"
    assert info["task"] == "data"
    for call in (
        lambda: api.train(None),
        lambda: api.evaluate(None, "w.pt"),
        lambda: api.export("w.pt"),
    ):
        with pytest.raises(NotImplementedError):
            call()


def _make_dataset(root: Path, counts: dict[str, int]) -> Path:
    """造一个最小 yolo 数据集：train/val/test 各自 images+labels。"""
    for split, count in counts.items():
        (root / split / "images").mkdir(parents=True, exist_ok=True)
        (root / split / "labels").mkdir(parents=True, exist_ok=True)
        for index in range(count):
            name = f"{split}_{index:03d}"
            cv2.imwrite(str(root / split / "images" / f"{name}.jpg"), _synthetic_image())
            (root / split / "labels" / f"{name}.txt").write_text(
                "0 0.500000 0.500000 0.200000 0.200000\n"
                "1 0.250000 0.250000 0.100000 0.100000\n",
                encoding="utf-8",
            )
    (root / "data.yaml").write_text(
        yaml.safe_dump(
            {
                "path": str(root),
                "train": "train/images",
                "val": "val/images",
                "test": "test/images",
                "nc": 2,
                "names": list(CLASSES),
            },
            allow_unicode=True,
        ),
        encoding="utf-8",
    )
    return root


def test_build_version_freezes_val_and_test(tmp_path: Path) -> None:
    source = _make_dataset(tmp_path / "src", {"train": 6, "val": 3, "test": 2})
    output = tmp_path / "out"

    summary = build_dataset_version(
        source,
        output,
        {
            "version": "data-test",
            "source": {"root": str(source)},
            "output": {"root": str(output)},
            "degrade": {"strength": [0.6, 1.0], "ratio": 1.0, "seed": 11},
        },
    )

    # 目录与契约
    assert (output / "data.yaml").is_file()
    assert (output / "MANIFEST.md").is_file()
    manifest = json.loads((output / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["version"] == "data-test"
    assert summary["splits"]["train"]["mode"] == "degrade"
    assert summary["splits"]["val"]["mode"] == "frozen"

    out_yaml = yaml.safe_load((output / "data.yaml").read_text(encoding="utf-8"))
    assert Path(out_yaml["path"]) == output.resolve()
    assert out_yaml["names"] == list(CLASSES)
    assert out_yaml["nc"] == 2

    # 训练集被退化、标注没被重写
    degraded = 0
    for record in manifest["files"]:
        if record["split"] != "train":
            continue
        if record["degraded"]:
            degraded += 1
            assert record["outputSha256"] != record["sourceSha256"]
            assert record["params"]["strength"] >= 0.6
        label_out = output / "train" / "labels" / f"{Path(record['name']).stem}.txt"
        assert label_out.is_file()

    # 验证/测试集逐字节不变：这是 A0/A1 对照成立的前提
    for record in manifest["files"]:
        assert record["split"] in {"train", "val", "test"}
        if record["split"] in {"val", "test"}:
            assert record["degraded"] is False
            assert record["outputSha256"] == record["sourceSha256"]


def test_build_is_reproducible(tmp_path: Path) -> None:
    source = _make_dataset(tmp_path / "src", {"train": 4, "val": 2, "test": 2})
    options = {
        "version": "data-repro",
        "source": {"root": str(source)},
        "output": {"root": str(tmp_path / "a")},
        "degrade": {"strength": [0.5, 1.0], "ratio": 1.0, "seed": 2024},
    }
    first = build_dataset_version(source, tmp_path / "a", options)
    second = build_dataset_version(
        source, tmp_path / "b", {**options, "output": {"root": str(tmp_path / "b")}}
    )
    hashes_a = [f["outputSha256"] for f in first["files"] if f["split"] == "train"]
    hashes_b = [f["outputSha256"] for f in second["files"] if f["split"] == "train"]
    assert hashes_a == hashes_b
    assert sha256_file(tmp_path / "a" / "data.yaml") != ""  # 文件确实写了


def test_build_refuses_existing_output(tmp_path: Path) -> None:
    source = _make_dataset(tmp_path / "src", {"train": 2, "val": 1, "test": 1})
    output = tmp_path / "out"
    output.mkdir()
    (output / "keep.txt").write_text("x", encoding="utf-8")
    with pytest.raises(DataVersionError, match="只追加"):
        build_dataset_version(
            source,
            output,
            {
                "version": "data-x",
                "source": {"root": str(source)},
                "output": {"root": str(output)},
            },
        )


def test_ratio_controls_hit_rate(tmp_path: Path) -> None:
    source = _make_dataset(tmp_path / "src", {"train": 40, "val": 2, "test": 2})
    summary = build_dataset_version(
        source,
        tmp_path / "out",
        {
            "version": "data-ratio",
            "source": {"root": str(source)},
            "output": {"root": str(tmp_path / "out")},
            "degrade": {"ratio": 0.25, "strength": [0.5, 0.5], "seed": 5},
        },
    )
    degraded = summary["splits"]["train"]["degradedImages"]
    assert 2 <= degraded <= 20, degraded


def test_load_data_config_from_file(tmp_path: Path) -> None:
    path = tmp_path / "data-x.yaml"
    path.write_text(
        yaml.safe_dump(
            {
                "version": "data-file",
                "source": {"root": "src"},
                "output": {"root": "dst"},
                "splits": {"degrade": ["train"], "frozen": ["val", "test"]},
                "degrade": {"strength": [0.2, 0.8], "ratio": 0.5, "seed": 3},
            },
            allow_unicode=True,
        ),
        encoding="utf-8",
    )
    config = load_data_config(path)
    assert config.degrade.ratio == 0.5
    assert config.to_dict()["degrade"]["strength"] == [0.2, 0.8]
