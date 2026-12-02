# 水下数据模块（`underwater`）

水下数据清洗、增强算法、数据集版本与 manifest 的**接口声明**。本模块是一个独立文件夹，
只暴露 `api.py` 里的接口；其它模块不 import 这里，跨模块动作由 `training/control/run.py` 调度。

**主责（初始建议）：潘宇恒。**

> **当前状态**：只有接口声明，**尚无实现**（按维护者要求先建文件夹、不写框架）。
> 调用 `build_dataset_version` / `load_config` / `train` / `evaluate` / `export` 都会抛
> `NotImplementedError`，这是预期行为。

## 接口（`api.py`）

| 符号 | 作用 |
|---|---|
| `MODULE` / `TITLE` / `OWNER` / `TASK` | 模块元信息（`task: data`） |
| `describe()` | 返回元信息，`status: not_implemented` |
| `build_dataset_version(source, output, options)` | 产出增强/清洗后的数据集版本 + manifest（未实现） |
| `load_config` / `train` / `evaluate` / `export` | 声明为不支持：本模块只做数据，不做训练与导出 |

```powershell
python training/control/run.py --list
python training/control/run.py --module underwater --action describe
```

## 边界

- **负责**：水下颜色/浑浊/反光/折射/低照度/遮挡增强算法、数据清洗与处理策略、数据集版本与 manifest、对 `cls`/`det` 指标影响的对照实验。
- **不负责**：训练与评估（`cls`/`det`）、框架包（`modules/classification/fish_train/`）、推理侧实时增强（`model-service`）。

## 目录约定

```text
modules/underwater/
├─ README.md
├─ api.py                # 唯一对外接口（当前为声明）
├─ configs/              # 后续放 data-NNN-*.yaml（数据版本参数）
└─ src/                  # 后续放增强算子、清洗脚本、manifest 生成
```

- 结果目录：`runs/underwater/<version-id>/`（不入库）
- 数据版本：`docs/datasets/dataset-registry.md` **追加**，不改已有条目
- 分支：`train/underwater-<短名>`，直接从最新 `main` 开，PR 直对 `main`

## 与其他模块的协作方式（隔离）

本模块**不 import** `cls`/`det`，也不被它们 import。协作只通过数据契约：

1. 本模块产出数据集版本（目录 + `data.yaml` + manifest）。
2. `cls`/`det` 在自己的配置里引用该数据路径，用 `--override data.root=...` 即可切换。
3. 指标影响由 `cls`/`det` 各自评估后反馈，本模块只记录对照结果。

## 两条接入路径

**路径 A：离线数据版本（默认，零代码耦合）** —— 用本模块 `src/` 脚本产出新版本 + manifest，`cls`/`det` 引用路径。

**路径 B：在线增强钩子（需协作，尚未实现）** —— 框架需要提供 `build_augmentation(config)` 钩子；这类改动要走跨模块 PR，由框架维护者 review。**未落地前不要假设钩子存在。**

## 处理范围（规划）

- 输入检查：尺寸、损坏图像、空标注、类别顺序、坐标范围
- 颜色：白平衡、HSV/亮度对比度、色偏校正、水体颜色模拟
- 成像扰动：模糊、噪声、反光、浑浊、局部遮挡、折射近似
- 几何：缩放、裁剪、翻转时同步变换框
- 数据策略：按视频/池塘/批次切分；增强只作用于训练集，验证/测试固定

## 详细设计

- [水下数据增强与处理（underwater）](../../../docs/design/modules/underwater-data-processing.md)
