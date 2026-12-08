# EXP-20261208-01：纯裁剪数据训练（SEG-003）

## 1. 实验身份

- 实验编号：`EXP-20261208-01`（运行 `runs/seg/seg-003-crops-s0`、`seg-003-crops-s1`）
- 负责人：刘浩洋
- 业务模块：`seg`（十类鱼种实例分割）
- 日期：2026-12-08
- 机器/GPU：matpool `hz-4`，NVIDIA RTX A4000 16 GB
- 配置：`training/modules/segmentation/configs/seg-003-fish10-crops.yaml`

## 2. 假设和变量

- 要验证的问题：训练集只剩紧贴鱼体的裁剪块（无背景）时，分割指标能否提升。
- 对照基线：`EXP-20261207-01`（SEG-002，同一模型/超参/增强，训练数据为原整图）。
- 本次唯一主要变量：**训练数据换成裁剪集**。
- 种子：0 与 1 各跑一次，用于估计噪声。

## 3. 数据

- 由 `src/make_crop_dataset.py` 从 `fish10-seg` 生成，源数据只读。
- 规则：实例 mask 外接框 + 10% 边距；框内其他鱼保留可见部分；split 继承原图。
- 规模：3,141 块 / 4,064 实例（train 2,473 / val 352 / test 316），丢弃 2 块（短边 < 32 px）。

## 4. 训练

```bash
cd /root/fish/code
python training/control/run.py --module seg --action train \
  --config training/modules/segmentation/configs/seg-003-fish10-crops.yaml \
  --override run.name=seg-003-crops-s0 --override run.seed=0
```

- yolo26n-seg / 640 / batch 16 / 50 epoch / SGD lr0 0.01 / cos_lr
- 增强沿用基线（mosaic 0、mixup 0、copy_paste 0）
- 耗时：seed0 37 分 38 秒，seed1 37 分 34 秒

## 5. 结果

评估在原整图测试集 `fish10-seg/test`（284 图 / 316 实例），TTA 关闭。

| run | box P | box R | box mAP50 | box mAP50-95 | mask P | mask R | mask mAP50 | mask mAP50-95 |
|---|---|---|---|---|---|---|---|---|
| seg-003-crops-s0 | 0.890 | 0.785 | 0.825 | 0.564 | 0.888 | 0.808 | 0.840 | 0.779 |
| seg-003-crops-s1 | 0.882 | 0.741 | 0.799 | 0.537 | 0.914 | 0.808 | 0.866 | 0.784 |
| 基线 seg-002 | 0.914 | 0.870 | 0.929 | 0.853 | 0.914 | 0.870 | 0.933 | 0.871 |

## 6. 结论

1. 纯裁剪训练**显著劣于基线**：mask mAP50 下降 0.067–0.093，box mAP50-95 从 0.853 跌到 0.54–0.56。
2. 失败机制明确：训练集里鱼始终占满画面，模型未见过小目标尺度，测试时定位与召回同时下降
   （box mAP50-95 跌幅远大于 mAP50，说明框的精度崩得比“找没找到”更厉害）。
3. 若要用裁剪数据，必须与原整图混合训练，不能单独使用。
4. 两个种子的 mask mAP50 相差 0.026，说明单种子结论不可靠。

## 7. 产物

- 权重留在服务器：`runs/seg/seg-003-crops-s0/weights/best.pt`、`seg-003-crops-s1/weights/best.pt`
- 未入库（未超过基线）
- 日志：`/root/fish/logs/seg-003-crops-s0.log`、`seg-003-crops-s1.log`
- 评估日志：`/root/fish/logs/eval-seg-003-crops-s0.log`、`eval-seg-003-crops-s1.log`
