"""预测框与真值框的 IoU 匹配：把「命中 / 误报 / 漏报」变成混淆矩阵。

与 ``metrics.py`` 的分工：

- ``matching.py`` 判断一个预测框命中哪个真值框（IoU），负责计数；
- ``metrics.py`` 只按已有的混淆矩阵算 P/R/F1，不做 IoU 匹配。

矩阵约定与 Ultralytics 的 ``ConfusionMatrix`` 一致，行是真实类别、列是预测类别：

- ``matrix[gt_class][pred_class]``：命中计数；
- 最后一列（背景预测）：该真值框没有被任何预测框命中 → 漏报；
- 最后一行（背景真值）：该预测框没有命中任何真值框 → 误报；
- 匹配**不区分类别**：活鱼框被预测成死鱼时记进 ``matrix[0][1]``，
  这样才算得出「活鱼误判为死鱼」；如果按类别分别匹配，这类错误会被拆成
  一次漏报加一次误报，跨类别信息就丢了。

匹配规则（与 YOLO 验证时的贪心匹配一致）：

1. 预测框按置信度降序排序，置信度相同时按输入顺序，保证结果可复现；
2. 每个预测框贪心选择 IoU 最大、且尚未被占用的真值框；
3. 最大 IoU 必须 ≥ ``iou_threshold`` 才算命中，否则记为误报；
4. 置信度低于 ``score_threshold`` 的预测框直接丢弃，不参与匹配。

输入记录的结构（一图一条，坐标一律是像素 xyxy）::

    {
        "image": "val-001.jpg",
        "gt":   [{"cls": 0, "box": [10, 20, 60, 80]}],
        "pred": [{"cls": 1, "conf": 0.73, "box": [12, 22, 58, 79]}],
    }

本文件只依赖标准库，可以在没有 PyTorch / Ultralytics 的机器上跑单测。
"""

from __future__ import annotations

from typing import Any, Iterable, Mapping, Sequence


def iou(box_a: Sequence[float], box_b: Sequence[float]) -> float:
    """两个 xyxy 框的 IoU；退化框（宽或高为 0）按 0 处理。"""
    ax1, ay1, ax2, ay2 = _box(box_a)
    bx1, by1, bx2, by2 = _box(box_b)
    width = min(ax2, bx2) - max(ax1, bx1)
    height = min(ay2, by2) - max(ay1, by1)
    if width <= 0 or height <= 0:
        return 0.0
    intersection = width * height
    area_a = (ax2 - ax1) * (ay2 - ay1)
    area_b = (bx2 - bx1) * (by2 - by1)
    union = area_a + area_b - intersection
    if union <= 0:
        return 0.0
    return intersection / union


def _box(box: Sequence[float]) -> tuple[float, float, float, float]:
    if len(box) != 4:
        raise ValueError(f"框需要 4 个坐标（x1, y1, x2, y2），收到 {list(box)!r}")
    x1, y1, x2, y2 = (float(value) for value in box)
    if x2 < x1 or y2 < y1:
        raise ValueError(f"框坐标顺序错误（要求 x1≤x2、y1≤y2）：{list(box)!r}")
    return x1, y1, x2, y2


def _cls(value: Any, num_classes: int) -> int:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"类别 id 必须是整数，收到 {value!r}")
    index = int(value)
    if index != float(value):
        raise ValueError(f"类别 id 必须是整数，收到 {value!r}")
    if not 0 <= index < num_classes:
        raise ValueError(f"类别 id {index} 超出 [0, {num_classes - 1}]")
    return index


def confusion_matrix(
    records: Iterable[Mapping[str, Any]],
    num_classes: int,
    *,
    iou_threshold: float = 0.5,
    score_threshold: float = 0.0,
) -> list[list[int]]:
    """把逐图记录汇总成 ``(num_classes + 1) × (num_classes + 1)`` 混淆矩阵。"""
    if num_classes <= 0:
        raise ValueError("num_classes 必须为正整数")
    if not 0.0 < iou_threshold <= 1.0:
        raise ValueError(f"iou_threshold 必须在 (0, 1] 内，收到 {iou_threshold}")
    if not 0.0 <= score_threshold < 1.0:
        raise ValueError(f"score_threshold 必须在 [0, 1) 内，收到 {score_threshold}")

    background = num_classes
    size = num_classes + 1
    matrix = [[0 for _ in range(size)] for _ in range(size)]

    for record in records:
        gts = list(record.get("gt") or [])
        preds = [
            pred
            for pred in (record.get("pred") or [])
            if float(pred.get("conf", 0.0)) >= score_threshold
        ]
        # 置信度降序；同分按输入顺序，避免浮点排序不稳定导致矩阵抖动。
        ordered = sorted(
            enumerate(preds), key=lambda item: (-float(item[1].get("conf", 0.0)), item[0])
        )
        used = [False] * len(gts)

        for _, pred in ordered:
            best_index = -1
            best_iou = 0.0
            for index, gt in enumerate(gts):
                if used[index]:
                    continue
                value = iou(pred["box"], gt["box"])
                if value > best_iou:
                    best_index, best_iou = index, value
            if best_index >= 0 and best_iou >= iou_threshold:
                used[best_index] = True
                matrix[_cls(gts[best_index]["cls"], num_classes)][
                    _cls(pred["cls"], num_classes)
                ] += 1
            else:
                matrix[background][_cls(pred["cls"], num_classes)] += 1

        for index, gt in enumerate(gts):
            if not used[index]:
                matrix[_cls(gt["cls"], num_classes)][background] += 1

    return matrix


def matrices_at_thresholds(
    records: Iterable[Mapping[str, Any]],
    num_classes: int,
    *,
    iou_threshold: float = 0.5,
    thresholds: Sequence[float],
) -> dict[float, list[list[int]]]:
    """一次匹配，算出多个置信度阈值下的混淆矩阵。

    为什么能一次算完：预测框按置信度降序处理，阈值 t 只是**保留前缀**。某个预测框
    能看到哪些真值，只由比它更早（置信度更高）的预测框决定，而那些预测框在更高阈值
    下同样保留，所以贪心匹配的结果对前缀是稳定的。这意味着阈值扫描不需要把 19 个
    阈值各匹配一遍——在 3400 张测试图上这是 19 倍的差距。
    """
    ordered = sorted(float(value) for value in thresholds)
    for value in ordered:
        if not 0.0 <= value < 1.0:
            raise ValueError(f"阈值必须在 [0, 1) 内，收到 {value}")
    if not 0.0 < iou_threshold <= 1.0:
        raise ValueError(f"iou_threshold 必须在 (0, 1] 内，收到 {iou_threshold}")

    # 第一遍：全量贪心匹配，记录每个预测框的结局（命中哪个真值，或 -1）。
    plans: list[tuple[list[Mapping[str, Any]], list[tuple[float, int, int]], int]] = []
    background = num_classes
    for record in records:
        gts = list(record.get("gt") or [])
        preds = sorted(
            enumerate(record.get("pred") or []),
            key=lambda item: (-float(item[1].get("conf", 0.0)), item[0]),
        )
        used = [False] * len(gts)
        outcomes: list[tuple[float, int, int]] = []
        for _, pred in preds:
            best_index = -1
            best_iou = 0.0
            for index, gt in enumerate(gts):
                if used[index]:
                    continue
                value = iou(pred["box"], gt["box"])
                if value > best_iou:
                    best_index, best_iou = index, value
            pred_class = _cls(pred["cls"], num_classes)
            if best_index >= 0 and best_iou >= iou_threshold:
                used[best_index] = True
                outcomes.append((float(pred.get("conf", 0.0)), pred_class, best_index))
            else:
                outcomes.append((float(pred.get("conf", 0.0)), pred_class, -1))
        plans.append((gts, outcomes, len(gts)))

    result: dict[float, list[list[int]]] = {}
    for threshold in ordered:
        size = num_classes + 1
        matrix = [[0 for _ in range(size)] for _ in range(size)]
        for gts, outcomes, _ in plans:
            taken = [False] * len(gts)
            for conf, pred_class, gt_index in outcomes:
                if conf < threshold:
                    continue
                if gt_index >= 0:
                    taken[gt_index] = True
                    matrix[_cls(gts[gt_index]["cls"], num_classes)][pred_class] += 1
                else:
                    matrix[background][pred_class] += 1
            for index, gt in enumerate(gts):
                if not taken[index]:
                    matrix[_cls(gt["cls"], num_classes)][background] += 1
        result[threshold] = matrix
    return result


def counts(records: Iterable[Mapping[str, Any]], score_threshold: float = 0.0) -> dict[str, int]:
    """统计参与匹配的真值框、预测框和图像数，方便报告里写样本量。"""
    images = 0
    gt_total = 0
    pred_total = 0
    for record in records:
        images += 1
        gt_total += len(record.get("gt") or [])
        pred_total += sum(
            1
            for pred in (record.get("pred") or [])
            if float(pred.get("conf", 0.0)) >= score_threshold
        )
    return {"images": images, "gt": gt_total, "predictions": pred_total}
