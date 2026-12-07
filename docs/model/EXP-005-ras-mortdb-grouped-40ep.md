# EXP-005：防泄漏划分下加训练预算（10 → 40 epoch）

> **状态：已完成（Colab T4，2026-12-02）。** 训练 40 epoch、val/test 均已评估，
> 结果见 §5，结论见 §6。配置：`training/modules/classification/configs/cls-005-ras-mortdb-grouped-40ep.yaml`。

> ⚠ **更正（2026-12-06）**：`build-grouped` 当时只复制标签、没有做类别重映射，而源数据是
> `0=Dead / 1=Live`、`data.yaml` 写的是 `0=live_fish / 1=dead_fish`，所以本文中的
> **`live_fish` / `dead_fish` 两列需要对调**才是真实语义（总体 mAP 不受影响）。
> `mortality` 分层实际统计的是源 `id 1`，即真实 `Live` 数量。
> 修复见 `src/split_builder.py` 的 `label_map`（默认 `{0: 1, 1: 0}`），
> 重跑实验为 `EXP-006`。

## 1. 实验身份

- 实验编号：`EXP-005`
- 负责人：姜瀚镇
- 审查人：待定（刘浩洋 / 潘禹恒）
- 业务模块：`cls`（活鱼死鱼二分类）
- 横向能力：训练策略与超参
- 初始主责：姜瀚镇
- 协作人：—
- 对应详细设计：`docs/design/modules/live-dead-classification.md`
- 日期：2026-12-02
- Git commit：`2983101`（合并后的 main，配置与代码同源）
- 机器/GPU：Colab T4（与 EXP-004 同一运行时）
- Conda 环境：无（Colab 直装），Python 3.13、torch 2.14.1+cu130、ultralytics 8.4.225
- Python/CUDA/PyTorch：3.13.16 / CUDA 13.0 / torch 2.14.1+cu130（ultralytics 8.4.225）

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

运行环境：Colab T4（15.6 GB），40 epoch 用时 **3002 s（50.0 分钟）**；
best.pt SHA256 `c3782132baf51a6d37369a9d5bb302565dcc7b5f89fcd8978a94a4636f46893a`。

### 5.1 评估报告（`evaluate`，`conf=0.001`、`iou=0.6`）

| 数据 | mAP50 | mAP50-95 | mAP75 | P | R |
|---|---|---|---|---|---|
| val（511 张 / 1418 框） | 0.9473 | 0.7012 | 0.8101 | 0.9042 | 0.8963 |
| test（508 张 / 1819 框） | 0.9276 | 0.6499 | 0.7384 | 0.8841 | 0.8763 |

类别级 mAP50-95：val `live_fish` 0.7582 / `dead_fish` 0.6443；
test `live_fish` 0.6634 / `dead_fish` 0.6363。

训练循环自评（`iou=0.7`）：final epoch mAP50 0.9461、mAP50-95 0.70532。

### 5.2 与 EXP-004（10 epoch）对照

| 指标 | EXP-004 | EXP-005 | 变化 |
|---|---|---|---|
| val mAP50 | 0.9148 | 0.9473 | +3.25 pp |
| val mAP50-95 | 0.6477 | **0.7012** | **+5.35 pp** |
| val `dead_fish` mAP50-95 | 0.5805 | **0.6443** | **+6.38 pp** |
| test mAP50 | 0.8954 | 0.9276 | +3.22 pp |
| test mAP50-95 | 0.5970 | **0.6499** | **+5.29 pp** |
| test `dead_fish` mAP50-95 | 0.5742 | **0.6363** | **+6.21 pp** |

### 5.3 工作点与死鱼误报

策略仍为 `dead_fish` recall ≥ 0.90：

| 数据 | 阈值 | dead P | dead R | dead 误报 | F1 最大点（对照） |
|---|---|---|---|---|---|
| val | 0.20 | 0.7202 | 0.9135 | **275**（EXP-004：1120） | 0.40，F1 0.8433 |
| test | 0.20 | 0.7165 | 0.9120 | **455**（EXP-004：832） | 0.40，F1 0.8474 |

死鱼专项（工作点）：

| 数据 | 活鱼判死 | 死鱼判活 | 死鱼漏检 | 死鱼误检 | 死鱼漏报 |
|---|---|---|---|---|---|
| val | 13 | 13 | 54 | 275 | 67 |
| test | 26 | 19 | 92 | 455 | 111 |

注：本次运行的报告版本漏掉了 `f1Optimal` 字段（`build_report` 只投影了三个键），上表的「F1 最大点」由同一张扫描表 `sweep.points` 取最大得到；该缺陷已在本 PR 修复。

无死鱼帧（`mortality=zero`）的误报：val 130 帧 / **56** 个（0.43/帧，EXP-004 是 1.27）；
test 68 帧 / **15** 个（0.22/帧，EXP-004 是 0.37）。

死鱼分档（工作点）：val `low` P 0.7160 / R 0.9284（误报 144），
`high` P 0.8214 / R 0.8984（误报 75）；test `low` P 0.7020 / R 0.9424（误报 118），
`high` P 0.7303 / R 0.9027（误报 322）。

### 5.4 产物

- 报告：`runs/exp-005-ras-mortdb-grouped-40ep-{val,test}/cls-eval/`（各五件套）
- 工作报告：[`docs/reports/2026-12-02-姜瀚镇-EXP-005训练预算对照/`](../reports/2026-12-02-姜瀚镇-EXP-005训练预算对照/工作报告.md)
- 划分指纹：`groupManifestSha256 = 42ce4c41…92fcad`（与 EXP-004 一致）

## 6. 结论

- **假设成立：死鱼类的短板主要来自训练预算，而不是任务本身。**
  40 epoch 后 val 的 `dead_fish` mAP50-95 从 0.5805 升到 **0.6443**（+6.38 pp），
  test 从 0.5742 升到 **0.6363**（+6.21 pp）；总 mAP50-95 分别 +5.35 / +5.29 pp。
- **误报结构也改善了**：无死鱼帧的误报从 val 1.27/帧 降到 **0.43/帧**（165 → 56），
  test 从 0.37 降到 0.22（25 → 15）；工作点阈值自动抬到 0.20，且仍满足 recall ≥ 0.90。
- **但仍未达到「可直接上线」**：`dead_fish` 依旧弱于 `live_fish`（test 0.6363 vs 0.6634），
  死鱼漏检 92、死鱼判活 19；单种子单次运行，提升幅度尚未做方差验证。
- **工作点仍是单一约束**：0.20 的 F1 0.80 可用，但 F1 最大点在 0.40（0.84），
  「按类别分别设阈值」仍是下一步。
- 是否允许进入候选模型：**否**（需 2–3 个种子重复 + 分类别阈值 + 固定样例视频验收）。

- **按更正后的语义重述**：本文「`live_fish` 0.7582 / `dead_fish` 0.6443」实际是
  **dead 0.7582 / live 0.6443**，所以「死鱼类是短板」的说法不成立——
  真正较弱的是 live；EXP-006（三种子）给出 dead 0.7609 ± 0.0021 / live 0.6549 ± 0.0015。

## 7. 复现检查

- [x] 划分哈希与 EXP-004 一致（`42ce4c41…92fcad`）
- [x] `preflight` 输出 `PREFLIGHT OK`
- [x] 训练日志与 `summary.json` 已保存
- [x] val / test 两份 `cls-eval` 已打包（本机 `cls-eval-exp005.zip`）
- [x] 权重 SHA256 已记录（`c3782132…46893a`）
- [x] 没有把数据、权重、凭证提交到仓库
