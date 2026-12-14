# EXP-20261214-01：seg-jiang 训练策略调优：mosaic

## 1. 实验身份

- 实验编号：EXP-20261214-01
- 日期：2026-12-14
- 负责人：姜瀚镇（`seg` 协助 / 个人工作区）
- 模块：`seg`（`training/modules/segmentation/seg-jiang/`）
- 配置：`training/modules/segmentation/seg-jiang/configs/seg-jiang-mosaic.yaml`
- 单变量：augment.mosaic 0.8 + train.close_mosaic 10
- 环境：Colab T4、Python 3.13.18、torch 2.14.1+cu130、ultralytics 8.4.236

## 2. 假设和变量

augment.mosaic 0.8 + train.close_mosaic 10。其余与基线 `seg-jiang-baseline` 完全一致（同数据、同切分、seed 0、50 epoch、640）。

## 3. 数据集

- 数据集：Fish1 v1（10 类，分组切分），2846 图 / 3143 实例；train 2278 / val 284 / test 284
- `manifest.json` sha256：`c7b3b05a421005c9eae1c72234c50181830c56c46bea0faab831ce0034c5a79c`（以实际为准）
- 环境：Colab T4、Python 3.13.18、torch 2.14.1+cu130、ultralytics 8.4.236
- 基线：`seg-jiang-baseline-20261213`（val mask 0.7911 / test 0.8669）

## 4. 训练配置

与基线相同，仅改：augment.mosaic 0.8 + train.close_mosaic 10。训练耗时约 0.6–0.67 小时（T4）。

## 5. 结果

| split | mask mAP50-95 | box mAP50-95 |
|---|---|---|
| val | **0.8139** | 0.7984 |
| test | **0.8656** | 0.8409 |

分类别 mask mAP50-95（val / test）：

| 类别 | val | test |
|---|---|---|
| heiyu | 0.6063 | 0.6212 |
| jiyu | 0.9877 | 0.9197 |
| lianyu | 1.0000 | 1.0000 |
| luofeiyu | 0.4498 | 0.7729 |
| luyu | 0.9501 | 0.9652 |
| nianyu | 0.7865 | 0.7962 |
| qingdaofu | 0.8568 | 0.8342 |
| xiahuyu | 0.8871 | 0.9014 |
| yongyu | 0.7957 | 0.8574 |
| ziyu | 0.8188 | 0.9875 |

权重：`best.pt` 6,616,349 B，sha256 `9cdec47a3c6b118fd6788c4ecc2f7e0c1dec801f9bcc95bcaa56fe87948c9d1b`。

## 6. 结论

- val mask mAP50-95 **+0.0228**（0.7911 → 0.8139），box +0.0153，**通过 ≥0.005 判定**；
- 两个弱类同时大幅改善：`heiyu` 0.5307 → **0.6063**（+0.0756）、`luofeiyu` 0.3729 → **0.4498**（+0.0770），说明 mosaic 的小目标/遮挡鲁棒性假设成立；
- **test 基本持平**（mask 0.8669 → 0.8656，box −0.010）：test 仅 284 张且已接近上限，不能据此认为泛化提升；
- 结论：**列为候选**，但需 seed 1 复跑确认（val 提升是否可重复），再导出 ONNX 与入库。

## 7. 复现检查

- [x] 配置与 `args.yaml` 一致（单变量已核对）
- [x] 与基线同数据同切分同 seed
- [x] val/test 双指标齐全
- [x] 权重哈希已记录
- [ ] ONNX 未导出（候选确认后再导出）
- [ ] 未入库（权重在本地 tar，等 seed 复跑确认）
