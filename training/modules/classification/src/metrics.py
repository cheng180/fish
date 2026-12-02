
"""分类检测评估指标计算。

混淆矩阵约定：
- 行表示真实类别（Ground Truth）。
- 列表示预测类别（Prediction）。
- 最后一行、最后一列均表示 background。
- 类别顺序必须与传入的 classes 一致。

例如 classes=("live_fish", "dead_fish") 时：
                    预测活鱼  预测死鱼  背景
真实活鱼                TP      活鱼误判死鱼  漏检
真实死鱼             死鱼误判活鱼    TP      漏检
背景                  误检      误检       -

注意：本模块只负责统计，不负责检测框的 IoU 匹配。
"""

from __future__ import annotations

from typing import Any, Sequence


def calculate_metrics(
    confusion_matrix: Sequence[Sequence[int]],
    classes: Sequence[str] = ("live_fish", "dead_fish"),
) -> dict[str, Any]:
    """根据检测混淆矩阵计算各类别 Precision、Recall 和 F1。

    矩阵大小必须为 (类别数 + 1) × (类别数 + 1)，
    最后一行和最后一列代表 background。
    """
    class_names = tuple(classes)
    class_count = len(class_names)

    if class_count == 0:
        raise ValueError("classes 不能为空")

    matrix = [list(row) for row in confusion_matrix]
    expected_size = class_count + 1

    if len(matrix) != expected_size or any(
        len(row) != expected_size for row in matrix
    ):
        raise ValueError(
            f"混淆矩阵必须为 {expected_size}×{expected_size}"
        )

    for row in matrix:
        for value in row:
            if isinstance(value, bool) or not isinstance(value, int) or value < 0:
                raise ValueError("混淆矩阵中的数值必须是非负整数")

    per_class: dict[str, dict[str, Any]] = {}

    for index, name in enumerate(class_names):
        true_positive = matrix[index][index]

        false_positive = sum(
            matrix[row][index]
            for row in range(expected_size)
            if row != index
        )

        false_negative = sum(
            matrix[index][column]
            for column in range(expected_size)
            if column != index
        )

        precision_denominator = true_positive + false_positive
        recall_denominator = true_positive + false_negative

        precision = (
            true_positive / precision_denominator
            if precision_denominator else 0.0
        )
        recall = (
            true_positive / recall_denominator
            if recall_denominator else 0.0
        )
        f1_denominator = precision + recall
        f1 = (
            2 * precision * recall / f1_denominator
            if f1_denominator else 0.0
        )

        per_class[name] = {
            "tp": true_positive,
            "fp": false_positive,
            "fn": false_negative,
            "support": sum(matrix[index]),
            "precision": precision,
            "recall": recall,
            "f1": f1,
        }

    result: dict[str, Any] = {
        "classes": list(class_names),
        "perClass": per_class,
        "confusionMatrix": matrix,
    }

    if "live_fish" in class_names and "dead_fish" in class_names:
        live_index = class_names.index("live_fish")
        dead_index = class_names.index("dead_fish")
        background_index = class_count

        result["deadFish"] = {
            "livePredictedAsDead": matrix[live_index][dead_index],
            "deadPredictedAsLive": matrix[dead_index][live_index],
            "deadMissed": matrix[dead_index][background_index],
            "falsePositives": per_class["dead_fish"]["fp"],
            "falseNegatives": per_class["dead_fish"]["fn"],
        }

    return result
