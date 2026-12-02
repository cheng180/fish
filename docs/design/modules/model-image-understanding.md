# 模型训练/图像识别总模块详细设计

## 1. 模块定位与架构

本模块负责从养殖鱼类图像或视频帧中得到可供后端和视频渲染使用的**检测框**、鱼种、健康状态和尺寸基础结果（不做实例分割，不输出掩码）。训练工程统一位于 `training/`，模型训练和 GPU 推理使用 Python/PyTorch；业务 API 不复制训练代码。

**设计思想：隔离 + 接口化。** 一个功能模块 = 一个主文件夹 = 一套接口；模块之间不互相 import，跨模块调度由独立控制程序完成。

```text
training/
├─ modules/                   # 功能模块：一个模块一个主文件夹
│  ├─ classification/         # cls 活死二分类（主责：姜瀚镇）
│  │  ├─ api.py               #   模块接口
│  │  ├─ fish_train/          #   YOLO26 框架：config / labels / engine / datasets / seed / envinfo
│  │  ├─ configs/             #   exp-001 基线 + cls-NNN
│  │  └─ tools/               #   数据准备（RAS-MortDB 转换、smoke、下载）
│  ├─ detection/              # det 十类鱼种目标检测（主责：刘浩洋），自带 fish_train 框架
│  │  ├─ api.py
│  │  ├─ fish_train/          #   本模块自带框架（labels.py 是十类鱼种）
│  │  ├─ configs/             #   exp-002 基线 + det-NNN
│  │  └─ src/                 #   数据转换、框后处理、误检漏检分析
│  └─ underwater/             # underwater 水下数据（主责：潘宇恒，只有接口声明）
│     ├─ api.py
│     ├─ configs/
│     └─ src/
├─ control/run.py             # 控制程序：唯一跨模块调度入口
└─ tests/                     # 框架回归测试 + 跨模块接口契约自检
```

## 2. 三个功能模块

| 代号 | 模块 | 主文件夹 | 主责 | 负责内容 | 详细设计 |
|---|---|---|---|---|---|
| `cls` | 活鱼死鱼二分类 | `modules/classification/` | 姜瀚镇 | `live_fish`/`dead_fish` 两类检测、类别级指标、死鱼误报漏报、场景分层 | [live-dead-classification.md](./live-dead-classification.md) |
| `det` | 十类鱼种目标检测 | `modules/detection/` | 刘浩洋 | 十类淡水鱼种矩形框检测、类别级 mAP、易混品种与误检漏检 | [fish-species-detection.md](./fish-species-detection.md) |
| `underwater` | 水下数据 | `modules/underwater/` | 潘宇恒 | 清洗、增强算法、数据集版本与 manifest（当前只有声明） | [underwater-data-processing.md](./underwater-data-processing.md) |

**类别体系解耦**：`cls` 只有 `live_fish`/`dead_fish`（活死判断），`det` 是十类淡水鱼种（青鱼…黑鱼）。两套 `labels.py` 各自维护、互不引用、不要求一致；业务侧需要同时用时由推理服务组合，不在训练层耦合。

## 3. 接口契约（模块唯一对外入口）

每个模块的 `api.py` 必须提供：

```python
MODULE          # 模块代号，必须与控制程序注册表一致
TITLE           # 中文标题
OWNER           # 当前主责
TASK            # detect（cls/det）/ data（underwater）
describe()                                   # -> dict 元信息
load_config(config_path=None, overrides=None)  # -> Config
train(config)                                # -> dict
evaluate(config, weights, split=None)        # -> dict
export(weights, output=None, **kwargs)       # -> dict
```

- `cls`/`det` 全部实现；`underwater` 是数据模块，`train/evaluate/export` 声明为不支持并抛 `NotImplementedError`，`describe()` 返回 `status: not_implemented`。
- 控制程序会校验接口完整性：缺符号或 `MODULE` 与注册代号不一致会直接报错。

## 4. 控制程序（跨模块唯一调度入口）

```powershell
python training/control/run.py --list
python training/control/run.py --module cls --action describe
python training/control/run.py --module cls --action dry-run
python training/control/run.py --module det --action train --config training/modules/detection/configs/exp-002-fish-species-detect.yaml
python training/control/run.py --module cls --action train --override train.epochs=20
python training/control/run.py --module cls --action evaluate --weights runs/cls/exp-001/weights/best.pt
```

注册表在 `control/run.py` 的 `MODULES`；新增模块只改这张表，不动调度逻辑。

## 5. 框架包（每个模块自带一份，互不引用）

每个训练模块自带一份 YOLO26 框架副本，当前内容相同，但**分别维护**：

- `cls`：`modules/classification/fish_train/`（框架与基线由刘浩洋提交，现由本模块维护）。
- `det`：`modules/detection/fish_train/`（本模块自己的副本，独立演进，不 import 其它模块）。
- `underwater`：只有接口声明，不涉及框架。

框架内容：`config.py`（配置结构与校验）、`labels.py`（类别契约）、`seed.py`、`envinfo.py`、`engine/`（train/evaluate/export/run 循环）、`datasets/`（格式转换）。

两份副本目前结构一致，但**类别契约不同**：`cls` 是 `live_fish`/`dead_fish`（活死判断），`det` 是十类淡水鱼种。改一份不影响另一份；一个修复两边都需要时在 Issue 里说明，由两边各自提交。类别体系**解耦**，不要求一致。

## 6. 模块之间怎么协作（数据契约）

- `underwater` 产出数据集版本（目录 + `data.yaml` + manifest），登记到 `docs/datasets/dataset-registry.md`。
- `cls`/`det` 在自己配置里引用该路径（`--override data.root=...`），**不复制增强代码、不 import 对方模块**。
- 指标影响由 `cls`/`det` 各自评估后反馈，`underwater` 只记录对照结果。

## 7. 统一输入和输出边界

输入记录：帧路径/宽高/媒体时间戳；数据集名称、版本、许可证、划分、来源；`cls` 的 `live_fish`/`dead_fish`/`UNCERTAIN` 标签或 `det` 的十类鱼种标签；水下场景属性（浑浊、反光、低照度、遮挡、密集鱼群）。

输出遵循推理契约：`schemaVersion`、`jobId`、`attemptId`、`timestampMs`、类别、置信度、坐标、可选 `trackId`、健康状态、大小单位。没有标定时只输出像素或相对大小。

## 8. 共同训练流程

1. 固定数据集版本、本模块的类别字典（`cls`：`live_fish`=0/`dead_fish`=1；`det`：十类鱼种 0-9，各自 `labels.py`）、切分方式、随机种子和固定样例。
2. 先用框架跑通 smoke 与真实数据前置检查。
3. 每次只改变一个主要变量；配置放本模块 `configs/`，命令和结果写入实验记录。
4. 顺序：各自模块基线 → 单变量实验 → 跨模块对照（固定其他变量）。
5. 评估指标、类别级表现（`cls` 看死鱼误报漏报，`det` 看十类与易混品种）、场景分层、速度、显存和结果视频可读性。
6. 导出权重、SHA256、评估 JSON 和固定样例；不把权重、数据集或视频提交到 Git。

## 9. 防覆盖规则

- 分支 `train/<cls|det|underwater>-<短名>` 直接从 `main` 开、PR 直对 `main`；`model/framework` 已归档只读。
- 配置一实验一文件：`modules/<module>/configs/<cls|det>-NNN-*.yaml`；基线在各自 `modules/<module>/configs/`。
- 结果目录 `runs/<cls|det|underwater>/<exp-id>/`；实验记录一实验一文件；数据版本只追加。
- 不跨目录改代码，需要配合就开 Issue 由主责改。

## 10. 主要不包含内容

- 不负责视频解码、跟踪和带框视频渲染（`services/model-service`，见 [模型服务任务协议](../model-service-protocol.md)）。
- 不负责账号、任务、报告页面和对象存储（TypeScript 应用）。

## 11. 关联设计

- [活鱼死鱼二分类（cls）](./live-dead-classification.md)
- [十类鱼种目标检测（det）](./fish-species-detection.md)
- [水下数据（underwater）](./underwater-data-processing.md)
- [框架包与调参规范](./model-training-strategy.md)
- [历史：死鱼识别](./dead-fish-recognition.md)（已并入 `cls`）
- [总体技术设计](../technical-design.md)
