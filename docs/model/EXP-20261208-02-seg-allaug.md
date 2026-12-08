# EXP-20261208-02：增强全开 + 评估 TTA（SEG-004）

## 1. 实验身份

- 实验编号：`EXP-20261208-02`（运行 `runs/seg/seg-004-allaug-s0`、`seg-004-allaug-s1`）
- 负责人：刘浩洋
- 业务模块：`seg`（十类鱼种实例分割）
- 日期：2026-12-08
- 机器/GPU：matpool `hz-4`，NVIDIA RTX A4000 16 GB
- 配置：`training/modules/segmentation/configs/seg-004-fish10-all-aug.yaml`

## 2. 假设和变量

- 要验证的问题：把 Ultralytics 对分割有效的增强开关尽量开满，能否提升泛化。
- 对照基线：`EXP-20261207-01`（SEG-002，同一数据/模型/超参，增强基本关闭）。
- 本次唯一主要变量：**训练增强**（外加评估 TTA，但见 §6 结论 3，TTA 未生效）。
- 种子：0 与 1。

## 3. 数据

原数据集 `fish10-seg`：2,846 图 / 3,143 实例 / 10 类，split 2,278 / 284 / 284。

## 4. 增强设置

| 参数 | 基线 SEG-002 | 本实验 SEG-004 |
|---|---|---|
| hsv_h / hsv_s / hsv_v | 0.015 / 0.7 / 0.4 | 同 |
| degrees | 0 | **10** |
| translate | 0.1 | **0.2** |
| scale | 0.5 | **0.6** |
| shear | 0 | **2** |
| perspective | 0 | **0.0005** |
| fliplr | 0.5 | 0.5 |
| mosaic | 0 | **1.0** |
| mixup | 0 | **0.2** |
| copy_paste | 0 | **0.3** |
| close_mosaic | 0 | **10** |
| multi_scale | 0 | **0.5** |
| flipud / bgr | 0 / 0 | 0 / 0（刻意关闭） |

刻意关闭的理由：`flipud` 制造鱼肚皮朝上的不存在样本；`bgr` 交换颜色通道会破坏体色特征；
`auto_augment` 与 `erasing` 属分类任务专用（见 §6 结论 4）。

## 5. 结果

评估在原整图测试集 `fish10-seg/test`（284 图 / 316 实例），TTA 关闭以保证与基线同口径。

| run | box P | box R | box mAP50 | box mAP50-95 | mask P | mask R | mask mAP50 | mask mAP50-95 |
|---|---|---|---|---|---|---|---|---|
| seg-004-allaug-s0 | 0.913 | 0.871 | 0.932 | 0.841 | 0.913 | 0.871 | 0.931 | 0.865 |
| seg-004-allaug-s1 | 0.880 | 0.909 | 0.947 | 0.848 | 0.927 | 0.863 | 0.949 | 0.876 |
| 基线 seg-002 | 0.914 | 0.870 | 0.929 | 0.853 | 0.914 | 0.870 | 0.933 | 0.871 |

## 6. 结论

1. **相对基线无有效提升**：seed0 为 −0.002，seed1 为 +0.016；
   而同一配置两个种子之间相差 0.018，差异完全落在噪声内。
2. 由此确定本项目的噪声水平：**mask mAP50 ±0.02，box mAP50-95 最高达 ±0.15**。
   今后判定“有效”应以此为门槛，而不是沿用检测模块的 ±0.01。
3. **TTA 对 YOLO26 不可用**：日志输出
   `WARNING ⚠️ Model does not support 'augment=True', reverting to single-scale prediction.`，
   两次评估耗时（18 s）与指标完全一致，`eval.tta` 对该架构是空开关。
4. 配置中的 `erasing`、`auto_augment` 仅作用于分类任务；`crop_fraction` 在 8.4.226 中不存在，
   传入被忽略。三者对分割训练均无效，后续配置应移除或标注。
5. 对分割真正生效的增强只有 11 个：HSV 三项、degrees、translate、scale、shear、perspective、
   fliplr、mosaic、mixup、copy_paste，外加 close_mosaic 与 multi_scale 两个调度项。

## 7. 产物

- 权重留在服务器：`runs/seg/seg-004-allaug-s0/weights/best.pt`、`seg-004-allaug-s1/weights/best.pt`
- 未入库（未超过基线）
- 训练日志：`/root/fish/logs/seg-004-allaug-s0.log`、`seg-004-allaug-s1.log`
- 评估日志：`/root/fish/logs/eval-seg-004-allaug-s0.log`、`eval-seg-004-allaug-s1.log`、
  `eval-seg-004-allaug-s0-tta.log`（含 TTA 警告原文）
