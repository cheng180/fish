---
name: fish-deep-learning
description: Use for fish dataset preparation, live/dead classification, ten-species object detection, twelve-class fish instance segmentation (seg), underwater data augmentation, YOLO26 training kernel, evaluation, and inference contracts.
---

# Fish 深度学习模块（模型成员加载）

模型成员只需要在必加载的团队规范和文档规范之外加载本 skill，不需要加载前端、后端、测试或部署 skill。

## 分支怎么开（直连 main）

模型组成员的改动**直接从最新 `main` 开分支，PR 直接对 `main`**，不经过任何中转分支。

- 分支名带模块代号：`train/cls-<短名>`（二分类）、`train/det-<短名>`（十类鱼种目标检测）、`train/seg-<短名>`（十类鱼种实例分割）、`train/underwater-<短名>`（水下数据）；纯文档用 `docs/<短名>`。
- `model/framework` 已**归档只读**，不再从它开分支，也不要往它推送。
- 禁 force push；确需重写自己的实验分支，在 PR 里说明原因。

完整规则见 `required/fish-project-governance`。

## 模块化与接口化（本 skill 的核心）

**一个功能模块 = 一个主文件夹 = 一套接口**，模块之间通过接口调用，不互相 import：

```text
training/

├─ modules/
│  ├─ classification/         # cls   二分类接口实现
│  ├─ detection/              # det   十类鱼种目标检测接口实现
│  ├─ segmentation/           # seg   十类鱼种实例分割接口实现
│  └─ underwater/             # underwater 水下数据（离线数据版本已实现）
└─ control/run.py             # 控制程序：唯一跨模块调度入口
```

四条硬性规则：

1. **模块只暴露 `api.py`**：`MODULE`/`TITLE`/`OWNER`/`TASK` + `describe()`/`load_config()`/`train()`/`evaluate()`/`export()`。模块内部怎么实现、放哪些文件，自己决定。
2. **模块之间不互相 import**：需要跨模块的动作一律由 `training/control/run.py` 调用接口完成；新增模块只在 `MODULES` 注册表加一行。
3. **每个训练模块自带框架副本**：`modules/classification/fish_train/`、`modules/detection/fish_train/`、`modules/segmentation/fish_train/`（`config.py`、`labels.py`、`engine/`、`datasets/`、`seed.py`、`envinfo.py`），结构同源但**分别维护、互不引用**。只改自己模块那份；需要同步时在 Issue 里说明。
4. **模块之间只通过数据契约协作**：`underwater` 产出数据集版本 + manifest，`cls`/`det` 在自己配置里引用数据路径（`--override data.root=...`），不复制对方的代码。

## 四个模块与主责

| 代号 | 模块 | 主文件夹 | 主责 | 接口要点 |
|---|---|---|---|---|
| `cls` | 活鱼死鱼二分类 | `training/modules/classification/` | 姜瀚镇 | `task: detect`，基线 `modules/classification/configs/exp-001-ras-mortdb.yaml`；类别级指标、死鱼误报漏报 |
| `det` | 十类淡水鱼种目标检测 | `training/modules/detection/` | 刘浩洋 | `task: detect`（矩形框，不做掩码），基线 `modules/detection/configs/exp-002-fish-species-detect.yaml`；类别级 mAP、易混品种与误检漏检 |
| `seg` | 十类鱼种实例分割 | `training/modules/segmentation/` | 刘浩洋（协作：潘禹恒） | `task: segment`，YOLO26-seg；Fish1 v1 源 12 类收敛为 10 类；box+mask 指标、mask 输出 |
| `underwater` | 水下数据 | `training/modules/underwater/` | 潘禹恒 | `task: data`；离线数据版本已实现（`status: implemented`），只做清洗/增强/版本，不做训练 |

**本项目同时使用 `task: detect`（cls/det）和 `task: segment`（seg）**。分割模块必须使用 `-seg` 权重；检测模块不要配分割权重。`underwater` 走数据接口，不做模型训练。三套类别体系（cls 活死、det 十类、seg 十类）各自维护 `labels.py`，互不引用。

主责可变（以 Issue/PR 为准）。二分类基线代码和框架内核由刘浩洋提交，历史事实保留；主责变更只影响认领，不改写历史。

## 怎么避免互相覆盖

1. **配置一实验一文件**：`modules/<module>/configs/<cls|det>-NNN-<名>.yaml`。禁止往别人的 yaml 追加内容；基线在各自 `modules/<module>/configs/`，改动需单独 PR。
2. **结果目录按模块**：`runs/<cls|det|underwater>/<exp-id>/`，不要写进别人的 run 目录。
3. **实验记录一实验一文件**：`docs/model/EXP-NNN-<短名>.md`，写明模块代号、数据集版本、配置路径、命令和指标。
4. **数据版本只追加**：`docs/datasets/dataset-registry.md` 登记新版本，不改已有条目。
5. **不跨目录改代码**：需要别人配合就在 Issue 里说，由主责改，不要直接 edit 对方文件夹。
6. **框架改动限本模块**：动 `modules/<module>/fish_train/` 或 `modules/<module>/tools/` 时只影响自己模块；`tests/` 是跨模块测试，改动单独 PR。

## 控制程序用法

```powershell
python training/control/run.py --list
python training/control/run.py --module cls --action describe
python training/control/run.py --module cls --action dry-run
python training/control/run.py --module det --action train --config training/modules/detection/configs/exp-002-fish-species-detect.yaml
python training/control/run.py --module cls --action train --override train.epochs=20
python training/control/run.py --module cls --action evaluate --weights runs/cls/exp-001/weights/best.pt
```

控制程序会校验接口完整性：模块缺 `describe`/`train` 等符号、或 `MODULE` 代号与注册表不一致，会直接报错。seg 还提供 `COLLABORATORS`。

## 模块详细设计

- `docs/design/modules/model-image-understanding.md`（总模块与接口化架构）
- `docs/design/modules/live-dead-classification.md`（`cls`）
- `docs/design/modules/fish-species-detection.md`（`det`）
- `docs/design/modules/fish-species-segmentation.md`（`seg`）
- `docs/design/modules/underwater-data-processing.md`（`underwater`）
- `docs/design/modules/model-training-strategy.md`（框架与调参规范）
- `docs/design/modules/dead-fish-recognition.md`（历史，已并入 `cls`）

## 数据集和标签

- 二分类模块（`cls`）优先评估带活鱼/死鱼标签的 RAS-MortDB；UAV 死鱼数据只作补充。
- 检测模块（`det`）的十类鱼种数据来源由该模块负责人确定，登记到 docs/datasets/dataset-registry.md。
- 分割模块（`seg`）使用 Fish1 v1（Roboflow，CC BY 4.0，2857 张、源 12 类收敛为 10 类、YOLO26 多边形）；原始数据只有 train，先跑 `make_fish10_source.py` 转十类，再跑 `prepare_fish12_seg.py` 做可复现切分，并登记数据集版本。
- 团队自采视频是最终验证来源。
- 标签至少区分 `LIVE`、`SUSPECTED_DEAD`、`UNCERTAIN`；静止、遮挡或跟踪丢失不能直接标成死亡。
- 按视频、池塘或拍摄批次切分 train/val/test，防止相邻帧泄漏。
- 数据下载、清洗、标注、增强和升级都要登记版本、许可证、哈希、统计和工作报告。

## AutoDL 实验

1. Conda `fish-py310`、Python 3.10，记录 GPU、CUDA、PyTorch 和依赖版本。
2. 先跑通固定 seed、固定数据集版本和样例视频的基线（`cls` 的 EXP-001 已建立二分类基线）。
3. 超参与策略实验一次只改一个主要变量，配置单独成文件；跨模块对比要固定其他变量。
4. `underwater` 的增强实验必须与无增强基线对照，并同时报告对二分类和十类检测指标的影响。
5. 记录指标、推理速度、显存、权重 SHA256 和固定样例；smoke 只能证明链路通，不能当效果结论。

## 推理交付

- 训练和 GPU 推理保留 Python/PyTorch；业务 API、任务编排和前端用 TypeScript。
- 结果契约包含 `schemaVersion`、`jobId`、`attemptId`、`timestampMs`、类别、置信度、坐标、`trackId`、健康状态和大小单位。
- **类别体系按模块解耦**：`cls` 是 `live_fish`=0 / `dead_fish`=1（活死判断）；`det` 是十类鱼种（id 0-9）；`seg` 是十类鱼种（id 0-9，Fish1 去掉 caoyu/xunyu）。各自维护自己的 `labels.py`，互不引用、不要求一致。
- 输出：`cls`/`det` 是矩形框；`seg` 是框 + mask/多边形。mask 不等于健康状态，活死判断仍由 `cls` 负责。
- 可变帧率视频用媒体真实时间戳；不能只用 `frameIndex / fps`。
- 没有标定时只输出像素或相对大小；不输出厘米或真实体积。
- 疑似死鱼必须独立颜色并带“疑似/待复核”文案。
- 推理产物按任务和 attempt 独立保存，不覆盖历史结果。

详细内容：`docs/datasets/`、`docs/model/`、`docs/design/model-service-protocol.md`、`docs/design/technical-design.md`。
