# CLS-006 seed0 活死二分类权重（40 epoch）

本目录存放 `exp-006-seed0` 实验的训练产物，用于在没有 GPU 的机器上直接推理、
复现评估，或给 `model-service` 提供可加载的模型。

| 文件 | 大小 | 用途 |
|---|---|---|
| `best.pt` | 5.19 MB | Ultralytics 权重，可直接加载推理或继续微调 |
| `cls-exp006-seed0.onnx` | 9.31 MB | ONNX 导出（opset 17，静态输入 `1×3×416×416`，输出 `1×6×3549`），用于非 Python 部署 |
| `cls-exp006-seed0.card.json` | 1.1 KB | 模型卡：类别顺序、分类别阈值、权重/ONNX 哈希、导出环境 |

## 校验值

```text
best.pt                     sha256 12793828399306d91ffefb205fca22219a87b82e405a4fc436049e510bd1b4ec
cls-exp006-seed0.onnx       sha256 2531059bde555d75b264a96805073b2cc965001e51ed7ac6138f53f7e5dae234
```

## 对应的实验

| 项 | 值 |
|---|---|
| 实验编号 | EXP-006（seed 0；三种子方差实验之一） |
| 配置 | `training/modules/classification/configs/cls-006-seed0-40ep.yaml` |
| 数据版本 | `ras-mortdb-grouped-seed0`（52 组，`groupManifestSha256 42ce4c41…92fcad`） |
| 类别顺序 | 0 `live_fish`、1 `dead_fish` |
| val | mAP50-95 **0.7093**（live 0.6589 / dead 0.7597） |
| test | mAP50-95 **0.6525**（live 0.6403 / dead 0.6647） |
| 分类别阈值 | dead **0.40**、live **0.35**、采集下限 0.10（取自 `cls-metrics.json`） |
| 工作点 | dead P 0.9450 / R 0.9347，val 误报 35 |

完整指标、局限与对照见 [`EXP-006`](../../../../docs/model/EXP-006-training-variance.md)
与 [`工作报告`](../../../../docs/reports/2026-12-06-姜瀚镇-EXP-006种子方差/工作报告.md)。

## 用法

```python
from ultralytics import YOLO

model = YOLO("training/modules/classification/weights/cls-exp006-seed0/best.pt")
results = model.predict("your_image.jpg", imgsz=416, conf=0.35)
```

训练侧也可以直接走控制程序（权重路径就是本目录）：

```bash
python training/control/run.py --module cls --action evaluate \
  --weights training/modules/classification/weights/cls-exp006-seed0/best.pt --split val
```

推理侧接入注意（设计 §6.2）：

- 输出 `1×6×3549`，需转置成 `3549×6` 再按行解码；
- `end2end=false` → **必须自己做 NMS**（iou 0.6，与评估口径一致）；
- 阈值从 `cls-exp006-seed0.card.json` 读取，不要写死；
- `score ∈ [0.10, 该类阈值)` 的框输出 `UNCERTAIN` + `needsReview=true`。

## 入库说明（经维护者同意的例外）

`.gitignore` 第 13–15 行默认排除 `*.pt` / `*.pth` / `*.onnx`，目的是避免大文件撑大仓库。
本目录两个文件合计 14.5 MB，单文件均 < 20 MB、有固定可复现的训练配置与数据版本，
按 `training/modules/detection/weights/det-002-ten-class/` 的同一口径（单文件 < 20 MB、
需要长期可下载、可复现）经维护者同意入库，用 `git add -f` 显式加入。

超过 20 MB 或不需长期可下载的权重，走 Release 附件或外部存储，不放本目录。
