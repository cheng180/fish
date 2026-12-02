"""类别字典：十类淡水/广盐鱼种（目标检测）。

顺序即 YOLO 的类别 id，必须与 ``data.yaml`` 的 ``names`` 完全一致，禁止按字母序猜。
顺序按合并后各类的标注框数量降序排列。

本模块（目标检测）与二分类模块（``live_fish`` / ``dead_fish`` 活死判断）
**类别体系解耦**：两边各自维护自己的 ``labels.py``，互不引用、互不要求一致。
检测模块关心"是哪一种鱼"，二分类模块关心"活的还是死的"。

| id | 英文名 | 中文名 | 框数 | 主要来源 |
|---|---|---|---|---|
| 0 | tilapia | 罗非鱼 | 67,271 | TilapiaVision、SylFishBD、fish-lvore |
| 1 | crucian_carp | 鲫鱼 | 19,608 | Golden crucian、鲫鱼检测子集 |
| 2 | common_carp | 鲤鱼 | 1,529 | fish-lvore（含镜鲤）、SylFishBD koi |
| 3 | catfish | 鲶鱼 | 1,077 | fish-lvore、fish-pytorch、fish-data |
| 4 | mullet | 鲻鱼 | 801 | fish-pytorch、roboflow fish-detection |
| 5 | rohu | 印度鲮 | 571 | fish-lvore（Rohu + Indian Carp） |
| 6 | grass_carp | 草鱼 | 562 | fish-lvore、fish-pytorch |
| 7 | silver_carp | 鲢鱼 | 436 | fish-lvore、fish-pytorch |
| 8 | milkfish | 虱目鱼 | 337 | inland、fish-pytorch（Bangus） |
| 9 | european_perch | 欧洲河鲈 | 153 | fish-pytorch（Perch） |

注：``common_carp`` 合并了镜鲤（Mirror Carp）与锦鲤（koi），三者同为
*Cyprinus carpio*。``catfish`` 只合并鲶形目三个常见来源，不含 boal / pabda /
Pangasius / Mudfish，避免把不同科属混为一类。
"""

from __future__ import annotations

CLASSES: tuple[str, ...] = (
    "tilapia",  # 0 罗非鱼
    "crucian_carp",  # 1 鲫鱼
    "common_carp",  # 2 鲤鱼
    "catfish",  # 3 鲶鱼
    "mullet",  # 4 鲻鱼
    "rohu",  # 5 印度鲮
    "grass_carp",  # 6 草鱼
    "silver_carp",  # 7 鲢鱼
    "milkfish",  # 8 虱目鱼
    "european_perch",  # 9 欧洲河鲈
)

#: 中文名，用于报告和前端展示，不参与 YOLO 类别 id。
CLASSES_ZH: dict[str, str] = {
    "tilapia": "罗非鱼",
    "crucian_carp": "鲫鱼",
    "common_carp": "鲤鱼",
    "catfish": "鲶鱼",
    "mullet": "鲻鱼",
    "rohu": "印度鲮",
    "grass_carp": "草鱼",
    "silver_carp": "鲢鱼",
    "milkfish": "虱目鱼",
    "european_perch": "欧洲河鲈",
}

#: 各来源标签名 → 本模块类别名。键统一小写去分隔符后匹配。
SOURCE_LABEL_MAP: dict[str, str] = {
    # 罗非鱼
    "fish": "tilapia",  # TilapiaVision 单类 "Fish"，数据集说明全是尼罗罗非鱼
    "tilapia": "tilapia",
    "telapia": "tilapia",
    "niletilapia": "tilapia",
    # 鲫鱼
    "crucian": "crucian_carp",
    "cruciancarp": "crucian_carp",
    "crucian_carp": "crucian_carp",
    "goldfish": "crucian_carp",
    # 鲤鱼
    "carp": "common_carp",
    "commoncarp": "common_carp",
    "mirrorcarp": "common_carp",
    "koi": "common_carp",
    # 鲶鱼
    "catfish": "catfish",
    "stripedcatfish": "catfish",
    # 鲻鱼
    "mullet": "mullet",
    # 印度鲮
    "rohu": "rohu",
    "indiancarp": "rohu",
    # 草鱼
    "grasscarp": "grass_carp",
    # 鲢鱼
    "silvercarp": "silver_carp",
    # 虱目鱼
    "milkfish": "milkfish",
    "bangus": "milkfish",
    # 欧洲河鲈
    "perch": "european_perch",
}


def class_index(name: str) -> int:
    try:
        return CLASSES.index(name)
    except ValueError:
        raise ValueError(f"未知类别 {name!r}，可用类别是 {list(CLASSES)}") from None


def class_name_zh(name: str) -> str:
    """取中文名；未知类别回退到英文名。"""
    return CLASSES_ZH.get(name, name)


def map_source_label(label: str) -> str | None:
    """把来源数据集的标签名映射到本模块类别；不在十类内返回 None。"""
    key = "".join(ch for ch in label.lower() if ch.isalnum() or ch == "_")
    return SOURCE_LABEL_MAP.get(key.replace("_", ""))
