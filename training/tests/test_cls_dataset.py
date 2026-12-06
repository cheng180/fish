"""数据集读取与「桶号+日期」整组重划分。"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from PIL import Image

from modules.classification.src.dataset import (
    class_names,
    dataset_summary,
    label_path_for,
    load_split_records,
    read_data_yaml,
    split_image_files,
)
from modules.classification.src.split_builder import (
    check_leakage,
    collect_images,
    find_package_root,
    group_key,
    plan_grouped_split,
    source_key,
    write_grouped_dataset,
)

PATTERN = r"(tl_\d+)_\d+_(\d{8})"


def make_package(root: Path) -> Path:
    """造一个最小的「原始包」：dataset/{train,valid,test}/{images,labels}。"""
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
        image_dir = root / "dataset" / split / "images"
        label_dir = root / "dataset" / split / "labels"
        image_dir.mkdir(parents=True, exist_ok=True)
        label_dir.mkdir(parents=True, exist_ok=True)
        for name in names:
            Image.new("RGB", (64, 64), (60, 80, 100)).save(image_dir / f"{name}.jpg")
            (label_dir / f"{name}.txt").write_text("1 0.5 0.5 0.5 0.5\n", encoding="utf-8")
    return root


def test_group_key_and_source_key():
    name = "tl_0031_0153_20221022_001226_jpg.rf.9a8b7c.jpg"
    assert group_key(name, PATTERN) == "tl_0031_20221022"
    assert source_key(name) == "tl_0031_0153_20221022_001226_jpg"


def test_group_key_rejects_unknown_name():
    with pytest.raises(ValueError):
        group_key("random_name.jpg", PATTERN)


def test_plan_assigns_every_group_exactly_once(tmp_path):
    package = make_package(tmp_path / "raw")
    images = [path for items in collect_images(package).values() for path in items]
    assignment, stats = plan_grouped_split(images, seed=0, pattern=PATTERN)
    # 4 个组：tl_0001/tl_0004 各 2 张，tl_0002/tl_0003 各 1 张。
    assert len(assignment) == 4
    assert set(assignment.values()) <= {"train", "val", "test"}
    assert sum(stats["images"].values()) == len(images)
    assert stats["totalGroups"] == 4
    assert stats["groupManifestSha256"]


def test_plan_is_deterministic(tmp_path):
    package = make_package(tmp_path / "raw")
    images = [path for items in collect_images(package).values() for path in items]
    first, _ = plan_grouped_split(images, seed=0, pattern=PATTERN)
    second, _ = plan_grouped_split(images, seed=0, pattern=PATTERN)
    assert first == second


def test_write_grouped_dataset_has_clean_split(tmp_path):
    package = make_package(tmp_path / "raw")
    output = tmp_path / "grouped"
    manifest = write_grouped_dataset(package, output, seed=0, pattern=PATTERN)
    assert Path(manifest["dataYaml"]).is_file()
    assert manifest["leakage"]["clean"] is True
    assert sum(manifest["imagesPerSplit"].values()) == 6
    assert (output / "split-manifest.json").is_file()
    saved = json.loads((output / "split-manifest.json").read_text(encoding="utf-8"))
    assert saved["totalGroups"] == 4
    names = read_data_yaml(output / "data.yaml")["names"]
    assert names == {0: "live_fish", 1: "dead_fish"}


def test_check_leakage_detects_shared_group(tmp_path):
    package = make_package(tmp_path / "raw")
    output = tmp_path / "grouped"
    write_grouped_dataset(package, output, seed=0, pattern=PATTERN)
    train_images = sorted((output / "images" / "train").iterdir())
    val_images = sorted((output / "images" / "val").iterdir())
    # 把 train 里某张图的同组副本塞进 val，模拟划分事故。
    leaked = val_images[0]
    leaked.write_bytes(train_images[0].read_bytes())
    leaked.rename(leaked.with_name(train_images[0].name))
    report = check_leakage(output, pattern=PATTERN)
    assert report["clean"] is False
    assert report["strong"]["train_val"]


def test_load_split_records_converts_boxes_to_pixels(tmp_path):
    package = make_package(tmp_path / "raw")
    output = tmp_path / "grouped"
    write_grouped_dataset(package, output, seed=0, pattern=PATTERN)
    records = load_split_records(output / "data.yaml", "val")
    assert records
    record = records[0]
    assert record["width"] == 64
    x1, y1, x2, y2 = record["gt"][0]["box"]
    assert (x1, y1, x2, y2) == pytest.approx((16.0, 16.0, 48.0, 48.0))
    assert record["quality"]["brightness"] > 0


def test_dataset_summary_counts_classes(tmp_path):
    package = make_package(tmp_path / "raw")
    output = tmp_path / "grouped"
    write_grouped_dataset(package, output, seed=0, pattern=PATTERN)
    records = load_split_records(output / "data.yaml", "test")
    summary = dataset_summary(records, ("live_fish", "dead_fish"))
    assert summary["images"] == len(records)
    # 源标签是 "1 ..."（Roboflow 的 Live），默认映射 1→0，所以落在 live_fish 上。
    assert summary["boxesByClass"]["live_fish"] == len(records)
    assert summary["boxesByClass"]["dead_fish"] == 0


def test_class_names_requires_contiguous_ids(tmp_path):
    path = tmp_path / "data.yaml"
    path.write_text("names:\n  0: a\n  2: b\n", encoding="utf-8")
    with pytest.raises(ValueError):
        class_names(read_data_yaml(path))


def test_label_path_for_requires_images_segment():
    with pytest.raises(ValueError):
        label_path_for(Path("data/val/x.jpg"))


def test_split_image_files_rejects_missing_split(tmp_path):
    path = tmp_path / "data.yaml"
    path.write_text("path: .\nnames:\n  0: a\n", encoding="utf-8")
    with pytest.raises(KeyError):
        split_image_files(read_data_yaml(path), "val")


def test_find_package_root_accepts_nested_layout(tmp_path):
    """Zenodo 包解压后可能多一层（如 PA-RRanjan/），要能自动定位。"""
    package = make_package(tmp_path / "extracted" / "PA-RRanjan")
    found = find_package_root(tmp_path / "extracted")
    assert found == package
    images = collect_images(tmp_path / "extracted")
    assert set(images) == {"train", "val", "test"}


def test_find_package_root_rejects_ambiguous_layout(tmp_path):
    make_package(tmp_path / "a")
    make_package(tmp_path / "b")
    with pytest.raises(ValueError):
        find_package_root(tmp_path)


def test_find_package_root_reports_missing_dataset(tmp_path):
    (tmp_path / "empty").mkdir()
    with pytest.raises(FileNotFoundError):
        find_package_root(tmp_path)


def test_label_remap_swaps_ids(tmp_path):
    """源 0=Dead / 1=Live → 团队 0=live_fish / 1=dead_fish。"""
    package = make_package(tmp_path / "raw")
    image = next((package / "dataset" / "train" / "images").iterdir())
    label = (package / "dataset" / "train" / "labels" / image.with_suffix(".txt").name)
    label.write_text("0 0.5 0.5 0.2 0.2\n1 0.3 0.3 0.1 0.1\n", encoding="utf-8")

    output = tmp_path / "grouped"
    write_grouped_dataset(package, output, seed=0, pattern=PATTERN)

    target = None
    for candidate in (output / "labels" / "train").glob("*.txt"):
        if candidate.name == label.name:
            target = candidate
            break
    assert target is not None
    ids = [int(line.split()[0]) for line in target.read_text(encoding="utf-8").splitlines()]
    assert ids == [1, 0]


def test_label_map_none_keeps_source_ids(tmp_path):
    package = make_package(tmp_path / "raw")
    image = next((package / "dataset" / "train" / "images").iterdir())
    label = (package / "dataset" / "train" / "labels" / image.with_suffix(".txt").name)
    label.write_text("0 0.5 0.5 0.2 0.2\n", encoding="utf-8")

    output = tmp_path / "grouped"
    write_grouped_dataset(package, output, seed=0, pattern=PATTERN, label_map={})
    target = next(c for c in (output / "labels" / "train").glob("*.txt") if c.name == label.name)
    assert target.read_text(encoding="utf-8").split()[0] == "0"


def test_label_remap_rejects_unknown_id(tmp_path):
    package = make_package(tmp_path / "raw")
    image = next((package / "dataset" / "train" / "images").iterdir())
    label = (package / "dataset" / "train" / "labels" / image.with_suffix(".txt").name)
    label.write_text("5 0.5 0.5 0.2 0.2\n", encoding="utf-8")
    with pytest.raises(ValueError):
        write_grouped_dataset(package, tmp_path / "grouped", seed=0, pattern=PATTERN)
