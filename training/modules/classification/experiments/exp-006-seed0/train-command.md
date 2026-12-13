# EXP-006 seed0 训练与评估命令

```bash
cd training

# 0) 训练前自检（必须 PREFLIGHT OK）
python -m modules.classification.src.cli preflight \
  --data /content/fish/data/ras-mortdb-grouped/data.yaml \
  --config modules/classification/configs/cls-006-seed0-40ep.yaml

# 1) 训练（Colab T4，约 51 分钟）
python control/run.py --module cls --action train \
  --config modules/classification/configs/cls-006-seed0-40ep.yaml

# 2) 评估
python control/run.py --module cls --action evaluate \
  --config modules/classification/configs/cls-006-seed0-40ep.yaml \
  --weights runs/exp-006-seed0/weights/best.pt --split val
python control/run.py --module cls --action evaluate \
  --config modules/classification/configs/cls-006-seed0-40ep.yaml \
  --weights runs/exp-006-seed0/weights/best.pt --split test

# 3) 导出部署产物
python -m modules.classification.src.cli export-model \
  --weights runs/exp-006-seed0/weights/best.pt \
  --out artifacts/cls-exp006-seed0/model.onnx \
  --metrics runs/exp-006-seed0-val/cls-eval/cls-metrics.json \
  --model-id cls-exp006-seed0

# 4) 生成 manifest 并上传 MinIO（见 docs/model/model-delivery-spec.md §4）
cd artifacts/cls-exp006-seed0
sha256sum best.pt model.onnx model.card.json metrics-val.json metrics-test.json > manifest.sha256
mc cp --recursive . fish/fish-models/cls/cls-exp006-seed0/
```
