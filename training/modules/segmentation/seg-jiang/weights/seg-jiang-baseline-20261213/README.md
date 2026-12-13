# seg-jiang baseline（2026-12-13，50 epoch）

Fish1 v1 十类实例分割基线复现，个人实验工作区产物。

| 文件 | 大小 | 说明 |
|---|---|---|
| `best.pt` | 6,616,349 B | YOLO26n-seg 训练权重 |
| `best.onnx` | 11,135,073 B | ONNX（opset 17，输入 1×3×640×640） |
| `model.card.json` | — | 模型卡（数据集/类别/指标/哈希） |
| `results.csv` / `args.yaml` | — | 训练曲线数据与 Ultralytics 参数存档 |

## 校验值

```text
best.pt    sha256 c6b2f7e3453fe308f2b8a793db6d7c20ef7960da88390f5445025b9adc1af274
best.onnx  sha256 024683f19e11770a7fbeac0ccbc13e30540dfdeb5325f4c9e439e38964fb83f6
```

## 指标

| split | box mAP50 | box mAP50-95 | mask mAP50 | mask mAP50-95 |
|---|---|---|---|---|
| val | 0.8611 | 0.7801 | 0.8583 | 0.7931 |
| test | 0.9331 | 0.8509 | 0.9339 | 0.8669 |

弱类：`heiyu` val mask 0.5307、`luofeiyu` 0.3729。
详细结论见 `docs/model/EXP-20261213-01-seg-jiang-baseline.md`。

## 用法

```python
from ultralytics import YOLO
m = YOLO("training/modules/segmentation/seg-jiang/weights/seg-jiang-baseline-20261213/best.pt")
r = m.predict("fish.jpg", imgsz=640, conf=0.25)
```

## 入库说明

单文件 < 20 MB、有固定配置与数据版本，按 det-002 先例经维护者同意用 `git add -f` 入库。
