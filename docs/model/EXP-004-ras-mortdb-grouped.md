# EXP-004：防泄漏（桶号+日期整组）划分下的两类检测

> **状态：训练、val 与 test 评估均已完成（Colab T4，2026-12-02）。**
> 仍缺：把 `split-manifest.json` 与 `cls-eval` 产物按保留策略归档（哈希与统计已记录）。
> 本记录由 `cls` 模块主责维护，配置见
> `training/modules/classification/configs/cls-004-ras-mortdb-grouped.yaml`。

> ⚠ **更正（2026-12-06）**：`build-grouped` 当时只复制标签、没有做类别重映射，而源数据是
> `0=Dead / 1=Live`、`data.yaml` 写的是 `0=live_fish / 1=dead_fish`，所以本文中的
> **`live_fish` / `dead_fish` 两列需要对调**才是真实语义（总体 mAP 不受影响）。
> `mortality` 分层实际统计的是源 `id 1`，即真实 `Live` 数量。
> 修复见 `src/split_builder.py` 的 `label_map`（默认 `{0: 1, 1: 0}`），
> 重跑实验为 `EXP-006`。

## 1. 实验身份

- 实验编号：`EXP-004`
- 负责人：姜瀚镇
- 审查人：待定（刘浩洋 / 潘禹恒）
- 业务模块：`cls`（活鱼死鱼二分类）
- 横向能力：数据划分与泄漏检查、评估口径
- 初始主责：姜瀚镇
- 协作人：刘浩洋（框架与 EXP-001 基线）、潘禹恒（桶号+日期分组核查）
- 对应详细设计：`docs/design/modules/live-dead-classification.md`
- 日期：待跑（预计 2026-12-02 之后）
- Git commit：待跑时回填
- 机器/GPU：待跑（计划 Colab，T4 级即可）
- Conda 环境：待跑时回填（计划 Python 3.10、ultralytics≥8.4.200）
- Python/CUDA/PyTorch：待跑时回填

## 2. 假设和变量

- 要验证的问题：EXP-001 报出的 val mAP50-95 = 0.63607 里，有多少来自“同一养殖桶、
  同一天相邻帧跨集合”的泄漏？换成按组划分后会掉多少？
- 基线实验编号：`EXP-001`（官方随机划分，val mAP50-95 = 0.63607 / mAP50 = 0.91881）
- 本次唯一主要变量：`data.root`（官方划分 → `ras-mortdb-grouped-seed0`）
- 预期影响：防泄漏划分下指标下降；若下降明显，说明 EXP-001 的绝对值偏乐观，
  后续所有对外结论都应改用组划分报数。
- 不改变的变量：`seed=0`、`epochs=10`、`batch=4`、`lr0=0.01`、`optimizer=SGD`、
  `imgsz=416`、数据增强（`hsv_*`/`scale`/`fliplr`，`mosaic=0`）、
  初始化权重（`yolo26n.pt`，与 EXP-001 记录一致）。

分工说明：初始主责只负责本次实验推进；结果与结论由负责人回填，审查人复核。

## 3. 数据集

- 数据集名称和版本：`ras-mortdb-grouped-seed0`（派生自 RAS-MortDB v1.1.0）
- 原始来源与许可证：Zenodo `21829219`（md5 `69c5da1caf67bcdf56b468a2bdadbdc1`），CC BY 4.0
- 类别列表：`live_fish`(0) / `dead_fish`(1)，由源数据 `Dead`/`Live` 映射而来
  （`RAS_MORTDB_SOURCE_TO_TARGET = {0: DEAD_INDEX, 1: LIVE_INDEX}`）
- 标注格式：原始 YOLO 检测 txt，`class cx cy w h`
- 组键：文件名 `tl_0031_0153_20221022_001226_jpg.rf.<hash>.jpg` 中的 `tl_0031` + `20221022`
- train/val/test 划分：同一组只进一个划分；`seed=0`；按图像数贪心均衡到 7:1.5:1.5
- 训练/验证/测试样本数与框数（2026-12-02 在 Colab T4 上生成，`seed=0`）：

  | 划分 | 图像 | `live_fish` 框 | `dead_fish` 框 | 空标注 |
  |---|---|---|---|---|
  | train | 2381 | 4072 | 5426 | 39 |
  | val | 511 | 643 | 775 | 19 |
  | test | 508 | 558 | 1261 | 14 |
  | **合计** | **3400** | **5273** | **7462** | **72** |

  合计框数与全库官方统计（`live 5273` / `dead 7462` / 空标注 72）**完全一致**，
  说明组划分只是重新分配、没有丢框或重复计框；`missingLabels = 0`，全部图像 416×416。
- 组清单：52 组，`groupManifestSha256 = 42ce4c416ee2c2422923a622b6818b780c6543fa8e5f9a978df71d759792fcad`
  （2026-12-02 于 Colab 生成；同包 + `seed=0` 必须复现此值。manifest JSON 本体待随下次
  产物打包归档到 `docs/reports/`，当前只记录了哈希与统计）
- 类别分布不均（组划分的副作用）：`test` 里 `dead_fish` 1261 框、`live_fish` 只有 558 框，
  与官方随机划分的 311/310 差别很大；跨划分比较时只能比同一个划分内部的变化，
  不能拿两边绝对值互相解释
- 泄漏检查：弱口径（源图键）与强口径（组键）都必须为空，`leakage.clean=true` 才允许训练
- 水下场景覆盖：本数据集无逐图场景标签；评估时用 `mortality`（Zero/Low/High）+ 代理分层
- 数据增强：沿用 EXP-001 的 `hsv_h 0.015 / hsv_s 0.7 / hsv_v 0.4 / scale 0.5 / fliplr 0.5`，
  `mosaic 0`、`mixup 0`、`copy_paste 0`、`flipud 0`

## 4. 训练配置

```yaml
seed: 0
epochs: 10
batch_size: 4
learning_rate: 0.01          # SGD lr0
weight_decay: 0.0005
image_size: 416
optimizer: "SGD"
scheduler: "cosine (cos_lr=true, warmup_epochs=1.0)"
ema: false
augmentation: ["hsv_h/s/v", "scale", "fliplr"]
pretrained: "yolo26n.pt (COCO)"
```

启动命令（Colab，目录为 `fish/training`）：

```bash
python -m modules.classification.src.cli build-grouped \
  --source /content/RAS-MortDB-v1.1.0 --out /content/fish/data/ras-mortdb-grouped

python control/run.py --module cls --action train \
  --config modules/classification/configs/cls-004-ras-mortdb-grouped.yaml

python control/run.py --module cls --action evaluate \
  --config modules/classification/configs/cls-004-ras-mortdb-grouped.yaml \
  --weights runs/exp-004-ras-mortdb-grouped/weights/best.pt --split val
```

## 5. 结果

运行环境：Colab T4（15.6 GB），Python 3.13.16、torch 2.14.1+cu130、ultralytics 8.4.225；
10 epoch 用时 **12.8 分钟**（0.214 h），8.4 it/s，训练峰值显存 **0.383 GB**。

### 5.1 训练循环内的 val（Ultralytics 自评，`iou=0.7`）

| 数据 | mAP50 | mAP50-95 | P | R |
|---|---|---|---|---|
| val（511 张 / 1418 框） | 0.91003 | 0.65106 | 0.88377 | 0.83877 |

类别级 mAP50-95：`live_fish` 0.719、`dead_fish` 0.583。

### 5.2 评估报告（`evaluate`，`conf=0.001`、`iou=0.6`，与 EXP-001 同口径）

| 数据 | mAP50 | mAP50-95 | mAP75 | P | R |
|---|---|---|---|---|---|
| val（511 张 / 1418 框） | 0.9148 | 0.6477 | 0.7477 | 0.8861 | 0.8475 |
| test（508 张 / 1819 框） | 0.8954 | 0.5970 | 0.6660 | 0.8630 | 0.8307 |

类别级 mAP50-95：val `live_fish` 0.7148 / `dead_fish` 0.5805；
test `live_fish` 0.6198 / `dead_fish` 0.5742。

5.1 与 5.2 不同是评估口径差异（训练循环 NMS IoU 0.7，配置 0.6），对外一律引用 5.2。

### 5.3 工作点与类别级指标

val（策略选出 `conf=0.05`）：

| 类别 | TP | FP | FN | Precision | Recall | F1 |
|---|---|---|---|---|---|---|
| `live_fish` | 606 | 194 | 37 | 0.7575 | 0.9425 | 0.8399 |
| `dead_fish` | 719 | 1120 | 56 | 0.3910 | 0.9277 | 0.5501 |

test（策略选出 `conf=0.10`）：

| 类别 | TP | FP | FN | Precision | Recall | F1 |
|---|---|---|---|---|---|---|
| `live_fish` | 499 | 165 | 59 | 0.7515 | 0.8943 | 0.8167 |
| `dead_fish` | 1137 | 832 | 124 | 0.5775 | 0.9017 | 0.7040 |

死鱼专项：

| 数据 | 活鱼判死 | 死鱼判活 | 死鱼漏检 | 死鱼误检 | 死鱼漏报 |
|---|---|---|---|---|---|
| val | 17 | 14 | 42 | 1120 | 56 |
| test | 29 | 21 | 103 | 832 | 124 |

### 5.4 工作点的取舍（本轮最重要的发现）

`dead_fish` recall ≥ 0.90 的约束下，**只有 `conf=0.05` 一个可行点**（recall 0.9277），
于是策略只能选它；代价是 dead precision 0.3910、误报 1120 个（真值 dead 仅 775 个，
相当于每 1 个死鱼配 1.45 个误报）。同一张扫描表里：

| 阈值 | dead P | dead R | dead F1 | live P | live R | live F1 |
|---|---|---|---|---|---|---|
| 0.05（策略选出） | 0.3910 | 0.9277 | 0.5501 | 0.7575 | 0.9425 | 0.8399 |
| 0.35（F1 最大） | 0.8436 | 0.7445 | **0.7910** | 0.9271 | 0.9098 | **0.9184** |

结论：**「死鱼优先」策略在有真实数据后暴露了阈值过低的问题**——recall 门槛卡在 0.90 时，
模型只能靠低阈值勉强够到。复核场景建议按类别分别设阈值（或直接引用 F1 最大点），
这一点已反馈到报告实现：`cls-metrics.json` 与 Markdown 现在同时给出
`operatingPoint` 与 `f1Optimal`（commit `17a15d6`）。

### 5.5 场景分层

切点由各自划分标定：val `brightnessLow 0.3468 / brightnessHigh 0.5969 / contrastLow 39.92 /
sharpnessLow 5.58`；test `0.3320 / 0.5819 / 38.22 / 6.05`（`densityDenseAt 6`、`sizeSmallBelow 0.01` 固定）。

**死亡率（数据集自带口径，最接近业务）**

| 数据 | 分层 | 图像 | dead P | dead R | dead F1 | dead 误报 |
|---|---|---|---|---|---|---|
| val | zero | 130 | — | — | — | **165** |
| val | low | 277 | 0.3886 | 0.9233 | 0.5470 | 568 |
| val | high | 104 | 0.4805 | 0.9323 | 0.6342 | 387 |
| test | zero | 68 | — | — | — | **25** |
| test | low | 221 | 0.5658 | 0.9322 | 0.7042 | 211 |
| test | high | 219 | 0.5912 | 0.8923 | 0.7112 | 596 |

`zero` 分层没有死鱼真值，P/R/F1 记为 0 是「无真值」的产物，真正有意义的是误报数：
val 每张无死鱼帧平均 **1.27 个死鱼误报**（165/130），test 0.37 个（25/68）。
**误报主要来源就是"把活鱼帧里的鱼判成死鱼"**，而不是漏检。

**照度（代理）**

| 数据 | 分层 | 图像 | dead P | dead R | dead 误报 | live R |
|---|---|---|---|---|---|---|
| val | low | 103 | 0.4206 | 0.9298 | 219 | 0.9291 |
| val | normal | 307 | 0.3734 | 0.9332 | 703 | 0.9380 |
| val | high | 101 | 0.4159 | 0.9097 | 198 | 0.9735 |
| test | low | 102 | 0.5489 | 0.9127 | 189 | 0.8598 |
| test | normal | 304 | 0.5764 | 0.9034 | 488 | 0.9046 |
| test | high | 102 | 0.6106 | 0.8869 | 155 | 0.8952 |

**密度（代理）**

| 数据 | 分层 | 图像 | dead P | dead R | dead 误报 | live R |
|---|---|---|---|---|---|---|
| val | empty | 19 | — | — | 13 | — |
| val | sparse | 473 | 0.3852 | 0.9247 | 1058 | 0.9401 |
| val | dense | 19 | 0.5333 | 0.9655 | 49 | 0.9661 |
| test | empty | 14 | — | — | 3 | — |
| test | sparse | 367 | 0.5624 | 0.9164 | 435 | 0.8921 |
| test | dense | 127 | 0.5947 | 0.8879 | 394 | 0.8964 |

`contrast` / `clarity` / `size` 三个维度的完整表在
`runs/exp-004-ras-mortdb-grouped-{val,test}/cls-eval/cls-report.md`，趋势与前三个维度一致：
低对比度（浑浊代理）与模糊分层下 dead precision 略降、recall 不变。

### 5.6 权重与产物

- 权重：`runs/exp-004-ras-mortdb-grouped/weights/best.pt`，
  SHA256 `77d8572783addd8be5224221cd4d23ba9cb04310e5a826a59c6a6318905770d5`
- 报告：`runs/exp-004-ras-mortdb-grouped-val/cls-eval/`、`runs/exp-004-ras-mortdb-grouped-test/cls-eval/`
  （各含 JSON / Markdown / 两张 PNG / 逐图记录）
- 工作报告：[`docs/reports/2026-12-02-姜瀚镇-EXP-004防泄漏划分训练/`](../reports/2026-12-02-姜瀚镇-EXP-004防泄漏划分训练/工作报告.md)
- 结果视频：无（静态数据集）
- 单帧推理：预处理 0.1 ms、推理 4.0 ms、后处理 2.1 ms（T4）

## 6. 结论

- **假设检验（防泄漏划分会不会让指标明显下降）：在 val 上不支持，在 test 上支持。**
  - val：本实验 mAP50-95 = 0.6477，EXP-001（官方划分）0.63607，**反高 1.16 pp**；
  - test：本实验 0.5970，EXP-001 0.63400，**低 3.70 pp**。
- **更有信息量的是 val→test 的落差**：EXP-001 从 val 0.63607 到 test 0.63400（Δ −0.21 pp），
  几乎不掉；本实验从 0.6477 到 0.5970（Δ **−5.07 pp**）。官方划分下 test 和 val 一样"好考"，
  这正是同桶同日帧泄漏的特征；组划分才暴露出真实的跨池/跨日落差。
  **这是本轮最值得写进结论的一条**，但仍需注意两边 val/test 不是同一批图，落差的绝对值
  不能当作泄漏量的精确估计。
- **死鱼类仍是短板**：test 上 `dead_fish` mAP50-95 0.5742（`live_fish` 0.6198），
  相对 EXP-001 的 dead 0.63331 低 5.91 pp；死鱼漏检 103 个、死鱼判活 21 个。
- **工作点仍不可用**：val 选出 0.05（dead P 0.3910、误报 1120），test 选出 0.10
  （P 0.5775、误报 832）。约束"recall ≥ 0.90"会把阈值压到扫描下界，必须改成按类别分别设阈值，
  或直接采用 F1 最大点（val 0.35，dead F1 0.7910）。
- **误报结构清楚**：val 的 130 张无死鱼帧贡献 165 个死鱼误报（1.27/帧），说明主要问题是
  "活鱼被报成死鱼"，不是漏检；下一条实验应针对这一点做（负样本加权 / 分类别阈值 / 更高分辨率）。
- 是否允许进入候选模型：**否**。10 epoch、单种子、未做分类别阈值调优，且 test 只跑了一次。
- 下一步只验证什么：固定本划分跑到 30–60 epoch，看 `dead_fish` 的 mAP50-95 与
  "无死鱼帧误报数"是否同时下降；再把 dead/live 阈值分开选并验证 0.35 附近的工作点是否稳定。

- **按更正后的语义重述**：本文「`live_fish` 0.7148 / `dead_fish` 0.5805」实际是
  **dead 0.7148 / live 0.5805**（EXP-001 的官方划分同类指标为 dead 0.64707 / live 0.62508），
  即死鱼在两种划分上都更强；EXP-006（三种子、语义正确）给出 dead 0.7609 / live 0.6549。

## 7. 复现检查

- [x] 新环境可创建（Colab T4 + `ultralytics` 8.4.225、torch 2.14.1+cu130）
- [x] 数据集版本可取得（Zenodo `21829219`，md5 `69c5da1c…` 已核）
- [x] 分组划分可复现（同包 + `seed=0` → 同 `groupManifestSha256`，本次 `42ce4c41…92fcad`；manifest 本体待归档）
- [x] 启动命令可执行（2026-12-02 实跑 10 epoch，12.8 分钟）
- [x] 评估脚本和阈值已记录（`eval.conf=0.001`、`eval.iou=0.6`、工作点策略见设计 §6.1，val/test 两套 `cls-metrics.json` 已产出）
- [ ] 固定样例视频输出可播放（本轮无视频；属 `model-service`，未做）
- [x] 没有把数据、权重、凭证提交到仓库（只提交哈希、统计与报告文本）
