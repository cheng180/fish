"""场景分层的代理指标与分层统计。"""

from __future__ import annotations

import numpy as np
import pytest
from PIL import Image

from modules.classification.src.stratify import (
    calibrate_cuts,
    image_quality,
    laplacian_variance,
    stratify,
    strata_tags,
    summarize,
)

CLASSES = ("live_fish", "dead_fish")


def make_image(tmp_path, color, name="a.png", size=(64, 64)):
    path = tmp_path / name
    Image.new("RGB", size, color).save(path)
    return path


def test_uniform_black_image_stats(tmp_path):
    stats = image_quality(make_image(tmp_path, (0, 0, 0)))
    assert stats["brightness"] == 0.0
    assert stats["contrast"] == 0.0
    assert stats["sharpness"] == 0.0


def test_uniform_white_image_brightness(tmp_path):
    stats = image_quality(make_image(tmp_path, (255, 255, 255)))
    assert stats["brightness"] == pytest.approx(1.0)


def test_checkerboard_is_sharp(tmp_path):
    pattern = (np.indices((32, 32)).sum(axis=0) % 2) * 255
    path = tmp_path / "checker.png"
    Image.fromarray(pattern.astype(np.uint8), mode="L").save(path)
    stats = image_quality(path)
    assert stats["sharpness"] > 0


def test_laplacian_variance_rejects_non_2d():
    with pytest.raises(ValueError):
        laplacian_variance(np.zeros((2, 2, 3)))


def test_laplacian_variance_tiny_image_is_zero():
    assert laplacian_variance(np.zeros((2, 2))) == 0.0


def test_tags_for_empty_dark_image(tmp_path):
    stats = image_quality(make_image(tmp_path, (0, 0, 0)))
    tags = strata_tags(stats, [])
    assert tags["illumination"] == "low"
    assert tags["clarity"] == "blurry"
    assert tags["density"] == "empty"
    assert tags["size"] == "empty"


def test_tags_dense_and_small(tmp_path):
    stats = image_quality(make_image(tmp_path, (100, 100, 100)))
    boxes = [{"cls": 0, "box": [0, 0, 4, 4]} for _ in range(8)]
    tags = strata_tags(stats, boxes, cuts={"densityDenseAt": 6, "sizeSmallBelow": 0.01})
    assert tags["density"] == "dense"
    assert tags["size"] == "small"


def test_calibrate_cuts_uses_percentiles():
    stats = [
        {"brightness": 0.1, "contrast": 10.0, "sharpness": 5.0},
        {"brightness": 0.2, "contrast": 20.0, "sharpness": 10.0},
        {"brightness": 0.3, "contrast": 30.0, "sharpness": 20.0},
        {"brightness": 0.4, "contrast": 40.0, "sharpness": 40.0},
        {"brightness": 0.5, "contrast": 50.0, "sharpness": 80.0},
    ]
    cuts = calibrate_cuts(stats)
    # numpy 线性插值：5 个点的 P20 落在第 0、1 个点之间（0.8 权重）。
    assert cuts["brightnessLow"] == pytest.approx(0.18)
    assert cuts["brightnessHigh"] == pytest.approx(0.42)
    assert cuts["contrastLow"] == pytest.approx(18.0)
    assert cuts["sharpnessLow"] == pytest.approx(9.0)


def test_summarize_density_dimension():
    quality = {"width": 100, "height": 100, "brightness": 0.5, "contrast": 60, "sharpness": 500}
    records = [
        {"image": "empty", "quality": quality, "gt": [], "pred": []},
        {"image": "sparse", "quality": quality, "gt": [{"cls": 0, "box": [0, 0, 50, 50]}], "pred": []},
        {
            "image": "dense",
            "quality": quality,
            "gt": [{"cls": 0, "box": [0, 0, 50, 50]} for _ in range(6)],
            "pred": [],
        },
    ]
    result = summarize(
        records,
        CLASSES,
        "density",
        iou_threshold=0.5,
        score_threshold=0.25,
    )
    assert [row["name"] for row in result["strata"]] == ["empty", "sparse", "dense"]
    assert [row["images"] for row in result["strata"]] == [1, 1, 1]
    assert result["unlabeledImages"] == 0


def test_stratify_covers_all_dimensions():
    quality = {"width": 100, "height": 100, "brightness": 0.5, "contrast": 60, "sharpness": 500}
    records = [{"image": "a", "quality": quality, "gt": [], "pred": []}]
    result = stratify(records, CLASSES, iou_threshold=0.5, score_threshold=0.25)
    names = [item["dimension"] for item in result["dimensions"]]
    assert names == [
        "illumination",
        "contrast",
        "clarity",
        "density",
        "size",
        "mortality",
    ]
    assert result["note"]
    assert result["cuts"]


def test_mortality_follows_dataset_readme_buckets():
    quality = {"width": 100, "height": 100, "brightness": 0.5, "contrast": 60, "sharpness": 500}
    live = {"cls": 0, "box": [0, 0, 10, 10]}
    dead = {"cls": 1, "box": [0, 0, 10, 10]}
    assert strata_tags(quality, [live, live])["mortality"] == "zero"
    assert strata_tags(quality, [live, dead])["mortality"] == "low"
    assert strata_tags(quality, [live, dead, dead, dead])["mortality"] == "high"


def test_summarize_rejects_unknown_dimension():
    with pytest.raises(ValueError):
        summarize([], CLASSES, "weather", iou_threshold=0.5, score_threshold=0.25)
