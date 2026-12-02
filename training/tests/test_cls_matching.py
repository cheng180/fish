"""IoU 匹配与混淆矩阵：cls 模块评估层的第一块。

这些测试不依赖 PyTorch / Ultralytics，纯标准库就能跑。
"""

from __future__ import annotations

import pytest

from modules.classification.src.matching import (
    confusion_matrix,
    counts,
    iou,
    matrices_at_thresholds,
)

LIVE = 0
DEAD = 1
BACKGROUND = 2


def rec(gt=(), pred=(), image="x.jpg"):
    return {"image": image, "gt": list(gt), "pred": list(pred)}


def box(x1, y1, x2, y2):
    return [x1, y1, x2, y2]


def gt(cls, b):
    return {"cls": cls, "box": b}


def pred(cls, conf, b):
    return {"cls": cls, "conf": conf, "box": b}


def test_iou_identical_is_one():
    assert iou(box(0, 0, 10, 10), box(0, 0, 10, 10)) == pytest.approx(1.0)


def test_iou_disjoint_is_zero():
    assert iou(box(0, 0, 10, 10), box(20, 20, 30, 30)) == 0.0


def test_iou_touching_edge_is_zero():
    assert iou(box(0, 0, 10, 10), box(10, 0, 20, 10)) == 0.0


def test_iou_partial_overlap():
    assert iou(box(0, 0, 10, 10), box(5, 5, 15, 15)) == pytest.approx(25 / 175)


def test_iou_rejects_bad_box():
    with pytest.raises(ValueError):
        iou([0, 0, 10], [0, 0, 10, 10])
    with pytest.raises(ValueError):
        iou([10, 0, 0, 10], [0, 0, 10, 10])


def test_matrix_counts_true_positive():
    matrix = confusion_matrix([rec([gt(LIVE, box(0, 0, 10, 10))], [pred(LIVE, 0.9, box(0, 0, 10, 10))])], 2)
    assert matrix[LIVE][LIVE] == 1
    assert matrix[BACKGROUND][LIVE] == 0
    assert matrix[LIVE][BACKGROUND] == 0


def test_matrix_records_cross_class_error():
    matrix = confusion_matrix([rec([gt(LIVE, box(0, 0, 10, 10))], [pred(DEAD, 0.9, box(0, 0, 10, 10))])], 2)
    assert matrix[LIVE][DEAD] == 1
    assert matrix[LIVE][LIVE] == 0


def test_duplicate_prediction_becomes_false_positive():
    matrix = confusion_matrix(
        [
            rec(
                [gt(LIVE, box(0, 0, 10, 10))],
                [pred(LIVE, 0.9, box(0, 0, 10, 10)), pred(LIVE, 0.8, box(0, 0, 10, 10))],
            )
        ],
        2,
    )
    assert matrix[LIVE][LIVE] == 1
    assert matrix[BACKGROUND][LIVE] == 1


def test_unmatched_ground_truth_becomes_miss():
    matrix = confusion_matrix([rec([gt(DEAD, box(0, 0, 10, 10))], [])], 2)
    assert matrix[DEAD][BACKGROUND] == 1


def test_low_score_predictions_are_dropped():
    records = [rec([gt(LIVE, box(0, 0, 10, 10))], [pred(LIVE, 0.2, box(0, 0, 10, 10))])]
    matrix = confusion_matrix(records, 2, score_threshold=0.5)
    assert matrix[LIVE][BACKGROUND] == 1
    assert matrix[LIVE][LIVE] == 0


def test_greedy_keeps_highest_confidence_on_overlap():
    # 两个真值框靠得很近，高分预测先占住 IoU 更大的那个。
    records = [
        rec(
            [gt(LIVE, box(0, 0, 10, 10)), gt(DEAD, box(0, 0, 10, 12))],
            [pred(DEAD, 0.9, box(0, 0, 10, 11))],
        )
    ]
    matrix = confusion_matrix(records, 2)
    assert matrix[DEAD][DEAD] == 1
    assert matrix[LIVE][BACKGROUND] == 1


def test_matrix_rejects_out_of_range_class():
    with pytest.raises(ValueError):
        confusion_matrix([rec([gt(3, box(0, 0, 1, 1))], [])], 2)


def test_matrix_validates_thresholds():
    with pytest.raises(ValueError):
        confusion_matrix([], 2, iou_threshold=0)
    with pytest.raises(ValueError):
        confusion_matrix([], 2, score_threshold=1.0)


def test_counts_are_explicit():
    records = [
        rec([gt(LIVE, box(0, 0, 1, 1))], [pred(LIVE, 0.9, box(0, 0, 1, 1))]),
        rec([gt(DEAD, box(0, 0, 1, 1))], [pred(DEAD, 0.1, box(0, 0, 1, 1))]),
    ]
    assert counts(records) == {"images": 2, "gt": 2, "predictions": 2}
    assert counts(records, score_threshold=0.5) == {"images": 2, "gt": 2, "predictions": 1}


def test_multi_threshold_equals_single_threshold_runs():
    """一次匹配的结果必须与「每个阈值各匹配一遍」逐格相同。"""
    records = [
        rec(
            [gt(LIVE, box(0, 0, 10, 10)), gt(DEAD, box(20, 20, 30, 30))],
            [
                pred(LIVE, 0.95, box(0, 0, 10, 10)),
                pred(LIVE, 0.60, box(0, 0, 10, 10)),
                pred(DEAD, 0.30, box(20, 20, 30, 30)),
            ],
        ),
        rec([gt(DEAD, box(0, 0, 10, 10))], [pred(LIVE, 0.50, box(0, 0, 10, 10))]),
        rec([gt(LIVE, box(0, 0, 10, 10))], []),
    ]
    thresholds = [0.0, 0.2, 0.5, 0.65, 0.9]
    batch = matrices_at_thresholds(records, 2, thresholds=thresholds)
    for threshold in thresholds:
        assert batch[threshold] == confusion_matrix(records, 2, score_threshold=threshold)


def test_multi_threshold_empty_records():
    batch = matrices_at_thresholds([], 2, thresholds=[0.5])
    assert batch[0.5] == [[0, 0, 0], [0, 0, 0], [0, 0, 0]]


def test_multi_threshold_validates_inputs():
    with pytest.raises(ValueError):
        matrices_at_thresholds([], 2, thresholds=[1.0])
    with pytest.raises(ValueError):
        matrices_at_thresholds([], 2, thresholds=[-0.1])
    with pytest.raises(ValueError):
        matrices_at_thresholds([], 2, iou_threshold=0, thresholds=[0.5])
