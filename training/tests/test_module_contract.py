"""模块接口契约自检。

既能在装了 pytest 的环境里跑（``python -m pytest training/tests``），
也能在没有 pytest 的机器上直接执行：

    python training/tests/test_module_contract.py

检查：每个模块自带框架包（互不引用）、基线配置可解析、三个模块实现统一接口、
主责与模块代号一致、``underwater`` 作为数据模块正确拒绝训练动作。
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from modules.classification import api as cls_api  # noqa: E402
from modules.segmentation import api as seg_api  # noqa: E402
from modules.underwater import api as uw_api  # noqa: E402

BASELINE_CLS = ROOT / "modules" / "classification" / "configs" / "exp-001-ras-mortdb.yaml"
BASELINE_SEG = ROOT / "modules" / "segmentation" / "configs" / "exp-002-usis10k-seg.yaml"

REQUIRED_API = ("MODULE", "TITLE", "OWNER", "TASK", "describe", "load_config", "train", "evaluate", "export")
MODULES = (cls_api, seg_api, uw_api)
EXPECTED_OWNER = {"cls": "姜瀚镇", "seg": "刘浩洋", "underwater": "潘禹恒"}
EXPECTED_DIR = {"cls": "classification", "seg": "segmentation", "underwater": "underwater"}


def check_layout() -> list[str]:
    """每个模块必须自带自己的框架/配置，且框架路径不指向别的模块。"""
    problems: list[str] = []
    for module_name in ("classification", "segmentation"):
        framework = ROOT / "modules" / module_name / "fish_train"
        if not (framework / "config.py").is_file():
            problems.append(f"{module_name} 缺少自带框架包：{framework}")
    for path in (BASELINE_CLS, BASELINE_SEG):
        if not path.is_file():
            problems.append(f"基线配置缺失：{path}")
    return problems


def check_no_cross_module_framework() -> list[str]:
    """describe() 里的 framework 必须落在本模块目录内。"""
    problems: list[str] = []
    for module in (cls_api, seg_api):
        info = module.describe()
        framework = str(info.get("framework", ""))
        own_dir = f"modules\\{EXPECTED_DIR[module.MODULE]}"
        if own_dir not in framework:
            problems.append(f"{module.MODULE} 的框架不在自己模块内：{framework}")
    return problems


def check_kernel_baselines() -> list[str]:
    """两个模块各自的框架都能解析自己的基线配置。"""
    problems: list[str] = []
    detect = cls_api.load_config()
    if detect.task != "detect" or list(detect.data.classes) != ["live_fish", "dead_fish"]:
        problems.append(f"二分类基线解析异常：task={detect.task} classes={detect.data.classes}")
    segment = seg_api.load_config()
    if segment.task != "segment" or list(segment.data.classes) != ["live_fish"]:
        problems.append(f"分割基线解析异常：task={segment.task} classes={segment.data.classes}")
    return problems


def check_module_interfaces() -> list[str]:
    problems: list[str] = []
    for module in MODULES:
        missing = [name for name in REQUIRED_API if not hasattr(module, name)]
        if missing:
            problems.append(f"{module.MODULE} 缺少接口：{missing}")
            continue
        if EXPECTED_OWNER.get(module.MODULE) != module.OWNER:
            problems.append(f"{module.MODULE} 主责不符：{module.OWNER}")
        configs_dir = module.describe().get("configs_dir", "")
        if f"modules\\{EXPECTED_DIR[module.MODULE]}" not in configs_dir:
            problems.append(f"{module.MODULE} configs_dir 不在自己模块目录：{configs_dir}")
    return problems


def check_default_configs() -> list[str]:
    problems: list[str] = []
    for module in (cls_api, seg_api):
        config = module.load_config()
        if config.task != module.TASK:
            problems.append(f"{module.MODULE} 默认配置 task 不一致：{config.task} != {module.TASK}")
    return problems


def check_underwater_is_data_only() -> list[str]:
    problems: list[str] = []
    status = uw_api.describe().get("status")
    # 数据模块永远不训练；status 允许 not_implemented（只有接口）或 implemented（已产出数据版本）
    if status not in {"implemented", "not_implemented"}:
        problems.append(f"underwater 的 status 取值异常：{status!r}")
    if status == "implemented" and not hasattr(uw_api, "build_dataset_version"):
        problems.append("underwater 标为 implemented 时必须实现 build_dataset_version")
    try:
        uw_api.train(None)
        problems.append("underwater.train 应该抛 NotImplementedError")
    except NotImplementedError:
        pass
    return problems


def run_all() -> list[str]:
    return (
        check_layout()
        + check_no_cross_module_framework()
        + check_kernel_baselines()
        + check_module_interfaces()
        + check_default_configs()
        + check_underwater_is_data_only()
    )


# ---- pytest 入口（没有 pytest 时不会调用） ----
def test_layout() -> None:
    assert check_layout() == []


def test_no_cross_module_framework() -> None:
    assert check_no_cross_module_framework() == []


def test_kernel_baselines() -> None:
    assert check_kernel_baselines() == []


def test_module_interfaces() -> None:
    assert check_module_interfaces() == []


def test_default_configs() -> None:
    assert check_default_configs() == []


def test_underwater_is_data_only() -> None:
    assert check_underwater_is_data_only() == []


def main() -> int:
    problems = run_all()
    if problems:
        print("FAIL")
        for item in problems:
            print(" -", item)
        return 1
    print("PASS  layout=ok  isolated=ok  modules=cls/seg/underwater  interface=ok  defaults=ok")
    print(f"cls framework  {cls_api.describe()['framework']}")
    print(f"seg framework  {seg_api.describe()['framework']}")
    print(f"underwater     {uw_api.describe()['status']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
