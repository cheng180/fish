# DET-002 十类鱼种检测权重（50 epoch）

本目录存放 `det-002-ten-class-50ep` 实验的训练产物，用于在没有 GPU 服务器的机器上直接推理或复现评估。

| 文件 | 大小 | 用途 |
|---|---|---|
| `best.pt` | 5.19 MB | Ultralytics 权重，可直接加载推理或继续微调 |
| `det-002-ten-class.onnx` | 9.31 MB | ONNX 导出（opset 17，静态输入 1×3×640×640），用于非 Python 部署 |

## 校验值

```text
best.pt                sha256 0411afb648ea6e59f857bd4e230809c722a99cd84c0b42e5e5861ed0aae2aa3d
det-002-ten-class.onnx sha256 63b315d1b0fd28b9e9e5bd0536a9ec0a3224299273a21601cce5f9b3b4dbfb7c
```

## 对应的实验

| 项 | 值 |
|---|---|
| 实验编号 | DET-002（50 epoch；DET-001 为 20 epoch 对照） |
| 配置 | `training/modules/detection/configs/det-002-ten-class-50ep.yaml` |
| 数据集 | `fish-ten-class-v1`，12,224 图 / 33,856 框 |
| 类别顺序 | 0 tilapia、1 crucian_carp、2 common_carp、3 catfish、4 mullet、5 rohu、6 grass_carp、7 silver_carp、8 milkfish、9 european_perch |
| 同源验证集 | mAP50 0.9471 / mAP50-95 0.7648 |
| 跨源测试集 | mAP50 0.7204 / mAP50-95 0.5757 |
| 推理速度 | 1.84 ms/张（RTX 3090，640 输入） |

完整指标与限制见 [`工作报告.md`](../../../../docs/reports/2026-12-02-刘浩洋-十类鱼种检测基线/工作报告.md)。

## 用法

```python
from ultralytics import YOLO

model = YOLO("training/modules/detection/weights/det-002-ten-class/best.pt")
results = model.predict("your_image.jpg", imgsz=640, conf=0.25)
```

## 注意

`.gitignore` 默认排除 `*.pt` 与 `*.onnx`，本目录是**按需求显式例外提交**的（用了 `git add -f`）。
新增权重前请先确认是否确实需要入库，否则会让仓库体积持续增长。
