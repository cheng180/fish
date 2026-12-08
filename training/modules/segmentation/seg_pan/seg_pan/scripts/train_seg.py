"""Fish1 seg 训练（对齐 lhy SEG-002 超参），用于「重复泄漏」与「水下退化增强」两组对照。

超参对齐 `training/modules/segmentation/configs/seg-002-fish10-seg.yaml`：
  yolo26n-seg / imgsz 640 / 50ep / batch 16 / SGD lr0 0.01 / cos_lr / warmup 1 /
  wd 5e-4 / AMP / seed 0 / mosaic 0 / mixup 0 / copy_paste 0 / scale 0.5 / fliplr 0.5
（本机 4060 8GB 若 OOM，只在 `--batch` 上退让，并在报告里注明）

用法：
  python train_seg.py --data D:/fish_data/fish1/split-grouped/data.yaml --name L0-random --epochs 50
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--epochs", type=int, default=50)
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--batch", type=int, default=16)
    ap.add_argument("--weights", default=r"D:/fish_data/weights/yolo26n-seg.pt")
    ap.add_argument("--eval-split", default="test")
    ap.add_argument("--project", default=r"D:/fish_data/runs/exp22-fish1-seg")
    args = ap.parse_args()

    from ultralytics import YOLO

    m = YOLO(args.weights)
    r = m.train(
        data=args.data, imgsz=args.imgsz, epochs=args.epochs, batch=args.batch,
        optimizer="SGD", lr0=0.01, cos_lr=True, warmup_epochs=1.0, weight_decay=5e-4,
        amp=True, seed=0, deterministic=True, patience=0, cache=False,
        mosaic=0.0, mixup=0.0, copy_paste=0.0, scale=0.5, fliplr=0.5, flipud=0.0,
        hsv_h=0.015, hsv_s=0.7, hsv_v=0.4,
        workers=4, device=0, plots=True, val=True,
        project=args.project, name=args.name, exist_ok=True, verbose=True,
    )
    print("train done, save_dir =", r.save_dir)

    # 评估：本划分 test + 交叉划分（交叉评估由 eval_cross.py 单独做，避免重复加载）
    best = Path(r.save_dir) / "weights" / "best.pt"
    print("best.pt =", best, best.exists())
    m2 = YOLO(str(best))
    res = m2.val(data=args.data, split=args.eval_split, imgsz=args.imgsz,
                 conf=0.001, iou=0.6, workers=0, plots=False)
    out = {
        "exp": args.name, "data": args.data, "epochs": args.epochs,
        "imgsz": args.imgsz, "batch": args.batch, "weights": args.weights,
        "best": str(best),
        "eval_split": args.eval_split,
        "box_mAP50": float(res.box.map50), "box_mAP50_95": float(res.box.map),
        "mask_mAP50": float(res.seg.map50), "mask_mAP50_95": float(res.seg.map),
        "box_P": float(res.box.mp), "box_R": float(res.box.mr),
        "mask_P": float(res.seg.mp), "mask_R": float(res.seg.mr),
        "per_class_box_mAP50": {str(i): float(v) for i, v in enumerate(res.box.ap50)},
        "per_class_mask_mAP50": {str(i): float(v) for i, v in enumerate(res.seg.ap50)},
        "names": res.names,
    }
    p = Path(r.save_dir) / "eval_result.json"
    p.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: v for k, v in out.items() if not k.startswith("per_class") and k != "names"},
                     ensure_ascii=False, indent=2))
    print("→", p)


if __name__ == "__main__":
    main()
