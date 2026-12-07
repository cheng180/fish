"""十类鱼种分割类别字典（与 seg-002 模型卡保持同一契约）。

**唯一事实来源**是 ``training/modules/segmentation/fish_train/labels.py`` 和
``training/modules/segmentation/weights/seg-002-fish10/model.card.json``。
运行时服务不复用 ``training`` 包（独立部署、独立依赖），因此在这里镜像一份；
升级权重时如果类别顺序变化，必须同步修改本文件，并在报告/日志中暴露模型实际类别数。

注意：模型服务已从 det-002 十类检测切换到 seg-002 十类实例分割。seg 的十类
（黑鱼、鲫鱼、鲢鱼、罗非鱼、鲈鱼、鲶鱼、清道夫、虾虎鱼、鳙鱼、鲻鱼）和 det 的
十类不是同一批类别；不要拿 det 的类别表解释 seg 输出。
"""

from __future__ import annotations

#: 顺序 = YOLO 类别 id，禁止按字母序猜；严格对齐 model.card.json。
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

#: 中文名，用于报告和叠加视频；键是英文类别名。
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

#: 叠加颜色（RGB），按类别 id 取模；尽量高区分度。
COLORS: tuple[tuple[int, int, int], ...] = (
    (0, 210, 255),    # 黑鱼 青
    (255, 128, 0),    # 鲫鱼 橙
    (80, 220, 100),   # 鲢鱼 绿
    (255, 80, 160),   # 罗非鱼 粉
    (150, 120, 255),  # 鲈鱼 紫
    (255, 210, 0),    # 鲶鱼 黄
    (0, 190, 100),    # 清道夫 深绿
    (0, 130, 255),    # 虾虎鱼 蓝
    (255, 70, 70),    # 鳙鱼 红
    (200, 200, 200),  # 鲻鱼 灰
)


def class_name_zh(name: str) -> str:
    """取中文名；未知类别回退英文名（不抛异常，避免脏数据打断整份报告）。"""
    return CLASSES_ZH.get(name, name)


def class_name(class_id: int) -> str:
    """按类别 id 取英文名；越界回退 ``class_<id>``。"""
    if 0 <= class_id < len(CLASSES):
        return CLASSES[class_id]
    return f"class_{class_id}"
