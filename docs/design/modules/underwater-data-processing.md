# 水下数据模块详细设计（`underwater`）

## 1. 目标和边界

处理水下图像里的颜色偏移、浑浊、反光、折射、低照度、遮挡和密集目标问题，产出可控、可回退、可复现的增强算法与数据集版本。

- **负责**：水下数据清洗与处理策略、增强算法（离线脚本 + 可选的在线算子）、数据集版本与 manifest、增强对 `cls`/`seg` 指标影响的对照实验。
- **不负责**：训练循环与超参数（框架，见 [model-training-strategy.md](./model-training-strategy.md)）、二分类与分割的指标口径（各自模块）、推理侧实时增强（`model-service`）。

工作空间：`training/modules/underwater/`。**主责：潘禹恒**；主责可变，以 Issue 认领为准。

> **当前状态**：**路径 A 已实现**（`api.py` + `src/operators.py` + `src/build.py` +
> `configs/data-001-*.yaml`）。`build_dataset_version` / `load_config` 可用，
> `describe()` 返回 `status: implemented`、`delivery: path-a-offline-dataset-version`。
> `train` / `evaluate` / `export` 仍按契约抛 `NotImplementedError`。
> 路径 B（在线钩子）未实现，参数与依据见第 9 节。

## 2. 接口（模块唯一对外入口）

| 符号 | 作用 |
|---|---|
| `MODULE="underwater"` / `TITLE` / `OWNER` / `TASK="data"` | 模块元信息 |
| `describe()` | 元信息，含 `status: implemented` 与 `delivery` |
| `load_config(config_path, overrides)` | 读 `configs/data-NNN-*.yaml`，严格校验未知字段（已实现） |
| `build_dataset_version(source, output, options)` | 产出退化后的数据集版本 + manifest（已实现） |
| `train` / `evaluate` / `export` | 声明为不支持：本模块只做数据 |

```powershell
python training/control/run.py --module underwater --action describe   # 显示 implemented
python training/control/run.py --module underwater --action dry-run    # 打印 data-001 参数
```

## 3. 目录归属

```text
training/modules/underwater/
├─ README.md
├─ api.py                # 唯一对外接口（build_dataset_version / load_config 已实现）
├─ configs/              # data-NNN-*.yaml（数据版本参数）
└─ src/                  # operators.py（退化算子）、version_config.py、build.py（物化）
```

本模块**不自带** `fish_train`；框架在 `cls`/`seg` 各自模块目录里，数据模块不需要也不引用。

- 结果目录：`runs/underwater/<version-id>/`（不入库）
- 数据版本：`docs/datasets/dataset-registry.md` **追加**新条目，不改已有条目
- 实验记录：`docs/model/EXP-NNN-<短名>.md`，写明模块代号 `underwater`
- 分支：`train/underwater-<短名>`，直接从最新 `main` 开，PR 直对 `main`

**只读**：`modules/classification/fish_train/`、`tests/` 属于框架与测试，由框架维护者负责。

## 4. 处理范围

- **输入检查**：尺寸、损坏图像、空标注、类别顺序、坐标范围。
- **颜色处理**：白平衡、HSV/亮度对比度、色偏校正、水体颜色模拟。
- **成像扰动**：模糊、噪声、反光、浑浊、局部遮挡、折射近似。
- **几何处理**：缩放、裁剪、翻转时同步变换框和掩码，不能破坏标签。
- **数据策略**：按视频/池塘/批次切分；增强只作用于训练集，验证/测试保持固定。

## 5. 两条接入路径（松耦合关键）

**路径 A：离线数据版本（默认，零代码耦合）**

1. 用本模块 `src/` 的脚本产出增强后的数据集版本，写 `data.yaml`、manifest 和统计。
2. 在 `docs/datasets/dataset-registry.md` 追加新版本条目。
3. `cls`/`seg` 在各自配置里引用该数据路径（`--override data.root=...`），并可用 Ultralytics 内置增强字段（`hsv_*`、`scale`、`mosaic`、`mixup`、`copy_paste`、`fliplr`、`flipud`）。

**路径 B：在线增强算子（需要协作，尚未实现）**

自研算子在本模块 `src/` 实现，框架在 `engine/` 提供 `build_augmentation(config)` 钩子后接入。这类改动要改 `modules/classification/fish_train/engine/`，属于跨模块 PR，由框架维护者 review。**未落地前不要假设钩子存在。**

## 6. 实验约束

1. 先建立无增强基线（`cls` 的 EXP-001 / `seg` 的 EXP-002），再一次只加入一个主要增强族。
2. 每次记录增强参数、随机种子、数据集版本、manifest 路径和实际样例图。
3. 必须检查增强后框/掩码仍在图像范围内，并保留空标注样本。
4. 分别报告对 `cls`（死鱼误报漏报、活鱼/死鱼 recall）和 `seg`（box/mask mAP）的影响，不能用一个模块的指标替代另一个。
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

## 9. 已实现：退化参数与物化规则（路径 A）

代码落点：`training/modules/underwater/src/operators.py`（算子）、`src/build.py`（物化）、
`src/version_config.py`（配置校验）、`configs/data-001-ras-mortdb-uw.yaml`（版本参数）。

### 9.1 物理模型与参数表

`I_c = J_c·t_c + B_c·(1−t_c)`，`t_c = exp(−β_c·d)`。强度 `s ∈ [0,1]` **只缩放水体效应**，
`s = 0` 时逐像素返回原图（单测断言）。随机数抽取顺序与 `s` 无关，因此强度扫描是同一组
随机数的缩放版本，强度效应不会被采样噪声掩盖。

| 项 | 符号 / 参数 | 取值 | 依据 |
|---|---|---|---|
| 拍摄距离 | `d` | `U(0.8, 3.2)` m，**不随 `s` 变** | RAS 桶体 3 m 级；强度只改水质，不改几何 |
| 红光衰减 | `β_R` | `0.42 · s · U(0.85,1.15)` 1/m | 清水量级 0.4 左右，消亡最快 → 画面偏青绿 |
| 绿光衰减 | `β_G` | `0.115 · s · U(0.85,1.15)` | 实测水体绿通道衰减约为红光的 1/4 |
| 蓝光衰减 | `β_B` | `0.075 · s · U(0.85,1.15)` | 蓝光最耐衰减 |
| 后向散射 | `B_RGB` | `(0.035, 0.22, 0.26) · U(0.9,1.1) · v` | 偏青绿；**红光分量必须远低于场景红通道（≈0.14）** |
| 遮罩光强度 | `v` | `s · U(0.50, 1.60)` | 浑浊时散射回镜头的光更亮 |
| 浑浊混合系数 | `a` | `s · U(0.12, 0.62)` | 与高斯模糊按 `a` 做凸组合 |
| 浑浊模糊核 | `σ` | `s · U(1.2, 6.2)` px | 悬浮颗粒的点扩散近似 |
| 暗角 | `κ` | `s · U(0, 0.65)` | 桶壁遮光 + 镜头渐晕 |
| 定向补光 | `g` / 中心 | `1 + s·U(0,0.35)` / `U(0.15,0.85)²` | RAS 灯具在桶顶，光斑常偏一侧 |
| 运动模糊 | `p` / 长度 / 角度 | `P=0.6s` / `3~12` px / `0~180°` | 鱼体摆动与水流 |
| 传感器噪声 | `σ_n` | `s · U(0.005, 0.050)`，按 `√y` 缩放 | 亮处噪声更大，近似泊松 |
| JPEG 质量 | `q` | `max(35, 95 − s·U(20,55))` | 源数据是视频抽帧，链路本身有压缩 |

**已知参数坑（已修）**：后向散射最初取 `(0.10, 0.26, 0.30)`，红光分量与场景红通道
（≈0.14）接近，`B_R·(1−t_R)` 恰好把被衰减掉的红补回去，两个效应互相抵消，退化在
肉眼看不出、指标也没变化。红光分量降到 0.035 后才与 `exp(−β_R d)` 的衰减方向一致。

### 9.2 为什么不用 HSV 色相抖动

死鱼的判据是「鱼体发白、失去镜面反光」。`hsv_h` 大幅抖动会把发白的死鱼染成青绿，
直接破坏类别判据。本模块的颜色变化来自**按通道衰减 + 后向散射合成**，是物理结果；
`hsv_h` 继续保持 `exp-001` 的 `0.015` 上限不动。**同时禁用 `mixup` / `cutmix`**：
两者会把死鱼与活鱼线性混合，产出「半死半活」的像素，与类别语义冲突。

### 9.3 物化规则（可复现与「测试集不许动」）

1. 只对 `splits.degrade`（默认 `train`）施加退化；`splits.frozen`（`val`/`test`）原样
   硬链接，manifest 里逐文件记录源/输出 sha256，**两者相等即证明未被改动**。
2. 标注文件硬链接、不重写：物理退化不改几何，框不该变。
3. 逐图种子由 `blake2b(seed|split|文件名)` 派生，重跑完全一致；每张图的实际参数
   写进 `manifest.json`，可单张复查。
4. 输出目录非空即拒绝写入，只追加新版本。

### 9.4 与路径 B 的关系

路径 B 需要 `cls`/`seg` 各自模块里的 `fish_train` 提供 `build_augmentation(config)` 钩子。
当前框架的 `AugmentConfig` 是固定字段 dataclass，`_check_unknown` 对未知字段直接抛
`ConfigError`，`train_kwargs()` 又把字段原样展开给 `ultralytics.model.train()`，自定义退化
走不了它的白名单。**因此路径 B 在钩子落地前无法接入，本模块不修改别人的框架副本。**

### 9.5 对照实验结论（EXP-003，负结果）

同超参同种子，只把 `data.root` 从官方划分换成 `data-001`：val mAP50-95 −3.21 pp、
test −1.10 pp，死鱼类 −2.59 / −1.47 pp，**同域上不划算，不应默认开启**。
但测试集没有水下/浑浊场景，用同域干净集评判跨域手段本身偏向判它失败；
真正的判断要等 pond underwater 与自采数据接入后做跨域对照。详见
`docs/model/EXP-003-underwater-physical-aug.md`。
