"""fish 训练工程（YOLO26，十类鱼种实例分割）。

这里只导出不依赖 ultralytics / torch 的部分，保证没有 GPU 的机器也能加载配置、
转换数据集和跑单元测试。

注意：本模块的类别是十类淡水鱼（Fish1 v1 去掉 caoyu/xunyu），与 det 的十类检测、cls 的活死二分类解耦。
"""

from __future__ import annotations

from .config import Config, ConfigError, dump_config, load_config, train_kwargs
from .labels import CLASSES, CLASSES_ZH, class_index, class_name_zh

__version__ = "0.4.0"

__all__ = [
    "CLASSES",
    "CLASSES_ZH",
    "Config",
    "ConfigError",
    "class_index",
    "class_name_zh",
    "dump_config",
    "load_config",
    "train_kwargs",
    "__version__",
]
