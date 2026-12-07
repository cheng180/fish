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

from .aggregate import build as build_aggregate
from .aggregate import write as write_aggregate
from .collect import load_records
from .dataset import read_data_yaml
from .model_card import build_card, write_card
from .export_predictions import (
    build_frames,
    load_thresholds,
    predict_directory,
    summarize as summarize_frames,
    write_outputs as write_frame_outputs,
)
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
        label_map=_parse_label_map(args.label_map),
    )
    print(json.dumps(manifest, ensure_ascii=False, indent=2))
    if not manifest["leakage"]["clean"]:
        print("错误：分组划分仍有跨集合泄漏，见 manifest.leakage", file=sys.stderr)
        return 1
    return 0


def _parse_label_map(text: str) -> dict[int, int]:
    """``"0:1,1:0"`` → ``{0: 1, 1: 0}``；传 "none" 表示不重映射。"""
    if text.strip().lower() == "none":
        return {}
    mapping: dict[int, int] = {}
    for item in text.split(","):
        key, _, value = item.partition(":")
        mapping[int(key)] = int(value)
    return mapping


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


def _export_predictions(args: argparse.Namespace) -> int:
    thresholds = load_thresholds(
        args.metrics,
        dead=args.dead_threshold,
        live=args.live_threshold,
        low=args.low_threshold,
    )
    if args.records:
        records = load_records(args.records)
    elif args.weights and args.source:
        records = predict_directory(
            args.weights, args.source,
            imgsz=args.imgsz, device=args.device, conf=args.conf, iou=args.iou,
        )
    else:
        raise SystemExit("需要 --records，或同时给 --weights 与 --source")
    report = build_frames(
        records, args.classes,
        thresholds, job_id=args.job_id, attempt_id=args.attempt_id,
    )
    paths = write_frame_outputs(report, args.out, fmt=args.format)
    print(json.dumps({"counts": summarize_frames(report), "paths": paths}, ensure_ascii=False, indent=2))
    return 0


def _export_model(args: argparse.Namespace) -> int:
    from modules.classification import api

    thresholds = load_thresholds(
        args.metrics,
        dead=args.dead_threshold,
        live=args.live_threshold,
        low=args.low_threshold,
    )
    info = api.export(
        args.weights, args.out,
        imgsz=args.imgsz, opset=args.opset, dynamic=args.dynamic,
    )
    card = build_card(
        model_id=args.model_id,
        classes=args.classes,
        imgsz=args.imgsz,
        onnx=info,
        weights_path=args.weights,
        thresholds=thresholds,
        metrics_path=args.metrics,
    )
    card_path = args.card or str(Path(args.out).with_suffix(".card.json"))
    written = write_card(card, card_path)
    print(json.dumps({"onnx": info, "card": str(written)}, ensure_ascii=False, indent=2))
    return 0


def _aggregate(args: argparse.Namespace) -> int:
    report = build_aggregate(args.prefix)
    paths = write_aggregate(report, args.out)
    print(report["markdown"])
    print(json.dumps(paths, ensure_ascii=False, indent=2))
    return 0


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
    grouped.add_argument(
        "--label-map", default="0:1,1:0",
        help='源类别→团队类别，默认 "0:1,1:0"（Dead→dead_fish, Live→live_fish）；"none" 表示原样复制',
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

    export_model = sub.add_parser(
        "export-model", help="导出 ONNX 并生成模型卡（类别/阈值/哈希），交给 model-service"
    )
    export_model.add_argument("--weights", required=True)
    export_model.add_argument("--out", required=True, help="ONNX 输出路径")
    export_model.add_argument("--metrics", default=None, help="cls-metrics.json（读分类别阈值）")
    export_model.add_argument("--dead-threshold", type=float, default=None)
    export_model.add_argument("--live-threshold", type=float, default=None)
    export_model.add_argument("--low-threshold", type=float, default=0.10)
    export_model.add_argument("--model-id", required=True, help="例如 cls-exp006-seed0")
    export_model.add_argument("--classes", nargs="+", default=["live_fish", "dead_fish"])
    export_model.add_argument("--imgsz", type=int, default=416)
    export_model.add_argument("--opset", type=int, default=17)
    export_model.add_argument("--dynamic", action="store_true")
    export_model.add_argument("--card", default=None, help="模型卡路径，默认与 ONNX 同名 .card.json")
    export_model.set_defaults(func=_export_model)

    export_pred = sub.add_parser(
        "export-predictions", help="导出固定样例逐帧预测（交接给 model-service）"
    )
    export_pred.add_argument("--records", default=None, help="evaluate 落盘的 cls-records.jsonl")
    export_pred.add_argument("--weights", default=None, help="在线模式的权重")
    export_pred.add_argument("--source", default=None, help="在线模式的固定样例图像目录")
    export_pred.add_argument("--metrics", default=None, help="cls-metrics.json（读分类别阈值）")
    export_pred.add_argument("--dead-threshold", type=float, default=None)
    export_pred.add_argument("--live-threshold", type=float, default=None)
    export_pred.add_argument("--low-threshold", type=float, default=0.10)
    export_pred.add_argument("--job-id", default="sample-job")
    export_pred.add_argument("--attempt-id", default="sample-attempt")
    export_pred.add_argument("--out", required=True, help="输出目录")
    export_pred.add_argument("--format", choices=["json", "csv", "both"], default="both")
    export_pred.add_argument("--imgsz", type=int, default=416)
    export_pred.add_argument("--device", default="0")
    export_pred.add_argument("--conf", type=float, default=0.10)
    export_pred.add_argument("--iou", type=float, default=0.6)
    export_pred.add_argument("--classes", nargs="+", default=["live_fish", "dead_fish"])
    export_pred.set_defaults(func=_export_predictions)

    aggregate = sub.add_parser("aggregate", help="汇总多次训练（多种子）的指标")
    aggregate.add_argument(
        "--prefix", action="append", required=True,
        help="run 前缀，例如 runs/exp-006-seed0（可重复传多次）",
    )
    aggregate.add_argument("--out", required=True, help="输出目录")
    aggregate.set_defaults(func=_aggregate)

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
