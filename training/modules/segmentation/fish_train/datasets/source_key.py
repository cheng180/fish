"""源图键与跨集合泄漏检查。

RAS-MortDB 的图像文件名形如 ``tl_0031_0153_20221022_001226_jpg.rf.<hash>.jpg``：
同一张源图可能有多个增强副本，只有去掉 ``.rf.<hash>`` 才能按源图分组。
不这么做，同一张图的副本会同时出现在 train 和 valid，指标虚高。
"""

from __future__ import annotations

from collections import defaultdict
from pathlib import Path
from typing import Iterable

RF_MARKER = ".rf."


def source_key(name: str | Path) -> str:
    """去掉扩展名和 Roboflow 的 ``.rf.<hash>`` 后缀，得到源图键。"""
    stem = Path(name).stem
    return stem.split(RF_MARKER)[0]


def split_keys(names: Iterable[Path | str]) -> set[str]:
    return {source_key(name) for name in names}


def find_leaks(split_to_names: dict[str, Iterable[Path | str]]) -> dict[str, list[str]]:
    """返回 ``{源图键: [出现在哪些集合]}``，只保留跨集合的键。"""
    owners: dict[str, set[str]] = defaultdict(set)
    for split, names in split_to_names.items():
        for key in split_keys(names):
            owners[key].add(split)
    return {
        key: sorted(splits)
        for key, splits in sorted(owners.items())
        if len(splits) > 1
    }


def assert_no_leaks(split_to_names: dict[str, Iterable[Path | str]]) -> None:
    leaks = find_leaks(split_to_names)
    if not leaks:
        return
    sample = "\n- ".join(f"{key}: {splits}" for key, splits in list(leaks.items())[:10])
    raise ValueError(
        f"数据划分存在泄漏：{len(leaks)} 张源图的副本跨集合出现。\n- {sample}"
    )
