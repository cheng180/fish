"""把 Fish1 v1 的 12 类源数据转成 10 类（去掉草鱼/鲟鱼），供 prepare 脚本切分。

为什么要单独一步：上游 ``prepare_fish12_seg.py`` 会校验源 ``data.yaml`` 的类别
顺序必须与 ``fish_train/labels.py`` 完全一致。本模块把类别收敛到 10 类后，
源数据也需要同步重映射，否则校验必然失败。

规则：
1. 标签里出现 ``caoyu``（源 0）或 ``xunyu``（源 9）的图片**整张丢弃**；
2. 其余实例的类别 id 按 ``SOURCE_CLASSES → CLASSES`` 重映射为 0..9；
3. 多边形坐标原样保留（仍为归一化成对坐标）；
4. 输出 ``<out>/train/{images,labels}`` 与 10 类 ``data.yaml``。

用法::

    python src/make_fish10_source.py --source "D:/deepfish/数据集/Fish1.v1i.yolo26" --out runs/seg/data/fish10-source
"""

from __future__ import annotations

import argparse
import shutil
import sys
from collections import Counter
from pathlib import Path

import yaml

MODULE_ROOT = Path(__file__).resolve().parents[1]
if str(MODULE_ROOT) not in sys.path:
    sys.path.insert(0, str(MODULE_ROOT))

from fish_train.labels import (  # noqa: E402
    CLASSES,
    CLASSES_ZH,
    DROPPED_SOURCE_CLASSES,
    SOURCE_CLASSES,
    SOURCE_TO_LOCAL,
)

IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Fish1 12 类 → 10 类源数据")
    ap.add_argument("--source", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--overwrite", action="store_true")
    args = ap.parse_args(argv)

    src = args.source
    images_dir = src / "train" / "images"
    labels_dir = src / "train" / "labels"
    if not images_dir.is_dir() or not labels_dir.is_dir():
        raise SystemExit(f"源目录缺少 train/images 或 train/labels：{src}")

    data_yaml = src / "data.yaml"
    if data_yaml.is_file():
        payload = yaml.safe_load(data_yaml.read_text(encoding="utf-8")) or {}
        names = payload.get("names")
        if isinstance(names, dict):
            names = [str(names[k]) for k in sorted(names, key=lambda x: int(x))]
        if names and [str(n) for n in names] != list(SOURCE_CLASSES):
            raise SystemExit(
                "源 data.yaml 的类别与预期的 12 类不符：\n"
                f"  实际：{names}\n  预期：{list(SOURCE_CLASSES)}"
            )

    out = args.out
    if out.exists():
        if not args.overwrite:
            raise SystemExit(f"{out} 已存在，加 --overwrite 覆盖")
        shutil.rmtree(out)
    (out / "train" / "images").mkdir(parents=True)
    (out / "train" / "labels").mkdir(parents=True)

    kept = dropped = 0
    per_class: Counter = Counter()
    dropped_by_class: Counter = Counter()

    for image_path in sorted(images_dir.iterdir()):
        if not image_path.is_file() or image_path.suffix.lower() not in IMAGE_SUFFIXES:
            continue
        label_path = labels_dir / f"{image_path.stem}.txt"
        if not label_path.is_file():
            raise SystemExit(f"图像缺少标签：{image_path.name}")
        lines = [l.strip() for l in label_path.read_text(encoding="utf-8").splitlines() if l.strip()]

        mapped: list[str] = []
        hit_drop = False
        for line in lines:
            parts = line.split()
            src_name = SOURCE_CLASSES[int(parts[0])]
            if src_name in DROPPED_SOURCE_CLASSES:
                hit_drop = True
                dropped_by_class[src_name] += 1
                break
            local = SOURCE_TO_LOCAL[src_name]
            if local is None:
                hit_drop = True
                break
            mapped.append(" ".join([str(CLASSES.index(local))] + parts[1:]))
            per_class[local] += 1

        if hit_drop or not mapped:
            dropped += 1
            continue

        shutil.copy2(image_path, out / "train" / "images" / image_path.name)
        (out / "train" / "labels" / (image_path.stem + ".txt")).write_text(
            "\n".join(mapped) + "\n", encoding="utf-8")
        kept += 1

    (out / "data.yaml").write_text(
        "path: {}\ntrain: train/images\n\nnames:\n{}\n".format(
            out.as_posix(),
            "\n".join("  {}: {}".format(i, n) for i, n in enumerate(CLASSES)),
        ),
        encoding="utf-8",
    )

    print(f"保留 {kept} 张，丢弃 {dropped} 张（含 {', '.join(DROPPED_SOURCE_CLASSES)}）")
    print("丢弃实例来源：", dict(dropped_by_class))
    print("保留实例：", {CLASSES_ZH.get(k, k): v for k, v in per_class.most_common()})
    print("类别数：", len(CLASSES))
    print("输出 ->", out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
