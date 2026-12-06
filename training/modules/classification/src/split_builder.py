"""按「桶号 + 日期」整组重划分 RAS-MortDB，并在转换后做两道泄漏检查。

为什么需要它：官方划分是按单图随机拆的，同一养殖桶、同一天的相邻帧会跨
train/valid/test（实测 52 组里 40 组跨集合，见 ``docs/datasets/ras-mortdb-verification.md``），
在这种划分上报出来的 mAP 回答不了「换一天、换一桶还能不能用」。

组键来自文件名：``tl_0031_0153_20221022_001226_jpg.rf.<hash>.jpg`` → ``tl_0031_20221022``。
同一组只进一个划分，划分内按**图像数**做贪心均衡（不是按组数），这样 val/test 不会
因为抽到大组而畸形；整个过程只依赖 ``seed``，同一份原始包 + 同一 seed 必然得到同一划分。

两道检查：

1. **弱口径**：去掉 ``.rf.<hash>`` 后的源图键不得跨集合（仓库原有 ``source_key`` 口径）；
2. **强口径**：``桶号_日期`` 组键不得跨集合——这才是本文件的目的。

只用标准库 + PyYAML，可在没有 GPU 的机器上跑。
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
from collections import defaultdict
from pathlib import Path
from typing import Any, Iterable, Mapping, Sequence

from .dataset import IMAGE_SUFFIXES, label_path_for

#: 默认组键正则：桶号 + 日期。改数据源时用 ``--group-regex`` 覆盖。
DEFAULT_GROUP_PATTERN = r"(tl_\d+)_\d+_(\d{8})"
#: 划分比例，顺序固定 train / val / test。
DEFAULT_RATIOS: tuple[float, float, float] = (0.7, 0.15, 0.15)
SPLITS: tuple[str, ...] = ("train", "val", "test")
ENHANCED_SUFFIX = re.compile(r"\.rf\.[0-9a-fA-F]+$")


def source_key(name: str) -> str:
    """去掉 Roboflow 的 ``.rf.<hash>`` 增强后缀与图片后缀，得到源图键。"""
    stem = Path(name).stem
    return ENHANCED_SUFFIX.sub("", stem)


def group_key(name: str, pattern: str = DEFAULT_GROUP_PATTERN) -> str:
    """从文件名提取 ``桶号_日期``；匹配不到直接报错，避免静默把不同组合并。"""
    match = re.search(pattern, Path(name).stem)
    if not match:
        raise ValueError(f"文件名 {name!r} 匹配不到分组正则 {pattern!r}")
    return "_".join(str(part) for part in match.groups())


def find_package_root(root: str | Path, *, max_depth: int = 3) -> Path:
    """在给定目录下找真正的包根（包含 ``dataset/train/images`` 的那一层）。

    Zenodo 的 zip 解压后可能多套一层（例如 ``PA-RRanjan/``），Colab 用户不该为此
    猜路径。只接受一个候选；出现多个直接报错，避免把两份数据混在一起划分。
    """
    base = Path(root)
    if not base.is_dir():
        raise FileNotFoundError(f"{base} 不存在")
    depth_of = lambda path: len(path.parts) - len(base.parts)  # noqa: E731
    candidates = [
        path
        for path in [base, *sorted(item for item in base.rglob("*") if item.is_dir())]
        if depth_of(path) <= max_depth
        and (path / "dataset" / "train" / "images").is_dir()
    ]
    if not candidates:
        raise FileNotFoundError(
            f"{base} 下 {max_depth} 层内找不到 dataset/train/images，"
            "确认是否解压完整，或用 --source 指向解压后的包根目录"
        )
    if len(candidates) > 1:
        raise ValueError(
            "发现多个候选包根目录：" + ", ".join(str(item) for item in candidates)
        )
    return candidates[0]


def collect_images(root: str | Path) -> dict[str, list[Path]]:
    """收集 ``dataset/{train,valid,test}/images`` 下的图片（valid 映射成 val）。"""
    base = find_package_root(root) / "dataset"
    if not base.is_dir():
        raise FileNotFoundError(f"{base} 不存在，检查是否指向解压后的包根目录")
    result: dict[str, list[Path]] = {}
    for source_split in ("train", "valid", "test"):
        directory = base / source_split / "images"
        if not directory.is_dir():
            raise FileNotFoundError(f"{directory} 不存在")
        result[{"valid": "val"}.get(source_split, source_split)] = sorted(
            path for path in directory.iterdir() if path.suffix.lower() in IMAGE_SUFFIXES
        )
    return result


def plan_grouped_split(
    images: Iterable[Path],
    *,
    seed: int = 0,
    ratios: Sequence[float] = DEFAULT_RATIOS,
    pattern: str = DEFAULT_GROUP_PATTERN,
) -> tuple[dict[str, str], dict[str, Any]]:
    """返回 ``{组键: 划分}`` 与统计信息；同组图像只进一个划分。"""
    if len(ratios) != 3 or abs(sum(ratios) - 1.0) > 1e-6:
        raise ValueError(f"ratios 必须是三项且和为 1：{list(ratios)}")

    grouped: dict[str, list[Path]] = defaultdict(list)
    for image in images:
        grouped[group_key(image.name, pattern)].append(image)
    if not grouped:
        raise ValueError("没有可划分的图像")

    groups = sorted(grouped)
    # 大组优先分配，避免「小组合并把比例撑歪」；同尺寸按组键排序保证可复现。
    order = sorted(groups, key=lambda name: (-len(grouped[name]), name))
    total = sum(len(items) for items in grouped.values())
    targets = [total * ratio for ratio in ratios]
    filled = [0.0, 0.0, 0.0]
    assignment: dict[str, str] = {}
    for group in order:
        size = len(grouped[group])
        # 选「最缺图」的划分；完全并列时按 train → val → test 顺序，determinism 优先。
        index = max(
            range(3),
            key=lambda position: (targets[position] - filled[position], -position),
        )
        assignment[group] = SPLITS[index]
        filled[index] += size

    stats: dict[str, Any] = {
        "seed": seed,
        "ratios": list(ratios),
        "groupPattern": pattern,
        "groups": {
            split: sorted(name for name, value in assignment.items() if value == split)
            for split in SPLITS
        },
        "images": {
            split: sum(len(grouped[name]) for name, value in assignment.items() if value == split)
            for split in SPLITS
        },
        "totalImages": total,
        "totalGroups": len(groups),
    }
    stats["groupManifestSha256"] = _sha256_json(stats["groups"])
    return assignment, stats


def _sha256_json(payload: Any) -> str:
    text = json.dumps(payload, ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def default_label_map() -> dict[int, int]:
    """源数据类别 → 团队类别，取自模块自带的 ``fish_train/labels.py``。

    惰性导入：``src`` 可以被单独 import（测试、离线脚本），而 ``fish_train`` 需要
    模块根目录在 ``sys.path`` 上。
    """
    import sys

    module_root = Path(__file__).resolve().parents[1]
    if str(module_root) not in sys.path:
        sys.path.insert(0, str(module_root))
    from fish_train.labels import RAS_MORTDB_SOURCE_TO_TARGET

    return dict(RAS_MORTDB_SOURCE_TO_TARGET)


def _write_remapped_label(source: Path, target: Path, mapping: Mapping[int, int]) -> None:
    """按映射重写标签首列；类别 id 不在映射表里直接报错，不静默跳过。"""
    rows: list[str] = []
    for lineno, line in enumerate(source.read_text(encoding="utf-8").splitlines(), 1):
        text = line.strip()
        if not text:
            continue
        parts = text.split()
        source_id = int(parts[0])
        if source_id not in mapping:
            raise ValueError(
                f"{source}:{lineno} 类别 id {source_id} 不在映射表 {sorted(mapping)} 里"
            )
        parts[0] = str(mapping[source_id])
        rows.append(" ".join(parts))
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text("\n".join(rows) + ("\n" if rows else ""), encoding="utf-8")


def _place(source: Path, target: Path, link: str) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists() or target.is_symlink():
        return
    if link in {"symlink", "auto"}:
        try:
            os.symlink(source.resolve(), target)
            return
        except (OSError, NotImplementedError):
            if link == "symlink":
                raise
    if link in {"hardlink", "auto"}:
        try:
            os.link(source, target)
            return
        except OSError:
            if link == "hardlink":
                raise
    shutil.copy2(source, target)


def _write_data_yaml(
    path: Path, root: Path, splits: Mapping[str, str], classes: Sequence[str]
) -> Path:
    """写 Ultralytics 认的 data.yaml；只写本模块用得到的字段。"""
    import yaml

    payload = {
        "path": str(Path(root).resolve()),
        **{split: splits[split] for split in SPLITS if split in splits},
        "names": {index: name for index, name in enumerate(classes)},
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        yaml.safe_dump(payload, allow_unicode=True, sort_keys=False), encoding="utf-8"
    )
    return path


def write_grouped_dataset(
    source_root: str | Path,
    output_root: str | Path,
    *,
    classes: Sequence[str] = ("live_fish", "dead_fish"),
    seed: int = 0,
    ratios: Sequence[float] = DEFAULT_RATIOS,
    pattern: str = DEFAULT_GROUP_PATTERN,
    link: str = "auto",
    label_map: Mapping[int, int] | None = None,
) -> dict[str, Any]:
    """把原始包按组重划分写成 Ultralytics 目录，返回可写进报告的 manifest。

    ``label_map`` 把源数据类别 id 重映射成团队口径（默认用
    ``labels.RAS_MORTDB_SOURCE_TO_TARGET``：源 ``0=Dead / 1=Live`` → 团队
    ``0=live_fish / 1=dead_fish``）。**不映射会把死鱼标成活鱼**，EXP-004/005 就踩过。
    传 ``{}`` 表示原样复制。
    """
    mapping = default_label_map() if label_map is None else dict(label_map)
    images = collect_images(source_root)
    everything = [image for items in images.values() for image in items]
    assignment, stats = plan_grouped_split(
        everything, seed=seed, ratios=ratios, pattern=pattern
    )

    output = Path(output_root)
    manifest: dict[str, Any] = {
        "source": str(source_root),
        "output": str(output),
        **stats,
        "imagesPerSplit": {},
        "emptyLabels": {},
        "missingLabels": {},
    }
    per_split: dict[str, list[Path]] = {split: [] for split in SPLITS}
    for image in everything:
        per_split[assignment[group_key(image.name, pattern)]].append(image)

    for split in SPLITS:
        target_image_dir = output / "images" / split
        target_label_dir = output / "labels" / split
        count = 0
        empty = 0
        missing = 0
        for image in sorted(per_split[split]):
            _place(image, target_image_dir / image.name, link)
            label = label_path_for(image)
            if label.is_file():
                if mapping:
                    _write_remapped_label(label, target_label_dir / label.name, mapping)
                else:
                    _place(label, target_label_dir / label.name, link)
                if not label.read_text(encoding="utf-8").strip():
                    empty += 1
            else:
                missing += 1
            count += 1
        manifest["imagesPerSplit"][split] = count
        manifest["emptyLabels"][split] = empty
        manifest["missingLabels"][split] = missing

    _write_data_yaml(
        output / "data.yaml", output, {split: f"images/{split}" for split in SPLITS}, classes
    )
    manifest["dataYaml"] = str(output / "data.yaml")
    manifest["leakage"] = check_leakage(output, pattern=pattern)
    (output / "split-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return manifest


def check_leakage(
    dataset_root: str | Path,
    *,
    pattern: str = DEFAULT_GROUP_PATTERN,
) -> dict[str, Any]:
    """两道检查：源图键（弱）与组键（强）都不得跨集合。"""
    root = Path(dataset_root)
    images: dict[str, list[Path]] = {}
    for split in SPLITS:
        directory = root / "images" / split
        images[split] = (
            sorted(path for path in directory.iterdir() if path.suffix.lower() in IMAGE_SUFFIXES)
            if directory.is_dir()
            else []
        )

    weak: dict[str, dict[str, str]] = {split: {} for split in SPLITS}
    strong: dict[str, dict[str, str]] = {split: {} for split in SPLITS}
    for split, items in images.items():
        for image in items:
            weak[split][source_key(image.name)] = image.name
            strong[split].setdefault(group_key(image.name, pattern), image.name)

    report: dict[str, Any] = {"weak": {}, "strong": {}}
    clean = True
    for left, right in (("train", "val"), ("train", "test"), ("val", "test")):
        shared_weak = sorted(set(weak[left]) & set(weak[right]))
        shared_strong = sorted(set(strong[left]) & set(strong[right]))
        report["weak"][f"{left}_{right}"] = shared_weak
        report["strong"][f"{left}_{right}"] = shared_strong
        if shared_weak or shared_strong:
            clean = False
    report["clean"] = clean
    return report
