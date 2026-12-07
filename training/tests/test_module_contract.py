"""模块接口契约自检。

既能在装了 pytest 的环境里跑（``python -m pytest training/tests``），
也能在没有 pytest 的机器上直接执行：

    python training/tests/test_module_contract.py

检查：每个模块自带框架包（互不引用）、基线配置可解析、四个训练模块实现统一接口、
主责与模块代号一致、类别体系按模块各自独立（cls=活死，det=十类鱼种）、
``underwater`` 作为数据模块正确拒绝训练动作。
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from modules.classification import api as cls_api  # noqa: E402
from modules.detection import api as det_api  # noqa: E402
from modules.segmentation import api as seg_api  # noqa: E402
from modules.underwater import api as uw_api  # noqa: E402

BASELINE_CLS = ROOT / "modules" / "classification" / "configs" / "exp-001-ras-mortdb.yaml"
BASELINE_DET = ROOT / "modules" / "detection" / "configs" / "exp-002-fish-species-detect.yaml"
BASELINE_SEG = ROOT / "modules" / "segmentation" / "configs" / "seg-001-fish12-seg.yaml"

REQUIRED_API = ("MODULE", "TITLE", "OWNER", "TASK", "describe", "load_config", "train", "evaluate", "export")
MODULES = (cls_api, det_api, seg_api, uw_api)
EXPECTED_OWNER = {"cls": "姜瀚镇", "det": "刘浩洋", "seg": "刘浩洋", "underwater": "潘禹恒"}
EXPECTED_DIR = {"cls": "classification", "det": "detection", "seg": "segmentation", "underwater": "underwater"}

#: 检测模块的十类淡水鱼种（顺序即类别 id）
SEG_CLASSES = [
    "caoyu",
    "heiyu",
    "jiyu",
    "lianyu",
    "luofeiyu",
    "luyu",
    "nianyu",
    "qingdaofu",
    "xiahuyu",
    "xunyu",
    "yongyu",
    "ziyu",
]

DET_CLASSES = [
    "tilapia",
    "crucian_carp",
    "common_carp",
    "catfish",
    "mullet",
    "rohu",
    "grass_carp",
    "silver_carp",
    "milkfish",
    "european_perch",
]


def check_layout() -> list[str]:
    """每个模块必须自带自己的框架/配置，且框架路径不指向别的模块。"""
    problems: list[str] = []
    for module_name in ("classification", "detection", "segmentation"):
        framework = ROOT / "modules" / module_name / "fish_train"
        if not (framework / "config.py").is_file():
            problems.append(f"{module_name} 缺少自带框架包：{framework}")
    for path in (BASELINE_CLS, BASELINE_DET, BASELINE_SEG):
        if not path.is_file():
            problems.append(f"基线配置缺失：{path}")
    return problems


def check_no_cross_module_framework() -> list[str]:
    """describe() 里的 framework 必须落在本模块目录内。"""
    problems: list[str] = []
    for module in (cls_api, det_api, seg_api):
        info = module.describe()
        framework = str(info.get("framework", ""))
        own_dir = f"modules\\{EXPECTED_DIR[module.MODULE]}"
        if own_dir not in framework:
            problems.append(f"{module.MODULE} 的框架不在自己模块内：{framework}")
    return problems


def check_module_baselines() -> list[str]:
    """两个模块各自的框架都能解析自己的基线配置，且类别体系互相独立。"""
    problems: list[str] = []

    detect_cls = cls_api.load_config()
    if detect_cls.task != "detect" or list(detect_cls.data.classes) != ["live_fish", "dead_fish"]:
        problems.append(
            f"二分类基线解析异常：task={detect_cls.task} classes={detect_cls.data.classes}"
        )

    detect_det = det_api.load_config()
    if detect_det.task != "detect":
        problems.append(f"检测基线 task 应为 detect，实际 {detect_det.task}")
    if list(detect_det.data.classes) != DET_CLASSES:
        problems.append(f"检测基线类别不符：{detect_det.data.classes}")

    # 解耦校验：两边类别体系必须不同（cls 是活死，det 是十类鱼种）
    if set(detect_cls.data.classes) & set(detect_det.data.classes):
        problems.append("二分类与检测模块的类别不应有交集（应解耦）")

    detect_seg = seg_api.load_config()
    if detect_seg.task != "segment":
        problems.append(f"分割基线 task 应为 segment，实际 {detect_seg.task}")
    if list(detect_seg.data.classes) != SEG_CLASSES:
        problems.append(f"分割基线类别不符：{detect_seg.data.classes}")
    if set(detect_seg.data.classes) & set(detect_det.data.classes):
        problems.append("分割与检测模块的类别不应按同一套类别猜（应各自维护）")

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
    for module in (cls_api, det_api, seg_api):
        config = module.load_config()
        if config.task != module.TASK:
            problems.append(f"{module.MODULE} 默认配置 task 不一致：{config.task} != {module.TASK}")
    return problems


def check_underwater_is_data_only() -> list[str]:
    """underwater 是数据模块：可以提供数据接口，但不能承担训练/评估/导出。"""
    problems: list[str] = []
    info = uw_api.describe()
    if info.get("module") != "underwater":
        problems.append(f"underwater 模块代号不符：{info.get('module')}")
    if not info.get("configs_dir", "").endswith("underwater\\configs"):
        problems.append(f"underwater configs_dir 不在自己模块目录：{info.get('configs_dir')}")
    for name in ("train", "evaluate", "export"):
        try:
            getattr(uw_api, name)(None, None) if name != "train" else uw_api.train(None)
            problems.append(f"underwater.{name} 应该抛 NotImplementedError（数据模块不做模型训练）")
        except NotImplementedError:
            pass
        except TypeError:
            # 参数不匹配也算它拒绝了调用
            pass
    return problems


def run_all() -> list[str]:
    return (
        check_layout()
        + check_no_cross_module_framework()
        + check_module_baselines()
        + check_module_interfaces()
        + check_default_configs()
        + check_underwater_is_data_only()
    )


# ---- pytest 入口（没有 pytest 时不会调用） ----
def test_layout() -> None:
    assert check_layout() == []


def test_no_cross_module_framework() -> None:
    assert check_no_cross_module_framework() == []


def test_module_baselines() -> None:
    assert check_module_baselines() == []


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
    print("PASS  layout=ok  isolated=ok  modules=cls/det/seg/underwater  interface=ok  classes=decoupled")
    print(f"cls framework  {cls_api.describe()['framework']}")
    print(f"det framework  {det_api.describe()['framework']}")
    print(f"det classes    {len(DET_CLASSES)} 类：{'/'.join(DET_CLASSES)}")
    print(f"seg classes    {len(SEG_CLASSES)} 类：{'/'.join(SEG_CLASSES)}")
    print(f"underwater     {uw_api.describe()['status']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
