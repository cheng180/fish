"""把一次评估拼成交付物：``cls-metrics.json`` + ``cls-report.md`` + 两张 PNG。

一份报告只回答四个问题，顺序固定：

1. **Ultralytics 的 mAP**：与 EXP-001 和 seg 模块保持同一口径，不重算；
2. **工作点**：置信度阈值取多少、这个阈值下两类别的 P/R/F1 和死鱼误报漏报；
3. **阈值曲线**：阈值从 0.05 扫到 0.95，报告表和 PNG 图都在；
4. **场景分层**：按密度 / 死亡率 / 亮度 / 对比度 / 清晰度分桶后的指标。

报告里的 ``cuts`` 是从当前划分的图像统计量标定出来的，写进 JSON，换数据集时能看出
切点变过；``operatingPoint.policy`` 记录选点规则，避免「阈值是拍出来的」。

本文件不 import ultralytics，入参就是 ``collect.collect_predictions`` 产出的记录，
所以可以只用缓存记录重算报告，不需要 GPU。
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Mapping, Sequence

from .dataset import dataset_summary
from .matching import confusion_matrix, counts
from .metrics import calculate_metrics
from .plotting import PALETTE, Axes
from .stratify import DIMENSIONS, calibrate_cuts, stratify
from .sweep import (
    DEFAULT_IOU,
    DEFAULT_RECALL_TARGET,
    DEFAULT_THRESHOLDS,
    build_sweep,
)

SCHEMA_VERSION = "cls-eval-1.0"


def _now() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def build_report(
    base: Mapping[str, Any],
    records: Sequence[Mapping[str, Any]],
    classes: Sequence[str],
    *,
    iou_threshold: float = DEFAULT_IOU,
    thresholds: Sequence[float] = DEFAULT_THRESHOLDS,
    recall_target: float = DEFAULT_RECALL_TARGET,
    cuts: Mapping[str, float] | None = None,
) -> dict[str, Any]:
    """组装评估报告；``base`` 是 ``fish_train.engine.evaluate`` 的返回值。"""
    class_names = tuple(classes)
    if not class_names:
        raise ValueError("classes 不能为空")
    if not records:
        raise ValueError("records 为空，没有可评估的图像")

    quality = [record["quality"] for record in records if record.get("quality")]
    resolved_cuts = dict(cuts) if cuts else calibrate_cuts(quality) if quality else {}

    sweep = build_sweep(
        records,
        class_names,
        thresholds=thresholds,
        iou_threshold=iou_threshold,
        recall_target=recall_target,
    )
    operating = sweep["operatingPoint"]
    operating_threshold = float(operating["threshold"])

    matrix_at_point = confusion_matrix(
        records,
        len(class_names),
        iou_threshold=iou_threshold,
        score_threshold=operating_threshold,
    )
    stats_at_point = calculate_metrics(matrix_at_point, class_names)

    # 采集阶段只用 0.001 的下限过滤；这里再给一份「不过业务阈值」的矩阵，
    # 方便和 Ultralytics val 的混淆矩阵对照（它同样不设业务阈值）。
    matrix_all = confusion_matrix(records, len(class_names), iou_threshold=iou_threshold)
    stats_all = calculate_metrics(matrix_all, class_names)

    strata = stratify(
        records,
        class_names,
        iou_threshold=iou_threshold,
        score_threshold=operating_threshold,
        cuts=resolved_cuts,
    )

    box = (base.get("box") or {}) if isinstance(base, Mapping) else {}
    report: dict[str, Any] = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": _now(),
        "split": base.get("split") if isinstance(base, Mapping) else None,
        "classes": list(class_names),
        "iouThreshold": float(iou_threshold),
        "source": {
            "weights": base.get("weights") if isinstance(base, Mapping) else None,
            "valOutputDir": base.get("valOutputDir") if isinstance(base, Mapping) else None,
            "ultralyticsSchema": base.get("schemaVersion") if isinstance(base, Mapping) else None,
        },
        "counts": counts(records),
        "dataset": dataset_summary(records, class_names),
        "ultralytics": {
            "map50": box.get("map50"),
            "map50_95": box.get("map50_95"),
            "map75": box.get("map75"),
            "precision": box.get("precision"),
            "recall": box.get("recall"),
            "perClassMap50_95": box.get("perClass"),
        },
        "operatingPoint": operating,
        "confusion": {
            "atOperatingPoint": {
                "scoreThreshold": operating_threshold,
                "matrix": matrix_at_point,
                "perClass": stats_at_point["perClass"],
                "deadFish": stats_at_point.get("deadFish"),
            },
            "allPredictions": {
                "scoreThreshold": 0.0,
                "matrix": matrix_all,
                "perClass": stats_all["perClass"],
                "deadFish": stats_all.get("deadFish"),
            },
        },
        "sweep": {
            "iouThreshold": sweep["iouThreshold"],
            "thresholds": sweep["thresholds"],
            "points": sweep["points"],
        },
        "strata": strata,
        "cuts": resolved_cuts,
        "limitations": [
            "场景分层是代理指标（亮度/对比度/清晰度/密度/大小）+ 数据集自带死亡率口径，不是人工场景标注",
            "遮挡、静止、反光三个维度需要时序或人工标注，本报告未覆盖",
            "指标只在当前划分上有效；换池、换日期的泛化要另做防泄漏划分对照实验",
        ],
    }
    return report


def _f(value: Any, digits: int = 4) -> str:
    if value is None:
        return "n/a"
    try:
        return f"{float(value):.{digits}f}"
    except (TypeError, ValueError):
        return str(value)


def _class_table(per_class: Mapping[str, Mapping[str, Any]]) -> list[str]:
    lines = [
        "| 类别 | TP | FP | FN | Precision | Recall | F1 |",
        "|---|---|---|---|---|---|---|",
    ]
    for name, stats in per_class.items():
        lines.append(
            "| `{name}` | {tp} | {fp} | {fn} | {p} | {r} | {f1} |".format(
                name=name,
                tp=stats.get("tp"),
                fp=stats.get("fp"),
                fn=stats.get("fn"),
                p=_f(stats.get("precision")),
                r=_f(stats.get("recall")),
                f1=_f(stats.get("f1")),
            )
        )
    return lines


def to_markdown(report: Mapping[str, Any]) -> str:
    """把报告渲染成 Markdown（工作报告里可以直接引用这张表）。"""
    classes = list(report["classes"])
    lines: list[str] = [
        f"# cls 评估报告（`{report.get('split')}`）",
        "",
        f"- schema：`{report['schemaVersion']}`，生成时间：{report['generatedAt']}",
        f"- IoU 匹配阈值：{_f(report['iouThreshold'], 2)}",
        f"- 类别顺序：{', '.join(f'`{name}`' for name in classes)}",
    ]
    weights = (report.get("source") or {}).get("weights") or {}
    if weights:
        lines.append(
            f"- 权重：`{weights.get('path')}`，SHA256 `{weights.get('sha256') or 'n/a'}`"
        )

    data = (report.get("dataset") or {})
    lines += [
        "",
        "## 1. 数据与样本量",
        "",
        f"- 图像 {data.get('images')} 张，空标注 {data.get('emptyLabels')} 张",
        "- 真值框："
        + "、".join(
            f"`{name}` {count}" for name, count in (data.get("boxesByClass") or {}).items()
        ),
    ]

    ultra = report.get("ultralytics") or {}
    lines += [
        "",
        "## 2. Ultralytics 汇总指标（与 EXP-001 / seg 同口径）",
        "",
        "| mAP50 | mAP50-95 | mAP75 | Precision | Recall |",
        "|---|---|---|---|---|",
        f"| {_f(ultra.get('map50'))} | {_f(ultra.get('map50_95'))} | {_f(ultra.get('map75'))} | "
        f"{_f(ultra.get('precision'))} | {_f(ultra.get('recall'))} |",
        "",
        "类别级 mAP50-95："
        + "、".join(
            f"`{name}` {_f(value)}"
            for name, value in (ultra.get("perClassMap50_95") or {}).items()
        ),
    ]

    operating = report.get("operatingPoint") or {}
    point = (report.get("confusion") or {}).get("atOperatingPoint") or {}
    lines += [
        "",
        "## 3. 工作点与类别级指标",
        "",
        f"- 阈值：**{_f(operating.get('threshold'), 2)}**"
        f"（{operating.get('class')} recall 目标 {operating.get('recallTarget')}，"
        f"可行：{'是' if operating.get('feasible') else '否'}）",
        f"- 选点规则：{operating.get('policy')}",
        "",
        "| 类别 | 选点规则 | 阈值 | Precision | Recall | F1 |",
        "|---|---|---|---|---|---|",
    ] + [
        (
            f"| `{name}` | {'dead recall 目标' if name == 'dead_fish' else 'F1 最大'} | "
            f"{_f(point.get('threshold'), 2)} | {_f(point.get('precision'))} | "
            f"{_f(point.get('recall'))} | {_f(point.get('f1'))} |"
        )
        for name, point in (
            ((report.get("sweep") or {}).get("perClassOperatingPoint") or {}).items()
        )
    ] + [
        "",
        "- 对照（不看 recall 约束的 F1 最大点）：阈值 "
        f"**{_f((report.get('sweep') or {}).get('f1Optimal', {}).get('threshold'), 2)}**，"
        f"precision {_f((report.get('sweep') or {}).get('f1Optimal', {}).get('precision'))}，"
        f"recall {_f((report.get('sweep') or {}).get('f1Optimal', {}).get('recall'))}，"
        f"F1 {_f((report.get('sweep') or {}).get('f1Optimal', {}).get('f1'))}",
        "",
        *_class_table(point.get("perClass") or {}),
    ]

    dead = point.get("deadFish") or {}
    if dead:
        lines += [
            "",
            "### 死鱼专项（工作点）",
            "",
            "| 活鱼判死（误报） | 死鱼判活 | 死鱼漏检 | 死鱼误检 | 死鱼漏报 |",
            "|---|---|---|---|---|",
            f"| {dead.get('livePredictedAsDead')} | {dead.get('deadPredictedAsLive')} | "
            f"{dead.get('deadMissed')} | {dead.get('falsePositives')} | "
            f"{dead.get('falseNegatives')} |",
        ]

    points = (report.get("sweep") or {}).get("points") or []
    lines += [
        "",
        "## 4. 阈值扫描",
        "",
        "| 阈值 | 死鱼 P | 死鱼 R | 死鱼 F1 | 活鱼 P | 活鱼 R | 活鱼 F1 | 活鱼判死 | 死鱼判活 | 死鱼漏检 |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for row in points:
        per_class = row.get("perClass") or {}
        dead_point = row.get("deadFish") or {}
        marker = " ◀" if abs(float(row["threshold"]) - float(operating.get("threshold") or -1)) < 1e-9 else ""
        dead_stats = per_class.get("dead_fish") or {}
        live_stats = per_class.get("live_fish") or {}
        lines.append(
            f"| {_f(row['threshold'], 2)}{marker} | {_f(dead_stats.get('precision'))} | "
            f"{_f(dead_stats.get('recall'))} | {_f(dead_stats.get('f1'))} | "
            f"{_f(live_stats.get('precision'))} | {_f(live_stats.get('recall'))} | "
            f"{_f(live_stats.get('f1'))} | {dead_point.get('livePredictedAsDead')} | "
            f"{dead_point.get('deadPredictedAsLive')} | {dead_point.get('deadMissed')} |"
        )

    strata = report.get("strata") or {}
    lines += [
        "",
        "## 5. 场景分层",
        "",
        f"- 切点（由本划分标定）：`{json.dumps(strata.get('cuts') or {}, ensure_ascii=False)}`",
        f"- 说明：{strata.get('note')}",
        "- 读法：空帧分层的 P/R 显示 0 是「无真值」导致的，真正要看的是「死鱼误报」列（FP 计数）",
    ]
    for dimension in strata.get("dimensions") or []:
        lines += [
            "",
            f"### {dimension['dimension']}",
            "",
            "| 分层 | 图像 | 死鱼 P | 死鱼 R | 死鱼 F1 | 死鱼误报 | 活鱼 P | 活鱼 R |",
            "|---|---|---|---|---|---|---|---|",
        ]
        for row in dimension.get("strata") or []:
            per_class = row.get("perClass") or {}
            dead_stats = per_class.get("dead_fish") or {}
            live_stats = per_class.get("live_fish") or {}
            lines.append(
                f"| {row['name']} | {row.get('images')} | {_f(dead_stats.get('precision'))} | "
                f"{_f(dead_stats.get('recall'))} | {_f(dead_stats.get('f1'))} | "
                f"{dead_stats.get('fp')} | {_f(live_stats.get('precision'))} | "
                f"{_f(live_stats.get('recall'))} |"
            )

    lines += [
        "",
        "## 6. 口径与限制",
        "",
    ]
    lines += [f"- {item}" for item in report.get("limitations") or []]
    lines.append("")
    return "\n".join(lines)


def plot_curves(report: Mapping[str, Any], path: str | Path) -> Path:
    """阈值扫描曲线：两类别的 P/R/F1 都在一张图上。"""
    points = (report.get("sweep") or {}).get("points") or []
    if not points:
        raise ValueError("报告里没有阈值扫描结果，无法画图")
    thresholds = [float(row["threshold"]) for row in points]
    series: dict[str, list[float]] = {}
    for name in report["classes"]:
        for metric in ("precision", "recall", "f1"):
            series[f"{name} {metric}"] = [
                float((row.get("perClass") or {}).get(name, {}).get(metric, 0.0))
                for row in points
            ]

    axes = Axes(
        x_range=(min(thresholds), max(thresholds)),
        y_range=(0.0, 1.0),
        x_label="confidence threshold",
        y_label="metric",
        title="cls: precision / recall / F1 vs threshold",
    )
    axes.grid()
    colors = list(PALETTE)
    entries: list[tuple[str, tuple[int, int, int]]] = []
    for index, (label, values) in enumerate(series.items()):
        color = colors[index % len(colors)]
        dashed = " precision" in label
        axes.line(list(zip(thresholds, values)), color, width=3, dashed=dashed)
        entries.append((label, color))
    operating = (report.get("operatingPoint") or {}).get("threshold")
    if operating is not None:
        axes.line(
            [(float(operating), 0.0), (float(operating), 1.0)],
            (90, 90, 90),
            width=2,
            dashed=True,
        )
        entries.append((f"operating point {float(operating):.2f}", (90, 90, 90)))
    axes.legend(entries)
    return axes.save(path)


def plot_strata(report: Mapping[str, Any], path: str | Path) -> Path:
    """死鱼指标按死亡率分层的柱状图（代理分层里最接近业务的一维）。"""
    strata = (report.get("strata") or {}).get("dimensions") or []
    target = next((item for item in strata if item["dimension"] == "mortality"), None)
    if target is None or not target.get("strata"):
        raise ValueError("报告里没有死亡率分层结果，无法画图")
    rows = target["strata"]
    labels = [str(row["name"]) for row in rows]
    recall = [
        float(((row.get("perClass") or {}).get("dead_fish") or {}).get("recall", 0.0))
        for row in rows
    ]
    precision = [
        float(((row.get("perClass") or {}).get("dead_fish") or {}).get("precision", 0.0))
        for row in rows
    ]
    axes = Axes(
        x_range=(0.0, float(len(rows))),
        y_range=(0.0, 1.0),
        x_label="mortality stratum (dataset README buckets)",
        y_label="dead_fish metric",
        title="cls: dead fish recall / precision by mortality stratum",
        categorical=True,
    )
    axes.grid()
    axes.bars(recall, labels, precision)
    axes.legend([("recall", PALETTE[0]), ("precision", PALETTE[1])])
    return axes.save(path)


def write_outputs(report: Mapping[str, Any], out_dir: str | Path) -> dict[str, str]:
    """一次性写出 JSON / Markdown / 两张 PNG，返回路径表。"""
    target = Path(out_dir)
    target.mkdir(parents=True, exist_ok=True)
    json_path = target / "cls-metrics.json"
    json_path.write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    markdown_path = target / "cls-report.md"
    markdown_path.write_text(to_markdown(report), encoding="utf-8")
    paths = {"json": str(json_path), "markdown": str(markdown_path)}
    try:
        paths["curves"] = str(plot_curves(report, target / "cls-curves.png"))
    except ValueError:
        paths["curves"] = ""
    try:
        paths["strata"] = str(plot_strata(report, target / "cls-strata.png"))
    except ValueError:
        paths["strata"] = ""
    return paths


def dimensions_used() -> Sequence[str]:
    """报告覆盖的分层维度，供 README 和设计文档引用。"""
    return DIMENSIONS
