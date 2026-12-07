"""控制程序注册表与模块接口自检。"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from control import run as control  # noqa: E402


def test_all_modules_registered_and_loadable() -> None:
    assert set(control.MODULES) == {"cls", "det", "seg", "underwater"}
    for name in control.MODULES:
        module = control.load_module(name)
        assert module.MODULE == name
        assert module.TASK in control.SUPPORTED_TASKS


def test_required_api_contract_includes_task() -> None:
    assert "TASK" in control.REQUIRED_API
    assert control.SUPPORTED_TASKS == {"detect", "segment", "data"}
