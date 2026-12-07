"""按实例 mask 外接框裁剪原图，生成只含鱼体的裁剪数据集（给 seg 训练用）。

设计要点（对应需求说明书 FR-2 ~ FR-5）：

1. **只读源数据**：本脚本绝不写回 ``--source``，所有产物落在 ``--out``。
2. **一个实例一张裁剪图**：以该实例 mask 的外接框为基准，四周扩 ``--margin``（默认 10%）。
3. **裁剪框内其他鱼照标**：凡与外接框相交的实例都写入新标签，多边形按裁剪框截断后重新归一化。
   鱼只露一条尾巴也算标注，避免模型把“半条鱼”当背景。
4. **split 继承**：原图在哪个 split，裁剪块就进哪个 split，同一原图的多块不会跨集。
5. **丢弃规则**：裁剪后短边 < ``--min-side``、多边形截断后不足 3 点、或整块无实例。

用法::

    python src/make_crop_dataset.py --source runs/seg/data/fish10-seg --out runs/seg/data/fish10-crops
"""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
from collections import Counter
from pathlib import Path

import yaml
from PIL import Image

MODULE_ROOT = Path(__file__).resolve().parents[1]
if str(MODULE_ROOT) not in sys.path:
    sys.path.insert(0, str(MODULE_ROOT))

from fish_train.labels import CLASSES  # noqa: E402

SPLITS = ("train", "val", "test")
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def parse_polygons(path: Path) -> list[tuple[int, list[tuple[float, float]]]]:
    """读 YOLO 分割标签：``class x1 y1 x2 y2 ...``（归一化）。"""
    items: list[tuple[int, list[tuple[float, float]]]] = []
    for line_no, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if not line:
            continue
        parts = line.split()
        if len(parts) < 7 or (len(parts) - 1) % 2:
            raise ValueError(f"{path}:{line_no} 不是合法多边形")
        class_id = int(parts[0])
        if not 0 <= class_id < len(CLASSES):
            raise ValueError(f"{path}:{line_no} 类别 id {class_id} 越界")
        coords = [float(v) for v in parts[1:]]
        items.append((class_id, list(zip(coords[0::2], coords[1::2]))))
    return items


def bbox_of(points: list[tuple[float, float]]) -> tuple[float, float, float, float]:
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    return min(xs), min(ys), max(xs), max(ys)


def clip_polygon(
    points: list[tuple[float, float]], box: tuple[float, float, float, float]
) -> list[tuple[float, float]]:
    """把归一化多边形裁剪到 box（同坐标系），只保留落在框内的顶点。

    这里用的是保守做法：顶点级裁剪。对凸多边形足够；鱼体轮廓多为近凸，代价可控。
    """
    x1, y1, x2, y2 = box
    kept = [(min(max(x, x1), x2), min(max(y, y1), y2)) for x, y in points]
    return kept


def dedupe(points: list[tuple[float, float]]) -> list[tuple[float, float]]:
    out: list[tuple[float, float]] = []
    for p in points:
        if not out or abs(p[0] - out[-1][0]) > 1e-6 or abs(p[1] - out[-1][1]) > 1e-6:
            out.append(p)
    if len(out) > 1 and abs(out[0][0] - out[-1][0]) < 1e-6 and abs(out[0][1] - out[-1][1]) < 1e-6:
        out.pop()
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="按 mask 外接框生成裁剪数据集")
    ap.add_argument("--source", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--margin", type=float, default=0.10)
    ap.add_argument("--min-side", type=int, default=32)
    ap.add_argument("--overwrite", action="store_true")
    args = ap.parse_args(argv)

    src, out = args.source, args.out
    if out.exists():
        if not args.overwrite:
            raise SystemExit(f"{out} 已存在，加 --overwrite 覆盖")
        shutil.rmtree(out)

    stats: Counter = Counter()
    per_split: dict[str, Counter] = {s: Counter() for s in SPLITS}
    samples: list[dict] = []

    for split in SPLITS:
        img_dir = src / "images" / split
        lbl_dir = src / "labels" / split
        if not img_dir.is_dir() or not lbl_dir.is_dir():
            raise SystemExit(f"缺少 {split} 的 images/labels：{src}")
        (out / "images" / split).mkdir(parents=True, exist_ok=True)
        (out / "labels" / split).mkdir(parents=True, exist_ok=True)

        for img_path in sorted(img_dir.iterdir()):
            if not img_path.is_file() or img_path.suffix.lower() not in IMAGE_SUFFIXES:
                continue
            label_path = lbl_dir / f"{img_path.stem}.txt"
            if not label_path.is_file():
                stats["skip_no_label"] += 1
                continue
            polygons = parse_polygons(label_path)
            if not polygons:
                stats["skip_empty_label"] += 1
                continue

            with Image.open(img_path) as im:
                width, height = im.size
                rgb = im.convert("RGB")

            for idx, (_, points) in enumerate(polygons):
                bx1, by1, bx2, by2 = bbox_of(points)
                bw, bh = bx2 - bx1, by2 - by1
                mx, my = bw * args.margin, bh * args.margin
                cx1 = max(0.0, bx1 - mx)
                cy1 = max(0.0, by1 - my)
                cx2 = min(1.0, bx2 + mx)
                cy2 = min(1.0, by2 + my)
                if cx2 <= cx1 or cy2 <= cy1:
                    stats["skip_degenerate_box"] += 1
                    continue

                px1, py1 = int(round(cx1 * width)), int(round(cy1 * height))
                px2, py2 = int(round(cx2 * width)), int(round(cy2 * height))
                px2, py2 = min(px2, width), min(py2, height)
                if px2 - px1 < args.min_side or py2 - py1 < args.min_side:
                    stats["skip_too_small"] += 1
                    continue

                crop_box = (cx1, cy1, cx2, cy2)
                lines: list[str] = []
                for class_id, other in polygons:
                    ox1, oy1, ox2, oy2 = bbox_of(other)
                    if ox2 < cx1 or ox1 > cx2 or oy2 < cy1 or oy1 > cy2:
                        continue  # 完全在裁剪框外
                    clipped = dedupe(clip_polygon(other, crop_box))
                    if len(clipped) < 3:
                        stats["skip_polygon_too_short"] += 1
                        continue
                    norm = [
                        ((x - cx1) / (cx2 - cx1), (y - cy1) / (cy2 - cy1)) for x, y in clipped
                    ]
                    flat = " ".join("%.6f" % v for pair in norm for v in pair)
                    lines.append(f"{class_id} {flat}")

                if not lines:
                    stats["skip_no_visible_instance"] += 1
                    continue

                name = f"{img_path.stem}_c{idx:02d}.jpg"
                rgb.crop((px1, py1, px2, py2)).save(
                    out / "images" / split / name, quality=95
                )
                (out / "labels" / split / (Path(name).stem + ".txt")).write_text(
                    "\n".join(lines) + "\n", encoding="utf-8"
                )
                stats["crops"] += 1
                per_split[split]["crops"] += 1
                for line in lines:
                    per_split[split]["instances"] += 1
                if len(samples) < 12:
                    samples.append({"split": split, "file": name, "source": img_path.name,
                                    "instances": len(lines)})

    (out / "data.yaml").write_text(
        "path: {}\ntrain: images/train\nval: images/val\ntest: images/test\n\nnames:\n{}\n".format(
            out.as_posix(),
            "\n".join("  {}: {}".format(i, n) for i, n in enumerate(CLASSES)),
        ),
        encoding="utf-8",
    )

    manifest = {
        "source": src.as_posix(),
        "out": out.as_posix(),
        "margin": args.margin,
        "minSide": args.min_side,
        "classes": list(CLASSES),
        "stats": dict(stats),
        "perSplit": {k: dict(v) for k, v in per_split.items()},
        "samples": samples,
        "sha256OfScript": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
    }
    (out / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    print("裁剪块:", stats["crops"], " 丢弃明细:", {k: v for k, v in stats.items() if k.startswith("skip_")})
    print("各 split:", {k: dict(v) for k, v in per_split.items()})
    print("输出 ->", out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
