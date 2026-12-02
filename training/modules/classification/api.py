"""活鱼死鱼二分类模块（``cls``）的接口实现。

本文件是该模块**唯一对外入口**：其它模块不 import 这里，只有
``training/control/run.py`` 会按模块代号加载并调用下列函数。

目录（**完全自包含**，框架独立维护，不从别的模块引用）：

    training/modules/classification/
    ├─ api.py        本文件：模块接口
    ├─ fish_train/   本模块自带的 YOLO26 训练框架（config/labels/engine/datasets/...）
    ├─ configs/      基线 exp-001-ras-mortdb.yaml + cls-NNN-*.yaml
    ├─ tools/        数据准备工具（RAS-MortDB 转换、smoke 数据、下载）
    └─ README.md

框架导入是**惰性**的（在 train/evaluate/export 里才 import），这样控制程序
``--list`` 只调用 ``describe()`` 时不会加载训练代码，也避免同一进程内与分割模块的
同名 ``fish_train`` 包互相覆盖。

主责（初始建议）：姜瀚镇。框架与基线由刘浩洋提交。
"""

from __future__ import annotations

import importlib
import sys
from pathlib import Path
from typing import Any, Sequence

MODULE = "cls"
TITLE = "活鱼死鱼二分类"
OWNER = "姜瀚镇"
TASK = "detect"
#: 相对 ``training/`` 的默认配置
DEFAULT_CONFIG = "modules/classification/configs/exp-001-ras-mortdb.yaml"

TRAINING_ROOT = Path(__file__).resolve().parents[2]
MODULE_ROOT = Path(__file__).resolve().parent


def _framework() -> tuple[Any, Any, Any, Any]:
    """惰性导入本模块自带的 ``fish_train`` 包。"""
    if str(MODULE_ROOT) not in sys.path:
        sys.path.insert(0, str(MODULE_ROOT))
    from fish_train.config import Config, load_config  # noqa: PLC0415
    from fish_train.engine import evaluate, export_onnx, train  # noqa: PLC0415

    return Config, load_config, train, (evaluate, export_onnx)


def _src(name: str) -> Any:
    """惰性导入本模块的 ``src`` 包（评估、匹配、分层、报告）。

    用全名 ``modules.classification.src.*`` 而不是 ``src.*``：控制程序会在同一进程里
    加载多个模块，三个模块都有 ``src`` 目录，裸名会互相覆盖。
    """
    if str(TRAINING_ROOT) not in sys.path:
        sys.path.insert(0, str(TRAINING_ROOT))
    return importlib.import_module(f"modules.classification.src.{name}")


def describe() -> dict[str, Any]:
    """模块元信息，供控制程序列举和校验。"""
    return {
        "module": MODULE,
        "title": TITLE,
        "owner": OWNER,
        "task": TASK,
        "default_config": str(default_config_path()),
        "configs_dir": str(MODULE_ROOT / "configs"),
        "framework": str(MODULE_ROOT / "fish_train"),
    }


def default_config_path() -> Path:
    return TRAINING_ROOT / DEFAULT_CONFIG


def parse_overrides(overrides: Sequence[str] | None) -> dict[str, str]:
    """把 ``["train.epochs=20", "model.imgsz=640"]`` 解析成映射。"""
    parsed: dict[str, str] = {}
    for item in overrides or []:
        key, separator, value = item.partition("=")
        if not separator:
            raise ValueError(f"覆盖参数必须写成 key=value，收到 {item!r}")
        parsed[key.strip()] = value.strip()
    return parsed


def load_config(
    config_path: str | Path | None = None,
    overrides: Sequence[str] | None = None,
) -> Any:
    _, load, _, _ = _framework()
    path = Path(config_path) if config_path else default_config_path()
    return load(path, parse_overrides(overrides))


def train(config: Any) -> dict[str, Any]:
    """训练二分类模型，返回 run 目录、权重哈希和指标摘要。"""
    _, _, train_fn, _ = _framework()
    return train_fn(config)


def evaluate(config: Any, weights: str | Path, split: str | None = None) -> dict[str, Any]:
    """评估二分类模型，并在框架汇总指标之外补全「可交付」的评估报告。

    分两步，任何一步失败都不吞异常：

    1. ``fish_train.engine.evaluate`` 给出 mAP / P / R（与 EXP-001、seg 同口径）；
    2. 在同一个划分上跑一遍 ``predict``，逐图匹配真值，产出类别级指标、死鱼误报漏报、
       阈值曲线和场景分层，落到 ``<valOutputDir>/cls-eval/``：

       - ``cls-metrics.json``：机器可读的完整报告；
       - ``cls-report.md``：人读摘要（类别表、工作点、扫描表、分层表）；
       - ``cls-curves.png`` / ``cls-strata.png``：可直接作为 PR / 工作报告证据；
       - ``cls-records.jsonl``：逐图真值与预测，用于离线重算报告。

    目录是 ``<output_dir>/<run.name>-<split>/cls-eval/``，按配置推导，不依赖
    Ultralytics 的 save_dir（不同版本会把相对 project 再拼一层）。

    返回值在原有框架结果上多一个 ``cls`` 字段；原有字段不变，其它模块不受影响。
    """
    _, _, _, (evaluate_fn, _) = _framework()
    base = evaluate_fn(config, weights, split)

    collect = _src("collect")
    report_module = _src("report")
    records = collect.collect_predictions(config, weights, split)
    report = report_module.build_report(base, records, config.data.classes)

    # 报告目录按配置推导，不用 Ultralytics 的 save_dir：后者在 8.4.x 会把相对的
    # project 再拼到 settings.runs_dir 下面（变成 runs/detect/runs/<name>），路径随版本漂移。
    split_name = base.get("split") or "val"
    out_dir = Path(config.run.output_dir) / f"{config.run.name}-{split_name}" / "cls-eval"
    paths = report_module.write_outputs(report, out_dir)
    paths["records"] = str(collect.save_records(records, out_dir / "cls-records.jsonl"))

    base["cls"] = {
        "schemaVersion": report["schemaVersion"],
        "operatingPoint": report["operatingPoint"],
        "deadFish": report["confusion"]["atOperatingPoint"]["deadFish"],
        "counts": report["counts"],
        "paths": paths,
    }
    return base


def export(weights: str | Path, output: str | Path | None = None, **kwargs: Any) -> dict[str, Any]:
    _, _, _, (_, export_fn) = _framework()
    return export_fn(weights, output, **kwargs)
