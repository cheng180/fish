"""``cls`` 模块的命令行：分组划分、泄漏检查、离线重算报告。

训练和评估入口仍然是 ``training/control/run.py``（模块只暴露 ``api.py``）；
这个 CLI 只做两件控制程序不负责的事：

1. 把原始 RAS-MortDB 包按「桶号 + 日期」重划分成防泄漏数据集；
2. 拿评估时落盘的 ``cls-records.jsonl`` 在没有 GPU 的机器上重算报告。

用法（在 ``training/`` 目录下执行）::

    python -m modules.classification.src.cli build-grouped \\
        --source /content/RAS-MortDB-v1.1.0 --out /content/fish/data/ras-mortdb-grouped

    python -m modules.classification.src.cli check-leakage \\
        --data /content/fish/data/ras-mortdb-grouped/data.yaml

    python -m modules.classification.src.cli report \\
        --records runs/cls/exp-002-val/cls-eval/cls-records.jsonl \\
        --out /tmp/cls-report
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Sequence

from .collect import load_records
from .dataset import read_data_yaml
from .preflight import build_preflight, summarize
from .report import build_report, write_outputs
from .split_builder import (
    DEFAULT_GROUP_PATTERN,
    DEFAULT_RATIOS,
    check_leakage,
    write_grouped_dataset,
)


def _build_grouped(args: argparse.Namespace) -> int:
    manifest = write_grouped_dataset(
        args.source,
        args.out,
        classes=tuple(args.classes),
        seed=args.seed,
        ratios=tuple(args.ratios),
        pattern=args.group_regex,
        link=args.link,
    )
    print(json.dumps(manifest, ensure_ascii=False, indent=2))
    if not manifest["leakage"]["clean"]:
        print("错误：分组划分仍有跨集合泄漏，见 manifest.leakage", file=sys.stderr)
        return 1
    return 0


def _check_leakage(args: argparse.Namespace) -> int:
    target = Path(args.data)
    if target.is_file():
        root = Path(read_data_yaml(target)["path"])
    elif target.is_dir():
        root = target
    else:
        raise SystemExit(f"{target} 既不是 data.yaml 也不是目录")
    report = check_leakage(root, pattern=args.group_regex)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["clean"] else 1


def _preflight(args: argparse.Namespace) -> int:
    groups = {"total": args.expected_groups}
    result = build_preflight(
        args.data, config_path=args.config, groups=groups, pattern=args.group_regex
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))
    print(summarize(result))
    return 0 if result["ok"] else 1


def _report(args: argparse.Namespace) -> int:
    records = load_records(args.records)
    base: dict[str, Any] = {"split": args.split, "box": {}}
    if args.base:
        base = json.loads(Path(args.base).read_text(encoding="utf-8"))
    class_names: Sequence[str] = tuple(args.classes)
    report = build_report(base, records, class_names)
    paths = write_outputs(report, args.out)
    print(json.dumps(paths, ensure_ascii=False, indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="cls 模块：分组划分 / 泄漏检查 / 离线报告")
    sub = parser.add_subparsers(dest="command", required=True)

    grouped = sub.add_parser("build-grouped", help="按桶号+日期整组重划分并写 YOLO 目录")
    grouped.add_argument("--source", required=True, help="解压后的原始包根目录（含 dataset/）")
    grouped.add_argument("--out", required=True, help="输出目录")
    grouped.add_argument("--seed", type=int, default=0)
    grouped.add_argument("--ratios", nargs=3, type=float, default=list(DEFAULT_RATIOS))
    grouped.add_argument("--group-regex", default=DEFAULT_GROUP_PATTERN)
    grouped.add_argument("--classes", nargs="+", default=["live_fish", "dead_fish"])
    grouped.add_argument(
        "--link", default="auto", choices=["auto", "symlink", "hardlink", "copy"]
    )
    grouped.set_defaults(func=_build_grouped)

    leakage = sub.add_parser("check-leakage", help="检查弱口径与强口径是否跨集合")
    leakage.add_argument("--data", required=True, help="data.yaml 或数据集根目录")
    leakage.add_argument("--group-regex", default=DEFAULT_GROUP_PATTERN)
    leakage.set_defaults(func=_check_leakage)

    preflight = sub.add_parser("preflight", help="训练前自检：环境/数据/泄漏/配置")
    preflight.add_argument("--data", required=True, help="分组数据集的 data.yaml")
    preflight.add_argument("--config", default=None, help="训练配置 yaml，可选但推荐")
    preflight.add_argument("--expected-groups", type=int, default=52)
    preflight.add_argument("--group-regex", default=DEFAULT_GROUP_PATTERN)
    preflight.set_defaults(func=_preflight)

    report = sub.add_parser("report", help="用落盘的逐图记录重算报告")
    report.add_argument("--records", required=True, help="cls-records.jsonl")
    report.add_argument("--out", required=True, help="输出目录")
    report.add_argument("--split", default="val")
    report.add_argument("--base", default=None, help="框架评估 JSON（eval-2.0），可选")
    report.add_argument("--classes", nargs="+", default=["live_fish", "dead_fish"])
    report.set_defaults(func=_report)
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
