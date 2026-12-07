"""数据集侧：源图分组、YOLO 目录生成。

本模块**不内置具体数据集的转换**：数据来源和格式由本模块负责人按选定的数据集决定，
转换脚本放在本模块（``src/`` 或 ``datasets/``）里，不要引用二分类模块的转换代码。

这里只保留与数据集无关的通用工具：

- ``source_key`` / ``find_leaks`` / ``assert_no_leaks``：按视频/池塘/批次分组，防止相邻帧泄漏
- ``write_data_yaml``：生成 Ultralytics 的 ``data.yaml``
"""

from __future__ import annotations

from .source_key import assert_no_leaks, find_leaks, source_key
from .yolo_yaml import write_data_yaml

__all__ = [
    "assert_no_leaks",
    "find_leaks",
    "source_key",
    "write_data_yaml",
]
