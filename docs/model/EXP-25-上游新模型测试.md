# EXP-25：上游新模型测试（cls-exp006-seed0 复现 + det-005~009 跨源压力测试 + 分割彩色掩码可视化）

> **状态：已完成（2026-12-15 初版；2026-12-16 补充分割可视化后重写，RTX 4060 Laptop）。**
> 本记录属于**评估实验**（不训练），对上游 `cheng180/fish` main 新入库的 6 个权重做复现与外部压力测试，
> 并补充仓库两个分割权重（`seg-002-fish10`、`seg-jiang-baseline-20261213`）的彩色掩码可视化样例。
> 不产生新权重；对应工作报告：`docs/reports/2026-12-15-潘禹恒-上游新模型测试/`。

## 1. 实验身份

- 实验编号：`EXP-25`（报告口径；未在上游 `docs/model/` 的 EXP-NNN 序列登记）
- 负责人：潘禹恒
- 审查人：刘浩洋、姜瀚镇（待 Review）
- 业务模块：`det` 十类鱼种目标检测 / `cls` 活鱼死鱼二分类 / `seg` 实例分割（交叉评测与可视化）
- 横向能力：评估推理
- 初始主责：刘浩洋（`det`）／姜瀚镇（`cls`）／本次测试为潘禹恒
- 协作人：刘浩洋、姜瀚镇
- 对应详细设计：`docs/design/modules/model-image-understanding.md`
- 日期：2026-12-15
- Git commit：上游 main `3af4c71a`（6 个权重对应上游 12-13 提交；本记录随报告 PR 提交）
- 机器/GPU：本机 Windows + RTX 4060 Laptop 8GB（非 AutoDL）
- Conda 环境：无（GPU venv），Python 3.14.3 / torch 2.11.0+cu128 / ultralytics 8.4.223
- 上游训练环境（权重卡）：Python 3.13.16 / torch 2.14.1+cu130 / ultralytics 8.4.230

## 2. 假设和变量

- 要验证的问题：
  1. 上游新入库的 `cls-exp006-seed0` 自报指标（val 0.7093 / test 0.6525）能否复现？
  2. 十类检测 `det-005~009` 能否用于我们的 RAS-MortDB（live/dead）数据与真实水下视频？
  3. 上游最终选型 `det-008` 在我们自己的素材上是否成立？
- 基线实验编号：`EXP-001` / `EXP-006`（cls）、`det-002`（旧十类基线）
- 本次唯一主要变量：**被测权重**（6 个上游新权重 vs 旧 `det-002`；另加 2 个分割权重做彩色掩码能力演示），评测数据与口径不变
- 预期影响：若上游指标可复现则 cls 可作候选基线；det 十类权重跨任务（live/dead）预计不可用
- 不改变的变量：RAS-MortDB grouped-seed0 划分、imgsz 640（det-006 按训练口径 960）、conf 0.25、画廊 7 段 358 帧

## 3. 数据集

- 数据集名称和版本：RAS-MortDB v1.0.0（Zenodo record 20631781），划分 `ras-mortdb-grouped-seed0`
- 原始来源与许可证：CC BY 4.0，Copyright (c) 2026 Rakesh Ranjan
- 类别列表：0 `live_fish` / 1 `dead_fish`（RAS 源标签 0=Dead,1=Live 经映射）
- 标注格式：YOLO（每行 `class cx cy w h`，归一化）
- train/val/test 划分：分组（桶号+日期）2381 / 511 / 508，52 组，`groupManifestSha256 42ce4c416ee2c2422923a622b6818b780c6543fa8e5f9a978df71d759792fcad`；与上游报告一致
- 训练样本、验证样本、测试样本数量：2381 / 511 / 508（test 1819 框）
- 水下场景覆盖：RAS 半商业环境光+补光（416×416 原生）；视频画廊 7 段覆盖浑浊/暗水/密集/稀疏等
- 数据增强：无（纯评估）

## 4. 训练配置

本次为评估实验，无训练；权重为上游训练产物（`cls-exp006-seed0` 40ep、`det-005~009` 50ep）。

评估命令（GPU venv，工作区 `exp25_upstream/`）：

```bash
python rebuild_split.py          # 复现分组划分，核对 manifest sha256
python eval_cls.py               # cls val/test 复现
python eval_det_ras.py --weights weights/det-008.pt --imgsz 640 --tag det-008_640
python gallery_thresholds.py     # 画廊 conf 扫描
python bench_speed2.py           # 4060 耗时
python seg_run.py                # 分割权重场景叠加版可视化（13 张输入 × 2 个 seg 权重）
python seg_isolate.py            # 分割权重「鱼体分离」白底着色拼图（RAS + 画廊 13 张）
python seg_sylfish.py            # 分割权重在 SylFishBD 9 张样图上的鱼体分离拼图
```

## 5. 结果

- **cls 复现通过**：val mAP50-95 0.7092（上游 0.7093）、test 0.6525（0.6525）；
  test live 0.6404 / dead 0.6647；test mAP50 0.9258；ONNX vs PT 最高类分差 7e-5。
- **det 十类模型 × RAS test（类无关）**：AP50 0.0129~0.0214，召回约 2% —— 看不见鱼，不能替换 live/dead 检测。
- 视频画廊 7 段 358 帧（conf 0.25，框/帧）：det-002 0.65 / **det-005 2.36** / det-006@960 1.48 / det-007 1.32 / det-008 0.73 / det-009 0.72；
  框占画幅：det-005 0.31（合理）、det-008 0.62（偏大）。conf 降到 0.05 det-005 仍为 det-008 的 3.6 倍。
- 4060 端到端（84 帧 1280×720，中位 ms）：det-002 11.8 / det-005 15.2 / det-006 15.8 / det-007 15.3 / det-008 17.4 / det-009 23.8；det-008@1024 23.1。
- 权重路径和 SHA256：见工作报告「输入和来源」表（7 个文件全部与上游 README/card 核对一致）。
- **分割同域对照（SylFishBD，8 张单鱼干净背景图）**：两权重均 1 图 1 实例、轮廓贴合，置信度 0.80~0.97；
  `telapia → luofeiyu 0.93/0.95` 类别正确，其余因 SylFishBD 类别体系与 Fish1 十类不重合被映射到 `ziyu`/`jiyu`。
  说明分错/不贴合来自域差异而非模型失效（`evidence-09-sylfish-seg.jpg`）。
- **分割彩色掩码（补充）**：`seg-002-fish10` 与 `seg-jiang-baseline-20261213`（sha256 与模型卡一致）在 6 张 RAS + 7 帧画廊上均能用 mask 生成鱼体分离彩色掩码（白底 + 类别着色 + 轮廓 + 标签，每实例一格裁剪：15 / 26 格），单张 13~42 ms；但两权重训自 Fish1 v1 照片域（10 类），在 RAS/水下域掩码常过大（整缸/水面当成鱼）、类别错标（锦鲤→heiyu/qingdaofu）、部分只抠到半条鱼，**仅证明能力演示，不能直接用于 RAS/水下场景**。

## 6. 结论

- 是否优于基线：**cls 复现通过**（与上游一致）；det 十类模型**不适用于** RAS/live-dead 任务
- 证据：见工作报告 §验证和证据、`evidence-02~08` 图（含 2 张分割彩色掩码拼图）
- 失败原因或限制：
  - 未复现 det-005~009 的官方跨源指标（缺 fish-ten-class，Roboflow 403），结论均来自外部压力测试；
  - 画廊无真值框，框多≠更准；
  - cls 只测 seed0；
  - 上游 EXP-006 报告正文 seed0 数字（0.7087/0.6518）与 README（0.7093/0.6525）不一致，实测支持 README。
- 下一步只验证什么：视频画廊人工抽检（或标 30~50 帧）后给 det 选型定论；`cls-exp006-seed0` 进 `model-service` 固定样例验收
- 是否允许进入候选模型：cls 是（候选，待固定样例验收）；det-008 暂不因上游选型直接采用

## 7. 复现检查

- [x] 新环境可创建（GPU venv，见工作报告）
- [x] 数据集版本可取得（RAS-MortDB v1.0.0 + 复现划分脚本）
- [x] 启动命令可执行（见 §4）
- [x] 评估脚本和阈值已记录
- [ ] 样例视频输出可播放（本次只有帧级对比图，未导出带框 mp4）
- [x] 没有把数据、权重、凭证提交到仓库（权重仅本地，报告只记哈希）
