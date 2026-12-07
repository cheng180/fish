#!/usr/bin/env python3
"""Fish1 v1（YOLO26 实例分割）数据校验与可复现切分。

原始导出只有 ``train/images`` + ``train/labels``，没有 ``valid``/``test``；
本工具按源图分组做 80/10/10 切分，生成 Ultralytics 可直接训练的
``data.yaml`` 和记录统计的 ``manifest.json``。

原始数据不进入仓库；输出默认写到 ``runs/seg/data/fish12-seg``，``runs/`` 已被忽略。

用法（从仓库根目录）：

    python training/modules/segmentation/src/prepare_fish12_seg.py \
      --source "D:/deepfish/数据集/Fish1.v1i.yolo26" \
      --out runs/seg/data/fish12-seg

先只校验、不复制：

    python .../prepare_fish12_seg.py --source ... --dry-run

注意：
- 标签格式为 YOLO 分割：``class x1 y1 x2 y2 ...``（归一化多边形）。
- 类别 id 顺序必须与 ``fish_train/labels.py`` 和源 ``data.yaml`` 一致。
- 空标签文件保留为负样本；实例很少的类别（caoyu 3 / xunyu 18）不强行拆 val/test。
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

import yaml

MODULE_ROOT = Path(__file__).resolve().parents[1]
if str(MODULE_ROOT) not in sys.path:
    sys.path.insert(0, str(MODULE_ROOT))

from fish_train.labels import CLASSES, CLASSES_ZH  # noqa: E402

IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
#: 低于该分组数的类别不拆 val/test，全部进 train，避免稀有类训练样本被抽空。
MIN_GROUPS_FOR_VAL = 10
SPLITS = ("train", "val", "test")


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def source_key(path: Path) -> str:
    """去掉 Roboflow 的 ``.rf.<hash>`` 增强/导出后缀，得到源图分组键。"""
    stem = path.stem
    return re.sub(r"\.rf\.[0-9a-f]+$", "", stem, flags=re.IGNORECASE).lower()


def read_source_classes(source: Path) -> list[str]:
    data_yaml = source / "data.yaml"
    if not data_yaml.is_file():
        raise ValueError(f"源数据集缺少 data.yaml：{data_yaml}")
    payload = yaml.safe_load(data_yaml.read_text(encoding="utf-8")) or {}
    names = payload.get("names")
    if isinstance(names, dict):
        classes = [str(names[key]) for key in sorted(names, key=lambda k: int(k))]
    elif isinstance(names, list):
        classes = [str(item) for item in names]
    else:
        raise ValueError(f"{data_yaml} 缺少 names 列表/映射")
    if classes != list(CLASSES):
        raise ValueError(
            "源 data.yaml 类别顺序与 fish_train/labels.py 不一致：\n"
            f"  data.yaml: {classes}\n"
            f"  labels.py: {list(CLASSES)}"
        )
    return classes


def parse_label_file(path: Path) -> tuple[list[int], int]:
    """返回 (class ids, 实例数)；严格校验分割多边形。"""
    class_ids: list[int] = []
    instances = 0
    for line_no, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if not line:
            continue
        parts = line.split()
        if len(parts) < 7:
            raise ValueError(f"{path}:{line_no} 不是合法分割多边形（至少 3 个点）")
        try:
            class_id = int(parts[0])
            coords = [float(item) for item in parts[1:]]
        except ValueError as exc:
            raise ValueError(f"{path}:{line_no} 存在非数字字段：{line[:80]!r}") from exc
        if class_id < 0 or class_id >= len(CLASSES):
            raise ValueError(f"{path}:{line_no} 类别 id={class_id} 超出 0..{len(CLASSES) - 1}")
        if len(coords) % 2 != 0 or len(coords) < 6:
            raise ValueError(f"{path}:{line_no} 坐标数量不是成对的多边形坐标")
        if any(value < -1e-6 or value > 1 + 1e-6 for value in coords):
            raise ValueError(f"{path}:{line_no} 坐标超出 [0,1]")
        class_ids.append(class_id)
        instances += 1
    return class_ids, instances


def collect_records(source: Path) -> tuple[list[dict], Counter]:
    images_dir = source / "train" / "images"
    labels_dir = source / "train" / "labels"
    if not images_dir.is_dir() or not labels_dir.is_dir():
        raise ValueError(f"源数据集缺少 train/images 或 train/labels：{source}")
    records: list[dict] = []
    class_counts: Counter = Counter()
    for image_path in sorted(images_dir.iterdir()):
        if not image_path.is_file() or image_path.suffix.lower() not in IMAGE_SUFFIXES:
            continue
        label_path = labels_dir / f"{image_path.stem}.txt"
        if not label_path.is_file():
            raise ValueError(f"图像缺少标签文件：{image_path.name} -> {label_path.name}")
        class_ids, instances = parse_label_file(label_path)
        class_counts.update(class_ids)
        records.append(
            {
                "image": image_path,
                "label": label_path,
                "classes": class_ids,
                "instances": instances,
                "key": source_key(image_path),
            }
        )
    if not records:
        raise ValueError(f"{images_dir} 中没有找到图像")
    return records, class_counts


def grouped(records: list[dict]) -> dict[str, list[dict]]:
    groups: dict[str, list[dict]] = defaultdict(list)
    for record in records:
        groups[record["key"]].append(record)
    return dict(groups)


def split_groups(groups: dict[str, list[dict]], seed: int) -> dict[str, str]:
    """按每组的稀有主类分层；稀有类不拆 val/test。返回 group key -> split。"""
    class_group_counts: Counter = Counter()
    for group in groups.values():
        class_group_counts.update({class_id for rec in group for class_id in rec["classes"]})

    by_primary: dict[int, list[str]] = defaultdict(list)
    for key, group in groups.items():
        classes = [class_id for rec in group for class_id in rec["classes"]]
        if classes:
            primary = min(classes, key=lambda cid: (class_group_counts[cid], cid))
        else:
            primary = -1
        by_primary[primary].append(key)

    assignment: dict[str, str] = {}
    for primary in sorted(by_primary):
        keys = sorted(by_primary[primary], key=lambda key: sha256_text(f"{seed}:{key}"))
        count = len(keys)
        if primary >= 0 and count >= MIN_GROUPS_FOR_VAL:
            val_count = max(1, round(count * 0.1))
            test_count = max(1, round(count * 0.1))
            if val_count + test_count >= count:
                val_count = max(1, (count - 1) // 2)
                test_count = max(0, count - 1 - val_count)
        else:
            val_count = test_count = 0
        for index, key in enumerate(keys):
            if index < val_count:
                assignment[key] = "val"
            elif index < val_count + test_count:
                assignment[key] = "test"
            else:
                assignment[key] = "train"
    return assignment


def build_manifest(
    *,
    source: Path,
    out: Path,
    classes: list[str],
    class_counts: Counter,
    split_records: dict[str, list[dict]],
    seed: int,
) -> dict:
    split_stats = {}
    for split in SPLITS:
        records = split_records[split]
        counts = Counter()
        for record in records:
            counts.update(record["classes"])
        split_stats[split] = {
            "images": len(records),
            "instances": sum(record["instances"] for record in records),
            "classInstances": {name: counts.get(index, 0) for index, name in enumerate(classes)},
        }
    return {
        "dataset": "Fish1",
        "version": "v1",
        "task": "segment",
        "source": str(source.resolve()),
        "output": str(out.resolve()),
        "sourceDataYamlSha256": hashlib.sha256((source / "data.yaml").read_bytes()).hexdigest(),
        "license": "CC BY 4.0",
        "sourceUrl": "https://universe.roboflow.com/yolov8-z3vfi/fish1-pv4ki",
        "classes": [{"id": index, "name": name, "zh": CLASSES_ZH.get(name, name)} for index, name in enumerate(classes)],
        "classCounts": {name: class_counts.get(index, 0) for index, name in enumerate(classes)},
        "splits": split_stats,
        "seed": seed,
        "splitRule": "group by source image key; stratified by rarest group class; 80/10/10; groups with <10 use train only",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }


def write_split(out: Path, records: list[dict], split: str) -> None:
    image_dir = out / "images" / split
    label_dir = out / "labels" / split
    image_dir.mkdir(parents=True, exist_ok=True)
    label_dir.mkdir(parents=True, exist_ok=True)
    for record in records:
        shutil.copy2(record["image"], image_dir / record["image"].name)
        shutil.copy2(record["label"], label_dir / record["label"].name)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Fish1 v1 分割数据校验与切分")
    parser.add_argument("--source", required=True, help="原始 Fish1.v1i.yolo26 目录")
    parser.add_argument("--out", default="runs/seg/data/fish12-seg", help="输出目录")
    parser.add_argument("--seed", type=int, default=20261207, help="切分随机种子")
    parser.add_argument("--dry-run", action="store_true", help="只校验与统计，不复制")
    parser.add_argument("--overwrite", action="store_true", help="覆盖已存在的输出目录")
    args = parser.parse_args(argv)

    source = Path(args.source).expanduser().resolve()
    out = Path(args.out).expanduser().resolve()
    if not source.is_dir():
        raise SystemExit(f"源数据集不存在：{source}")
    if out.exists() and any(out.iterdir()) and not args.overwrite and not args.dry_run:
        raise SystemExit(f"输出目录非空：{out}（加 --overwrite 覆盖）")

    classes = read_source_classes(source)
    records, class_counts = collect_records(source)
    groups = grouped(records)
    assignment = split_groups(groups, args.seed)
    split_records: dict[str, list[dict]] = {split: [] for split in SPLITS}
    for key, group in groups.items():
        split = assignment[key]
        split_records[split].extend(group)

    print(f"source: {source}")
    print(f"images: {len(records)}  labels: {len(records)}  groups: {len(groups)}")
    print(f"classes: {len(classes)}  instances: {sum(record['instances'] for record in records)}")
    for split in SPLITS:
        print(
            f"  {split:5s} images={len(split_records[split]):4d} "
            f"instances={sum(record['instances'] for record in split_records[split]):4d}"
        )
    rare = [name for index, name in enumerate(classes) if class_counts.get(index, 0) < 30]
    if rare:
        print(f"  rare classes (<30 instances, may not have val/test coverage): {', '.join(rare)}")

    if args.dry_run:
        print("dry-run: skip copying")
        return 0

    if out.exists():
        shutil.rmtree(out)
    for split in SPLITS:
        write_split(out, split_records[split], split)

    data_yaml = out / "data.yaml"
    payload = {
        "path": str(out),
        "train": "images/train",
        "val": "images/val",
        "test": "images/test",
        "names": {index: name for index, name in enumerate(classes)},
    }
    data_yaml.write_text(yaml.safe_dump(payload, allow_unicode=True, sort_keys=False), encoding="utf-8")
    manifest = build_manifest(
        source=source,
        out=out,
        classes=classes,
        class_counts=class_counts,
        split_records=split_records,
        seed=args.seed,
    )
    (out / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"wrote: {data_yaml}")
    print(f"wrote: {out / 'manifest.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
