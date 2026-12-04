"""Fish Vision 模型服务运行时（Python worker）。

职责边界：
- **只负责运行时**：视频探测/抽帧、目标检测推理、叠加渲染、结构化报告；
- 不训练、不评估、不导出模型（那是 ``training/control/run.py`` 与 ``training/modules/*`` 的职责）；
- 不直接写业务数据库，只通过 TypeScript 后端的 ``/api/v1/internal/worker/**`` 协议推进任务。

入口：
- ``python -m model_service``        循环 worker（claim → probe/progress → result）；
- ``python -m model_service.run_once`` 离线跑单个视频，不依赖后端。
"""

from __future__ import annotations

__version__ = "0.1.0"
