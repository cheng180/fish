# EXP-20261205-01：FishDet-M 单类预训练

## 1. 实验身份

- 实验编号：`EXP-20261205-01`（对应运行 `runs/det/det-004-fishdetm-pretrain`）
- 负责人：刘浩洋
- 审查人：待指定（潘宇恒 / 姜瀚镇）
- 业务模块：det（十类鱼种目标检测）
- 横向能力：训练策略与超参数、数据转换
- 初始主责：刘浩洋
- 对应详细设计：`docs/design/modules/model-image-understanding.md`、`docs/design/modules/model-training-strategy.md`
- 日期：2026-12-04 至 2026-12-05
- 机器/GPU：matpool `hz-t3`，NVIDIA RTX A4000 16 GB
- Conda 环境：`myconda`（Python 3.12.4，torch 2.6.0+cu124，ultralytics 8.4.226）
- 配置：`training/modules/detection/configs/det-004-fishdetm-pretrain.yaml`

## 2. 假设和变量

- 要验证的问题：在单类、海量、场景多样的 FishDet-M 上做预训练，能否给十类检测提供比 COCO 权重更好的初始化，从而改善跨源泛化。
- 基线实验编号：从 COCO `yolo26n.pt` 初始化的 det-003（同源 mAP50 0.9566 / 跨源 0.6939）
- 本次唯一主要变量：初始化方式（COCO → FishDet-M 单类预训练）
- 不改变的变量：模型规模 yolo26n、输入 640、batch 16、SGD lr0 0.01、seed 0、数据划分

## 3. 数据集

- 预训练数据：FishDet-M（COCO → YOLO 单类 `fish`），train 83,093 图 / 228,343 框，共 296,670 框
- 转换脚本：`training/modules/detection/src/` 同源工具与工作区 `coco_to_yolo_fish.py`；与论文报的 296,885 框差 0.07%，为越界框过滤
- 本实验只产出初始化权重，不参与十类指标评估

## 4. 参数

| 项 | 值 |
|---|---|
| 轮次 | 20 |
| imgsz / batch | 640 / 16 |
| 优化器 | SGD，lr0 0.01，cos_lr |
| 增强 | mosaic 0、mixup 0（与十类训练一致） |
| 用时 | 约 4.8 小时 |

## 5. 结果

- 训练全程无中断，产出 `weights/best.pt`（yolo26n 单类权重），作为 EXP-20261205-02 的初始化。
- 迁移到十类模型时结构匹配层 696/708 迁移成功，其余为类别头差异（单类 → 十类）。

## 6. 结论

单类预训练按计划完成，可用于验证“预训练是否能改善跨源泛化”这一假设（结论见 EXP-20261205-02）。

## 7. 产物

- 权重：服务器 `runs/det/det-004-fishdetm-pretrain/weights/best.pt`（未入库，`.gitignore` 排除 `*.pt`）
- 日志：`/root/fish/logs/det-004-pretrain.log`
