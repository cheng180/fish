# EXP-20261213-01：seg-jiang 十类实例分割基线复现

## 1. 实验身份

- 实验编号：EXP-20261213-01
- 日期：2026-12-13
- 负责人：姜瀚镇（`seg` 协助 / 个人工作区）
- 模块：`seg`（`training/modules/segmentation/seg-jiang/`）
- 分支：`train/seg-jiang`
- 配置：`training/modules/segmentation/seg-jiang/configs/seg-jiang-baseline.yaml`
- Git commit（含代码与配置）：`bfadfafdc3fce99e96a012ce1c933f55a67acc84`
- 环境：Colab T4 15 GB、Python 3.13.18、torch 2.14.1+cu130、ultralytics 8.4.236
- 部署产物（MinIO 等对象存储、`artifactUri`）由**部署侧**负责，不在本记录范围

## 2. 假设和变量

`seg-002-fish10` 使用随机切分，本实验改用按源图分组的切分，先回答
「分组切分下 YOLO26n-seg 50 epoch 能达到什么水平」，作为后续优化
（水下退化增强、损失、裁剪、backbone）的对照点。模型结构、增强、优化器与基线一致，
变量是切分与训练轮数。

## 3. 数据集

- 名称：Fish1 v1（Roboflow `yolov8-z3vfi/fish1-pv4ki`，version 1）
- 许可：CC BY 4.0
- 原始：2857 张 640×640、3164 实例、12 类
- 处理：剔除 `caoyu`(1 实例) 与 `xunyu`(10 实例)，11 张只含被删类的图整张丢弃
- 保留：**2846 张 / 3143 实例**
- 切分（按源图分组）：train 2278 图 / 2474 实例，val 284 / 353，test 284 / 316
- 类别顺序：`heiyu, jiyu, lianyu, luofeiyu, luyu, nianyu, qingdaofu, xiahuyu, yongyu, ziyu`
- `manifest.json` sha256：`c7b3b05a421005c9eae1c72234c50181830c56c46bea0faab831ce0034c5a79c`
- 原始 zip：135.6 MB（`Fish1.v1i.yolo26.zip`），不入库

## 4. 训练配置

| 项 | 值 |
|---|---|
| 权重 | `yolo26n-seg.pt`（YOLO26n-seg，3.06 M 参数，10.3 GFLOPs） |
| 输入 | 640×640 |
| epochs | 50（无早停） |
| batch | 16 |
| 优化器 | SGD lr0 0.01，cos_lr，warmup 1.0 |
| 混合精度 | AMP |
| 增强 | HSV、translate 0.1、scale 0.5、fliplr 0.5；mosaic/mixup/copy_paste = 0 |
| seed | 0，deterministic |
| 耗时 | **0.601 小时**（约 36 分钟，T4） |

## 5. 结果

### 5.1 整体（best.pt）

| split | box mAP50 | box mAP50-95 | mask mAP50 | mask mAP50-95 |
|---|---|---|---|---|
| val | 0.8611 | 0.7801 | 0.8583 | **0.7931** |
| test | 0.9331 | 0.8509 | 0.9339 | **0.8669** |

### 5.2 分类别 mask mAP50-95

| 类别 | val | test |
|---|---|---|
| heiyu | 0.5307 | 0.6896 |
| jiyu | 0.9878 | 0.9266 |
| lianyu | 0.9980 | 1.0000 |
| luofeiyu | 0.3729 | 0.7677 |
| luyu | 0.9419 | 0.9680 |
| nianyu | 0.7419 | 0.8368 |
| qingdaofu | 0.8791 | 0.7531 |
| xiahuyu | 0.8867 | 0.9075 |
| yongyu | 0.7668 | 0.8314 |
| ziyu | 0.8057 | 0.9878 |

### 5.3 速度与产物

- T4 推理：preprocess 1.7 ms / inference 5.9 ms / postprocess 1.8 ms（每张 640）
- ONNX：opset 17，输入 `1×3×640×640`，输出 `1×46×8400` 与 `1×32×160×160`
- `best.pt` sha256 `c6b2f7e3453fe308f2b8a793db6d7c20ef7960da88390f5445025b9adc1af274`
- `best.onnx` sha256 `024683f19e11770a7fbeac0ccbc13e30540dfdeb5325f4c9e439e38964fb83f6`

## 6. 结论

- 50 epoch 基线在分组切分上达到 **val mask mAP50-95 0.7931**、**test 0.8669**，可作为后续优化的对照点；
- **test 高于 val（0.867 vs 0.793）**：test 仅 284 张、实例少且分布更均衡，不能据此认为泛化更好，跨集比较以 val 为准；
- 明显弱类：`heiyu`（val 0.5307）、`luofeiyu`（0.3729，recall 仅 0.351）；强类 `lianyu`/`jiyu` 接近 0.99；
- 与 `seg-002-fish10` 的绝对值**不可直接比较**（切分不同），只能说明量级一致。

## 7. 复现检查

- [x] 配置与 `weights/.../args.yaml` 一致
- [x] 先 1 epoch 验链路（mask mAP50 0.243），再 50 epoch
- [x] 数据 manifest 哈希已记录，原始 zip 不入库
- [x] val/test 双指标、分类别指标齐全
- [x] 模型卡哈希与文件一致
- [x] ONNX 输入为 640（首次误导出 416，已重新导出覆盖）

### 复现命令

```bash
python training/modules/segmentation/src/make_fish10_source.py --source <Fish1.v1i.yolo26> --out runs/seg/data/fish10-source --overwrite
python training/modules/segmentation/src/prepare_fish12_seg.py --source runs/seg/data/fish10-source --out runs/seg/data/fish10-seg --overwrite
python training/control/run.py --module seg --action train --config training/modules/segmentation/seg-jiang/configs/seg-jiang-baseline.yaml
python training/control/run.py --module seg --action evaluate --config <同上> --weights runs/seg/seg-jiang-baseline/weights/best.pt --split val
python training/control/run.py --module seg --action evaluate --config <同上> --weights runs/seg/seg-jiang-baseline/weights/best.pt --split test
python training/control/run.py --module seg --action export --weights runs/seg/seg-jiang-baseline/weights/best.pt --output <out>/best.onnx
```

> 导出注意：`export` 默认 imgsz=416，必须显式 640 或用 Ultralytics `model.export(format="onnx", imgsz=640, opset=17)` 重导。

## 8. 失败案例与修正

### 8.1 ONNX 首次导出误用 416（已修正）

- **现象**：`export` 默认 `imgsz=416`，日志出现 `input shape (1, 3, 416, 416)`、`imgsz: 416`，而训练与模型卡都是 640；
- **发现方式**：导出后用 `onnx.load` 检查 `graph.input` 维度与 metadata 的 `imgsz`，发现与配置不符；
- **影响**：若直接交付，部署侧会按 416 推理，小目标与 mask 边界精度下降，且与训练分辨率不一致；
- **修正**：用 Ultralytics `model.export(format="onnx", imgsz=640, opset=17)` 重新导出并覆盖，更新模型卡哈希（当前 `024683f1…`）；
- **教训**：导出必须显式传 `imgsz=640`，并同时校验 `input.imgsz` 与 ONNX 实际输入。

### 8.2 剔除 caoyu/xunyu 产生 11 张空图（已在数据阶段处理）

- **现象**：2857 张原始图中，11 张只标注了 `caoyu`(1 实例) 或 `xunyu`(10 实例)，剔类别后变背景图；
- **影响**：若保留会成为「无目标」样本，干扰分割头训练与 mAP 统计；
- **处理**：`make_fish10_source.py` 整张丢弃，最终 **2846 张 / 3143 实例**，与原始 3164 实例减 21 完全对上（见 §3）。

### 8.3 `luofeiyu` 召回偏低（未解决，后续优化目标）

- **现象**：val mask mAP50-95 `0.3729`，box recall 仅 **0.351**；test 上 0.7677，波动大；
- **可能原因**（待实验验证）：该类样本少（val 29 图 / 72 实例）、鱼群密集重叠、标注多边形偏粗；
- **影响**：把类平均拉低约 0.04；
- **下一步**：弱类过采样或裁剪训练（`seg-jiang-crop-*`），并补该类失败样例图。

### 8.4 test 指标高于 val（不是故障，但需口径约束）

- test mask mAP50-95 `0.8669` 高于 val `0.7911`：test 仅 284 张、实例更少、类分布更均衡；
- **约束**：报告与对外材料以 val 为主口径，test 只作补充，不得据此宣称「泛化更好」。
