# EXP-20261130-02 · 防泄漏划分下的 yolo11n 首次基线

> 由 `training/src/report.py` 从 `train_info.json` 与 `metrics-test.json` 自动生成，数字均取自实际运行输出。

> ⚠️ **类别顺序与团队约定相反**：本实验沿用 RAS-MortDB 源数据的原生顺序
> `0 = Dead`、`1 = Live`；团队 `training/src/fish_train/labels.py` 约定是
> `0 = live_fish`、`1 = dead_fish`。所以本文的 "Dead" 对应团队的 `dead_fish`，
> 但**数字不能与 EXP-001 直接相加或对比**，除非先统一映射。
> 另外：本实验用的 `training/src` 脚本是一次独立的探索实现（PR #15 已关闭），
> 团队正式训练工程是刘浩洋搭的 `training/src/fish_train/`。

## 1. 实验身份

- 实验编号：`EXP-20261130-02`
- 负责人：潘禹恒
- 审查人：待定
- 日期：2026-11-30
- Git commit：**无**。本实验脚本是一次独立探索实现，未入库（原 PR #15 已关闭，原因见 §8）
- 机器/GPU：NVIDIA GeForce RTX 4060 Laptop GPU（8.0 GB 显存，本机，**非 AutoDL**）
- Conda 环境：**未使用 conda**，用 Python 虚拟环境（3.14.3）
- Python/CUDA/PyTorch：Python 3.14.3 / CUDA 12.8 / torch 2.11.0+cu128 / ultralytics 8.4.223

## 2. 假设和变量

- 要验证的问题：在防泄漏划分上从 COCO 预训练权重微调 yolo11n，得到的指标会低于论文报告的 94.21/70.93，但那个低值才是「换一天、换一桶」时真正能拿到的水平。
- 基线实验编号：无（本实验就是基线）
- 本次唯一主要变量：无
- 预期影响：建立可复现起点，不追求指标
- 不改变的变量：数据版本、模型族、输入尺寸、随机种子

## 3. 数据集

- 数据集名称和版本：`dataset-v0.1-grouped`
- 原始来源与许可证：RAS-MortDB v1.1.0 (Zenodo 21829219, CC BY 4.0)，本仓库按 tank+date 重划分
- 类别列表：Dead、Live
- 标注格式：YOLO txt（由 `training/src/dataset.py` 从原始格式转换）
- 划分策略：按组划分：group = 桶号_日期，同组只进一个划分，7:1.5:1.5
- 样本数量：train 2286 / val 555 / test 559（共 3400 张，52 组，比例 [0.7, 0.15, 0.15]）
- 框数分布（本划分实测）：
  - train：Dead 3485 / Live 5358，空标注 48
  - val：Dead 743 / Live 1408，空标注 5
  - test：Dead 1045 / Live 696，空标注 19
  - 合计 Dead 5273 / Live 7462（与官方划分的总框数相同，只是归属不同）
- 划分清单 SHA256：`bacaccae69e93ffa970146b53350923169fe7dc8e33cc2041e257650749f6abf`
- 水下场景覆盖：**未做分层统计**（浑浊/反光/低照度/遮挡/密集未单独标注统计）
- 数据增强：ultralytics 默认增强（mosaic/HSV/翻转/缩放/平移），未额外调整

## 4. 训练配置

```yaml
seed: 0
epochs: 30
batch: 16
learning_rate: 0.01
weight_decay: 0.0005
image_size: 640
optimizer: auto
deterministic: True
amp: True
pretrained: yolo11n.pt（MS COCO 预训练，与论文同源）
scheduler: ultralytics 默认线性
ema: true（默认开启）
augmentation: [mosaic, hsv, flip, scale, translate]  # 默认值，未调
```

启动命令（**注意：脚本未入库，见 §8；下列命令在当前 `main` 上不能直接跑**，仅作流程记录）：

```text
python training/src/dataset.py --raw <原始数据目录> --out <YOLO 输出目录> --group-regex "(tl_\d+)_\d+_(\d{8})" --names "Dead,Live"
python training/src/check_split_leakage.py --data <data.yaml> --group-regex "(tl_\d+)_\d+_(\d{8})"
python training/src/train.py --config training/configs/exp-20261130-02-grouped-split.yaml
python training/src/evaluate.py --config training/configs/exp-20261130-02-grouped-split.yaml --split test
python training/src/report.py --config training/configs/exp-20261130-02-grouped-split.yaml
```

## 5. 结果

训练用时 654.8 s（30 轮，16 张图/批，640 输入）。

| 指标 | 训练末轮（val） | 测试集（test） |
|---|---|---|
| mAP50-95 | 0.6628 | 0.6878 |
| mAP50 | 0.9262 | 0.9273 |
| mAP75 | — | 0.7818 |
| Precision | 0.8975 | 0.9033 |
| Recall | 0.8727 | 0.8547 |

类别级 mAP50-95：

| 类别 | mAP50-95 |
|---|---|
| Dead | 0.6945 |
| Live | 0.6810 |

- 推理速度：3.442 ms/张（GPU 上 val 阶段实测）
- 显存占用：**未单独记录**（训练 batch=16、imgsz=640 下 8 GB 未 OOM）
- 死鱼误报与漏报：**未做专项统计**（只有整体 P/R，没有单看 `SUSPECTED_DEAD` 的 FP/FN 拆分）
- 低照度/反光/遮挡场景表现：**未做分层评估**
- 结果视频路径：无（本实验只做检测器，不做视频叠加）。肉眼抽检见下方联系表
  `assets/contact_sheet.jpg`（测试集随机 6 张，conf≥0.25）：

  ![推理抽检](assets/contact_sheet.jpg)

  说明：第 1 张是纯背景帧（0 框，正确行为）；第 2~6 张框住了鱼且类别判对，
  个别框有重叠（同一尾鱼被框两次），这在密集鱼群里属于正常现象，后续靠 NMS 阈值与跟踪去重处理。
- 权重路径：`C:\Users\13396\WorkBuddy\2026-10-23-19-09-44\fish\training\runs\EXP-20261130-02-grouped-split\weights\best.pt`
- 权重 SHA256：`fef23fce645824eb44b5132e6e63edaba5f8d78ecb78cf67f096470c431d219a`

## 6. 结论

### 6.1 同一个测试集上的三方对照

前两行是**同一批 559 张测试图**上的结果，可以直接比：

| 权重 | 训练预算 | mAP50 | mAP50-95 |
|---|---|---|---|
| 数据集发布的 `yolo11n_best.pt` | 100 轮 / 2800 图 / batch 32 / A100 | **97.69** | **81.38** |
| 本次自训（`EXP-20261130-02`） | 30 轮 / 2286 图 / batch 16 / 4060 | 92.73 | 68.78 |
| 论文在**官方 test**（200 张）上的报告 | 100 轮 / 2800 图 | 94.21 | 70.93 |

- 我们的基线在 mAP50 上落后作者权重约 5 个百分点，mAP50-95 落后约 12.5 个百分点。
  **差距主要来自训练预算**（30 轮 vs 100 轮、2286 图 vs 2800 图、batch 16 vs 32），
  不是划分方式——因为两者跑的是同一批测试图。
- 第三行不能和前两行直接比：那是另外 200 张图（官方随机划分），只作参考。

### 6.2 假设验证

- 原假设「防泄漏划分会让指标明显下降」**没有得到明确支持**：
  自训模型的 92.73 / 68.78 已经接近论文的 94.21 / 70.93，差距可以用训练预算解释；
  而作者权重在防泄漏测试集上反而更高（97.69 / 81.38），说明这套数据里
  「同桶同日」的帧间差异不是主要误差来源。
- 但**泄漏依然是要避免的**：官方划分中 99.5% 的测试图与训练图同组（见 `EXP-20261130-01`），
  这使任何在该划分上报出的数字都无法回答「换一天、换一桶还能不能用」。
  我们坚持用防泄漏划分出结论，即使数字看起来差不多。

### 6.3 其他

- 是否优于基线：**不适用**，本实验即基线
- 证据：上表测试集指标 + 权重 SHA256 `fef23fce6458…c431d219a` + 划分清单 SHA256
  `bacaccae69e9…50749f6abf` + 逐轮曲线 `results.csv`
- 失败原因或限制：训练预算只有论文的 30%（轮数）与 50%（batch）；未调参；
  死鱼专类未拆分 FP/FN；未做场景分层
- 下一步只验证什么：**固定本实验的划分与超参，只把轮数从 30 提到 60**，
  看 mAP50-95 是否继续上升——若上升明显，说明当前瓶颈是训练预算而不是数据
- 是否允许进入候选模型：**否**（基线只用于对比，不作为交付模型）

## 7. 复现检查

- [ ] 新环境可创建 —— **未完成**：用的是临时 venv（Python 3.14.3 + torch 2.11.0+cu128 +
  ultralytics 8.4.223），未锁进 `training/requirements.txt`；团队正式环境以刘浩洋的为准
- [x] 数据集版本可取得（Zenodo 21829219，CC BY 4.0，SHA256 见数据清单）
- [~] 启动命令可执行（上文五条命令按序跑通过，但依赖脚本未入库，见 §8）
- [x] 评估脚本和阈值已记录（conf=0.001 / iou=0.7）
- [ ] 样例视频输出可播放（本实验不含视频叠加）
- [x] 没有把数据、权重、凭证提交到仓库

## 8. 脚本去向（必读）

本实验用到的 `dataset.py` / `train.py` / `evaluate.py` / `report.py` / `predict_demo.py`
是一次**为了跑出这些数字而写的探索实现**，原先随 PR #15 提交到 `training/src/`，
与团队已有的 `training/src/fish_train/`（刘浩洋）路径冲突且会覆盖其 `README`，
因此 **PR #15 已关闭，脚本未入库**。

所以：

- 本文的**数字、权重 SHA256、划分清单 SHA256 都可复核**；
- 但 `python training/src/train.py ...` 在当前 `main` 上**跑不了**，那个文件不存在；
- 若要把这套流程变成可复跑的工具，应当**移植成 `fish_train` 的子命令**
  （`fish_train.engine.train` / `evaluate` 已有骨架，`fish_train.datasets.ras_mortdb`
  已能读原格式），而不是另起一套 `training/src/*.py`。此事需与模型组负责人确认后另开 Issue。
