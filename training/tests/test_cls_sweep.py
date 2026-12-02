"""置信度阈值扫描与死鱼工作点选择。"""

from __future__ import annotations

import pytest

from modules.classification.src.matching import confusion_matrix
from modules.classification.src.metrics import calculate_metrics
from modules.classification.src.sweep import (
    DEFAULT_THRESHOLDS,
    best_f1_point,
    build_sweep,
    choose_operating_point,
    sweep,
)

LIVE = 0
DEAD = 1
CLASSES = ("live_fish", "dead_fish")


def rec(gt=(), pred=()):
    return {"image": "x.jpg", "gt": list(gt), "pred": list(pred)}


def gt(cls, b):
    return {"cls": cls, "box": b}


def pred(cls, conf, b):
    return {"cls": cls, "conf": conf, "box": b}


B = [0, 0, 10, 10]


def sample_records():
    """1 真阳、1 活判死、1 死鱼低分、1 死鱼漏检。"""
    return [
        rec([gt(LIVE, B)], [pred(LIVE, 0.9, B)]),
        rec([gt(LIVE, B)], [pred(DEAD, 0.6, B)]),
        rec([gt(DEAD, B)], [pred(DEAD, 0.4, B)]),
        rec([gt(DEAD, B)], []),
    ]


def test_default_thresholds_are_inside_open_interval():
    assert all(0 < value < 1 for value in DEFAULT_THRESHOLDS)
    assert len(DEFAULT_THRESHOLDS) == len(set(DEFAULT_THRESHOLDS))


def test_sweep_is_sorted_and_complete():
    points = sweep(sample_records(), CLASSES, thresholds=[0.9, 0.5, 0.05])
    assert [point["threshold"] for point in points] == [0.05, 0.5, 0.9]
    assert len(points[0]["perClass"]) == 2


def test_sweep_recall_drops_as_threshold_rises():
    points = sweep(sample_records(), CLASSES, thresholds=[0.3, 0.5, 0.7])
    dead = [point["perClass"]["dead_fish"]["recall"] for point in points]
    assert dead[0] >= dead[1] >= dead[2]


def test_operating_point_prefers_recall_target():
    points = sweep(sample_records(), CLASSES, thresholds=[0.05, 0.4, 0.5, 0.7, 0.95])
    point = choose_operating_point(points, recall_target=0.5)
    assert point["feasible"] is True
    assert point["threshold"] == pytest.approx(0.4)
    assert point["recall"] == pytest.approx(0.5)


def test_operating_point_falls_back_and_flags_infeasible():
    points = sweep(sample_records(), CLASSES, thresholds=[0.05, 0.4, 0.5])
    point = choose_operating_point(points, recall_target=0.99)
    assert point["feasible"] is False
    # 死鱼 F1 最高的点出现在 0.4，且仍然给出 recall/precision。
    assert point["threshold"] == pytest.approx(0.4)
    assert point["f1"] == pytest.approx(0.5)


def test_operating_point_carries_counterfactual_counts():
    points = sweep(sample_records(), CLASSES, thresholds=[0.4])
    point = choose_operating_point(points, recall_target=0.0)
    assert point["deadFish"]["livePredictedAsDead"] == 1
    assert point["deadFish"]["deadMissed"] == 1


def test_build_sweep_shape():
    report = build_sweep(sample_records(), CLASSES, thresholds=[0.3, 0.6])
    assert report["iouThreshold"] == 0.5
    assert report["thresholds"] == [0.3, 0.6]
    assert report["operatingPoint"]["policy"]
    assert report["f1Optimal"]["threshold"] in report["thresholds"]
    assert 0.0 <= report["f1Optimal"]["f1"] <= 1.0
    per_class = report["perClassOperatingPoint"]
    assert set(per_class) == {"dead_fish", "live_fish"}
    live_f1 = [point["perClass"]["live_fish"]["f1"] for point in report["points"]]
    assert per_class["live_fish"]["f1"] == max(live_f1)
    assert report["counts"] == {"images": 4, "gt": 4, "predictions": 3}


def test_sweep_rejects_empty_classes():
    with pytest.raises(ValueError):
        sweep(sample_records(), (), thresholds=[0.5])


def test_sweep_rejects_out_of_range_threshold():
    with pytest.raises(ValueError):
        sweep(sample_records(), CLASSES, thresholds=[0.0])
    with pytest.raises(ValueError):
        sweep(sample_records(), CLASSES, thresholds=[1.0])


def test_sweep_matches_manual_per_threshold_computation():
    records = sample_records()
    thresholds = [0.3, 0.6]
    points = sweep(records, CLASSES, thresholds=thresholds)
    for point, threshold in zip(points, thresholds):
        matrix = confusion_matrix(records, 2, score_threshold=threshold)
        expected = calculate_metrics(matrix, CLASSES)
        assert point["perClass"] == expected["perClass"]
        assert point["deadFish"] == expected["deadFish"]


def test_f1_optimal_ignores_recall_target():
    points = sweep(sample_records(), CLASSES, thresholds=[0.05, 0.4, 0.5])
    best = best_f1_point(points)
    # 死鱼 F1 在 0.05 与 0.4 相同（都是 0.5），同分取更高阈值。
    assert best["threshold"] == pytest.approx(0.4)
    assert best["f1"] == pytest.approx(0.5)
