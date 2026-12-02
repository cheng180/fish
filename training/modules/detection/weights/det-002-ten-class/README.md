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

## 入库说明（经维护者同意的例外）

`.gitignore` 第 13–15 行默认排除 `*.pt` / `*.pth` / `*.onnx`，该规则的目的是**避免大文件撑大仓库**。
本次两个文件合计 15.2 MB，远低于单个文件 100 MB 的硬限制，也不影响常规克隆耗时，
因此经与仓库维护者沟通后同意入库，用 `git add -f` 显式加入。

判断新增权重能否入库，按同一口径：

| 判据 | 可以入库 | 应当放在仓库外 |
|---|---|---|
| 单文件大小 | < 20 MB | ≥ 20 MB |
| 是否需要长期可下载 | 是，且体积小 | 否，或用 Release / 外部存储 |
| 是否可复现 | 有固定下载源 | 无固定下载源，只有本次产物 |

大权重走 Release 附件或外部存储，不在此目录。新增前先按上表核对，不要默认这里可以放任何权重。
