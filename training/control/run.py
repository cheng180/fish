"""控制程序：统一调度四个功能模块。

设计要点（隔离 / 解耦）：

- 每个功能模块是一个主文件夹，对外只暴露 ``api.py`` 里的统一接口；
- 模块之间**不互相 import**，跨模块动作由本控制程序调用接口完成；
- 新增模块只需在 ``MODULES`` 里注册代号和模块路径，控制程序不需要改调度逻辑。

用法：

    python training/control/run.py --list
    python training/control/run.py --module cls --action describe
    python training/control/run.py --module cls --action dry-run
    python training/control/run.py --module det --action train --config training/modules/detection/configs/exp-002-fish-species-detect.yaml
    python training/control/run.py --module seg --action dry-run
    python training/control/run.py --module seg --action train --override train.device=0
    python training/control/run.py --module cls --action evaluate --weights runs/cls/exp-001/weights/best.pt
    python training/control/run.py --module cls --action train --override train.epochs=20
"""

from __future__ import annotations

import argparse
import importlib
import json
import sys
from pathlib import Path
from typing import Any

TRAINING_ROOT = Path(__file__).resolve().parents[1]
if str(TRAINING_ROOT) not in sys.path:
    sys.path.insert(0, str(TRAINING_ROOT))

# Windows 控制台默认不是 UTF-8，中文元信息会乱码；这里显式切一次。
if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:  # pragma: no cover - 老终端不支持时忽略
        pass

#: 模块代号 → 模块接口路径。新增功能模块只改这张表。
MODULES: dict[str, str] = {
    "cls": "modules.classification.api",     # 活鱼死鱼二分类（姜瀚镇）
    "det": "modules.detection.api",          # 十类淡水鱼种目标检测（刘浩洋）
    "seg": "modules.segmentation.api",       # 十二类鱼种实例分割（刘浩洋，潘禹恒协作）
    "underwater": "modules.underwater.api",  # 水下数据（潘禹恒，接口声明）
}

#: 每个模块接口必须提供的符号，缺一个就算不合规。
REQUIRED_API = ("MODULE", "TITLE", "OWNER", "TASK", "describe", "load_config", "train", "evaluate", "export")
SUPPORTED_TASKS = frozenset({"detect", "segment", "data"})


def load_module(name: str) -> Any:
    """按代号动态加载模块接口，并校验接口完整性。"""
    if name not in MODULES:
        raise SystemExit(f"未知模块 {name!r}，可用模块：{', '.join(sorted(MODULES))}")
    module = importlib.import_module(MODULES[name])
    missing = [symbol for symbol in REQUIRED_API if not hasattr(module, symbol)]
    if missing:
        raise SystemExit(f"模块 {name!r} 缺少接口：{', '.join(missing)}")
    if module.MODULE != name:
        raise SystemExit(f"模块 {name!r} 的 MODULE 字段是 {module.MODULE!r}，与注册代号不一致")
    if module.TASK not in SUPPORTED_TASKS:
        raise SystemExit(
            f"模块 {name!r} 的 TASK 字段是 {module.TASK!r}，只能是 {sorted(SUPPORTED_TASKS)}"
        )
    return module


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="训练模块控制程序：按模块代号调用各模块接口，模块之间不互相 import",
    )
    parser.add_argument("--list", action="store_true", help="列出已注册模块及其状态")
    parser.add_argument("--module", choices=sorted(MODULES), help="模块代号")
    parser.add_argument(
        "--action",
        choices=["describe", "dry-run", "train", "evaluate", "export"],
        default="describe",
        help="要执行的动作",
    )
    parser.add_argument("--config", default=None, help="配置路径；不传用模块默认配置")
    parser.add_argument(
        "--override",
        action="append",
        default=[],
        metavar="KEY=VALUE",
        help="覆盖配置字段，可重复，例如 --override train.epochs=20",
    )
    parser.add_argument("--weights", default=None, help="evaluate/export 用的权重路径")
    parser.add_argument("--output", default=None, help="export 输出路径")
    parser.add_argument("--split", default=None, help="evaluate 用的数据划分")
    return parser


def list_modules() -> int:
    rows = []
    for name in sorted(MODULES):
        module = load_module(name)
        info = module.describe()
        rows.append(info)
    print(json.dumps(rows, ensure_ascii=False, indent=2))
    return 0


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)

    if args.list:
        return list_modules()
    if not args.module:
        raise SystemExit("需要 --module，或用 --list 查看可用模块")

    module = load_module(args.module)

    if args.action == "describe":
        print(json.dumps(module.describe(), ensure_ascii=False, indent=2))
        return 0

    config = module.load_config(args.config, args.override)

    if args.action == "dry-run":
        # 训练模块的配置用内核的 dump_config 打印；数据模块（underwater）不自带 fish_train，
        # 这里退回它自己的 to_dict()，避免 dry-run 因为「找不到框架」直接崩。
        try:
            from fish_train.config import dump_config  # 共享框架只读使用
        except ModuleNotFoundError:
            import yaml

            print(yaml.safe_dump(config.to_dict(), allow_unicode=True, sort_keys=False))
        else:
            print(dump_config(config))
        return 0

    if args.action == "train":
        print(json.dumps(module.train(config), ensure_ascii=False, indent=2, default=str))
        return 0

    if args.action == "evaluate":
        if not args.weights:
            raise SystemExit("evaluate 需要 --weights")
        print(
            json.dumps(
                module.evaluate(config, args.weights, args.split),
                ensure_ascii=False,
                indent=2,
                default=str,
            )
        )
        return 0

    if args.action == "export":
        if not args.weights:
            raise SystemExit("export 需要 --weights")
        print(
            json.dumps(
                module.export(args.weights, args.output),
                ensure_ascii=False,
                indent=2,
                default=str,
            )
        )
        return 0

    raise SystemExit(f"未支持的动作：{args.action}")


if __name__ == "__main__":
    raise SystemExit(main())
