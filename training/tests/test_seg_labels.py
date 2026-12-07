"""seg 模块的类别契约与切分工具测试。"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODULE = ROOT / "modules" / "segmentation"
for path in (ROOT, MODULE):
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))

from fish_train.labels import CLASSES, CLASSES_ZH, class_index, class_name_zh, validate_classes  # noqa: E402
from src.prepare_fish12_seg import source_key, split_groups  # noqa: E402

EXPECTED = (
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
)


def test_classes_order() -> None:
    assert CLASSES == EXPECTED
    validate_classes(list(EXPECTED))
    assert class_index("qingdaofu") == 7
    assert class_name_zh("xiahuyu") == "虾虎鱼"


def test_all_classes_have_chinese_name() -> None:
    assert set(CLASSES_ZH) == set(CLASSES)
    assert all(CLASSES_ZH[name] for name in CLASSES)


def test_source_key_removes_rf_suffix() -> None:
    assert source_key(Path("heiyu_0001_jpg.rf.abcdef123.jpg")) == "heiyu_0001_jpg"
    assert source_key(Path("jiyu_0002.jpg")) == "jiyu_0002"


def test_split_is_deterministic_and_grouped() -> None:
    groups = {}
    for index, cls_id in enumerate(range(12)):
        for n in range(12):
            key = f"g{cls_id}_{n}"
            groups[key] = [{"classes": [cls_id]}]
    first = split_groups(groups, seed=7)
    second = split_groups(groups, seed=7)
    assert first == second
    assert set(first) == set(groups)
    assert set(first.values()) <= {"train", "val", "test"}
    # 每类 12 组，>=10 组应拆出 val/test
    assert any(split == "val" for split in first.values())
    assert any(split == "test" for split in first.values())

    rare = {"rare_a": [{"classes": [0]}], "rare_b": [{"classes": [0]}], "rare_c": [{"classes": [0]}]}
    assert set(split_groups(rare, seed=7).values()) == {"train"}
