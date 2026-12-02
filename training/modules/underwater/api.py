"""水下数据模块（``underwater``）的接口声明。

本模块**只负责数据**：水下数据清洗、增强算法、数据集版本与 manifest。
不做训练、不做评估、不持有模型权重；训练由 ``cls``/``seg`` 模块在各自配置里引用
本模块产出的数据集版本。

当前状态：**只有接口声明，尚无实现**（按维护者要求只创建文件夹，不写框架）。
调用下面任何函数都会抛 ``NotImplementedError``，这是预期行为。

主责（初始建议）：潘宇恒。

目录：
    training/modules/underwater/    本模块（api.py、configs/、src/）
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Sequence

MODULE = "underwater"
TITLE = "水下数据（清洗/增强/版本）"
OWNER = "潘宇恒"
TASK = "data"

TRAINING_ROOT = Path(__file__).resolve().parents[2]
NOT_IMPLEMENTED = "水下数据模块尚未实现：当前只有接口声明，算法与数据版本在后续 PR 落地"


def describe() -> dict[str, Any]:
    return {
        "module": MODULE,
        "title": TITLE,
        "owner": OWNER,
        "task": TASK,
        "default_config": None,
        "configs_dir": str(TRAINING_ROOT / "modules" / "underwater" / "configs"),
        "status": "not_implemented",
    }


def build_dataset_version(
    source: str | Path,
    output: str | Path,
    options: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """产出增强/清洗后的数据集版本（data.yaml + manifest）。

    约定：只追加新版本，不原地覆盖已有数据集；调用方用返回的 manifest 路径在
    自己的配置里引用。
    """
    raise NotImplementedError(NOT_IMPLEMENTED)


def load_config(
    config_path: str | Path | None = None,
    overrides: Sequence[str] | None = None,
) -> Any:
    raise NotImplementedError(NOT_IMPLEMENTED)


def train(config: Any) -> dict[str, Any]:
    """水下数据模块不承担训练。"""
    raise NotImplementedError("水下数据模块只提供数据接口，训练请用 cls 或 det 模块")


def evaluate(config: Any, weights: str | Path, split: str | None = None) -> dict[str, Any]:
    """水下数据模块不承担评估。"""
    raise NotImplementedError("水下数据模块只提供数据接口，评估请用 cls 或 det 模块")


def export(weights: str | Path, output: str | Path | None = None, **kwargs: Any) -> dict[str, Any]:
    """水下数据模块不产出模型权重。"""
    raise NotImplementedError("水下数据模块不产出模型权重")
