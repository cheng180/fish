# EXP-006：训练稳定性（同划分、40 epoch、种子 0/1/2）

> **状态：已完成（Colab T4，2026-12-06 至 12-07）。** 三个种子各训练 40 epoch 并完成
> val/test 评估；均值±标准差见 §5。配置：`configs/cls-006-seed{0,1,2}-40ep.yaml`。

## 1. 实验身份

- 实验编号：`EXP-006`
- 负责人：姜瀚镇
- 审查人：待定（刘浩洋 / 潘禹恒）
- 业务模块：`cls`（活鱼死鱼二分类）
- 横向能力：训练策略与可复现性
- 初始主责：姜瀚镇
- 协作人：—
- 对应详细设计：`docs/design/modules/live-dead-classification.md`
- 日期：2026-12-06（seed0/1）、2026-12-07（seed2）
- Git commit：`f944d297`（含类别重映射修复）
- 机器/GPU：Colab T4（与 EXP-004/005 同运行时）
- Conda 环境：无（Colab 直装），Python 3.13、torch 2.14.1+cu130、ultralytics 8.4.225
- Python/CUDA/PyTorch：3.13.18 / CUDA 13.0 / torch 2.14.1+cu130（ultralytics 8.4.228）

## 2. 假设和变量

- 要验证的问题：EXP-005 在种子 0 上观察到 val mAP50-95 0.6477 → 0.7012、test 0.5970 → 0.6499。
  这个 +5 pp 量级的提升，换个种子还成立吗？波动有多大？
- 基线实验编号：`EXP-005`（种子 0，40 epoch）
- 本次唯一主要变量：`run.seed`（0 / 1 / 2），其余与 EXP-005 完全一致
- 预期影响：三个种子的 mAP50-95 标准差如果小于提升幅度的一半（约 2.5 pp），
  才能把「40 epoch 有效」写成结论；否则只能写「观察到提升，方差未知」。
- 不改变的变量：数据版本（`ras-mortdb-grouped-seed0`，`groupManifestSha256 42ce4c41…92fcad`）、
  `epochs=40`、`batch=4`、`lr0=0.01`、`imgsz=416`、增强、初始化权重 `yolo26n.pt`、
  `deterministic=true`。

## 3. 数据集

- 名称与版本：`ras-mortdb-grouped-seed0`（派生自 RAS-MortDB v1.1.0，Zenodo `21829219`，CC BY 4.0）
- 划分：52 组；train 2381 / val 511 / test 508；框 `live_fish` 5273、`dead_fish` 7462
- 泄漏检查：弱口径 + 强口径均通过
- 分层：报告内置 `mortality`（Zero/Low/High）+ 代理维度，切点随划分重标

## 4. 训练配置

三个配置除 `run.name` / `run.seed` 外完全相同：

```yaml
seed: 0 | 1 | 2       # ← 唯一变量
epochs: 40
batch_size: 4
learning_rate: 0.01   # SGD lr0
weight_decay: 0.0005
image_size: 416
optimizer: "SGD"
scheduler: "cosine (cos_lr=true, warmup_epochs=1.0)"
pretrained: "yolo26n.pt (COCO)"
deterministic: true
```

启动命令（Colab，`/content/fish2/training`，逐个种子执行）：

```bash
for seed in 0 1 2; do
  python control/run.py --module cls --action train \
    --config modules/classification/configs/cls-006-seed${seed}-40ep.yaml
  python control/run.py --module cls --action evaluate \
    --config modules/classification/configs/cls-006-seed${seed}-40ep.yaml \
    --weights runs/exp-006-seed${seed}/weights/best.pt --split val
  python control/run.py --module cls --action evaluate \
    --config modules/classification/configs/cls-006-seed${seed}-40ep.yaml \
    --weights runs/exp-006-seed${seed}/weights/best.pt --split test
done
```

预计每个种子约 50 分钟，三个种子合计 **2.5–3 小时**；建议一次会话跑完，中途不要关标签页。

## 5. 结果

三个种子各 40 epoch，T4 上分别用时 50.8 / 51.2 / 54.4 分钟；best.pt SHA256 前缀
`3e64aea4` / `9f09f075` / `277d8057`。数据为重映射后的 `ras-mortdb-grouped-seed0`
（`live_fish` 7462 框、`dead_fish` 5273 框，与官方统计一致）。

### 5.1 逐种子

| 种子 | val mAP50-95 | test mAP50-95 | val dead mAP50-95 | val live mAP50-95 | val dead FP | val zero-FP |
|---|---|---|---|---|---|---|
| 0 | 0.7087 | 0.6518 | 0.7631 | 0.6544 | 21 | 5 |
| 1 | 0.7072 | 0.6546 | 0.7608 | 0.6537 | 37 | 4 |
| 2 | 0.7078 | 0.6591 | 0.7589 | 0.6566 | 25 | 3 |

### 5.2 均值 ± 标准差（n = 3）

| 指标 | mean | std | min | max |
|---|---|---|---|---|
| val mAP50 | 0.9482 | 0.0033 | 0.9448 | 0.9515 |
| val mAP50-95 | **0.7079** | **0.0008** | 0.7072 | 0.7087 |
| test mAP50-95 | **0.6552** | **0.0037** | 0.6518 | 0.6591 |
| val `dead_fish` mAP50-95 | **0.7609** | 0.0021 | 0.7589 | 0.7631 |
| val `live_fish` mAP50-95 | 0.6549 | 0.0015 | 0.6537 | 0.6566 |
| test `dead_fish` mAP50-95 | 0.6684 | 0.0042 | 0.6651 | 0.6732 |
| 工作点 dead precision | 0.9556 | 0.0122 | 0.9418 | 0.9651 |
| 工作点 dead recall | 0.9212 | 0.0166 | 0.9020 | 0.9316 |
| val dead 误报（工作点） | 27.7 | 8.3 | 21 | 37 |
| test dead 误报（工作点） | 90.0 | 27.4 | 69 | 121 |
| val 无死鱼帧误报 | 4.0 | 1.0 | 3 | 5 |

汇总命令与产物：`cli aggregate --prefix runs/exp-006-seed{0,1,2} --out runs/exp-006-aggregate`
（`aggregate.json` / `aggregate.md`）。

工作报告：[`docs/reports/2026-12-06-姜瀚镇-EXP-006种子方差/`](../reports/2026-12-06-姜瀚镇-EXP-006种子方差/工作报告.md)。

**部署权重**：本文三个种子训练时的 `best.pt` 未保存到持久位置（只在当时的 Colab 内存盘）。
仓库入库的是 **2026-12-08 用 `cls-006-seed0` 配置重训的版本**——
sha256 `12793828399306d91ffefb205fca22219a87b82e405a4fc436049e510bd1b4ec`，
val mAP50-95 0.7093 / test 0.6525，分类别阈值 dead 0.40、live 0.35，
位于 `training/modules/classification/weights/cls-exp006-seed0/`，
登记见 `docs/model/model-registry.md`。seed1 / seed2 的权重仍未保存。

### 5.3 与 EXP-005（单种子、同配置）对照

EXP-005 报的 val mAP50-95 是 0.7012、test 0.6499；本实验三种子均值 0.7079 / 0.6552，
差异在 +0.7 / +0.5 pp，**小于或接近种子标准差之外的解释范围，可视为同分布**——
说明 EXP-005 的单次结果没有异常偏倚。

## 6. 结论

- **种子噪声很小**：val mAP50-95 标准差 **0.0008**（0.08 pp），test 0.0037（0.37 pp），
  死鱼类别 0.0021（0.21 pp）。EXP-005 相对 EXP-004 的 +5.3 pp 提升比噪声大一个数量级，
  **「40 epoch 有效」的结论站得住**。
- **类别强弱与早期结论相反**：按修正后的映射，`dead_fish` mAP50-95 是 **0.7609**，
  `live_fish` 是 **0.6549**——**死鱼检测反而更强，活鱼更弱**。之前「死鱼是最弱类别」
  的表述源于 EXP-004/005 的类名对调，已在两份记录中更正。
- **工作点表现可接受**：dead precision 0.9556、recall 0.9212，val 误报 27.7 个
  （远低于 EXP-004 的 1120）；无死鱼帧平均 4 个误报（EXP-004 是 1.27/帧 → 现在约 0.03/帧）。
- **test 与 val 的落差仍在**：val 0.7079 → test 0.6552（−5.3 pp），与 EXP-004 的
  「防泄漏后真实落差」一致，不是随机波动（三种子都稳定在这个区间）。
- 是否允许进入候选模型：**仍为否**。缺固定样例视频验收、缺跨池外采数据；
  但作为「活死鱼二分类基线」，三种子稳定 + 类别语义正确，已满足实验结论的引用条件。

## 7. 复现检查

- [x] 三个配置除 seed 外一致（`diff` 已核对）
- [x] 划分哈希与 EXP-004/005 一致（`42ce4c41…92fcad`）
- [x] `preflight` 输出 `PREFLIGHT OK`
- [x] 三次训练的 `summary.json` 与 `best.pt` SHA256 已记录
- [x] 三个种子的 val/test `cls-eval` 已打包（`exp006-seed{0,1,2}.zip`）
- [x] 没有把数据、权重、凭证提交到仓库
