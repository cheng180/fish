"""把七个来源合并成十类 YOLO 检测数据集。

来源与映射见 ``fish_train/labels.py`` 的 ``SOURCE_LABEL_MAP``。
规则：
- ``fish-data`` 整源划入 test，不参与 train/val（跨源测试集）。
- 其余来源按「来源 + 文件名 50 帧一块」分组，整组划入 train 或 val（9:1），防相邻帧泄漏。
- 每类图像数封顶 5,000，按组抽样，超限的后续组整组丢弃。
- 原始数据只读，输出写到一个新目录。

用法：
    python src/build_ten_class_dataset.py --sources-root <samples 目录> --out <输出目录>
"""

from __future__ import annotations

import argparse
import collections
import json
import shutil
import zipfile
from pathlib import Path

import yaml

CLASSES = (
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
)

SOURCE_LABEL_MAP = {
    "fish": "tilapia",
    "tilapia": "tilapia",
    "telapia": "tilapia",
    "niletilapia": "tilapia",
    "crucian": "crucian_carp",
    "cruciancarp": "crucian_carp",
    "goldfish": "crucian_carp",
    "carp": "common_carp",
    "commoncarp": "common_carp",
    "mirrorcarp": "common_carp",
    "koi": "common_carp",
    "catfish": "catfish",
    "stripedcatfish": "catfish",
    "mullet": "mullet",
    "rohu": "rohu",
    "indiancarp": "rohu",
    "grasscarp": "grass_carp",
    "silvercarp": "silver_carp",
    "milkfish": "milkfish",
    "bangus": "milkfish",
    "perch": "european_perch",
}

# 每个来源的类别名表（顺序即该来源标签文件里的 class id）
SOURCE_CLASSES: dict[str, list[str]] = {
    "crucian-detect": ["crucian_carp"],
    "crucian-golden": ["crucian_carp"],
    "sylfishbd": ["telapia", "boal", "pabda", "koi"],
    "roboflow-inland": ["Catfish", "Milkfish", "Silver_perch", "Tilapia"],
    "fish-lvore": None,  # 从 zip 内的 data.yaml 读
    "fish-pytorch": None,
    "fish-data": None,
    "roboflow-fish-detection": None,
    "tilapia-dataset": None,
}

TEST_ONLY = {"fish-data"}
CAP_PER_CLASS = 5000
BLOCK = 50


def norm(label: str) -> str | None:
    key = "".join(ch for ch in label.lower() if ch.isalnum())
    return SOURCE_LABEL_MAP.get(key)


def block_key(source: str, stem: str) -> str:
    digits = "".join(ch for ch in stem if ch.isdigit())
    return f"{source}|{int(digits or 0) // BLOCK:05d}"


def read_yaml_classes(archive: zipfile.ZipFile) -> list[str]:
    for name in archive.namelist():
        if name.lower().endswith((".yaml", ".yml")) and name.count("/") <= 1:
            text = archive.read(name).decode("utf-8", "replace")
            lines = text.splitlines()
            for index, line in enumerate(lines):
                if line.strip().startswith("names:"):
                    inline = line.split("names:", 1)[1].strip()
                    if inline:
                        try:
                            return [str(v) for v in eval(inline)]  # noqa: S307
                        except Exception:  # noqa: BLE001
                            pass
                    names: list[str] = []
                    for extra in lines[index + 1 :]:
                        if extra.startswith(" ") and ":" in extra:
                            names.append(extra.split(":", 1)[1].strip().strip("'\""))
                        elif names:
                            break
                    return names
    return []


def iter_zip_items(path: Path):
    """产出 (split, image_name, image_bytes_loader, label_text)。"""
    archive = zipfile.ZipFile(path)
    classes = SOURCE_CLASSES[path.stem] or read_yaml_classes(archive)
    names = archive.namelist()
    images = {
        Path(n).name: n
        for n in names
        if Path(n).suffix.lower() in {".jpg", ".jpeg", ".png"}
    }
    labels = {Path(n).stem: n for n in names if n.lower().endswith(".txt")}
    for image_name, image_entry in sorted(images.items()):
        stem = Path(image_name).stem
        split = "test"
        for candidate in ("train", "valid", "val", "test"):
            if f"/{candidate}/" in image_entry:
                split = {"valid": "val"}.get(candidate, candidate)
                break
        text = archive.read(labels[stem]).decode("utf-8", "replace") if stem in labels else ""
        yield split, image_name, lambda e=image_entry: archive.read(e), text, classes


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sources-root", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    src = Path(args.sources_root)
    out = Path(args.out)
    staging = out / "_staging"
    staging.mkdir(parents=True, exist_ok=True)

    records = []  # (source, split_hint, image_name, loader, mapped_lines, block)

    def collect(source: str, split_hint: str, image_name: str, loader, text: str, classes: list[str]):
        lines = []
        for line in text.splitlines():
            parts = line.split()
            if len(parts) < 5 or not parts[0].lstrip("+-").isdigit():
                continue
            index = int(parts[0])
            raw = classes[index] if index < len(classes) else ""
            mapped = norm(raw)
            if mapped is None:
                continue
            cid = CLASSES.index(mapped)
            lines.append(f"{cid} " + " ".join(parts[1:5]))
        if not lines:
            return
        records.append((source, split_hint, image_name, loader, lines, block_key(source, Path(image_name).stem)))

    # 1) 已转换的目录型来源
    for source in ("crucian-detect", "crucian-golden", "sylfishbd", "roboflow-inland"):
        root = src / "detect" / source
        if not root.is_dir():
            continue
        classes = SOURCE_CLASSES[source]
        for split in ("train", "val", "valid", "test"):
            for image_path in sorted((root / "images" / split).glob("*")):
                if not image_path.is_file():
                    continue
                label = root / "labels" / split / (image_path.stem + ".txt")
                text = label.read_text(encoding="utf-8") if label.is_file() else ""
                collect(source, split, image_path.name,
                        lambda p=image_path: p.read_bytes(), text, classes)

    # 2) ZIP 型来源
    for source in ("fish-lvore", "fish-pytorch", "fish-data", "roboflow-fish-detection", "tilapia-dataset"):
        path = src / "detect-src" / f"{source}.zip"
        if not path.is_file():
            continue
        for split, image_name, loader, text, classes in iter_zip_items(path):
            collect(source, split, image_name, loader, text, classes)

    # 3) 划分：fish-data 全进 test；其余按组 9:1
    by_block: dict[str, list] = collections.defaultdict(list)
    for record in records:
        by_block[record[5]].append(record)

    class_images: collections.Counter = collections.Counter()
    plan: list[tuple] = []
    for block in sorted(by_block):
        items = by_block[block]
        source = items[0][0]
        if source in TEST_ONLY:
            plan.extend([("test", item) for item in items])
            continue
        classes_in_block = {
            str(line.split()[0]) for item in items for line in item[4]
        }
        # 封顶：若该组所有类都已满，则跳过
        if all(class_images[CLASSES[int(c)]] >= CAP_PER_CLASS for c in classes_in_block):
            continue
        target = "val" if (hash(block) % 10 == 0) else "train"
        plan.extend([(target, item) for item in items])
        for item in items:
            for cls_id in {str(line.split()[0]) for line in item[4]}:
                class_images[CLASSES[int(cls_id)]] += 1

    # 4) 落盘
    stats = collections.Counter()
    written: set[tuple[str, str]] = set()
    for split, (source, _hint, image_name, loader, lines, _block) in plan:
        key = (split, image_name)
        if key in written:
            continue
        written.add(key)
        image_dir = out / "images" / split
        label_dir = out / "labels" / split
        image_dir.mkdir(parents=True, exist_ok=True)
        label_dir.mkdir(parents=True, exist_ok=True)
        target = image_dir / f"{source}_{image_name}"
        if not target.exists():
            target.write_bytes(loader())
        (label_dir / f"{source}_{Path(image_name).stem}.txt").write_text(
            "\n".join(lines) + "\n", encoding="utf-8"
        )
        stats[f"{split}_images"] += 1
        for line in lines:
            stats[CLASSES[int(line.split()[0])]] += 1

    (out / "data.yaml").write_text(
        yaml.safe_dump(
            {
                "train": "images/train",
                "val": "images/val",
                "test": "images/test",
                "names": {i: name for i, name in enumerate(CLASSES)},
            },
            allow_unicode=True,
            sort_keys=False,
        ),
        encoding="utf-8",
    )
    (out / "build-stats.json").write_text(
        json.dumps(dict(stats), ensure_ascii=False, indent=2), encoding="utf-8"
    )
    shutil.rmtree(staging, ignore_errors=True)
    print(json.dumps(dict(stats), ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
