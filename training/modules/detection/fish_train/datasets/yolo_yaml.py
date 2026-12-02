"""生成 Ultralytics 的 ``data.yaml``。

字段按 Ultralytics 的约定：``path`` 是数据集根，``train/val/test`` 是相对路径，
``names`` 的键就是类别 id。写错这里，训练不会报错，只会把类别学错，所以
类别顺序统一由 ``labels.CLASSES`` 提供，不允许调用方另传一套。
"""

from __future__ import annotations

from pathlib import Path
from typing import Mapping, Sequence

import yaml

from ..labels import CLASSES


def write_data_yaml(
    path: str | Path,
    root: str | Path,
    splits: Mapping[str, str],
    classes: Sequence[str] = CLASSES,
) -> Path:
    if not classes:
        raise ValueError("classes 不能为空")
    if len(set(classes)) != len(classes):
        raise ValueError(f"classes 有重复：{list(classes)}")
    unknown_splits = set(splits) - {"train", "val", "test"}
    if unknown_splits:
        raise ValueError(f"未知划分 {sorted(unknown_splits)}，只能是 train/val/test")
    if "train" not in splits or "val" not in splits:
        raise ValueError("data.yaml 至少要有 train 和 val")

    payload = {
        "path": str(Path(root).resolve()),
        **{split: splits[split] for split in ("train", "val", "test") if split in splits},
        "names": {index: name for index, name in enumerate(classes)},
    }
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(
        yaml.safe_dump(payload, allow_unicode=True, sort_keys=False), encoding="utf-8"
    )
    return target
