"""环境与版本记录。

实验记录要求可复现，所以训练一开始就把这些值写进 run 目录，不靠事后回忆。
"""

from __future__ import annotations

import platform
import subprocess
from pathlib import Path
from typing import Any


def _git(args: list[str]) -> str | None:
    try:
        result = subprocess.run(
            ["git", *args], capture_output=True, text=True, timeout=10, check=False
        )
    except (OSError, subprocess.SubprocessError):
        return None
    if result.returncode != 0:
        return None
    return result.stdout.strip()


def git_commit() -> str | None:
    return _git(["rev-parse", "HEAD"])


def git_dirty() -> bool | None:
    status = _git(["status", "--porcelain"])
    return None if status is None else bool(status)


def collect_env() -> dict[str, Any]:
    info: dict[str, Any] = {
        "python": platform.python_version(),
        "platform": platform.platform(),
        "gitCommit": git_commit(),
        "gitDirty": git_dirty(),
        "cwd": str(Path.cwd()),
    }
    try:
        import torch
    except ImportError:
        info["torch"] = None
        return info
    info["torch"] = torch.__version__
    info["cuda"] = torch.version.cuda
    info["cudaAvailable"] = torch.cuda.is_available()
    info["gpus"] = (
        [torch.cuda.get_device_name(i) for i in range(torch.cuda.device_count())]
        if torch.cuda.is_available()
        else []
    )
    try:
        import ultralytics
    except ImportError:
        info["ultralytics"] = None
    else:
        info["ultralytics"] = ultralytics.__version__
    return info
