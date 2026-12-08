# 二分类模块（`cls`）

活鱼/死鱼二分类的**接口实现**。本模块是一个独立文件夹，只暴露 `api.py` 里的接口，
其它模块不 import 这里，跨模块动作由 `training/control/run.py` 调度。

**主责（初始建议）：姜瀚镇**。代码基线由刘浩洋提交（YOLO26 框架 + EXP-001）。

## 接口（`api.py`）

| 符号 | 作用 |
|---|---|
| `MODULE` / `TITLE` / `OWNER` / `TASK` | 模块元信息（`task: detect`） |
| `describe()` | 返回元信息与默认配置路径 |
| `load_config(path=None, overrides=None)` | 解析配置，支持 `key=value` 覆盖 |
| `train(config)` | 训练，返回 run 目录、权重哈希和指标摘要 |
| `evaluate(config, weights, split=None)` | 框架汇总指标 + 完整类评估报告（见下方「评估报告」） |
| `export(weights, output=None, **kwargs)` | 导出 ONNX |

调用方式（不直接 import 本模块）：

```powershell
python training/control/run.py --list
python training/control/run.py --module cls --action describe
python training/control/run.py --module cls --action dry-run
python training/control/run.py --module cls --action train --override train.epochs=20
python training/control/run.py --module cls --action evaluate --weights runs/cls/exp-004/weights/best.pt --split val
```

## 边界

- **负责**：二分类配置、数据转换与校验（含按组重划分）、类别级指标、死鱼误报漏报、
  阈值曲线、场景分层、实验记录。
- **不负责**：十类鱼种目标检测（`modules/detection/`）、水下数据增强与版本（`modules/underwater/`）、
  框架包（`modules/classification/fish_train/`，只读）、推理服务与视频渲染。

## 已有基础

- 框架：`training/modules/classification/fish_train/`（本模块内）（配置校验、训练/评估/导出、数据转换、CPU smoke 测试）——**只读**
- 基线配置：`training/modules/classification/configs/exp-001-ras-mortdb.yaml`（`task: detect`，`live_fish`=0 / `dead_fish`=1）
- 基线实验记录：`docs/model/EXP-001-RAS-MortDB-baseline.md`

## 目录约定

```text
modules/classification/
├─ README.md
├─ api.py                    # 唯一对外接口
├─ configs/                  # 一个实验一个文件：exp-001 基线 + cls-NNN-*.yaml
├─ src/                     # 本模块实现（不进控制程序接口）
│  ├─ metrics.py            # 混淆矩阵 → 类别级 P/R/F1
│  ├─ matching.py           # IoU 贪心匹配 → 混淆矩阵
│  ├─ sweep.py              # 置信度阈值扫描 + 死鱼工作点选择
│  ├─ stratify.py           # 亮度/对比度/清晰度/密度/大小/死亡率分层
│  ├─ dataset.py            # 读 data.yaml、真值、图像质量
│  ├─ split_builder.py      # 「桶号+日期」整组重划分 + 两道泄漏检查
│  ├─ collect.py            # 用 Ultralytics 采集逐图预测
│  ├─ plotting.py           # Pillow 画曲线/柱状图（不依赖 matplotlib）
│  ├─ report.py             # 组装 JSON / Markdown / PNG
│  └─ cli.py                # build-grouped / check-leakage / report
└─ tools/                    # 数据准备工具（下载、RAS-MortDB 转换、smoke 数据）
```

- 结果目录：`runs/cls/<exp-id>/`，评估报告在 `runs/cls/<exp-id>-<split>/cls-eval/`（不入库）
- 部署权重：`weights/<modelId>/`（`best.pt` + `.onnx` + `.card.json` + README；单文件 < 20 MB
  经维护者同意入库，见 `docs/model/model-registry.md`）
  - 现有：`weights/cls-exp006-seed0/`（val mAP50-95 0.7093，阈值 dead 0.40 / live 0.35）
- 实验记录：`docs/model/EXP-NNN-<短名>.md`，写明模块代号 `cls`
- 分支：`train/cls-<短名>`，直接从最新 `main` 开，PR 直对 `main`

## 评估报告

`evaluate()` 分两步：先取 Ultralytics 的 mAP / P / R（与 EXP-001、det 同口径），
再在同一划分上跑一遍 `predict`，逐图匹配真值，产出五份文件到
`<output_dir>/<run.name>-<split>/cls-eval/`（默认 `runs/<name>-<split>/cls-eval/`）：

| 文件 | 内容 |
|---|---|
| `cls-metrics.json` | 完整报告：汇总指标、工作点、混淆矩阵、扫描表、分层表、切点、限制 |
| `cls-report.md` | 人读摘要：数据量、mAP、工作点、类别表、死鱼专项、扫描表、分层表 |
| `cls-curves.png` | 阈值 vs 两类 P/R/F1 曲线（工作点用竖虚线标出） |
| `cls-strata.png` | 死鱼 recall/precision 按死亡率分层柱状图 |
| `cls-records.jsonl` | 逐图真值与预测，可在没有 GPU 的机器上重算报告 |

`evaluate()` 的返回值在框架结果上多一个 `cls` 字段（`operatingPoint`、`deadFish`、
`counts`、`paths`），原有字段不变；其它模块不受影响。

### 报告口径

- **工作点**：在 `dead_fish` recall ≥ 0.90 的阈值里取 F1 最大者；没有可行阈值时
  退回 F1 最大并标 `feasible=false`，让「达不到复核门槛」显式暴露。
- **死鱼专项**：活鱼判死（误报）、死鱼判活、死鱼漏检、死鱼误检/漏报四类计数。
- **分层**：`mortality` 用数据集 README 自带的 Zero / Low(<3) / High(≥3)；
  `density`/`illumination`/`contrast`/`clarity`/`size` 是代理指标，切点由当前划分
  的分位数标定并写进 JSON 的 `cuts`；遮挡、静止、反光需要时序或人工标注，未覆盖。

### 离线重算 / 分组划分

```powershell
# 训练前自检：环境 / 类别顺序 / 划分统计 / 组数 / 泄漏 / 配置一致性（errors 非空则退出码 1）
python -m modules.classification.src.cli preflight `
  --data <grouped>\data.yaml `
  --config modules/classification/configs/cls-004-ras-mortdb-grouped.yaml

# 按「桶号+日期」整组重划分（默认把源 0=Dead/1=Live 重映射为团队 0=live_fish/1=dead_fish；
# 数据也可以取自上游 GitHub 仓库 PA-RRanjan/RAS-MortDB 的 dataset/，与 Zenodo 包同一份导出）
python -m modules.classification.src.cli build-grouped `
  --source D:\fish_data\ras-mortdb\RAS-MortDB-v1.1.0 `
  --out D:\fish_data\ras-mortdb\grouped

# 导出部署产物：ONNX + 模型卡（类别顺序/分类别阈值/哈希），权重本身不进 Git
python -m modules.classification.src.cli export-model `
  --weights runs\exp-006-seed0\weights\best.pt `
  --out tmp\model.onnx --metrics runs\exp-006-seed0-val\cls-eval\cls-metrics.json `
  --model-id cls-exp006-seed0

# 固定样例逐帧预测导出（交接给 model-service，按 cls-metrics.json 的分类别阈值）
python -m modules.classification.src.cli export-predictions `
  --records runs\exp-006-seed0-val\cls-eval\cls-records.jsonl `
  --metrics runs\exp-006-seed0-val\cls-eval\cls-metrics.json `
  --out tmp\cls-frames

# 多种子汇总：读 N 次评估的 cls-metrics.json，输出 mean/std/min/max + Markdown 表
python -m modules.classification.src.cli aggregate `
  --prefix runs\exp-006-seed0 --prefix runs\exp-006-seed1 --prefix runs\exp-006-seed2 `
  --out runs\exp-006-aggregate

# 两道泄漏检查（弱口径：源图键；强口径：桶号_日期 组键）
python -m modules.classification.src.cli check-leakage --data D:\fish_data\ras-mortdb\grouped\data.yaml

# 只用落盘的逐图记录重算报告，不需要 GPU / Ultralytics
python -m modules.classification.src.cli report `
  --records runs\cls\exp-004-val\cls-eval\cls-records.jsonl --out tmp\cls-report
```

## 在 Colab 上跑 EXP-004（防泄漏划分）

逐 Cell 的陪跑手册（含每个 Cell 的预期输出、preflight 自检和失败处理）：
[COLAB-EXP-004.md](./COLAB-EXP-004.md)。下面是最短路径：

```bash
# 1. 数据（Zenodo 21829219，md5 69c5da1caf67bcdf56b468a2bdadbdc1）
curl -L -o RAS-MortDB-v1.1.0.zip \
  "https://zenodo.org/api/records/21829219/files/PA-RRanjan/RAS-MortDB-v1.1.0.zip/content"
unzip -q RAS-MortDB-v1.1.0.zip -d RAS-MortDB-v1.1.0

# 2. 环境与代码
pip -q install "ultralytics>=8.4.200" pyyaml pillow numpy pytest
git clone https://github.com/cheng180/fish.git && cd fish/training

# 3. 防泄漏划分（必须 leakage.clean=true 才能继续）
python -m modules.classification.src.cli build-grouped \
  --source /content/RAS-MortDB-v1.1.0 --out /content/fish/data/ras-mortdb-grouped

# 4. 训练 + 评估（配置里的 data.root 已指向 /content/fish/data/ras-mortdb-grouped）
python control/run.py --module cls --action train --config modules/classification/configs/cls-004-ras-mortdb-grouped.yaml
python control/run.py --module cls --action evaluate \
  --config modules/classification/configs/cls-004-ras-mortdb-grouped.yaml \
  --weights runs/exp-004-ras-mortdb-grouped/weights/best.pt --split val
```

训练完成后把 `runs/cls/exp-004-ras-mortdb-grouped-val/cls-eval/` 下的
`cls-metrics.json`、`cls-report.md`、两张 PNG 和权重 SHA256 写进 EXP-004 记录。

## 测试

```powershell
python -m pytest training/tests -q
```

`cls` 相关：`test_cls_metrics.py`（混淆矩阵）、`test_cls_matching.py`（IoU 匹配）、
`test_cls_sweep.py`（阈值扫描）、`test_cls_stratify.py`（分层）、
`test_cls_dataset.py`（数据读取 / 分组划分）、`test_cls_report.py`（报告与 PNG）、`test_cls_collect.py`（预测采集，用假 ultralytics）、
`test_cls_preflight.py`（训练前自检）、
`test_cls_api.py`（`evaluate` 接线）。

## 详细设计

- [活鱼死鱼二分类（cls）](../../../docs/design/modules/live-dead-classification.md)
- [历史：死鱼识别](../../../docs/design/modules/dead-fish-recognition.md)
