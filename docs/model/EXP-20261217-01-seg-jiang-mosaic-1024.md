# EXP-20261217-01：seg-jiang mosaic + imgsz 1024（负结果）

## 1. 实验身份

- 实验编号：EXP-20261217-01
- 日期：2026-12-17
- 负责人：姜瀚镇（`seg` 协助 / 个人工作区）
- 模块：`seg`（`training/modules/segmentation/seg-jiang/`）
- 配置：`seg-jiang-mosaic.yaml` + override `model.imgsz=1024`、`train.batch=8`
- 环境：Colab T4、Python 3.13.18、torch 2.14.1+cu130、ultralytics 8.4.239
- 前序：`EXP-20261215-01`（mosaic 640，三种子均值 val mask 0.8117 ± 0.0030）

## 2. 假设和变量

假设：把输入从 640 放大到 1024 可以提升小目标与掩码边界精度。Fish1 原图为 640×640，
因此 1024 是**上采样**（不增加信息）。相对 mosaic 640 的配置，唯一变量是 `imgsz=1024`
（batch 16→8 是为显存）。其余保持 mosaic 组设置（mosaic 0.8、close_mosaic 10、seed 0、50 epoch）。

## 3. 数据集

Fish1 v1（10 类，分组切分），2846 图 / 3143 实例；train 2278 / val 284 / test 284；
`manifest.json` sha256 `c7b3b05a421005c9eae1c72234c50181830c56c46bea0faab831ce0034c5a79c`。

## 4. 训练配置

| 项 | 值 |
|---|---|
| 模型 | yolo26n-seg.pt |
| 输入 | **1024×1024**（mosaic 组为 640） |
| batch | 8（mosaic 640 为 16，显存约束） |
| epochs | 50 |
| 其余 | 同 mosaic：SGD lr0 0.01、cos_lr、AMP、seed 0、mosaic 0.8、close_mosaic 10 |
| 耗时 | 约 95–100 分钟（T4） |

## 5. 结果

| 口径 | mosaic 1024 | mosaic 640（seed0，对照） |
|---|---|---|
| 训练内 val mask mAP50-95（best epoch） | **0.7965**（ep46） | **0.8164**（ep36） |
| 训练内 val mask mAP50-95（final epoch） | 0.7928 | 0.8109 |
| 训练内 val box mAP50-95（best epoch） | 0.7390 | 0.7837 |
| 权重 | `best.pt` 6,698,333 B，sha `1a890527…` | sha `9cdec47a…` |

> 独立 `evaluate` 的 val/test 数字未包含在交付 tar 中（tar 只打包了 best.pt/results.csv/args.yaml）；
> 上表以 `results.csv` 的逐 epoch 训练内验证为准，口径一致可比。

## 6. 结论（负结果）

- **1024 比 640 更差**：best mask 0.7965 vs 0.8164（**−0.0199**），box 0.7390 vs 0.7837（−0.0447）；
- 推断原因：原图只有 640，上采样没有新信息，却把有效感受野/尺度统计改变，且 batch 减半使每 step 样本数变少；
- 结合 `test` 在 mosaic 640 上也未提升的事实，**`mosaic 640` 仍是当前最优配置**；
- **不采纳** 1024；权重不入库；不再为 `imgsz` 做种子重复。

## 7. 复现检查

- [x] 同数据同切分（manifest `c7b3b05a…`）、同 seed 0、同 50 epoch
- [x] 唯一变量 imgsz=1024（batch 因显存调整，已在 §4 记录）
- [x] 权重与 `results.csv` 完整打包
- [x] 未入库（负结果）
- [ ] 未跑 test 独立评估（负结果，不需要）

### 复现命令

```bash
python training/control/run.py --module seg --action train \
  --config training/modules/segmentation/seg-jiang/configs/seg-jiang-mosaic.yaml \
  --override run.name=seg-jiang-mosaic-1024 \
  --override model.imgsz=1024 --override train.batch=8
```
