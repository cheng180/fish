"""类别字典：Fish1 v1 的十二类淡水鱼（实例分割）。

顺序**必须**与数据集 ``data.yaml`` 的 ``names`` 顺序和 ``labels/*.txt`` 的类别 id
完全一致；本文件是训练/评估/导出的唯一类别真源，禁止按字母序重新猜。

数据集：Fish1 v1（Roboflow ``yolov8-z3vfi/fish1-pv4ki``，CC BY 4.0），
2857 张 640×640，YOLO26 分割多边形格式，12 类，3164 个实例。

| id | 标签 | 中文名 | 实例数 |
|---|---|---|---:|
| 0 | caoyu | 草鱼 | 3 |
| 1 | heiyu | 黑鱼 | 224 |
| 2 | jiyu | 鲫鱼 | 265 |
| 3 | lianyu | 鲢鱼 | 238 |
| 4 | luofeiyu | 罗非鱼 | 364 |
| 5 | luyu | 鲈鱼 | 301 |
| 6 | nianyu | 鲶鱼 | 332 |
| 7 | qingdaofu | 清道夫 | 320 |
| 8 | xiahuyu | 虾虎鱼 | 614 |
| 9 | xunyu | 鲟鱼 | 18 |
| 10 | yongyu | 鳙鱼 | 274 |
| 11 | ziyu | 鲻鱼 | 211 |

注意：样本极不均衡（0 类只有 3 个实例，9 类 18 个实例）；评估必须看类别级
mask/box mAP，不能只看总体均值。``caoyu`` 与 ``xunyu`` 的验证/测试覆盖
可能不足，报告必须写明。

本模块（实例分割）与 ``det``（十类检测）、``cls``（活死二分类）**类别体系解耦**：
各自维护自己的 ``labels.py``，互不引用、不要求一致。分割模块的类别是这 12 类。
"""

from __future__ import annotations

CLASSES: tuple[str, ...] = (
    "caoyu",  # 0 草鱼
    "heiyu",  # 1 黑鱼
    "jiyu",  # 2 鲫鱼
    "lianyu",  # 3 鲢鱼
    "luofeiyu",  # 4 罗非鱼
    "luyu",  # 5 鲈鱼
    "nianyu",  # 6 鲶鱼
    "qingdaofu",  # 7 清道夫
    "xiahuyu",  # 8 虾虎鱼
    "xunyu",  # 9 鲟鱼
    "yongyu",  # 10 鳙鱼
    "ziyu",  # 11 鲻鱼
)

CLASSES_ZH: dict[str, str] = {
    "caoyu": "草鱼",
    "heiyu": "黑鱼",
    "jiyu": "鲫鱼",
    "lianyu": "鲢鱼",
    "luofeiyu": "罗非鱼",
    "luyu": "鲈鱼",
    "nianyu": "鲶鱼",
    "qingdaofu": "清道夫",
    "xiahuyu": "虾虎鱼",
    "xunyu": "鲟鱼",
    "yongyu": "鳙鱼",
    "ziyu": "鲻鱼",
}

#: 本数据集标注实例数（按 labels/*.txt 行统计；不等同于图像数）。
CLASS_COUNTS: dict[str, int] = {
    "caoyu": 3,
    "heiyu": 224,
    "jiyu": 265,
    "lianyu": 238,
    "luofeiyu": 364,
    "luyu": 301,
    "nianyu": 332,
    "qingdaofu": 320,
    "xiahuyu": 614,
    "xunyu": 18,
    "yongyu": 274,
    "ziyu": 211,
}

#: 允许的来源标签别名 → 本模块 canonical 名称。数据集本身已是 canonical pinyin。
SOURCE_LABEL_MAP: dict[str, str] = {
    "caoyu": "caoyu",
    "grasscarp": "caoyu",
    "草鱼": "caoyu",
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
    "xunyu": "xunyu",
    "sturgeon": "xunyu",
    "鲟鱼": "xunyu",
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
