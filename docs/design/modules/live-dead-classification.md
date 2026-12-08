# 活鱼死鱼二分类模块详细设计（`cls`）

## 1. 目标和边界

目标是识别视频帧里的活鱼 `live_fish` 与死鱼 `dead_fish`，输出检测框、类别置信度和健康状态，为视频高亮、死鱼计数和报告摘要提供输入。

- **负责**：二分类（`task: detect`）配置、数据转换与校验、类别级与场景分层指标、死鱼误报漏报、二分类实验记录。
- **不负责**：十类鱼种目标检测（`det`）、水下数据与增强（`underwater`）、框架（本模块内 `fish_train/`）、跟踪与带标注视频渲染（`model-service`）。
- **首版不做**：死鱼掩码（没有公开掩码数据，也不要求标注）、鱼类品种细分类、时序死亡判定。

工作空间：`training/modules/classification/`。**主责（初始建议）：姜瀚镇**；二分类基线代码由刘浩洋提交。主责可变，以 Issue 认领为准。

## 2. 接口（模块唯一对外入口）

`api.py` 提供统一契约，由 `training/control/run.py` 调用，其它模块不 import：

| 符号 | 作用 |
|---|---|
| `MODULE="cls"` / `TITLE` / `OWNER` / `TASK="detect"` | 模块元信息 |
| `describe()` | 元信息 + 默认配置路径 |
| `load_config(config_path=None, overrides=None)` | 解析配置，支持 `key=value` 覆盖 |
| `train(config)` | 训练 |
| `evaluate(config, weights, split=None)` | 框架汇总指标 + 本模块完整评估报告（见 §5.1） |
| `export(weights, output=None, **kwargs)` | 导出 ONNX |

```powershell
python training/control/run.py --module cls --action describe
python training/control/run.py --module cls --action dry-run
python training/control/run.py --module cls --action train --override train.epochs=20
```

`evaluate()` 返回原有框架字段（`box`、`weights`、`valOutputDir` 等）不变，额外多一个
`cls` 字段：`operatingPoint`、`deadFish`、`counts`、`paths`。报告产物写在
`<output_dir>/<run.name>-<split>/cls-eval/`，详见 §5.1；不改变 `det` 的调用方式，也不要求它使用这些字段。

## 3. 已有基础

- 框架：`training/modules/classification/fish_train/`（本模块内）（配置校验、训练/评估/导出、数据转换、CPU smoke 测试）——**只读**
- 基线配置：`training/modules/classification/configs/exp-001-ras-mortdb.yaml`（`task: detect`，`live_fish`=0 / `dead_fish`=1，输入 416）
- 基线实验记录：`docs/model/EXP-001-RAS-MortDB-baseline.md`（RAS-MortDB v1.0.0，4090，mAP 与权重哈希见记录）
- 基线是后续所有对照实验的参照，**改动基线要单独 PR 并说明影响**。

## 4. 数据与类别契约

- 类别固定 `live_fish`（0）、`dead_fish`（1），顺序由 `modules/classification/fish_train/labels.py` 提供，`data.yaml` 的 `names` 必须一致。
- RAS-MortDB 原始标注的类别索引映射由 `labels.py` 的 `RAS_MORTDB_SOURCE_TO_TARGET` 提供；**0/1 对应关系必须先抽图核对**，不能按字母序假定。
- RAS-MortDB 等带死鱼/活鱼标签的数据用于识别基线；其他水下数据用于补充活鱼场景和域差异。
- 按视频、池塘或拍摄批次划分数据，保留空标注负样本，并检查源图键泄漏。
- 不设固定人工标注岗位；新增本地数据或复核疑似死鱼时，在 Issue 中记录来源、版本、复核规则和统计。

## 5. 目录与配置

```text
training/modules/classification/
├─ README.md
├─ api.py                    # 唯一对外接口
├─ configs/cls-NNN-*.yaml    # 本模块新实验；一实验一文件（基线沿用 exp-001）
└─ src/                      # 本模块实现，不进控制程序接口
   ├─ metrics.py             # 混淆矩阵 → 类别级 P/R/F1
   ├─ matching.py            # IoU 贪心匹配 → 混淆矩阵（不区分类别，保留跨类错误）
   ├─ sweep.py               # 置信度阈值扫描 + 死鱼工作点选择
   ├─ stratify.py            # 分层代理指标（亮度/对比度/清晰度/密度/大小/死亡率）
   ├─ dataset.py             # 读 data.yaml、真值与图像质量
   ├─ split_builder.py       # 「桶号+日期」整组重划分 + 两道泄漏检查
   ├─ collect.py             # 逐图预测采集与记录落盘
   ├─ plotting.py            # Pillow 出图（不引入 matplotlib）
   ├─ report.py              # 组装 JSON / Markdown / PNG
   └─ cli.py                 # build-grouped / check-leakage / report
```

- 结果目录：`runs/cls/<exp-id>/`（不入库）
- 评估报告：`<output_dir>/<run.name>-<split>/cls-eval/`（不入库，默认 `runs/<name>-<split>/cls-eval/`）
- 实验记录：`docs/model/EXP-NNN-<短名>.md`，写明模块代号 `cls`
- 分支：`train/cls-<短名>`，直接从最新 `main` 开，PR 直对 `main`

### 5.1 评估报告产物（`evaluate` 的落盘结果）

| 文件 | 内容 |
|---|---|
| `cls-metrics.json` | 汇总指标、工作点、两套混淆矩阵、阈值扫描表、分层表、标定切点、限制 |
| `cls-report.md` | 人读摘要（数据量 / mAP / 工作点 / 类别表 / 死鱼专项 / 扫描表 / 分层表） |
| `cls-curves.png` | 阈值 vs 两类 P/R/F1，工作点用竖虚线标出 |
| `cls-strata.png` | 死鱼 recall/precision 按死亡率分层柱状图 |
| `cls-records.jsonl` | 逐图真值与预测，可在无 GPU 机器上重算 |

`cls-metrics.json` 的 schema 版本是 `cls-eval-1.0`；`ultralytics` 子块保留框架原始
mAP 供 EXP-001 / det 同口径对比，`confusion.atOperatingPoint` 是业务口径（工作点），
`confusion.allPredictions` 是不设业务阈值的版本，便于和 Ultralytics 混淆矩阵对照。

## 6. 二分类口径

- 用 `task: detect` 两类检测，输出框 + 类别 + 置信度；死鱼不输出掩码。
- 健康状态至少区分 `LIVE`、`SUSPECTED_DEAD`、`UNCERTAIN`；静止、遮挡、跟踪丢失不能直接判为死亡。
- 低置信度结果进入 `UNCERTAIN`，不直接计入确定死亡数。
- “当前帧死鱼数”和“视频内死鱼数（轨迹去重）”必须分开统计，报告里写口径说明。
- 结果至少包含：类别、置信度、框、`timestampMs`、可选 `trackId`、健康状态、状态置信度和 `needsReview`。

### 6.1 工作点（置信度阈值）的确定方式

本模块把“低置信度进 `UNCERTAIN`”落成一个**可复现的数字**，不再凭感觉：

1. 在 0.05–0.95 的网格上重做匹配，得到每个阈值的两类 P/R/F1 与死鱼误报漏报；
2. 只保留 `dead_fish` recall ≥ 0.90 的阈值（死鱼优先，宁可多看几次疑似）；
3. 在该集合里取 `dead_fish` F1 最大者；F1 相同取更高阈值；
4. 没有阈值满足时退回 F1 最大，并在报告里标 `feasible=false`，不静默降级。

工作点写进 `cls-metrics.json` 的 `operatingPoint`，同时给出**不看 recall 约束的 F1 最大点**
（`sweep.f1Optimal`）。EXP-004 的真实数据显示这条策略有硬伤：val 上只有 `conf=0.05`
能满足 recall ≥ 0.90（dead precision 0.3910、误报 1120），而同一张扫描表里 0.35 的
dead F1 是 0.7910。因此报告必须同时呈现两个点，评审时按「复核成本 vs 漏检代价」取舍；
后续版本应改成按类别分别设阈值（dead / live 分开），不再用单一 recall 约束。

### 6.2 推理侧阈值与健康状态映射（交接给 `model-service`）

**阈值一律从该权重对应的 `cls-metrics.json` 读取，不许写死在推理代码里。**
原因很直接：EXP-006 三个种子的工作点就落在不同位置——`dead_fish` 0.40 / 0.50 / 0.55，
`live_fish` 0.35 / 0.40 / 0.40。模型版本一变，阈值必须跟着重取。

读取位置与推荐参考值（EXP-006 三种子，val）：

| 字段 | 含义 | 实测范围 | 部署取法 |
|---|---|---|---|
| `operatingPoint.perClass.dead_fish.threshold` | dead 的 recall≥0.90 工作点 | 0.40–0.55 | 取该值；无法解析时回退 0.50 |
| `operatingPoint.perClass.live_fish.threshold` | live 的 F1 最大点 | 0.35–0.40 | 取该值；无法解析时回退 0.40 |
| `operatingPoint.threshold` | 两类共用的旧工作点 | 0.40–0.55 | 仅兼容旧版本时使用 |
| 采集下限 `T_low` | 低于此分数的框直接丢弃 | 固定 0.10 | 常量，不进报告 |

健康状态映射（逐框、帧级）：

| 条件 | 输出 `health` | 计数口径 | 备注 |
|---|---|---|---|
| 类别 `dead_fish` 且 score ≥ `T_dead` | `SUSPECTED_DEAD` | 计入“当前帧疑似死鱼数” | 首版一律带“疑似/待复核”文案 |
| 类别 `live_fish` 且 score ≥ `T_live` | `LIVE` | 不计入死亡数 | |
| 任一类 score ∈ [`T_low`, 该类阈值) | `UNCERTAIN` | 不计入确定死亡数 | 置 `needsReview=true` |
| score < `T_low` | 丢弃 | 不计数 | 采集下限 |

契约字段（结果 JSON 必须包含）：

```text
schemaVersion, jobId, attemptId, timestampMs,
detections[]: { class, score, box, trackId?, health, healthConfidence, needsReview }
```

计数口径（报告与前端必须一致，设计 §6 已要求分开统计）：

- **当前帧死鱼数**：该帧 `SUSPECTED_DEAD` 框数；
- **视频内死鱼数（轨迹去重）**：同一 `trackId` 只计一次，取该轨迹内最高 `healthConfidence`；
- `UNCERTAIN` 单独列一个数，不并入上面两者。

阈值升级流程：换权重 → 重跑 `evaluate` → 把新的 `cls-metrics.json` 与阈值写进模型版本记录
→ 在 PR 里说明阈值变化及对误报/漏报的影响。**没有对应报告的权重不允许上线。**

**部署产物**（缺一不可，登记见 `docs/model/model-registry.md`）：

1. `best.pt`（训练权重）与其 sha256；
2. `model.onnx`：`cli export-model` 按 `imgsz=416`、`opset=17` 导出；
3. `model.card.json`：`cli export-model` 生成，含类别顺序、分类别阈值、权重/ONNX 哈希、环境版本；
4. 该权重的 `cls-metrics.json`（阈值来源）。

**权重与 ONNX 默认不进 Git**（`.gitignore` 排除 `*.pt/*.pth/*.onnx`）。单文件 < 20 MB 且
需要长期可下载时，按 `training/modules/detection/weights/det-002-ten-class/` 的先例，
经维护者同意后可放模块内 `weights/<modelId>/`（含 README、哈希与 `git add -f` 说明）；
更大的权重走 Release 附件或外部存储。没有登记行或模型卡的权重，`model-service` 不得加载
——这是 EXP-004/005/006 权重丢失后立下的规则。

## 7. 评估要求

1. 类别级指标：分别给 `live_fish` 和 `dead_fish` 的 precision、recall、F1、`mAP50`、`mAP50-95`
   —— mAP 取 Ultralytics `val()`，P/R/F1 由 `src/matching.py` + `src/metrics.py` 从逐图匹配算出，
   两者都写进报告，口径不同不得混用。
2. 死鱼专项：误报（活鱼判死）、漏报（死鱼判活）、按置信度阈值的权衡曲线
   —— `src/sweep.py` 出扫描表与 `cls-curves.png`，工作点见 §6.1。
3. 场景分层：静止活鱼、遮挡鱼、低照度、反光、浑浊、密集鱼群、空帧
   —— 现有数据只有 `mortality`（Zero/Low/High，数据集自带口径）是硬标签；`illumination`、
   `contrast`（浑浊代理）、`clarity`、`density`、`size` 是**可计算代理**，切点由划分标定；
   遮挡、静止、反光需要时序或人工标注，报告里必须写明未覆盖。
4. 设置人工复核阈值，低置信度进 `UNCERTAIN`，不直接计入确定死亡数 —— 见 §6.1。
5. 固定样例视频验证高亮颜色、时间戳、数量口径与报告汇总一致 —— 属 `model-service` 渲染侧；
   本模块交付「固定样例逐帧预测 JSON/CSV」作为交接证据，由 `cli export-predictions` 产出：

   ```bash
   # 离线（推荐，不需要 GPU）：复用 evaluate 落盘的逐图记录
   python -m modules.classification.src.cli export-predictions \
     --records runs/exp-006-seed0-val/cls-eval/cls-records.jsonl \
     --metrics runs/exp-006-seed0-val/cls-eval/cls-metrics.json \
     --job-id demo --attempt-id a1 --out /tmp/cls-frames

   # 在线：对固定样例图像目录现跑一遍
   python -m modules.classification.src.cli export-predictions \
     --weights runs/exp-006-seed0/weights/best.pt --source /path/to/sample-frames \
     --metrics runs/exp-006-seed0-val/cls-eval/cls-metrics.json \
     --out /tmp/cls-frames
   ```

   输出 `cls-frames.json`（契约字段见 §6.2）与 `cls-frames.csv`（一框一行），
   阈值取自 `cls-metrics.json` 的 `perClassOperatingPoint`，可用
   `--dead-threshold/--live-threshold/--low-threshold` 覆盖并记录在输出里。
   图像样例的 `timestampMs` 为 `null`；视频必须由推理侧填媒体真实时间戳。
6. smoke 只证明链路通，报告里必须与真实数据结果分开。

## 8. 验收口径

可复制的验收命令（在 `training/` 目录下）：

```powershell
python -m pytest tests -q
python control/run.py --module cls --action describe
python control/run.py --module cls --action dry-run --config modules/classification/configs/cls-004-ras-mortdb-grouped.yaml
python -m modules.classification.src.cli check-leakage --data <grouped>/data.yaml
python -m modules.classification.src.cli preflight --data <grouped>/data.yaml --config modules/classification/configs/cls-004-ras-mortdb-grouped.yaml
python control/run.py --module cls --action evaluate --weights <best.pt> --split val
```

验收清单：

- `cls-NNN` 配置能通过 `dry-run`；`describe` 返回 `MODULE=cls`、`TASK=detect`。
- `evaluate` 在干净环境产出 `cls-metrics.json`、`cls-report.md`、`cls-curves.png`、
  `cls-strata.png`、`cls-records.jsonl` 五份文件，JSON 的 `schemaVersion=cls-eval-1.0`。
- 报告同时包含：两类别的 P/R/F1 与 mAP、死鱼误报漏报四项计数、阈值扫描表、
  至少 `mortality` 维度的分层结果；`cuts` 与 `operatingPoint.policy` 在 JSON 里可查。
- `preflight` 在训练前同时校验环境（torch/CUDA/ultralytics）、类别顺序、各划分图像数、
  组数与两道泄漏检查，`errors` 非空时退出码为 1；
- 分层数据来自真实划分的 `cut` 标定；遮挡/静止/反光未覆盖的限制写在报告的
  `limitations` 里，不在正文里含糊带过。
- 结论可追溯到配置、命令、数据集版本（含 manifest 哈希）、权重 SHA256 和分层切点。
- 不改 `fish_train/` 框架即可完成上述工作；需要加指标输出等能力时走跨模块 PR。

## 9. 风险与后续

- 死鱼样本偏少和域差异会让 recall 虚高或虚低，必须报告样本量与来源。
- 静止活鱼与死鱼视觉上接近，稳定判定需要时序信息，属于推理服务侧（`model-service`）的后续工作。
- 类别级指标与分层评估脚本已在 `src/` 落地（`matching/sweep/stratify/report`），
  但**真实数据指标仍待 EXP-004 在 GPU 上跑出**；此前只能引用合成数据验证链路，不能当结论。
- 防泄漏划分由本模块 `src/split_builder.py` 生成，与 `EXP-20261130-02` 的
  `dataset-v0.1-grouped` 是**两套独立实现**：组数与比例一致、组分配可能不同，
  两边的绝对值不可直接对比，只能与本划分内部对照。
- 分层切点（亮度/对比度/清晰度）随数据集变化，换数据必须重新标定；
  JSON 里的 `cuts` 若不来自当前划分，报告不可信。
- 历史遗留不一致：`exp-001-ras-mortdb.yaml` 写 `yolo26n.yaml`（从零训），
  而 `EXP-001` 记录说用 `yolo26n.pt`（COCO 预训练）；本模块新配置按记录的实际做法用 `.pt`，
  建议框架维护者在最终合并时统一这两处，避免后续对照实验初始化不一致。
- 旧文档 [dead-fish-recognition.md](./dead-fish-recognition.md) 已并入本模块，仅作历史参考。
