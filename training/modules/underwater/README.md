# 水下数据模块（`underwater`）

水下数据清洗、退化/增强算子、数据集版本与 manifest。本模块是一个独立文件夹，
只暴露 `api.py` 里的接口；其它模块不 import 这里，跨模块动作由 `training/control/run.py` 调度。

**主责：潘禹恒。**

> **当前状态**：**已实现路径 A（离线数据版本）**。`build_dataset_version` / `load_config`
> 可用；`train` / `evaluate` / `export` 按契约声明为不支持。路径 B（在线增强钩子，需改 cls/seg 自己的 fish_train）
> 尚未落地，需要跨模块 PR 由内核维护者 review。

## 接口（`api.py`）

| 符号 | 作用 |
|---|---|
| `MODULE` / `TITLE` / `OWNER` / `TASK` | 模块元信息（`task: data`） |
| `describe()` | 返回元信息，`status: implemented`，`delivery: path-a-offline-dataset-version` |
| `load_config(config_path, overrides)` | 读 `configs/data-NNN-*.yaml`（数据版本参数），返回带 `to_dict()` 的对象 |
| `build_dataset_version(source, output, options)` | 产出退化后的数据集版本：目录 + `data.yaml` + `manifest.json` + `MANIFEST.md` |
| `train` / `evaluate` / `export` | 声明为不支持：本模块只做数据，训练与评估在 `cls`/`seg` |

```powershell
python training/control/run.py --module underwater --action describe
python training/control/run.py --module underwater --action dry-run     # 打印 data-001 参数
python training/control/run.py --module underwater --action dry-run --override degrade.strength=0.5,0.9
```

## 用法（路径 A）

```python
from modules.underwater import api

config = api.load_config("training/modules/underwater/configs/data-001-ras-mortdb-uw.yaml")
options = config.to_dict()
options["source"]["root"] = "D:/fish_data/ras-mortdb/yolo-team-fast"   # 团队路径换成本机
options["output"]["root"] = "D:/fish_data/ras-mortdb/yolo-team-uw-001"
summary = api.build_dataset_version(options["source"]["root"], options["output"]["root"], options)
print(summary["dataYaml"], summary["manifestPath"])
```

物化完成后，`cls`/`seg` 用一条 override 切过去，**不需要改任何人的配置**：

```powershell
python training/control/run.py --module cls --action train `
  --config training/modules/classification/configs/exp-001-ras-mortdb.yaml `
  --override data.root=D:/fish_data/ras-mortdb/yolo-team-uw-001 `
  --override run.name=exp-003-a1-uw-001
```

## 物化规则

1. **只退化 `splits.degrade` 里的划分**（默认只有 `train`）；`splits.frozen` 里的划分
   原样硬链接，manifest 里逐文件比对 sha256，证明**一个字节都没动**。
2. **标注文件硬链接、不重写**：物理退化只改光度不改几何，框不该变。
3. **逐图种子由 `(seed, split, 文件名)` 派生**，同一个版本重跑结果完全一致，
   且每张图实际用到的参数都写进 manifest，可单张复查。
4. **输出目录非空即拒绝写入**：数据版本只追加，不原地覆盖（`options={"overwrite": True}` 可强制）。
5. 质检项：图片与标签一一对应、类别 id 非负、坐标落在 `[0,1]`；问题记进 `issues` 不静默跳过。

## 退化族：`underwater-physical`

Jaffe–McGlamey 简化模型：`I = J·t + B·(1−t)`，`t = exp(−β·d)`。
通道衰减 → 后向散射（带低频空间起伏）→ 浑浊高斯混合 → 暗角 + 定向补光 → 运动模糊 →
传感器噪声（亮处更大）→ JPEG 重压缩。**强度 `s ∈ [0,1]` 只缩放水体效应，`s = 0` 逐像素返回原图。**

不用 HSV 色相抖动替代水色：死鱼的判据是「鱼体发白、失去镜面反光」，大幅改色相会把发白的
死鱼染成青绿，直接破坏类别判据。颜色变化在这里是**按通道衰减的物理结果**，不是随机涂抹。

参数表与依据见 [水下数据增强与处理（underwater）](../../../docs/design/modules/underwater-data-processing.md)。

## 边界

- **负责**：水下颜色/浑浊/反光/折射/低照度/遮挡的退化算子、数据清洗与处理策略、
  数据集版本与 manifest、对 `cls`/`seg` 指标影响的对照实验。
- **不负责**：训练与评估（`cls`/`seg` 及其自带的 `fish_train` 框架）、推理侧实时增强（`model-service`）。

## 目录约定

```text
modules/underwater/
├─ README.md
├─ api.py                     # 唯一对外接口
├─ configs/
│  └─ data-001-ras-mortdb-uw.yaml   # 一个数据版本一个文件
└─ src/
   ├─ operators.py            # 退化算子（纯 numpy/opencv，不依赖 ultralytics）
   ├─ version_config.py       # data-NNN 配置的加载与严格校验
   └─ build.py                # 物化：源数据集 → 新版本 + manifest
```

- 结果目录：`runs/underwater/<version-id>/`（不入库）
- 数据版本：`docs/datasets/dataset-registry.md` **追加**，不改已有条目
- 实验记录：`docs/model/EXP-NNN-<短名>.md`，写明模块代号 `underwater`
- 分支：`train/underwater-<短名>`，直接从最新 `main` 开，PR 直对 `main`

## 自测

```powershell
python -m pytest training/tests/test_underwater.py -q
python training/tests/test_module_contract.py
```
