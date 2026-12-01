# EXP-003：水下物理退化对二分类检测的影响（A0 / A1 对照）

## 1. 实验身份

- 实验编号：`EXP-003`
- 负责人：潘禹恒
- 审查人：姜瀚镇（`cls` 指标口径）、刘浩洋（`cls`/`seg` 框架与训练侧）
- 业务模块：`underwater`（水下数据）；对照指标由 `cls` 口径解释
- 横向能力：数据增强与处理
- 初始主责：潘禹恒
- 协作人：姜瀚镇、刘浩洋
- 对应详细设计：`docs/design/modules/underwater-data-processing.md`
- 日期：2026-12-01
- Git commit：`main@994edab9` + 本分支改动（见 PR #34）；代码改动在 `training/modules/underwater/`，
  另有 `training/control/run.py`（dry-run 兜底）与 `training/tests/test_module_contract.py`（契约断言）各一处必要修改
- 机器/GPU：本机 NVIDIA GeForce RTX 4060 Laptop 8 GB（**非 AutoDL**，与 EXP-001 的 4090 不同机）
- 环境：Python 3.14.3 / torch 2.11.0+cu128 / ultralytics 8.4.223
- 性质：**负结果**。先说结论：同域（RAS）测试上水下物理退化**没有收益，且掉点**，
  不能默认开启；跨域收益本次无法证明，见第 6 节。

## 2. 假设和变量

- 要验证的问题：在 RAS 训练集上施加物理水下退化（颜色衰减、后向散射、浑浊、暗角、
  运动模糊、噪声、JPEG），能否提升模型对真实养殖水域（浑浊/低照度）的鲁棒性，
  并在同域指标上不产生明显损失。
- 基线实验编号：EXP-001（RAS-MortDB 两类检测基线）
- 本次唯一主要变量：**训练集的像素分布**（`data.root`：官方划分原图 vs `data-001-ras-mortdb-uw`）
- 预期影响：同域 val/test 小幅下降（域偏移代价），跨域（pond/自采）上升
- 不改变的变量：划分、类别口径、`imgsz 416`、`epochs 10`、`batch 4`、`SGD lr0 0.01`、
  `cos_lr`、`warmup 1.0`、`weight_decay 5e-4`、`augment`（`hsv_h 0.015`/`hsv_s 0.7`/
  `hsv_v 0.4`/`scale 0.5`/`fliplr 0.5`，`mosaic 0`/`mixup 0`/`copy_paste 0`）、`seed 0`、
  预训练权重 `yolo26n.pt`

两组都用 `training/modules/classification/configs/exp-001-ras-mortdb.yaml` 同一份配置，差异**只由命令行
override 引入**，没有复制出第二份配置（避免"两份配置漂移"）：

```bash
# A0：官方划分原图
python training/control/run.py --module cls --action train \
  --config training/modules/classification/configs/exp-001-ras-mortdb.yaml \
  --override run.name=exp-003-a0-official \
  --override data.root=<data>/ras-mortdb/yolo-team-fast \
  --override model.weights=<weights>/yolo26n.pt

# A1：训练集施加水下物理退化
python training/control/run.py --module cls --action train \
  --config training/modules/classification/configs/exp-001-ras-mortdb.yaml \
  --override run.name=exp-003-a1-uw-001 \
  --override data.root=<data>/ras-mortdb/yolo-team-uw-001 \
  --override model.weights=<weights>/yolo26n.pt
```

评估（`eval.conf=0.001`、`eval.iou=0.6`）：

```bash
python training/control/run.py --module cls --action evaluate \
  --config training/modules/classification/configs/exp-001-ras-mortdb.yaml \
  --weights runs/exp-003-a0-official/weights/best.pt --split test \
  --override data.root=<data>/ras-mortdb/yolo-team-fast
```

## 3. 数据集

- A0：RAS-MortDB v1.0.0 官方划分（train 2800 / val 400 / test 200 图像文件，源图 1400/400/200）
- A1：`data-001-ras-mortdb-uw`（见 [登记表](../../datasets/dataset-registry.md)），
  由 `underwater` 模块物化：**只退化 train**，val/test 原样硬链接
  （manifest 逐文件 `sourceSha256 == outputSha256` 全量成立）
- 类别列表：`live_fish`(0) / `dead_fish`(1)
- 标注格式：YOLO 检测 txt；退化只改光度不改几何，**一个框都没有增删**
- 划分：沿用官方划分。**注意**：该划分按文件名单图随机切分，源图级泄漏 99.5%
  （见 PR #17 §4.5 实测），因此两组指标的绝对值都偏乐观，本实验只看 **A0→A1 的相对差**
- 训练集退化参数：强度 `U(0.35, 1.0)` 逐图采样、命中率 `0.80`、种子 `20261201`，
  实际退化 2238 / 2800 张，保留原图 562 张
- 水下场景覆盖：RAS 原图本身是褐色循环水，退化模拟的是**更浑浊/更深/更弱光的养殖水域**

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
augmentation: ["hsv_h 0.015", "hsv_s 0.7", "hsv_v 0.4", "scale 0.5", "fliplr 0.5"]
pretrained: "yolo26n.pt (COCO)"
```

- 显存峰值约 0.38 GB，`amp=true`、`workers=4`、`device=0`
- 耗时：A0 664 s、A1 607 s（10 epoch，700 iter/epoch，约 11 it/s）
- 权重：各 5,417,349 字节

## 5. 结果

整体指标：

| 组 | 数据 | mAP50 | mAP50-95 | P | R |
|---|---|---|---|---|---|
| A0 官方划分 | val | **0.91974** | **0.64094** | 0.87790 | 0.85186 |
| A1 水下退化 | val | 0.89407 | 0.60888 | 0.84557 | 0.84481 |
| A0 官方划分 | test | **0.91355** | **0.63377** | 0.86552 | 0.85665 |
| A1 水下退化 | test | 0.90910 | 0.62273 | 0.88144 | 0.83581 |

差值（A1 − A0，单位 pp，负号=变差）：

| 数据 | mAP50 | mAP50-95 | P | R |
|---|---|---|---|---|
| val | −2.57 | −3.21 | −3.23 | −0.71 |
| test | −0.45 | −1.10 | **+1.59** | **−2.08** |

类别级 mAP50-95：

| 组 | 数据 | live_fish | dead_fish |
|---|---|---|---|
| A0 | val | 0.63290 | 0.64897 |
| A1 | val | 0.59468 | 0.62308 |
| A0 | test | 0.63877 | 0.62877 |
| A1 | test | 0.63144 | 0.61403 |

死鱼类差值：val **−2.59 pp**、test **−1.47 pp**。

其他：

- 推理速度：A0 test 2.69 ms/图、A1 3.35 ms/图（同一网络结构，差异是测量噪声）
- 权重 SHA256：A0 `c8d521baf952b2662247caf271bddba82dae37fb139c7676eaf71d92032dfb2a`；
  A1 `886dd8cb1ffcba183dc8c1ec8aa546e28315fc00f0a248b57a89950140dbe7b7`
- 曲线与混淆矩阵：`runs/exp-003-a0-official/`、`runs/exp-003-a1-uw-001/`

### 5.1 A0 是否复现了 EXP-001

| 指标 | EXP-001（4090） | 本机 A0（4060 Laptop） | 相对差 |
|---|---|---|---|
| val mAP50 | 0.91881 | 0.91974 | +0.10% |
| val mAP50-95 | 0.63607 | 0.64094 | +0.77% |
| test mAP50 | 0.91926 | 0.91355 | −0.62% |
| test mAP50-95 | 0.63400 | 0.63377 | −0.03% |

四项都在 ±1% 以内，**A0 视为复现成功**，A0/A1 的比较在这一台机器内部成立。

## 6. 结论

- **是否优于基线：否。** 两个划分的 mAP 全部下降，val 掉 3.21 pp（mAP50-95）最明显。
- **证据**：第 5 节两张表；A0 复现了 EXP-001（四项 ±1% 内），说明下降不是环境差异造成的。
- **对「降低死鱼漏报」这个项目目标，方向是反的**：整体 precision 升 1.59 pp、recall 降 2.08 pp，
  说明模型变保守；死鱼类 mAP50-95 同时下降 1.47 pp（test）。
  但**本次没有单独统计死鱼 recall**，「死鱼漏报变多」这句话要按类别重算 conf 曲线后才能确认，
  目前只能说整体方向偏保守。
- **失败原因分析**：
  1. 退化把训练分布整体推向"更脏的水"，而 val/test 是**同一水域的干净图**，
     相当于人为制造了训练-测试分布差，掉点是预期内的代价；
  2. 强度上限偏高（`s→1.0` 时红光几乎消失，见 evidence-01 的最后一列），
     对「鱼体发白」这个死鱼判据本身是干扰——死鱼与活鱼的差异主要靠明度和镜面反射，
     过度浑浊会把这个差异一起抹掉；
  3. 命中率 0.8 让 80% 的训练样本变成退化域，域偏移幅度偏大。
- **这个负结果不等于"水下退化没用"**：本实验的测试集**根本没有水下/浑浊场景**，
  用同域干净集去评判一个针对跨域鲁棒性的手段，本身就偏向于判它失败。
  真正的判断必须等 pond underwater（浑浊/高密度）与自采数据接进来做**跨域**评估。
- **下一步只验证什么**：降强度（`s∈[0.2,0.6]`、`ratio=0.5`）的 A2，看能否把同域损失压到
  1 pp 以内而保留跨域收益；以及接入 pond 数据集做真正的跨域对照。
- **是否允许进入候选模型：否**（同域即掉点，且缺跨域证据）。

## 7. 复现检查

- [x] 新环境可创建（本机 gpu venv，版本已记录）
- [x] 数据集版本可取得（`data-001-ras-mortdb-uw`，manifest 含逐图参数与哈希；
      重新物化后 `outputBytes` 完全一致 = 64,882,922 B，证明可复现）
- [x] 启动命令可执行（第 2 节，直接可用）
- [x] 评估脚本和阈值已记录（`conf=0.001`、`iou=0.6`，`--split val/test` 都跑了）
- [x] 样例视频输出可播放（静态数据集，无视频）
- [x] 没有把数据、权重、凭证提交到仓库（只记路径与 SHA256）
