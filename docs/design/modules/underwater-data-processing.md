# 水下数据模块详细设计（`underwater`）

## 1. 目标和边界

处理水下图像里的颜色偏移、浑浊、反光、折射、低照度、遮挡和密集目标问题，产出可控、可回退、可复现的增强算法与数据集版本。

- **负责**：水下数据清洗与处理策略、增强算法（离线脚本 + 可选的在线算子）、数据集版本与 manifest、增强对 `cls`/`det` 指标影响的对照实验。
- **不负责**：训练循环与超参数（框架，见 [model-training-strategy.md](./model-training-strategy.md)）、二分类与鱼种检测的指标口径（各自模块）、推理侧实时增强（`model-service`）。

工作空间：`training/modules/underwater/`。**主责（初始建议）：潘宇恒**；主责可变，以 Issue 认领为准。

> **当前状态**：只有接口声明（`api.py` + README），**尚未实现**。调用 `build_dataset_version` / `load_config` / `train` / `evaluate` / `export` 都会抛 `NotImplementedError`，`describe()` 返回 `status: not_implemented`。

## 2. 接口（模块唯一对外入口）

| 符号 | 作用 |
|---|---|
| `MODULE="underwater"` / `TITLE` / `OWNER` / `TASK="data"` | 模块元信息 |
| `describe()` | 元信息，含 `status: not_implemented` |
| `build_dataset_version(source, output, options)` | 产出增强/清洗后的数据集版本 + manifest（未实现） |
| `load_config` / `train` / `evaluate` / `export` | 声明为不支持：本模块只做数据 |

```powershell
python training/control/run.py --module underwater --action describe   # 显示 not_implemented
```

## 3. 目录归属

```text
training/modules/underwater/
├─ README.md
├─ api.py                # 唯一对外接口（当前为声明）
├─ configs/              # 后续放数据版本参数
└─ src/                  # 后续放增强算子、清洗脚本、manifest 生成
```

- 结果目录：`runs/underwater/<version-id>/`（不入库）
- 数据版本：`docs/datasets/dataset-registry.md` **追加**新条目，不改已有条目
- 实验记录：`docs/model/EXP-NNN-<短名>.md`，写明模块代号 `underwater`
- 分支：`train/underwater-<短名>`，直接从最新 `main` 开，PR 直对 `main`

**只读**：`modules/classification/fish_train/`、`tests/` 属于框架与测试，由框架维护者负责。

## 4. 处理范围

- **输入检查**：尺寸、损坏图像、空标注、类别顺序、坐标范围。
- **颜色处理**：白平衡、HSV/亮度对比度、色偏校正、水体颜色模拟。
- **成像扰动**：模糊、噪声、反光、浑浊、局部遮挡、折射近似。
- **几何处理**：缩放、裁剪、翻转时同步变换框，不能破坏标签。
- **数据策略**：按视频/池塘/批次切分；增强只作用于训练集，验证/测试保持固定。

## 5. 两条接入路径（松耦合关键）

**路径 A：离线数据版本（默认，零代码耦合）**

1. 用本模块 `src/` 的脚本产出增强后的数据集版本，写 `data.yaml`、manifest 和统计。
2. 在 `docs/datasets/dataset-registry.md` 追加新版本条目。
3. `cls`/`det` 在各自配置里引用该数据路径（`--override data.root=...`），并可用 Ultralytics 内置增强字段（`hsv_*`、`scale`、`mosaic`、`mixup`、`copy_paste`、`fliplr`、`flipud`）。

**路径 B：在线增强算子（需要协作，尚未实现）**

自研算子在本模块 `src/` 实现，框架在 `engine/` 提供 `build_augmentation(config)` 钩子后接入。这类改动要改 `modules/classification/fish_train/engine/`，属于跨模块 PR，由框架维护者 review。**未落地前不要假设钩子存在。**

## 6. 实验约束

1. 先建立无增强基线（`cls` 的 EXP-001 / `det` 的 EXP-002），再一次只加入一个主要增强族。
2. 每次记录增强参数、随机种子、数据集版本、manifest 路径和实际样例图。
3. 必须检查增强后框仍在图像范围内，并保留空标注样本。
4. 分别报告对 `cls`（死鱼误报漏报、活鱼/死鱼 recall）和 `det`（box/mask mAP）的影响，不能用一个模块的指标替代另一个。
5. 增强不等于真实效果；最终用养殖池固定样例视频复核。

## 7. 验收口径（实现后）

- 每个数据版本都有 manifest、样例图和 registry 条目。
- 对照实验：同一源数据版本、同一随机种子，只变增强族。
- 报告给出平均指标与场景分层（浑浊/反光/低照度/遮挡）结果。
- 脚本可重复执行，固定种子下产出相同统计。
- `control/run.py --list` 里该模块状态从 `not_implemented` 变为可用。

## 8. 风险与后续

- 离线增强会放大磁盘与版本数量，需要 manifest 与清理策略。
- 在线增强钩子未实现，自研算子暂时无法进入训练循环。
- 过强的水下模拟可能造成域漂移，必须用固定样例视频复核，不能只看验证集。
- 实现顺序建议：清洗与 manifest → 颜色/浑浊增强 → 反光/折射近似 → 在线钩子（需跨模块 PR）。
