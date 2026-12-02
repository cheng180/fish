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
| `evaluate(config, weights, split=None)` | 评估 |
| `export(weights, output=None, **kwargs)` | 导出 ONNX |

调用方式（不直接 import 本模块）：

```powershell
python training/control/run.py --list
python training/control/run.py --module cls --action describe
python training/control/run.py --module cls --action dry-run
python training/control/run.py --module cls --action train --override train.epochs=20
```

## 边界

- **负责**：二分类配置、数据转换与校验、类别级指标、死鱼误报漏报、场景分层评估、实验记录。
- **不负责**：十类鱼种目标检测（`modules/detection/`）、水下数据增强与版本（`modules/underwater/`）、框架包（`modules/classification/fish_train/`）、推理服务与视频渲染。

## 已有基础

- 框架：`training/modules/classification/fish_train/`（本模块内）（配置校验、训练/评估/导出、数据转换、CPU smoke 测试）——**只读**
- 基线配置：`training/modules/classification/configs/exp-001-ras-mortdb.yaml`（`task: detect`，`live_fish`=0 / `dead_fish`=1）
- 基线实验记录：`docs/model/EXP-001-RAS-MortDB-baseline.md`

## 目录约定

```text
modules/classification/
├─ README.md
├─ api.py                    # 唯一对外接口
├─ configs/cls-NNN-*.yaml    # 本模块新实验；一实验一文件
└─ src/                     # 可选：类别级指标、分层评估脚本
```

- 结果目录：`runs/cls/<exp-id>/`（不入库）
- 实验记录：`docs/model/EXP-NNN-<短名>.md`，写明模块代号 `cls`
- 分支：`train/cls-<短名>`，直接从最新 `main` 开，PR 直对 `main`

## 评估要求

1. 类别级：`live_fish`、`dead_fish` 各自的 precision / recall / F1 / mAP50 / mAP50-95。
2. 死鱼专项：误报（活鱼判死）、漏报（死鱼判活）、阈值权衡。
3. 场景分层：清晰/浑浊、正常/反光、高/低照度、稀疏/密集。
4. 口径：当前帧死鱼数与视频内死鱼数（轨迹去重）分开统计。
5. smoke 只证明链路通，不能当效果结论。

## 详细设计

- [活鱼死鱼二分类（cls）](../../../docs/design/modules/live-dead-classification.md)
- [历史：死鱼识别](../../../docs/design/modules/dead-fish-recognition.md)


## 评估指标补充

本模块新增 `src/metrics.py`，用于根据检测混淆矩阵计算类别级指标：

- live_fish、dead_fish 的 TP、FP、FN
- Precision、Recall、F1
- 活鱼误判为死鱼的数量
- 死鱼误判为活鱼的数量
- 死鱼漏检数量

混淆矩阵最后一行和最后一列表示 background。
该模块负责指标统计，不负责检测框的 IoU 匹配。

对应测试位于 `training/tests/test_cls_metrics.py`。

注意：当前新增的是基础指标计算能力，尚未接入真实模型评估流程。

