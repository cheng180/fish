#!/usr/bin/env bash
# 依次跑调优矩阵中的每个实验（Colab / AutoDL）；每个实验：训练 -> val -> test。
# 用法：bash training/modules/segmentation/seg-jiang/code/run_optimization.sh [配置名...]
set -euo pipefail
cd "$(dirname "$0")/../../../.."   # 到 training/
CONFIGS=(
  modules/segmentation/seg-jiang/configs/seg-jiang-mosaic.yaml
  modules/segmentation/seg-jiang/configs/seg-jiang-copypaste.yaml
  modules/segmentation/seg-jiang/configs/seg-jiang-adamw.yaml
  modules/segmentation/seg-jiang/configs/seg-jiang-imgsz768.yaml
  modules/segmentation/seg-jiang/configs/seg-jiang-multiscale.yaml
  modules/segmentation/seg-jiang/configs/seg-jiang-yolo26s.yaml
)
if [ "$#" -gt 0 ]; then CONFIGS=("$@"); fi
for cfg in "${CONFIGS[@]}"; do
  name="$(basename "$cfg" .yaml)"
  echo "===== $name ====="
  python control/run.py --module seg --action train --config "$cfg"
  python control/run.py --module seg --action evaluate --config "$cfg" \
    --weights "runs/seg/$name/weights/best.pt" --split val
  python control/run.py --module seg --action evaluate --config "$cfg" \
    --weights "runs/seg/$name/weights/best.pt" --split test
done
