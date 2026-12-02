"""让测试可以直接 import，不需要先安装包。

两个路径都要加：

- ``training/``：测试按全名 import 模块实现，例如
  ``modules.classification.src.metrics``；不加这一条，从仓库根跑
  ``python -m pytest training/tests`` 会报 ``No module named 'modules'``；
- ``training/modules/classification/``：框架包 ``fish_train`` 的物理位置。

只改测试的 import 路径，不改任何被测代码。
"""

from __future__ import annotations

import sys
from pathlib import Path

TRAINING_ROOT = Path(__file__).resolve().parents[1]
FRAMEWORK_ROOT = TRAINING_ROOT / "modules" / "classification"

for root in (TRAINING_ROOT, FRAMEWORK_ROOT):
    if str(root) not in sys.path:
        sys.path.insert(0, str(root))
