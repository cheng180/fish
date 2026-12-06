# EXP-006：训练稳定性（同划分、40 epoch、种子 0/1/2）

> **状态：未运行。** 三个种子各训练一次，结果待回填。
> 配置：`configs/cls-006-seed{0,1,2}-40ep.yaml`。

## 1. 实验身份

- 实验编号：`EXP-006`
- 负责人：姜瀚镇
- 审查人：待定（刘浩洋 / 潘禹恒）
- 业务模块：`cls`（活鱼死鱼二分类）
- 横向能力：训练策略与可复现性
- 初始主责：姜瀚镇
- 协作人：—
- 对应详细设计：`docs/design/modules/live-dead-classification.md`
- 日期：待跑
- Git commit：待跑时回填
- 机器/GPU：Colab T4（与 EXP-004/005 同运行时）
- Conda 环境：无（Colab 直装），Python 3.13、torch 2.14.1+cu130、ultralytics 8.4.225
- Python/CUDA/PyTorch：待 `preflight` 输出回填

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

每个种子记录：val/test 的 mAP50、mAP50-95、类别级 mAP50-95、工作点死鱼误报、
`mortality=zero` 误报数、权重 SHA256。

| 种子 | val mAP50-95 | test mAP50-95 | val dead mAP50-95 | test dead mAP50-95 | val zero-FP | 权重 SHA256 |
|---|---|---|---|---|---|---|
| 0 | 待填 | 待填 | 待填 | 待填 | 待填 | 待填 |
| 1 | 待填 | 待填 | 待填 | 待填 | 待填 | 待填 |
| 2 | 待填 | 待填 | 待填 | 待填 | 待填 | 待填 |
| **均值±标准差** | 待填 | 待填 | 待填 | 待填 | 待填 | — |

逐种子报告路径：`runs/exp-006-seed{0,1,2}-{val,test}/cls-eval/`。

汇总（不需要 GPU，读三次评估的 `cls-metrics.json` 即可）：

```bash
python -m modules.classification.src.cli aggregate \
  --prefix runs/exp-006-seed0 --prefix runs/exp-006-seed1 --prefix runs/exp-006-seed2 \
  --out runs/exp-006-aggregate
```

输出 `aggregate.json`（每个指标 n / mean / std / min / max）与 `aggregate.md`（可直接贴进报告），
其中包含 `dead_fish` 误报数与 `mortality=zero` 分层的误报数。

## 6. 结论

- 是否支持「40 epoch 稳定优于 10 epoch」：**待填**
- 标准差与提升幅度的比较：**待填**
- 失败原因或限制：**待填**
- 下一步只验证什么：**待填**
- 是否允许进入候选模型：**待定**（还需固定样例视频验收 + 分类别阈值）

## 7. 复现检查

- [ ] 三个配置除 seed 外一致（可用 `diff` 核对）
- [ ] 划分哈希与 EXP-004/005 一致（`42ce4c41…92fcad`）
- [ ] `preflight` 输出 `PREFLIGHT OK`
- [ ] 三次训练的 `summary.json` 与 `best.pt` SHA256 已记录
- [ ] 三个种子的 val/test `cls-eval` 已打包
- [ ] 没有把数据、权重、凭证提交到仓库
