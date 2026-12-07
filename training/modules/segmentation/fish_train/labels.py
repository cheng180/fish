"""类别字典：Fish1 v1 的十类淡水鱼（实例分割）。

顺序**必须**与数据集 ``data.yaml`` 的 ``names`` 顺序和 ``labels/*.txt`` 的类别 id
完全一致；本文件是训练/评估/导出的唯一类别真源，禁止按字母序重新猜。

数据来源：Fish1 v1（Roboflow ``yolov8-z3vfi/fish1-pv4ki``，CC BY 4.0），
2857 张 640×640、3164 个多边形实例、源数据集 12 类。
本模块**去掉源里的 ``caoyu``（草鱼，仅 3 个实例）与 ``xunyu``（鲟鱼，18 个）**，
保留 10 类；剔除后的源由 ``src/make_fish10_source.py`` 生成，类别 id 重新连续编号。

| id | 标签 | 中文名 | 实例数 |
|---|---|---|---:|
| 0 | heiyu | 黑鱼 | 224 |
| 1 | jiyu | 鲫鱼 | 265 |
| 2 | lianyu | 鲢鱼 | 238 |
| 3 | luofeiyu | 罗非鱼 | 364 |
| 4 | luyu | 鲈鱼 | 301 |
| 5 | nianyu | 鲶鱼 | 332 |
| 6 | qingdaofu | 清道夫 | 320 |
| 7 | xiahuyu | 虾虎鱼 | 614 |
| 8 | yongyu | 鳙鱼 | 274 |
| 9 | ziyu | 鲻鱼 | 211 |

本模块（实例分割）与 ``det``（十类检测）、``cls``（活死二分类）**类别体系解耦**：
各自维护自己的 ``labels.py``，互不引用、不要求一致。
"""

from __future__ import annotations

CLASSES: tuple[str, ...] = (
    "heiyu",  # 0 黑鱼
    "jiyu",  # 1 鲫鱼
    "lianyu",  # 2 鲢鱼
    "luofeiyu",  # 3 罗非鱼
    "luyu",  # 4 鲈鱼
    "nianyu",  # 5 鲶鱼
    "qingdaofu",  # 6 清道夫
    "xiahuyu",  # 7 虾虎鱼
    "yongyu",  # 8 鳙鱼
    "ziyu",  # 9 鲻鱼
)

CLASSES_ZH: dict[str, str] = {
    "heiyu": "黑鱼",
    "jiyu": "鲫鱼",
    "lianyu": "鲢鱼",
    "luofeiyu": "罗非鱼",
    "luyu": "鲈鱼",
    "nianyu": "鲶鱼",
    "qingdaofu": "清道夫",
    "xiahuyu": "虾虎鱼",
    "yongyu": "鳙鱼",
    "ziyu": "鲻鱼",
}

#: 本数据集标注实例数（按 labels/*.txt 行统计；不等同于图像数）。
CLASS_COUNTS: dict[str, int] = {
    "heiyu": 224,
    "jiyu": 265,
    "lianyu": 238,
    "luofeiyu": 364,
    "luyu": 301,
    "nianyu": 332,
    "qingdaofu": 320,
    "xiahuyu": 614,
    "yongyu": 274,
    "ziyu": 211,
}

#: Fish1 v1 源数据集的 12 类（顺序即源类别 id），剔除两类后重映射到本模块 10 类。
SOURCE_CLASSES: tuple[str, ...] = (
    "caoyu",
    "heiyu",
    "jiyu",
    "lianyu",
    "luofeiyu",
    "luyu",
    "nianyu",
    "qingdaofu",
    "xiahuyu",
    "xunyu",
    "yongyu",
    "ziyu",
)

#: 源类名 → 本模块类名；``None`` 表示整图剔除。
SOURCE_TO_LOCAL: dict[str, str | None] = {
    "caoyu": None,
    "heiyu": "heiyu",
    "jiyu": "jiyu",
    "lianyu": "lianyu",
    "luofeiyu": "luofeiyu",
    "luyu": "luyu",
    "nianyu": "nianyu",
    "qingdaofu": "qingdaofu",
    "xiahuyu": "xiahuyu",
    "xunyu": None,
    "yongyu": "yongyu",
    "ziyu": "ziyu",
}

#: 整图剔除的源类别（含这些类的图片一律丢弃）。
DROPPED_SOURCE_CLASSES: tuple[str, ...] = ("caoyu", "xunyu")

#: 允许的来源标签别名 → 本模块 canonical 名称。数据集本身已是 canonical pinyin。
SOURCE_LABEL_MAP: dict[str, str] = {
    "heiyu": "heiyu",
    "snakehead": "heiyu",
    "黑鱼": "heiyu",
    "jiyu": "jiyu",
    "cruciancarp": "jiyu",
    "鲫鱼": "jiyu",
    "lianyu": "lianyu",
    "silvercarp": "lianyu",
    "鲢鱼": "lianyu",
    "luofeiyu": "luofeiyu",
    "tilapia": "luofeiyu",
    "罗非鱼": "luofeiyu",
    "luyu": "luyu",
    "seabass": "luyu",
    "鲈鱼": "luyu",
    "nianyu": "nianyu",
    "catfish": "nianyu",
    "鲶鱼": "nianyu",
    "qingdaofu": "qingdaofu",
    "清道夫": "qingdaofu",
    "xiahuyu": "xiahuyu",
    "goby": "xiahuyu",
    "虾虎鱼": "xiahuyu",
    "yongyu": "yongyu",
    "bigheadcarp": "yongyu",
    "鳙鱼": "yongyu",
    "ziyu": "ziyu",
    "mullet": "ziyu",
    "鲻鱼": "ziyu",
}


def class_index(name: str) -> int:
    """取 canonical 名称的类别 id。"""
    try:
        return CLASSES.index(name)
    except ValueError:
        raise ValueError(f"未知类别 {name!r}，可用类别是 {list(CLASSES)}") from None


def class_name_zh(name: str) -> str:
    """取中文名；未知类别回退到英文名。"""
    return CLASSES_ZH.get(name, name)


def map_source_label(label: str) -> str | None:
    """把来源标签映射到本模块类别；未知标签返回 None。"""
    key = "".join(ch for ch in label.strip().lower() if ch.isalnum())
    return SOURCE_LABEL_MAP.get(key)


def validate_classes(classes: list[str] | tuple[str, ...]) -> None:
    """校验 data.yaml 的类别顺序与本文件一致。"""
    if list(classes) != list(CLASSES):
        raise ValueError(
            "类别顺序与 fish_train/labels.py 不一致：\n"
            f"  data.yaml: {list(classes)}\n"
            f"  labels.py: {list(CLASSES)}"
        )
