# training：YOLO26 鱼类目标检测训练工程

**三层结构：模块（`modules/`）→ 控制程序（`control/`）→ 跨模块测试（`tests/`）。**
每个功能模块是一个自包含的主文件夹，只暴露 `api.py` 接口；模块之间不互相 import，
跨模块调度统一由 `control/run.py` 调用接口完成。

## 目录

```text
training/
├─ modules/
│  ├─ classification/            # cls   活鱼死鱼二分类（主责：姜瀚镇）
│  │  ├─ api.py                  #   模块接口（唯一对外入口）
│  │  ├─ fish_train/             #   YOLO26 训练框架：config/labels/seed/envinfo/engine/datasets
│  │  ├─ configs/                #   exp-001-ras-mortdb.yaml（基线）、smoke-detect.yaml、cls-NNN-*.yaml
│  │  ├─ tools/                  #   数据准备：prepare_ras_mortdb / make_smoke_dataset / fast_download
│  │  └─ README.md
│  ├─ detection/                 # det   十类鱼种目标检测（主责：刘浩洋）
│  │  ├─ api.py                  #   模块接口
│  │  ├─ fish_train/             #   本模块自带的 YOLO26 训练框架（与 cls 各自独立）
│  │  ├─ configs/                #   exp-002-fish-species-detect.yaml（基线）、det-NNN-*.yaml
│  │  ├─ src/                    #   数据转换、框后处理、误检漏检分析
│  │  └─ README.md
│  └─ underwater/                # underwater 水下数据（主责：潘禹恒）
│     ├─ api.py                  #   模块接口（build_dataset_version 已实现）
│     ├─ configs/                #   data-NNN-*.yaml（数据版本参数）
│     ├─ src/                    #   退化算子 / 物化 / 配置校验
│     └─ README.md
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
3. **框架各自独立**：`cls` 与 `det` 各带一份 `fish_train`（当前内容相同，但分别维护），互不 import；修 bug 需要两边各自评估是否需要同步。
4. **模块之间只通过数据契约协作**：`underwater` 产出数据集版本 + manifest，`cls`/`det` 在配置里引用数据路径。

### 统一接口契约

```python
MODULE / TITLE / OWNER / TASK
describe()                                     # 元信息 + 默认配置 + 框架路径
load_config(config_path=None, overrides=None)   # 配置解析（key=value 覆盖）
train(config)                                  # 训练
evaluate(config, weights, split=None)          # 评估
export(weights, output=None, **kwargs)         # 导出 ONNX
```

`underwater` 是数据模块：`train/evaluate/export` 声明为不支持并抛 `NotImplementedError`，
`describe()` 返回 `status: implemented`（路径 A：只产出数据集版本，不训练）。
它**不自带** `fish_train`，控制程序的 dry-run 会用配置对象自己的 `to_dict()` 打印。

```powershell
python training/control/run.py --module underwater --action describe
python training/control/run.py --module underwater --action dry-run
# cls 引用该模块产出的数据版本，只加一条 override，不改任何人的配置
python training/control/run.py --module cls --action train --override data.root=runs/underwater/data-001-ras-mortdb-uw
```

## 怎么用

```powershell
python training/control/run.py --list
python training/control/run.py --module cls --action describe
python training/control/run.py --module cls --action dry-run
python training/control/run.py --module cls --action train --config training/modules/classification/configs/exp-001-ras-mortdb.yaml
python training/control/run.py --module det --action train --override train.epochs=5
python training/control/run.py --module cls --action evaluate --weights runs/cls/exp-001/weights/best.pt
python training/control/run.py --module cls --action export --weights runs/cls/exp-001/weights/best.pt
```

- 数据准备工具（**不是**训练入口）：`python training/modules/classification/tools/prepare_ras_mortdb.py --help`
- 测试：`python -m pytest training/tests`（有 pytest 时）或 `python training/tests/test_module_contract.py`（无 pytest 也能跑）

## 类别契约（固定）

- `cls`（活死二分类）：`live_fish`（0）活鱼、`dead_fish`（1）死鱼。
- `det`（鱼种检测）：十类淡水鱼种 `black_carp`…`snakehead`（0-9）。

两套类别体系**解耦**，各自维护自己的 `fish_train/labels.py`，互不引用；所有输出都是矩形框，不做掩码。

**任务固定为 `task: detect`**：`fish_train/config.py` 仍保留 `segment` 的校验分支（框架通用能力），但本项目不再使用分割任务。

类别顺序各自由本模块的 `fish_train/labels.py` 提供（`cls` 与 `det` 各一份），`data.yaml` 的 `names` 必须与之一致，禁止按字母序猜。

## 分支与防覆盖规则

1. **分支**：`train/<cls|det|underwater>-<短名>`，直接从最新 `main` 开，PR 直接对 `main`。`model/framework` 已归档只读。
2. **配置**：一实验一文件，放本模块 `configs/<module>-NNN-*.yaml`，禁止追加到别人的配置。
3. **结果**：`runs/<cls|det|underwater>/<exp-id>/`，不要写进别人的 run 目录。
4. **实验记录**：`docs/model/EXP-NNN-<短名>.md`，一实验一文件，写明模块代号。
5. **数据版本**：`docs/datasets/dataset-registry.md` 只追加，不改已有条目。
6. **跨模块改动**：先开 Issue 说明，由对方主责改，不直接 edit 对方的文件夹。

模块详细设计（`docs/design/modules/`）：

- `model-image-understanding.md`（总模块与接口化架构）
- `live-dead-classification.md`（`cls`）
- `fish-species-detection.md`（`det`）
- `underwater-data-processing.md`（`underwater`）
- `model-training-strategy.md`（`fish_train` 框架与调参规范）
- `dead-fish-recognition.md`（历史，已并入 `cls`）
