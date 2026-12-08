# 模型训练/图像识别总模块详细设计

## 1. 模块定位与架构

本模块负责从养殖鱼类图像或视频帧中得到可供后端和视频渲染使用的**检测框**、**实例分割掩码**、鱼种、健康状态和尺寸基础结果。训练工程统一位于 `training/`，模型训练和 GPU 推理使用 Python/PyTorch；业务 API 不复制训练代码。

**设计思想：隔离 + 接口化。** 一个功能模块 = 一个主文件夹 = 一套接口；模块之间不互相 import，跨模块调度由独立控制程序完成。

```text
training/
├─ modules/                   # 功能模块：一个模块一个主文件夹
│  ├─ classification/         # cls 活死二分类（主责：姜瀚镇）
│  │  ├─ api.py
│  │  ├─ fish_train/          #   本模块自带框架
│  │  ├─ configs/
│  │  └─ tools/
│  ├─ detection/              # det 十类鱼种目标检测（主责：刘浩洋）
│  │  ├─ api.py
│  │  ├─ fish_train/          #   本模块自带框架（十类）
│  │  ├─ configs/
│  │  └─ src/
│  ├─ segmentation/           # seg 十类鱼种实例分割（主责：刘浩洋，协作：潘禹恒）
│  │  ├─ api.py
│  │  ├─ fish_train/          #   本模块自带框架（十类 + YOLO26-seg）
│  │  ├─ configs/
│  │  ├─ seg_pan/             #   潘禹恒水下退化增强支线（权重/报告）
│  │  └─ src/
│  └─ underwater/             # underwater 水下数据（主责：潘禹恒）
│     ├─ api.py
│     ├─ configs/
│     └─ src/
├─ control/run.py             # 控制程序：唯一跨模块调度入口
└─ tests/                     # 框架回归测试 + 跨模块接口契约自检
```

## 2. 四个功能模块

| 代号 | 模块 | 主文件夹 | 主责/协作 | 负责内容 | 详细设计 |
|---|---|---|---|---|---|
| `cls` | 活鱼死鱼二分类 | `modules/classification/` | 姜瀚镇 | `live_fish`/`dead_fish` 两类检测、类别级指标 | [live-dead-classification.md](./live-dead-classification.md) |
| `det` | 十类鱼种目标检测 | `modules/detection/` | 刘浩洋 | 十类鱼种矩形框检测、类别级 mAP、误检漏检 | [fish-species-detection.md](./fish-species-detection.md) |
| `seg` | 十类鱼种实例分割 | `modules/segmentation/` | 刘浩洋 / 潘禹恒 | Fish1 v1 十类分割（源 12 类收敛）、box+mask 指标、mask 输出约定 | [fish-species-segmentation.md](./fish-species-segmentation.md) |
| `underwater` | 水下数据 | `modules/underwater/` | 潘禹恒 | 清洗、增强算法、数据集版本与 manifest | [underwater-data-processing.md](./underwater-data-processing.md) |

**类别体系解耦**：

- `cls`：`live_fish` / `dead_fish`；
- `det`：十类鱼种（0-9，见 det `labels.py`）；
- `seg`：十类鱼种（0-9，见 seg `labels.py`；Fish1 v1 去掉 caoyu/xunyu）。

三套 `labels.py` 各自维护、互不引用、不要求一致；需要组合使用时由推理服务在结果层组合，不在训练层耦合。

## 3. 接口契约（模块唯一对外入口）

每个模块的 `api.py` 必须提供：

```python
MODULE          # 模块代号，必须与控制程序注册表一致
TITLE           # 中文标题
OWNER           # 当前主责
TASK            # detect（cls/det）/ segment（seg）/ data（underwater）
describe()                                   # -> dict 元信息
load_config(config_path=None, overrides=None)  # -> Config
train(config)                                # -> dict
evaluate(config, weights, split=None)        # -> dict
export(weights, output=None, **kwargs)       # -> dict
```

- `cls`/`det`/`seg` 全部实现；`seg` 额外提供 `COLLABORATORS`。
- `underwater` 是数据模块，`train/evaluate/export` 声明为不支持并抛 `NotImplementedError`，`describe()` 返回 `status: implemented`（离线数据版本）。
- 控制程序校验接口完整性：缺符号或 `MODULE` 与注册代号不一致会直接报错。

## 4. 控制程序（跨模块唯一调度入口）

```powershell
python training/control/run.py --list
python training/control/run.py --module det --action describe
python training/control/run.py --module seg --action describe
python training/control/run.py --module seg --action dry-run
python training/control/run.py --module det --action train --config training/modules/detection/configs/exp-002-fish-species-detect.yaml
python training/control/run.py --module seg --action train --override train.device=0
python training/control/run.py --module seg --action evaluate --weights training/modules/segmentation/weights/seg-002-fish10/best.pt
```

注册表在 `control/run.py` 的 `MODULES`；新增模块只改这张表，不动调度逻辑。

## 5. 框架包（每个训练模块自带一份，互不引用）

每个训练模块自带一份 YOLO26 框架副本，当前结构同源，但**分别维护**：

- `cls`：`modules/classification/fish_train/`；
- `det`：`modules/detection/fish_train/`；
- `seg`：`modules/segmentation/fish_train/`；
- `underwater`：只有接口声明，不涉及框架。

框架内容：`config.py`、`labels.py`、`seed.py`、`envinfo.py`、`engine/`、`datasets/`。

框架的 `config.py` 同时支持 `task: detect` 和 `task: segment`；`segment` 必须配 `-seg` 权重。类别契约则由各模块自己的 `labels.py` 决定；改一份不影响其它模块，跨模块同步必须在 Issue 中说明。

## 6. 模块之间怎么协作（数据契约）

- `underwater` 产出数据集版本（目录 + `data.yaml` + manifest），登记到 `docs/datasets/dataset-registry.md`；
- `cls`/`det`/`seg` 在自己配置里引用路径（`--override data.root=...`），不复制增强代码、不 import 对方模块；
- 指标影响由各训练模块分别评估后反馈，`underwater` 只记录对照结果；
- 同一份原始数据可以被不同模块按各自类别体系使用，但类别映射脚本放各自模块 `src/`，不能共享类别字典。

## 7. 统一输入和输出边界

输入记录：帧路径/宽高/媒体时间戳；数据集名称、版本、许可证、划分、来源；类别标签；水下场景属性。

输出遵循推理契约：

- 检测（`cls`/`det`）：`schemaVersion`、`jobId`、`attemptId`、`timestampMs`、类别、置信度、框坐标、可选 `trackId`、健康状态、大小单位；
- 分割（`seg`）：在检测结果基础上增加 `mask`/`polygon`（原图像素坐标），见 [fish-species-segmentation.md](./fish-species-segmentation.md) §7；
- 尺寸：报告 `size` 同时在检测框口径下提供像素宽/高/面积、相对画面长边/面积和按类别明细；无标定不输出厘米/体重。分割推理接入后 `size.method=mask` 使用 mask 面积，仍不改变“无标定不出物理单位”。
- 没有标定时只输出像素或相对大小；不输出厘米或真实体积；
- 健康状态由 `cls` 独立判断，不把 mask 当成健康结论。

## 8. 共同训练流程

1. 固定数据集版本、本模块的类别字典、切分方式、随机种子和固定样例；
2. 先用框架跑通 smoke 与真实数据前置检查；
3. 每次只改变一个主要变量；配置放本模块 `configs/`，命令和结果写入实验记录；
4. 顺序：各自模块基线 → 单变量实验 → 跨模块对照（固定其他变量）；
5. 评估指标、类别级表现、场景分层、速度、显存和固定样例；
6. 导出权重、SHA256、评估 JSON 和固定样例；不把权重、数据集或视频提交到 Git。

## 9. 防覆盖规则

- 分支 `train/<cls|det|seg|underwater>-<短名>` 直接从 `main` 开、PR 直对 `main`；`model/framework` 已归档只读。
- 配置一实验一文件：`modules/<module>/configs/<cls|det|seg|underwater>-NNN-*.yaml`。
- 结果目录 `runs/<cls|det|seg|underwater>/<exp-id>/`；实验记录一实验一文件；数据版本只追加。
- 不跨目录改代码；需要配合就开 Issue 由主责改。

## 10. 主要不包含内容

- 不负责视频解码、跟踪和带框/带掩码视频渲染（`services/model-service`）。
- 不负责账号、任务、报告页面和对象存储（TypeScript 应用）。

## 11. 关联设计

- [活鱼死鱼二分类（cls）](./live-dead-classification.md)
- [十类鱼种目标检测（det）](./fish-species-detection.md)
- [十类鱼种实例分割（seg）](./fish-species-segmentation.md)
- [水下数据（underwater）](./underwater-data-processing.md)
- [模型训练策略](./model-training-strategy.md)
