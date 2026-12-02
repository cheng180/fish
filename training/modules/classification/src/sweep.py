"""置信度阈值扫描与死鱼工作点选择。

设计文档要求「按置信度阈值的权衡曲线」和「人工复核阈值」，两者都靠本文件：

- 在固定的阈值网格上重新匹配、重新统计，得到每个阈值的类别级 P/R/F1；
- 按一条写死的策略挑一个「工作点」（operating point），写进评估 JSON 和报告，
  让「低置信度进 ``UNCERTAIN``」有明确数字，而不是拍脑袋。

策略（可复现、可解释）：

1. 只考虑 ``dead_fish`` 的 recall ≥ ``recall_target`` 的阈值（宁多疑不放过）；
2. 在满足条件的阈值里取 ``dead_fish`` F1 最大者；
3. 没有阈值满足 recall 目标时，退回 F1 最大者，并把 ``feasible`` 标成 ``false``，
   让报告显式暴露「当前模型达不到复核门槛」，不静默降级；
4. F1 相同时取更高的阈值（更少的误报）。

上面的「死鱼优先」是二分类模块的业务选择：漏掉一条死鱼的代价高于多看几次疑似。
"""

from __future__ import annotations

from typing import Any, Iterable, Mapping, Sequence

from .matching import counts, matrices_at_thresholds
from .metrics import calculate_metrics

#: 默认网格。0 不在网格里：conf=0 会把所有低分框都算进来，没有业务意义。
DEFAULT_THRESHOLDS: tuple[float, ...] = tuple(round(0.05 * step, 2) for step in range(1, 20))
DEFAULT_IOU = 0.5
DEFAULT_RECALL_TARGET = 0.90
OPERATING_CLASS = "dead_fish"


def _class_metrics(matrix: Sequence[Sequence[int]], classes: Sequence[str]) -> dict[str, Any]:
    return calculate_metrics(matrix, classes)


def sweep(
    records: Iterable[Mapping[str, Any]],
    classes: Sequence[str],
    *,
    thresholds: Sequence[float] = DEFAULT_THRESHOLDS,
    iou_threshold: float = DEFAULT_IOU,
) -> list[dict[str, Any]]:
    """对每个阈值重新匹配一次，返回逐阈值的类别级指标。"""
    class_names = tuple(classes)
    if not class_names:
        raise ValueError("classes 不能为空")
    ordered = sorted(float(value) for value in thresholds)
    for value in ordered:
        if not 0.0 < value < 1.0:
            raise ValueError(f"阈值必须在 (0, 1) 内，收到 {value}")

    matrices = matrices_at_thresholds(
        list(records),
        len(class_names),
        iou_threshold=iou_threshold,
        thresholds=ordered,
    )
    rows: list[dict[str, Any]] = []
    for threshold in ordered:
        stats = _class_metrics(matrices[threshold], class_names)
        rows.append(
            {
                "threshold": threshold,
                "perClass": stats["perClass"],
                "deadFish": stats.get("deadFish"),
            }
        )
    return rows


def choose_operating_point(
    points: Sequence[Mapping[str, Any]],
    *,
    recall_target: float = DEFAULT_RECALL_TARGET,
    class_name: str = OPERATING_CLASS,
) -> dict[str, Any]:
    """按模块策略从扫描结果里挑一个工作点。"""
    if not points:
        raise ValueError("扫描结果为空，无法选择工作点")
    for point in points:
        if class_name not in point["perClass"]:
            raise ValueError(f"扫描结果里没有类别 {class_name!r}")

    def f1(point: Mapping[str, Any]) -> float:
        return float(point["perClass"][class_name]["f1"])

    feasible = [
        point
        for point in points
        if float(point["perClass"][class_name]["recall"]) >= recall_target
    ]
    pool = feasible or list(points)
    best = max(pool, key=lambda point: (f1(point), float(point["threshold"])))
    return {
        "policy": (
            f"{class_name} recall ≥ {recall_target} 的阈值里取 F1 最大；"
            "无可行阈值时退回 F1 最大并标记 feasible=false；F1 相同取更高阈值"
        ),
        "class": class_name,
        "recallTarget": recall_target,
        "feasible": bool(feasible),
        "threshold": float(best["threshold"]),
        "precision": float(best["perClass"][class_name]["precision"]),
        "recall": float(best["perClass"][class_name]["recall"]),
        "f1": f1(best),
        "deadFish": best.get("deadFish"),
    }


def best_f1_point(
    points: Sequence[Mapping[str, Any]],
    *,
    class_name: str = OPERATING_CLASS,
) -> dict[str, Any]:
    """不看 recall 约束、只看 F1 最大的点，作为工作点的取舍参考。

    业务上"漏一条死鱼"的代价高于"多看几条疑似"，所以主工作点按 recall 目标选；
    但当 recall 目标把阈值压到很低、误报爆炸时，报告必须同时给出 F1 最大点，
    让复核侧知道"再抬阈值会牺牲多少召回、换回多少精度"。
    """
    if not points:
        raise ValueError("扫描结果为空，无法选择 F1 最大点")
    best = max(
        points,
        key=lambda point: (float(point["perClass"][class_name]["f1"]), float(point["threshold"])),
    )
    stats = best["perClass"][class_name]
    return {
        "class": class_name,
        "threshold": float(best["threshold"]),
        "precision": float(stats["precision"]),
        "recall": float(stats["recall"]),
        "f1": float(stats["f1"]),
        "deadFish": best.get("deadFish"),
    }


def build_sweep(
    records: Iterable[Mapping[str, Any]],
    classes: Sequence[str],
    *,
    thresholds: Sequence[float] = DEFAULT_THRESHOLDS,
    iou_threshold: float = DEFAULT_IOU,
    recall_target: float = DEFAULT_RECALL_TARGET,
) -> dict[str, Any]:
    """扫描 + 选点，产出可以直接写进评估 JSON 的完整结构。"""
    materialized = list(records)
    points = sweep(
        materialized,
        classes,
        thresholds=thresholds,
        iou_threshold=iou_threshold,
    )
    return {
        "iouThreshold": float(iou_threshold),
        "thresholds": [float(point["threshold"]) for point in points],
        "points": points,
        "operatingPoint": choose_operating_point(points, recall_target=recall_target),
        "f1Optimal": best_f1_point(points),
        # EXP-004 暴露「单一 recall 约束把阈值压到扫描下界」，这里再给一组按类别的点：
        # dead 仍按 recall 目标（漏检代价高），live 取 F1 最大（活鱼只是背景类别）。
        "perClassOperatingPoint": {
            "dead_fish": choose_operating_point(
                points, recall_target=recall_target, class_name="dead_fish"
            ),
            "live_fish": best_f1_point(points, class_name="live_fish"),
        },
        "counts": counts(materialized, score_threshold=min(thresholds)),
    }
