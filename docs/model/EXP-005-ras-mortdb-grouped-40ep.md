# EXP-005：防泄漏划分下加训练预算（10 → 40 epoch）

> **状态：未运行。** 配置与命令已确定，结果表待跑后回填。
> 配置：`training/modules/classification/configs/cls-005-ras-mortdb-grouped-40ep.yaml`。

## 1. 实验身份

- 实验编号：`EXP-005`
- 负责人：姜瀚镇
- 审查人：待定（刘浩洋 / 潘禹恒）
- 业务模块：`cls`（活鱼死鱼二分类）
- 横向能力：训练策略与超参
- 初始主责：姜瀚镇
- 协作人：—
- 对应详细设计：`docs/design/modules/live-dead-classification.md`
- 日期：待跑
- Git commit：待跑时回填
- 机器/GPU：Colab T4（与 EXP-004 同一运行时）
- Conda 环境：无（Colab 直装），Python 3.13、torch 2.14.1+cu130、ultralytics 8.4.225
- Python/CUDA/PyTorch：待跑时按 `preflight` 输出回填

## 2. 假设和变量

- 要验证的问题：EXP-004 的 `dead_fish` mAP50-95 只有 0.5805（val）/ 0.5742（test），
  且无死鱼帧仍有 1.27 个误报/帧。这更像训练预算不足，还是任务本身难？
- 基线实验编号：`EXP-004`（同划分、10 epoch）
- 本次唯一主要变量：`train.epochs`（10 → **40**）
- 预期影响：`dead_fish` 的 mAP50-95 与"无死鱼帧误报数"应同时改善；
  若 40 epoch 后仍停在 0.58 附近，说明瓶颈在数据/任务（死鱼与静止活鱼视觉接近），
  应转向时序信息或难样本挖掘，而不是继续堆轮数。
- 不改变的变量：数据版本（`ras-mortdb-grouped-seed0`，`groupManifestSha256`
  `42ce4c41…92fcad`）、`batch=4`、`lr0=0.01`、`imgsz=416`、增强、`seed=0`、
  初始化权重 `yolo26n.pt`。

## 3. 数据集

- 名称与版本：`ras-mortdb-grouped-seed0`（派生自 RAS-MortDB v1.1.0，Zenodo `21829219`，CC BY 4.0）
- 划分：52 组，同一组只进一个划分，`seed=0`；train 2381 / val 511 / test 508 张
- 类框数：`live_fish` 5273、`dead_fish` 7462（与全库一致）；空标注 39 / 19 / 14
- 泄漏检查：弱口径 + 强口径均通过（`leakage.clean=true`）
- 场景分层：沿用报告内置的 `mortality`（Zero/Low/High）与代理维度；切点会随本划分重标

## 4. 训练配置

```yaml
seed: 0
epochs: 40            # ← 唯一变量（EXP-004 是 10）
batch_size: 4
learning_rate: 0.01   # SGD lr0
weight_decay: 0.0005
image_size: 416
optimizer: "SGD"
scheduler: "cosine (cos_lr=true, warmup_epochs=1.0)"
pretrained: "yolo26n.pt (COCO)"
augmentation: ["hsv_h/s/v", "scale", "fliplr"]
```

启动命令（Colab，`/content/fish/training`）：

```bash
python control/run.py --module cls --action train \
  --config modules/classification/configs/cls-005-ras-mortdb-grouped-40ep.yaml

python control/run.py --module cls --action evaluate \
  --config modules/classification/configs/cls-005-ras-mortdb-grouped-40ep.yaml \
  --weights runs/exp-005-ras-mortdb-grouped-40ep/weights/best.pt --split val

python control/run.py --module cls --action evaluate \
  --config modules/classification/configs/cls-005-ras-mortdb-grouped-40ep.yaml \
  --weights runs/exp-005-ras-mortdb-grouped-40ep/weights/best.pt --split test
```

预估：T4 上 10 epoch 约 13 分钟，40 epoch 约 **50–55 分钟**（线性外推，未计早停——`patience=0` 即不早停）。

## 5. 结果

- val 指标（mAP50 / mAP50-95 / 类别级）：**待填**
- test 指标：**待填**
- 工作点：`operatingPoint`（策略点）、`f1Optimal`、`perClassOperatingPoint`（dead 按 recall 目标、live 取 F1 最大）：**待填**
- `mortality=zero` 分层的死鱼误报数（EXP-004 val 是 165 / 130 帧 = 1.27/帧）：**待填**
- 权重路径与 SHA256：**待填**
- 报告路径：`runs/exp-005-ras-mortdb-grouped-40ep-{val,test}/cls-eval/`

## 6. 结论

- 是否优于基线（EXP-004）：**待填**
- 证据：**待填**
- 失败原因或限制：**待填**
- 下一步只验证什么：**待填**（若仍无改善 → 转向"两类别阈值 + 难样本/时序"，不再加轮数）
- 是否允许进入候选模型：**待定**（需要多种子 + 分类别阈值）

## 7. 复现检查

- [ ] 划分哈希与 EXP-004 一致（`42ce4c41…92fcad`）
- [ ] `preflight` 输出 `PREFLIGHT OK`
- [ ] 训练日志与 `summary.json` 已保存
- [ ] val / test 两份 `cls-eval` 已打包归档
- [ ] 权重 SHA256 已记录
- [ ] 没有把数据、权重、凭证提交到仓库
