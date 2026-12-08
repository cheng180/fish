"""把 YOLO-seg 数据集的 train 划分做「水下光度退化」增强，产出可训练的数据集版本。

设计要点（对应 docs/model/model-optimization-playbook.md 的 S2 / S3）
--------------------------------------------------------------------
1. **只改光度、不改几何** —— 直接复用 `training/modules/underwater/src/operators.py`
   的 `sample_params` / `apply`，因此分割多边形标签**可以原样复制**，不存在 mask 需要
   重算的问题。这与 mosaic / copy_paste 不同，是零标注成本的增强。
2. **val / test 一律不动** —— 增强只发生在 train，避免验证口径被污染。
3. **单变量可归因** —— 输出目录结构、类别表、split 与源完全一致，只有 train 的像素变了，
   训练配置和超参可以逐字相同。
4. **可复现** —— 每张图的种子由「全局 seed + 文件序号」派生，manifest.json 里记录
   每张图的完整物理参数，能查回任何一张。

用法
----
    python uw_seg_aug.py --src D:/fish_data/fish10-seg --out D:/fish_data/fish10-seg-uw \\
        --strength 0.6 --copies 1 --seed 20261208

产物
----
    <out>/images/{train,val,test}   train 里是「原图 + copies 份退化图」
    <out>/labels/{train,val,test}   与 images 同名同内容
    <out>/data.yaml                 与源一致（names/路径）
    <out>/manifest.json             数据版本记录（强度、种子、逐图参数、统计量）
"""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
from pathlib import Path

import cv2
import numpy as np
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
from uw_operators import apply as uw_apply, describe as uw_describe, sample_params  # noqa: E402

IMG_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def _find_split_dirs(src: Path) -> dict[str, Path]:
    """兼容三种常见布局，返回 {split: images 目录}。

    A. ``<src>/images/<split>``      （make_fish10_source 风格）
    B. ``<src>/<split>/images``      （Roboflow 导出风格，split 可能是 valid 而非 val）
    C. ``<src>/<split>/images`` + ``<src>/<split>/labels``
    """
    out: dict[str, Path] = {}
    for split in ("train", "val", "valid", "test"):
        for c in (src / "images" / split, src / split / "images"):
            if c.is_dir() and any(c.iterdir()):
                out[split] = c
                break
    return out


def _labels_dir(img_dir: Path) -> Path:
    """按布局推出对应的 labels 目录。

    A. ``<root>/images/<split>`` -> ``<root>/labels/<split>``
    B. ``<root>/<split>/images`` -> ``<root>/<split>/labels``
    """
    if img_dir.name == "images":           # 布局 B
        return img_dir.parent / "labels"
    return img_dir.parent.parent / "labels" / img_dir.name   # 布局 A


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="源 YOLO-seg 数据集根目录")
    ap.add_argument("--out", required=True, help="输出根目录")
    ap.add_argument("--strength", type=float, default=0.6, help="退化强度 0~1，0 = 关闭")
    ap.add_argument("--copies", type=int, default=1, help="每张 train 图生成几份退化副本")
    ap.add_argument("--seed", type=int, default=20261208)
    ap.add_argument("--overwrite", action="store_true")
    args = ap.parse_args()

    src = Path(args.src)
    out = Path(args.out)
    if not src.is_dir():
        print(f"[err] 源目录不存在: {src}")
        return 2
    if out.exists() and any(out.iterdir()):
        if not args.overwrite:
            print(f"[err] 输出目录非空，加 --overwrite 覆盖: {out}")
            return 2
        shutil.rmtree(out)

    splits = _find_split_dirs(src)
    if "train" not in splits:
        print(f"[err] 找不到 train/images，源布局: {src}")
        return 2
    print(f"[src] {src}")
    print(f"[src] 识别到划分: {sorted(splits)}")

    # 目录骨架：复刻源布局，保证把 data.yaml 的 path 换掉就能直接训练
    def dest_dir(split: str, part: str) -> Path:
        src_img = splits[split]
        if src_img.name == "images":                      # 布局 B: <root>/<split>/<part>
            return out / split / part
        return out / part / split                          # 布局 A: <root>/<part>/<split>

    for split in splits:
        dest_dir(split, "images").mkdir(parents=True, exist_ok=True)
        dest_dir(split, "labels").mkdir(parents=True, exist_ok=True)

    per_image: list[dict] = []
    stat_before, stat_after = [], []

    for split, img_dir in sorted(splits.items()):
        lbl_dir = _labels_dir(img_dir)
        imgs = sorted(p for p in img_dir.iterdir() if p.suffix.lower() in IMG_EXTS)
        n_orig = n_gen = 0
        for idx, img_p in enumerate(imgs):
            lbl_p = lbl_dir / (img_p.stem + ".txt")
            # 原图与标签：所有划分都原样复制（保证数据版本自洽、可比）
            dst_img = dest_dir(split, "images") / img_p.name
            shutil.copy2(img_p, dst_img)
            if lbl_p.exists():
                shutil.copy2(lbl_p, dest_dir(split, "labels") / lbl_p.name)
            n_orig += 1

            if split != "train" or args.strength <= 0 or args.copies <= 0:
                continue

            img = cv2.imdecode(np.fromfile(str(img_p), dtype=np.uint8), cv2.IMREAD_COLOR)
            if img is None:
                print(f"[warn] 读不出图: {img_p}")
                continue
            img_rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)

            for k in range(args.copies):
                # 每张图不同的随机流，但同 (seed, idx, k) 必然复现
                rng = np.random.default_rng([args.seed, idx, k])
                params = sample_params(rng, args.strength)
                out_rgb = uw_apply(img_rgb, params)

                name = f"{img_p.stem}_uw{k}{img_p.suffix}"
                dst = dest_dir(split, "images") / name
                bgr = cv2.cvtColor(out_rgb, cv2.COLOR_RGB2BGR)
                ok, buf = cv2.imencode(dst.suffix, bgr)
                if not ok:
                    print(f"[warn] 编码失败: {name}")
                    continue
                dst.write_bytes(buf.tobytes())
                # 光度变换不改几何 → 多边形标签直接复制
                if lbl_p.exists():
                    shutil.copy2(lbl_p, dest_dir(split, "labels") / (Path(name).stem + ".txt"))
                n_gen += 1

                stat_before.append(img_rgb.reshape(-1, 3).std(0))
                stat_after.append(out_rgb.reshape(-1, 3).std(0))
                per_image.append({
                    "split": split, "src": img_p.name, "dst": name,
                    "params": uw_describe(params),
                })
        print(f"[{split}] 原图 {n_orig}，新增退化 {n_gen}")

    # data.yaml：只把 path 换成本地，train/val/test 与 names/nc 原样保留
    src_yaml = src / "data.yaml"
    dy: dict = {}
    if src_yaml.exists():
        dy = yaml.safe_load(src_yaml.read_text(encoding="utf-8")) or {}
    dy_out = dict(dy)
    dy_out["path"] = str(out).replace("\\", "/")
    (out / "data.yaml").write_text(
        yaml.safe_dump(dy_out, allow_unicode=True, sort_keys=False), encoding="utf-8"
    )

    manifest = {
        "source_root": str(src).replace("\\", "/"),
        "output_root": str(out).replace("\\", "/"),
        "operator": "modules/underwater/src/operators.py:apply",
        "operator_sha256_source": "cheng180/fish@main training/modules/underwater/src/operators.py",
        "strength": args.strength,
        "copies": args.copies,
        "seed": args.seed,
        "splits": {k: str(v).replace("\\", "/") for k, v in splits.items()},
        "counts": {
            k: len(list(dest_dir(k, "images").iterdir())) for k in splits
        },
        "pixel_stat": {
            "before_mean_std": np.mean(stat_before, axis=0).round(2).tolist() if stat_before else None,
            "after_mean_std": np.mean(stat_after, axis=0).round(2).tolist() if stat_after else None,
        },
        "per_image": per_image,
    }
    (out / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"[done] -> {out}")
    print(f"[done] counts={manifest['counts']}")
    if stat_before:
        print(f"[done] RGB std  before={manifest['pixel_stat']['before_mean_std']} "
              f"after={manifest['pixel_stat']['after_mean_std']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
