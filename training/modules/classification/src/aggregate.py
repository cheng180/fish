"""多种子汇总：把 N 次训练的 ``cls-eval/cls-metrics.json`` 汇总成均值±标准差。

用法（Colab 或本地都行，不需要 GPU）：

```bash
python -m modules.classification.src.cli aggregate \
  --prefix runs/exp-006-seed0 --prefix runs/exp-006-seed1 --prefix runs/exp-006-seed2 \
  --out runs/exp-006-aggregate
```

每个 ``--prefix`` 对应 Ultralytics 的 run 目录，脚本会去找
``<prefix>-val/cls-eval/cls-metrics.json`` 与 ``<prefix>-test/cls-eval/cls-metrics.json``
（就是 ``evaluate`` 落盘的结构），提取固定的一组指标后算 mean / std / min / max。

只读 JSON，不依赖 torch / ultralytics。
"""

from __future__ import annotations

import json
import statistics
from pathlib import Path
from typing import Any, Mapping, Sequence

#: 汇总哪些指标：键 → (来源 split, 取值路径)。路径用 "a.b.c" 表示嵌套字典。
METRICS: dict[str, tuple[str, str]] = {
    "map50": ("val", "ultralytics.map50"),
    "map50_95": ("val", "ultralytics.map50_95"),
    "live_map50_95": ("val", "ultralytics.perClassMap50_95.live_fish"),
    "dead_map50_95": ("val", "ultralytics.perClassMap50_95.dead_fish"),
    "dead_precision": ("val", "confusion.atOperatingPoint.perClass.dead_fish.precision"),
    "dead_recall": ("val", "confusion.atOperatingPoint.perClass.dead_fish.recall"),
    "dead_false_positives": ("val", "confusion.atOperatingPoint.perClass.dead_fish.fp"),
    "test_map50_95": ("test", "ultralytics.map50_95"),
    "test_dead_map50_95": ("test", "ultralytics.perClassMap50_95.dead_fish"),
    "test_dead_false_positives": ("test", "confusion.atOperatingPoint.perClass.dead_fish.fp"),
}


def _dig(payload: Any, dotted: str) -> Any:
    node = payload
    for part in dotted.split("."):
        if not isinstance(node, Mapping) or part not in node:
            return None
        node = node[part]
    return node


def metrics_path(prefix: str | Path, split: str) -> Path:
    return Path(f"{prefix}-{split}") / "cls-eval" / "cls-metrics.json"


def load_run(prefix: str | Path) -> dict[str, Any]:
    """读一个 run 的 val / test 指标；缺文件时报错并给出期望路径。"""
    row: dict[str, Any] = {"name": Path(prefix).name, "prefix": str(prefix)}
    for split in ("val", "test"):
        path = metrics_path(prefix, split)
        if not path.is_file():
            raise FileNotFoundError(f"{split} 指标不存在：{path}")
        row[split] = json.loads(path.read_text(encoding="utf-8"))
    return row


def flatten(row: Mapping[str, Any]) -> dict[str, float | None]:
    """把一条 run 的指标压成固定列。"""
    flat: dict[str, float | None] = {}
    for name, (split, dotted) in METRICS.items():
        value = _dig(row.get(split) or {}, dotted)
        flat[name] = None if value is None else float(value)
    return flat


def zero_mortality_fp(row: Mapping[str, Any], split: str = "val") -> int | None:
    """``mortality=zero`` 分层的死鱼误报数（EXP-004/005 的重点指标）。"""
    payload = row.get(split) or {}
    for dimension in (payload.get("strata") or {}).get("dimensions") or []:
        if dimension.get("dimension") != "mortality":
            continue
        for stratum in dimension.get("strata") or []:
            if stratum.get("name") == "zero":
                return int((stratum.get("perClass") or {}).get("dead_fish", {}).get("fp", 0))
    return None


def aggregate(rows: Sequence[Mapping[str, Any]]) -> dict[str, dict[str, Any]]:
    """对每个指标算 n / mean / std / min / max；缺失值不参与统计。"""
    if not rows:
        raise ValueError("至少需要一个 run")
    flats = [flatten(row) for row in rows]
    flats_zero = [zero_mortality_fp(row) for row in rows]

    result: dict[str, dict[str, Any]] = {}
    for name in list(METRICS) + ["val_zero_mortality_fp"]:
        values = (
            [float(value) for value in flats_zero if value is not None]
            if name == "val_zero_mortality_fp"
            else [flat[name] for flat in flats if flat[name] is not None]
        )
        if not values:
            result[name] = {"n": 0, "mean": None, "std": None, "min": None, "max": None}
            continue
        result[name] = {
            "n": len(values),
            "mean": statistics.fmean(values),
            "std": statistics.stdev(values) if len(values) > 1 else 0.0,
            "min": min(values),
            "max": max(values),
        }
    return result


def to_markdown(rows: Sequence[Mapping[str, Any]], agg: Mapping[str, Mapping[str, Any]]) -> str:
    """人读表格：先逐 run，再均值±标准差。"""
    header = "| run | " + " | ".join(METRICS) + " | val zero-FP |"
    lines = [header, "|" + "---|" * (len(METRICS) + 2)]
    for row in rows:
        flat = flatten(row)
        cells = [_fmt(flat[name]) for name in METRICS]
        lines.append(f"| {row['name']} | " + " | ".join(cells) + f" | {zero_mortality_fp(row)} |")

    lines += ["", "| 指标 | n | mean | std | min | max |", "|---|---|---|---|---|---|"]
    for name in list(METRICS) + ["val_zero_mortality_fp"]:
        stats = agg[name]
        lines.append(
            f"| {name} | {stats['n']} | {_fmt(stats['mean'])} | {_fmt(stats['std'])} | "
            f"{_fmt(stats['min'])} | {_fmt(stats['max'])} |"
        )
    return "\n".join(lines) + "\n"


def _fmt(value: Any) -> str:
    if value is None:
        return "n/a"
    try:
        return f"{float(value):.4f}"
    except (TypeError, ValueError):
        return str(value)


def build(prefixes: Sequence[str | Path]) -> dict[str, Any]:
    """完整汇总：逐 run 数据 + 统计量 + Markdown。"""
    rows = [load_run(prefix) for prefix in prefixes]
    agg = aggregate(rows)
    return {
        "runs": [
            {"name": row["name"], "prefix": row["prefix"], **flatten(row),
             "val_zero_mortality_fp": zero_mortality_fp(row)}
            for row in rows
        ],
        "aggregate": agg,
        "markdown": to_markdown(rows, agg),
    }


def write(report: Mapping[str, Any], out_dir: str | Path) -> dict[str, str]:
    target = Path(out_dir)
    target.mkdir(parents=True, exist_ok=True)
    json_path = target / "aggregate.json"
    json_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    md_path = target / "aggregate.md"
    md_path.write_text(report["markdown"], encoding="utf-8")
    return {"json": str(json_path), "markdown": str(md_path)}
