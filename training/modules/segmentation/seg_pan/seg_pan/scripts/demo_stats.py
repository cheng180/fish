"""实机统计：N 张 test 图 × 2 模型 × 2 档水体，按 IoU>=0.5 做真匹配，算 precision / recall。

不依赖 ultralytics 的 val，自己解析 GT 多边形 → 外接框 → 贪心匹配，用来独立复核评估矩阵的方向。

跑法：
  python demo_stats.py --n 60 --conf 0.25
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from uw_operators import apply, sample_params  # noqa: E402

DATA = Path(r"D:/fish_data/fish1/split-grouped")


def gt_boxes(label_path: Path, w: int, h: int) -> list[tuple[int, float, float, float, float]]:
    """YOLO-seg 多边形标签 → (cls, x1, y1, x2, y2) 像素外接框。"""
    out = []
    if not label_path.exists():
        return out
    for line in label_path.read_text(errors="ignore").splitlines():
        t = line.split()
        if len(t) < 7:
            continue
        cls = int(float(t[0]))
        pts = np.array([float(v) for v in t[1:]]).reshape(-1, 2)
        xs, ys = pts[:, 0] * w, pts[:, 1] * h
        out.append((cls, xs.min(), ys.min(), xs.max(), ys.max()))
    return out


def iou(a, b) -> float:
    ix1, iy1 = max(a[0], b[0]), max(a[1], b[1])
    ix2, iy2 = min(a[2], b[2]), min(a[3], b[3])
    iw, ih = max(0.0, ix2 - ix1), max(0.0, iy2 - iy1)
    inter = iw * ih
    if inter <= 0:
        return 0.0
    ua = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / ua if ua > 0 else 0.0


def match(preds, gts, thr=0.5):
    """贪心匹配：preds 已按 conf 降序。返回 (TP, FP, FN, 匹配到的 IoU 列表)。"""
    used = [False] * len(gts)
    tp = fp = 0
    ious = []
    for pc, pb, _ in preds:
        best_i, best_v = -1, 0.0
        for j, (gc, gb) in enumerate(gts):
            if used[j] or gc != pc:
                continue
            v = iou(pb, gb)
            if v > best_v:
                best_i, best_v = j, v
        if best_i >= 0 and best_v >= thr:
            used[best_i] = True
            tp += 1
            ious.append(best_v)
        else:
            fp += 1
    fn = sum(1 for u in used if not u)
    return tp, fp, fn, ious


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=60)
    ap.add_argument("--conf", type=float, default=0.25)
    ap.add_argument("--e0", default=r"D:/fish_data/runs/exp22-fish1-seg/E0-grouped/weights/best.pt")
    ap.add_argument("--e1", default=r"D:/fish_data/runs/exp22-fish1-seg/E1-grouped-uw06/weights/best.pt")
    a = ap.parse_args()

    from ultralytics import YOLO

    imgs = sorted((DATA / "images" / "test").glob("*.jpg"))[: a.n]
    print(f"样本 {len(imgs)} 张 test 图 | conf>={a.conf} | IoU>=0.5 算匹配 | 只比同类")
    p = sample_params(np.random.default_rng(20261208), 1.0)

    models = {"E0 无增强": YOLO(a.e0), "E1 +退化增强": YOLO(a.e1)}
    conds = {"T1 原图": False, "T3 退化1.0": True}

    rows = []
    for mname, m in models.items():
        for cname, uw in conds.items():
            tp = fp = fn = 0
            ious = []
            for ip in imgs:
                img = Image.open(ip).convert("RGB")
                arr = np.array(img)
                h, w = arr.shape[:2]
                if uw:
                    arr = apply(arr, p)
                    src = arr
                else:
                    src = arr
                r = m.predict(src, imgsz=640, conf=a.conf, verbose=False)[0]
                preds = []
                if r.boxes is not None and len(r.boxes):
                    for c, cf, bb in zip(r.boxes.cls, r.boxes.conf, r.boxes.xyxy):
                        preds.append((int(c), [float(v) for v in bb], float(cf)))
                    preds.sort(key=lambda z: -z[2])
                gts = [(c, (x1, y1, x2, y2)) for c, x1, y1, x2, y2 in
                       gt_boxes(DATA / "labels" / "test" / (ip.stem + ".txt"), w, h)]
                t, f, n_, iv = match(preds, gts)
                tp += t; fp += f; fn += n_; ious += iv
            prec = tp / (tp + fp) if tp + fp else 0.0
            rec = tp / (tp + fn) if tp + fn else 0.0
            rows.append((mname, cname, tp, fp, fn, prec, rec, np.mean(ious) if ious else 0.0))

    print()
    print(f"{'模型':<14}{'水体':<14}{'TP':>5}{'FP':>5}{'FN':>5}{'P':>8}{'R':>8}{'匹配IoU':>9}")
    for r in rows:
        print(f"{r[0]:<14}{r[1]:<14}{r[2]:>5}{r[3]:>5}{r[4]:>5}{r[5]:>8.3f}{r[6]:>8.3f}{r[7]:>9.3f}")

    import json
    Path("demo_stats.json").write_text(json.dumps(
        [{"model": r[0], "cond": r[1], "tp": r[2], "fp": r[3], "fn": r[4],
          "P": r[5], "R": r[6], "iou": r[7]} for r in rows], ensure_ascii=False, indent=2), encoding="utf-8")

    print()
    for cname in conds:
        e0 = next(r for r in rows if r[0].startswith("E0") and r[1] == cname)
        e1 = next(r for r in rows if r[0].startswith("E1") and r[1] == cname)
        print(f"{cname}: 召回 {e0[6]:.3f} → {e1[6]:.3f} ({(e1[6]-e0[6])*100:+.2f}pp) | "
              f"精度 {e0[5]:.3f} → {e1[5]:.3f} ({(e1[5]-e0[5])*100:+.2f}pp)")


if __name__ == "__main__":
    main()
