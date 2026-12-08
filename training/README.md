# training：YOLO26 鱼类检测 / 分割训练工程

**三层结构：模块（`modules/`）→ 控制程序（`control/`）→ 跨模块测试（`tests/`）。**
每个功能模块是一个自包含的主文件夹，只暴露 `api.py` 接口；模块之间不互相 import，
跨模块调度统一由 `control/run.py` 调用接口完成。

## 目录

```text
training/
├─ modules/
│  ├─ classification/            # cls   活鱼死鱼二分类（主责：姜瀚镇）
│  ├─ detection/                 # det   十类鱼种目标检测（主责：刘浩洋）
│  │  ├─ api.py                  #   模块接口
│  │  ├─ fish_train/             #   本模块自带的 YOLO26 训练框架
│  │  ├─ configs/                #   exp-002 基线 + det-NNN
│  │  └─ src/                    #   数据转换、框后处理、误检漏检分析
│  ├─ segmentation/              # seg   十类鱼种实例分割（主责：刘浩洋，协作：潘禹恒）
│  │  ├─ api.py                  #   模块接口
│  │  ├─ fish_train/             #   本模块自带的 YOLO26-seg 框架副本
│  │  ├─ configs/                #   seg-002 主基线 + seg-003/004 对照
│  │  ├─ seg_pan/                #   潘宇恒水下退化增强支线 + 模型权重/模型卡
│  │  └─ src/                    #   Fish1 数据校验/切分
│  └─ underwater/                # underwater 水下数据（主责：潘禹恒）
│     ├─ api.py
│     ├─ configs/                #   data-NNN-*.yaml（数据版本参数）
│     └─ src/                    #   退化算子 / 物化 / 配置校验
├─ control/                      # 控制程序：唯一跨模块调度入口
│  ├─ run.py
│  └─ README.md
├─ tests/                        # 框架回归测试 + 跨模块接口契约自检
├─ requirements.txt
└─ README.md
```

## 隔离与接口化（设计原则）

1. **一个功能模块 = 一个主文件夹**，代码、配置、工具都在自己文件夹里；只通过 `api.py` 对外暴露能力。
2. **模块之间不互相 import**，跨模块动作由 `control/run.py` 调用接口完成；新增模块只改 `MODULES` 注册表。
3. **框架各自独立**：`cls`、`det`、`seg` 各带一份 `fish_train`（结构同源但分别维护），互不 import；修 bug 需要各自评估是否同步。
4. **模块之间只通过数据契约协作**：`underwater` 产出数据集版本 + manifest，`cls`/`det`/`seg` 在配置里引用数据路径。

### 统一接口契约

```python
MODULE / TITLE / OWNER / TASK
# seg 额外提供 COLLABORATORS
describe()                                     # 元信息 + 默认配置 + 框架路径
load_config(config_path=None, overrides=None)   # 配置解析（key=value 覆盖）
train(config)                                  # 训练
evaluate(config, weights, split=None)          # 评估
export(weights, output=None, **kwargs)         # 导出 ONNX
```

`underwater` 是数据模块：`train/evaluate/export` 声明为不支持并抛 `NotImplementedError`。

```powershell
python training/control/run.py --module seg --action describe
python training/control/run.py --module seg --action dry-run
```

## 怎么用

```powershell
python training/control/run.py --list
python training/control/run.py --module cls --action describe
python training/control/run.py --module det --action dry-run
python training/control/run.py --module seg --action dry-run
python training/control/run.py --module seg --action train --override train.device=0
python training/control/run.py --module seg --action evaluate --weights training/modules/segmentation/weights/seg-002-fish10/best.pt
```

- `seg` 数据准备：先 `make_fish10_source.py` 转十类，再 `prepare_fish12_seg.py` 切分；当前基线配置 `seg-002-fish10-seg.yaml`
- 数据准备工具（**不是**训练入口）：`python training/modules/classification/tools/prepare_ras_mortdb.py --help`
- 测试：`python -m pytest training/tests`（有 pytest 时）或 `python training/tests/test_module_contract.py`（无 pytest 也能跑）

## 类别契约（固定）

- `cls`（活死二分类）：`live_fish`（0）活鱼、`dead_fish`（1）死鱼。
- `det`（鱼种检测）：十类鱼种 `tilapia/crucian_carp/.../european_perch`（0-9），矩形框。
- `seg`（鱼种实例分割）：十类 `heiyu/jiyu/.../ziyu`（0-9），输出框 + 掩码；当前部署 `seg-002-fish10`。

三套类别体系**解耦**，各自维护自己的 `fish_train/labels.py`，互不引用；类别顺序以各自 `labels.py` 为准，`data.yaml` 的 `names` 必须一致，禁止按字母序猜。

**模型资产与选择**：`seg` 的默认 `seg-002-fish10` 有 pt/ONNX/model card；潘禹恒的 `seg_pan/seg_pan/weights/` 另有 E0/E1/L0 三个 pt + model card（E1 是水下退化增强候选，需导出 ONNX）。后端模型选择应扫描 `training/modules/**/weights/*/model.card.json`，展示指标/数据口径/限制；不要拿不同 test 集的数字直接比较。

**任务**：

- `task: detect`：cls / det；
- `task: segment`：seg；
- 分割模块必须使用 `-seg` 权重（如 `yolo26n-seg.pt`），检测模块不要用分割权重。

## 分支与防覆盖规则

1. **分支**：`train/<cls|det|seg|underwater>-<短名>`，直接从最新 `main` 开，PR 直接对 `main`。`model/framework` 已归档只读。
2. **配置**：一实验一文件，放本模块 `configs/<module>-NNN-*.yaml`，禁止追加到别人的配置。
3. **结果**：`runs/<cls|det|seg|underwater>/<exp-id>/`，不要写进别人的 run 目录。
4. **实验记录**：`docs/model/EXP-NNN-<短名>.md`，一实验一文件，写明模块代号。
5. **优化路线**：`docs/model/model-optimization-playbook.md`（控制变量顺序、证据与回退线）。
6. **数据版本**：`docs/datasets/dataset-registry.md` 只追加，不改已有条目。
7. **跨模块改动**：先开 Issue 说明，由对方主责改，不直接 edit 对方的文件夹。
8. **数据/权重不进 Git**：原始数据集、权重、run 产物和用户视频不提交；只提交代码、配置、文档和登记表。例外：用户明确要求入库的 `seg_pan` 权重/模型卡按模型卡规范登记，仍需写明来源、指标和限制。

模块详细设计（`docs/design/modules/`）：

- `model-image-understanding.md`（总模块与接口化架构）
- `live-dead-classification.md`（`cls`）
- `fish-species-detection.md`（`det`）
- `fish-species-segmentation.md`（`seg`）
- `underwater-data-processing.md`（`underwater`）
- `model-training-strategy.md`（`fish_train` 框架与调参规范）
- `dead-fish-recognition.md`（历史，已并入 `cls`）
