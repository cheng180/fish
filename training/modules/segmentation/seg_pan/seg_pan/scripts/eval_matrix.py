"""对所有训练产物跑统一评估矩阵：T1 原图 / T2 退化0.6 / T3 退化1.0。

关键设计：**所有模型都在同一批 286 张 grouped-test 图（及其退化版）上评估**，
这样 L0（随机切训练）与 E0/E1（分组训练）可以直接比，泄漏的代价显式暴露。
"""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

from ultralytics import YOLO

ROOT = Path(r"D:/fish_data")
TESTS = {
    "T0_random": (ROOT / "fish1/split-random/data.yaml", "test"),
    "T1_clean": (ROOT / "fish1/split-grouped/data.yaml", "test"),
    "T2_uw06": (ROOT / "uw-aug/fish1-test-uw06/data.yaml", "val"),
    "T3_uw10": (ROOT / "uw-aug/fish1-test-uw10/data.yaml", "val"),
}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--models", nargs="+", required=True,
                    help="name=path/to/best.pt")
    ap.add_argument("--tests", nargs="+", default=["T1_clean", "T2_uw06", "T3_uw10"])
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--out", default=str(Path(__file__).parent / "eval_matrix.csv"))
    ap.add_argument("--append", action="store_true")
    args = ap.parse_args()

    rows = []
    if args.append and Path(args.out).exists():
        with Path(args.out).open(encoding="utf-8") as f:
            rows = list(csv.DictReader(f))
    for spec in args.models:
        name, path = spec.split("=", 1)
        if not Path(path).exists():
            print(f"[skip] {name}: {path} 不存在")
            continue
        m = YOLO(path)
        for tname in args.tests:
            yaml_p, split = TESTS[tname]
            r = m.val(data=str(yaml_p), split=split, imgsz=args.imgsz,
                      conf=0.001, iou=0.6, workers=0, plots=False, verbose=False)
            row = {
                "model": name,
                "test": tname,
                "box_mAP50": round(float(r.box.map50), 4),
                "box_mAP50_95": round(float(r.box.map), 4),
                "mask_mAP50": round(float(r.seg.map50), 4),
                "mask_mAP50_95": round(float(r.seg.map), 4),
                "box_P": round(float(r.box.mp), 4),
                "box_R": round(float(r.box.mr), 4),
                "mask_P": round(float(r.seg.mp), 4),
                "mask_R": round(float(r.seg.mr), 4),
            }
            rows.append(row)
            print(f"  {name:22s} {tname:10s} box50={row['box_mAP50']:.4f} "
                  f"mask50={row['mask_mAP50']:.4f} R={row['mask_R']:.4f}")
        # per-class 明细另存
        (Path(__file__).parent / f"eval_perclass_{name}.json").write_text(
            json.dumps({"names": r.names,
                        "box_ap50": [float(v) for v in r.box.ap50],
                        "mask_ap50": [float(v) for v in r.seg.ap50]},
                       ensure_ascii=False, indent=2), encoding="utf-8")

    out = Path(args.out)
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    print(f"\n→ {out}")


if __name__ == "__main__":
    main()
