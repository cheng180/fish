"""水下数据模块（``underwater``）的对外接口。

本模块**只负责数据**：水下数据清洗、退化/增强算子、数据集版本与 manifest。
不做训练、不做评估、不持有模型权重；训练由 ``cls``/``det`` 在各自配置里引用
本模块产出的数据集版本（``--override data.root=<版本目录>``）。

当前状态：**已实现路径 A（离线数据版本）**。

- ``build_dataset_version()`` / ``load_config()`` 可用；
- ``train`` / ``evaluate`` / ``export`` 按契约声明为不支持，调用即抛 ``NotImplementedError``；
- 路径 B（在线增强钩子）需要改 `cls`/`det` 各自的 ``fish_train`` 框架，属于跨模块 PR，
  代码里不做任何假设。

主责：潘禹恒。

目录：
    training/modules/underwater/
        api.py          本文件，唯一对外入口
        configs/        data-NNN-*.yaml（数据版本参数）
        src/            operators.py（退化算子）、build.py（物化）、version_config.py（配置校验）

注意：本模块**不自带** ``fish_train``。框架只在 ``cls``/``det`` 里（各自一份），
数据模块不需要它，也不应该为了「省事」去 import 别人的框架副本。
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any, Sequence

MODULE = "underwater"
TITLE = "水下数据（清洗/增强/版本）"
OWNER = "潘禹恒"
TASK = "data"

TRAINING_ROOT = Path(__file__).resolve().parents[2]
MODULE_ROOT = Path(__file__).resolve().parent
CONFIGS_DIR = MODULE_ROOT / "configs"
DEFAULT_CONFIG_NAME = "data-001-ras-mortdb-uw.yaml"

NOT_A_TRAINING_MODULE = "水下数据模块只提供数据接口，训练请用 cls 或 det 模块"
NOT_A_MODEL_MODULE = "水下数据模块不产出模型权重，评估请用 cls 或 det 模块"

# 只加 training/ 这一层，让 `modules.underwater.*` 能按包名导入；
# 不碰任何模块自带的 fish_train。
if str(TRAINING_ROOT) not in sys.path:
    sys.path.insert(0, str(TRAINING_ROOT))

from modules.underwater.src.version_config import (  # noqa: E402
    DataVersionConfig,
    DataVersionError,
    load_data_config,
)


def default_config_path() -> Path:
    return CONFIGS_DIR / DEFAULT_CONFIG_NAME


def describe() -> dict[str, Any]:
    """模块元信息，供控制程序列举和校验。"""
    return {
        "module": MODULE,
        "title": TITLE,
        "owner": OWNER,
        "task": TASK,
        "status": "implemented",
        "default_config": str(default_config_path()),
        "configs_dir": str(CONFIGS_DIR),
        # 数据模块不自带训练框架；显式给空串，避免控制程序把它当训练模块去加载框架
        "framework": "",
        "entrypoints": ["describe", "load_config", "build_dataset_version"],
        "unsupported": ["train", "evaluate", "export"],
        "delivery": "path-a-offline-dataset-version",
    }


def parse_overrides(overrides: Sequence[str] | None) -> dict[str, str]:
    """把 ``["degrade.strength=0.4,1.0"]`` 解析成映射。"""
    parsed: dict[str, str] = {}
    for item in overrides or []:
        key, separator, value = item.partition("=")
        if not separator:
            raise DataVersionError(f"覆盖参数必须写成 key=value，收到 {item!r}")
        parsed[key.strip()] = value.strip()
    return parsed


def load_config(
    config_path: str | Path | None = None,
    overrides: Sequence[str] | None = None,
) -> DataVersionConfig:
    """读数据版本配置；返回对象带 ``to_dict()``，控制程序的 dry-run 能直接打印。"""
    path = Path(config_path) if config_path else default_config_path()
    return load_data_config(path, parse_overrides(overrides))


def build_dataset_version(
    source: str | Path,
    output: str | Path,
    options: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """产出退化/清洗后的数据集版本（目录 + ``data.yaml`` + manifest）。

    约定：只追加新版本，不原地覆盖已有数据集；调用方用返回的 ``dataYaml`` /
    ``output.root`` 在自己的训练配置里引用。
    """
    # 惰性导入：build 依赖 opencv（cv2），只在真正产出数据版本时才需要，
    # 这样 describe/--list 和无 GPU/无 cv2 的机器也能加载模块。
    from modules.underwater.src.build import build_dataset_version as _build  # noqa: PLC0415

    return _build(source, output, options)


def train(config: Any) -> dict[str, Any]:
    """水下数据模块不承担训练。"""
    raise NotImplementedError(NOT_A_TRAINING_MODULE)


def evaluate(config: Any, weights: str | Path, split: str | None = None) -> dict[str, Any]:
    """水下数据模块不承担评估；指标对照由 cls/det 各自跑完反馈。"""
    raise NotImplementedError(NOT_A_MODEL_MODULE)


def export(weights: str | Path, output: str | Path | None = None, **kwargs: Any) -> dict[str, Any]:
    """水下数据模块不产出模型权重。"""
    raise NotImplementedError(NOT_A_MODEL_MODULE)
