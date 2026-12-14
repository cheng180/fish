# EXP-20261214-03：seg-jiang 优化器调优：AdamW

## 1. 实验身份

- 实验编号：EXP-20261214-03
- 日期：2026-12-14
- 负责人：姜瀚镇（`seg` 协助 / 个人工作区）
- 模块：`seg`（`training/modules/segmentation/seg-jiang/`）
- 配置：`training/modules/segmentation/seg-jiang/configs/seg-jiang-adamw.yaml`
- 单变量：train.optimizer AdamW + lr0 0.0015
- 环境：Colab T4、Python 3.13.18、torch 2.14.1+cu130、ultralytics 8.4.236

## 2. 假设和变量

train.optimizer AdamW + lr0 0.0015。其余与基线 `seg-jiang-baseline` 完全一致（同数据、同切分、seed 0、50 epoch、640）。

## 3. 数据集

- 数据集：Fish1 v1（10 类，分组切分），2846 图 / 3143 实例；train 2278 / val 284 / test 284
- `manifest.json` sha256：`c7b3b05a421005c9eae1c72234c50181830c56c46bea0faab831ce0034c5a79c`（以实际为准）
- 环境：Colab T4、Python 3.13.18、torch 2.14.1+cu130、ultralytics 8.4.236
- 基线：`seg-jiang-baseline-20261213`（val mask 0.7911 / test 0.8669）

## 4. 训练配置

与基线相同，仅改：train.optimizer AdamW + lr0 0.0015。训练耗时约 0.6–0.67 小时（T4）。

## 5. 结果

| split | mask mAP50-95 | box mAP50-95 |
|---|---|---|
| val | **0.7761** | 0.7698 |
| test | **0.8586** | 0.8365 |

分类别 mask mAP50-95（val / test）：

| 类别 | val | test |
|---|---|---|
| heiyu | 0.5082 | 0.6249 |
| jiyu | 0.9921 | 0.9238 |
| lianyu | 0.9949 | 1.0000 |
| luofeiyu | 0.3786 | 0.7566 |
| luyu | 0.9336 | 0.9866 |
| nianyu | 0.7197 | 0.8040 |
| qingdaofu | 0.8776 | 0.8001 |
| xiahuyu | 0.8803 | 0.9005 |
| yongyu | 0.6786 | 0.8274 |
| ziyu | 0.7978 | 0.9618 |

权重：`best.pt` 6,616,349 B，sha256 `1527ad0c4ce13a21f560ff9cf2dddb72cb9827f195baeb5a95110cd9dcb29923`。

## 6. 结论

- **负结果**：val mask 0.7761（−0.0150）、test mask 0.8586（−0.0083），两项都低于基线；
- 训练日志显示 50 epoch 末 lr 已衰减到 1.6e-5，val loss 仍高于 SGD 基线，判断为**学习率偏小、收敛不充分**；
- 结论：**不采纳**。若要再试 AdamW，应提高 lr0（0.003–0.005）或延长 epoch，而不是沿用 SGD 的量级。

## 7. 复现检查

- [x] 配置与 `args.yaml` 一致（单变量已核对）
- [x] 与基线同数据同切分同 seed
- [x] val/test 双指标齐全
- [x] 权重哈希已记录
- [ ] ONNX 未导出（候选确认后再导出）
- [ ] 未入库（权重在本地 tar，等 seed 复跑确认）
