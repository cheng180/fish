# EXP-20261214-02：seg-jiang 训练策略调优：copy_paste

## 1. 实验身份

- 实验编号：EXP-20261214-02
- 日期：2026-12-14
- 负责人：姜瀚镇（`seg` 协助 / 个人工作区）
- 模块：`seg`（`training/modules/segmentation/seg-jiang/`）
- 配置：`training/modules/segmentation/seg-jiang/configs/seg-jiang-copypaste.yaml`
- 单变量：augment.copy_paste 0.3（copy_paste_mode flip）
- 环境：Colab T4、Python 3.13.18、torch 2.14.1+cu130、ultralytics 8.4.236

## 2. 假设和变量

augment.copy_paste 0.3（copy_paste_mode flip）。其余与基线 `seg-jiang-baseline` 完全一致（同数据、同切分、seed 0、50 epoch、640）。

## 3. 数据集

- 数据集：Fish1 v1（10 类，分组切分），2846 图 / 3143 实例；train 2278 / val 284 / test 284
- `manifest.json` sha256：`c7b3b05a421005c9eae1c72234c50181830c56c46bea0faab831ce0034c5a79c`（以实际为准）
- 环境：Colab T4、Python 3.13.18、torch 2.14.1+cu130、ultralytics 8.4.236
- 基线：`seg-jiang-baseline-20261213`（val mask 0.7911 / test 0.8669）

## 4. 训练配置

与基线相同，仅改：augment.copy_paste 0.3（copy_paste_mode flip）。训练耗时约 0.6–0.67 小时（T4）。

## 5. 结果

| split | mask mAP50-95 | box mAP50-95 |
|---|---|---|
| val | **0.7828** | 0.7756 |
| test | **0.8672** | 0.8493 |

分类别 mask mAP50-95（val / test）：

| 类别 | val | test |
|---|---|---|
| heiyu | 0.5263 | 0.5869 |
| jiyu | 0.9921 | 0.9287 |
| lianyu | 1.0000 | 1.0000 |
| luofeiyu | 0.4266 | 0.7726 |
| luyu | 0.9184 | 0.9847 |
| nianyu | 0.7297 | 0.8562 |
| qingdaofu | 0.8745 | 0.8219 |
| xiahuyu | 0.8910 | 0.9006 |
| yongyu | 0.6802 | 0.8342 |
| ziyu | 0.7891 | 0.9865 |

权重：`best.pt` 6,616,349 B，sha256 `b6402de2c07d78bf040543d42f021ffe1454efd3b2ab32b288087e028ff90708`。

## 6. 结论

- **负结果**：val mask 0.7828（−0.0083）、box −0.0075，未通过阈值；
- test mask +0.0003、box −0.0016，可以视为持平；
- 只有 `luofeiyu` 单项改善（+0.054 val），但 `heiyu` 下降（−0.004）、`yongyu` 明显下降（−0.116 val）；
- 结论：**不采纳**。推断原因：Fish1 同类实例密集，copy_paste 粘贴后与真实遮挡形态差异大，且 0.3 比例对 50 epoch 偏强。

## 7. 复现检查

- [x] 配置与 `args.yaml` 一致（单变量已核对）
- [x] 与基线同数据同切分同 seed
- [x] val/test 双指标齐全
- [x] 权重哈希已记录
- [ ] ONNX 未导出（候选确认后再导出）
- [ ] 未入库（权重在本地 tar，等 seed 复跑确认）
