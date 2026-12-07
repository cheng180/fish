# EXP-20261205-02：预训练权重初始化对跨源泛化的影响

## 1. 实验身份

- 实验编号：`EXP-20261205-02`（运行 `runs/det/det-005-fishdetm-finetune`）
- 负责人：刘浩洋
- 审查人：待指定（潘宇恒 / 姜瀚镇）
- 业务模块：det（十类鱼种目标检测）
- 横向能力：训练策略与超参数、跨源评估
- 初始主责：刘浩洋
- 对应详细设计：`docs/design/modules/model-training-strategy.md`
- 日期：2026-12-05
- 机器/GPU：matpool `hz-t3`，NVIDIA RTX A4000 16 GB
- Conda 环境：`myconda`（Python 3.12.4，torch 2.6.0+cu124，ultralytics 8.4.226）
- 配置：`training/modules/detection/configs/det-005-fishdetm-finetune.yaml`

## 2. 假设和变量

- 要验证的问题：用 FishDet-M 预训练权重替换 COCO 权重，能否在保持同源精度的同时提升固定跨源测试集表现。
- 基线实验编号：det-003（COCO 初始化，同源 0.9566/0.7804，跨源 0.6939/0.5654）
- 本次唯一主要变量：初始化权重（`det-004` 的 `best.pt` 替换 `yolo26n.pt`）
- 不改变的变量：yolo26n、640、batch 16、50 epoch、SGD lr0 0.01、mosaic 0、seed 0、数据划分与 test 集

## 3. 数据集

- `fish-ten-class-v1`：train 10,571 图 / val 1,200 图 / **固定跨源 test 453 图 / 557 框**（`fish-data` 整源，训练未参与）
- 类别顺序固定十类，不变更 `labels.py`

## 4. 结果

| 指标 | det-003 | det-005 | 差值 |
|---|---|---|---|
| 同源 val mAP50 | 0.95659 | 0.95260 | −0.004 |
| 同源 val mAP50-95 | 0.78044 | 0.77947 | −0.001 |
| **跨源 mAP50** | 0.6939 | **0.7185** | **+0.025** |
| **跨源 mAP50-95** | 0.5654 | **0.5845** | **+0.019** |
| 跨源 P / R | 0.7838 / 0.6863 | 0.7942 / 0.6795 | +0.010 / −0.007 |

- 用时 5,421 s（约 90 分钟）；权重 `best.pt` sha256 `9c75223cc4d39b17b552a1cee4e231d63931688b15c3db9314ae50ddda78b6b0`
- 分类别跨源 mAP50-95 提升集中在罗非（0.3808 → 0.4651）、印度鲮（0.6996 → 0.7742）；鲶鱼、欧洲河鲈略有下降

## 5. 结论

预训练初始化在跨源集上带来 +0.025 / +0.019，**两项都超过换机波动线 0.01**，是可直接采用的改动；同源精度损失在噪声范围内。代价为零（同架构、同推理速度）。

## 6. 产物

- 权重：服务器 `runs/det/det-005-fishdetm-finetune/weights/best.pt`
- 跨源评估日志：`/root/fish/logs/det-005-test.log`（eval-2.0 JSON）
