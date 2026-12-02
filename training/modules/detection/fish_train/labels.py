"""类别字典：十类淡水养殖鱼种（目标检测）。

顺序即 YOLO 的类别 id，必须与 ``data.yaml`` 的 ``names`` 完全一致，禁止按字母序猜。

本模块（目标检测）与二分类模块（``live_fish`` / ``dead_fish`` 活死判断）
**类别体系解耦**：两边各自维护自己的 ``labels.py``，互不引用、互不要求一致。
检测模块关心"是哪一种鱼"，二分类模块关心"活的还是死的"。

| id | 英文名 | 中文名 |
|---|---|---|
| 0 | black_carp | 青鱼 |
| 1 | grass_carp | 草鱼 |
| 2 | silver_carp | 鲢鱼 |
| 3 | crucian_carp | 鲫鱼 |
| 4 | common_carp | 鲤鱼 |
| 5 | sea_bass | 鲈鱼 |
| 6 | mandarin_fish | 鳜鱼 |
| 7 | catfish | 鲶鱼 |
| 8 | tilapia | 罗非鱼 |
| 9 | snakehead | 黑鱼 |
"""

from __future__ import annotations

CLASSES: tuple[str, ...] = (
    "black_carp",  # 0 青鱼
    "grass_carp",  # 1 草鱼
    "silver_carp",  # 2 鲢鱼
    "crucian_carp",  # 3 鲫鱼
    "common_carp",  # 4 鲤鱼
    "sea_bass",  # 5 鲈鱼
    "mandarin_fish",  # 6 鳜鱼
    "catfish",  # 7 鲶鱼
    "tilapia",  # 8 罗非鱼
    "snakehead",  # 9 黑鱼
)

#: 中文名，用于报告和前端展示，不参与 YOLO 类别 id。
CLASSES_ZH: dict[str, str] = {
    "black_carp": "青鱼",
    "grass_carp": "草鱼",
    "silver_carp": "鲢鱼",
    "crucian_carp": "鲫鱼",
    "common_carp": "鲤鱼",
    "sea_bass": "鲈鱼",
    "mandarin_fish": "鳜鱼",
    "catfish": "鲶鱼",
    "tilapia": "罗非鱼",
    "snakehead": "黑鱼",
}


def class_index(name: str) -> int:
    try:
        return CLASSES.index(name)
    except ValueError:
        raise ValueError(f"未知类别 {name!r}，可用类别是 {list(CLASSES)}") from None


def class_name_zh(name: str) -> str:
    """取中文名；未知类别回退到英文名。"""
    return CLASSES_ZH.get(name, name)
