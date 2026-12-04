"""十类鱼种类别字典（与训练模块保持同一契约）。

**唯一事实来源**是 ``training/modules/detection/fish_train/labels.py``。
运行时服务不复用 ``training`` 包（两者独立部署、独立依赖），因此在这里镜像一份；
升级权重时如果类别顺序变化，必须同步修改本文件，并在报告/日志中暴露模型实际类别数。

注意：仓库根 ``training/README.md`` 里的"项目 10 类（青鱼…黑鱼）"是旧口径；
实际 det-002 训练数据以 ``training/modules/detection/fish_train/labels.py`` 为准，
顺序为 tilapia … european_perch（见下）。
"""

from __future__ import annotations

#: 顺序 = YOLO 类别 id，禁止按字母序猜。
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

#: 中文名，用于报告和叠加视频；键是英文类别名。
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

#: 叠加框颜色（RGB），按类别 id 取模；尽量区分度高且避开纯白文字背景。
COLORS: tuple[tuple[int, int, int], ...] = (
    (0, 200, 255),    # 罗非鱼 青
    (255, 128, 0),    # 鲫鱼 橙
    (80, 220, 100),   # 鲤鱼 绿
    (255, 80, 160),   # 鲶鱼 粉
    (150, 120, 255),  # 鲻鱼 紫
    (255, 210, 0),    # 印度鲮 黄
    (0, 180, 90),     # 草鱼 深绿
    (0, 120, 255),    # 鲢鱼 蓝
    (255, 60, 60),    # 虱目鱼 红
    (200, 200, 200),  # 欧洲河鲈 灰
)


def class_name_zh(name: str) -> str:
    """取中文名；未知类别回退英文名（不抛异常，避免脏数据打断整份报告）。"""
    return CLASSES_ZH.get(name, name)


def class_name(class_id: int) -> str:
    """按类别 id 取英文名；越界回退 ``class_<id>``。"""
    if 0 <= class_id < len(CLASSES):
        return CLASSES[class_id]
    return f"class_{class_id}"
