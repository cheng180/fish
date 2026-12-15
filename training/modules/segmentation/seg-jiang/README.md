# `seg-jiang` — 姜翰镇的分割实验工作区

> **归属**：姜翰镇（`seg` 模块协作者）
> **性质**：个人实验工作区，不参与模块契约；`api.py` 不引用本目录，`training/control/run.py` 也不会自动加载这里。
> **建立日期**：2026-12-13
> **基线**：`seg-002-fish10` / Fish1 v1 十类实例分割

---

## 0. 一句话

这个目录只放姜翰镇的分割训练代码、配置、实验记录和模型权重。目标是把「十类鱼种实例分割」在数据增强、损失、模型结构或后处理上的优化独立做出来，并按项目规范登记为可选模型。

**不要改共享的 `configs/seg-002-fish10-seg.yaml`、`src/`、`fish_train/` 来夹带个人实验。** 需要改框架时，复制到本目录再改，并在 README 说明差异。

---

## 1. 目录约定

```text
training/modules/segmentation/seg-jiang/
├─ README.md                 # 本文件：操作说明和实验记录索引
├─ configs/                  # 一人一实验一配置
│  └─ seg-jiang-baseline.yaml
├─ code/                     # 个人训练/评估/导出脚本（可选）
├─ weights/
│  └─ <modelId>/             # 训练权重 + ONNX + model.card.json
├─ docs/                     # 实验报告、对比图、失败记录
└─ model.card.template.json  # 模型卡模板
```

分支：

```text
train/seg-jiang
```

从最新 `main` 创建，PR 直接对 `main`，不要直接推 `main`。

---

## 2. 数据来源：Fish1 v1

- 页面：<https://universe.roboflow.com/yolov8-z3vfi/fish1-pv4ki>
- 下载：<https://universe.roboflow.com/yolov8-z3vfi/fish1-pv4ki/dataset/1/download>
- 许可：**CC BY 4.0**；报告、模型卡、PR 必须保留署名和来源。
- 原始数据：2857 张 640×640，3164 个实例，12 类；官方只有 train，没有官方 val/test。
- 本项目口径：去掉 `caoyu`（3 实例）与 `xunyu`（18 实例）后收敛为十类，id 固定：

```text
heiyu, jiyu, lianyu, luofeiyu, luyu, nianyu, qingdaofu, xiahuyu, yongyu, ziyu
```

数据准备（使用共享脚本，不要自己另写一套划分）：

```powershell
python training/modules/segmentation/src/make_fish10_source.py `
  --source "D:/deepfish/数据集/Fish1.v1i.yolo26" `
  --out runs/seg/data/fish10-source --overwrite

python training/modules/segmentation/src/prepare_fish12_seg.py `
  --source runs/seg/data/fish10-source `
  --out runs/seg/data/fish10-seg --overwrite
```

要求：

- 先 `--dry-run` 看统计；
- 按源图分组，禁止同一张源图跨 train/val/test；
- 固定数据版本 + seed，记录 `manifest.json` 的 sha256；
- 原始数据、切分产物、`runs/` 不入 Git。

---

## 3. 怎么启动分割训练

### 3.1 环境

- Linux + NVIDIA GPU（推荐 AutoDL，A4000 16G 或同级）；
- Python 3.11+；
- 依赖按 `training/modules/segmentation/` 的框架环境安装；
- 分割任务必须使用 `-seg` 权重，例如 `yolo26n-seg.pt`，不能用检测权重。

### 3.2 基线配置

从共享基线复制一份到本目录再改：

```powershell
Copy-Item training/modules/segmentation/configs/seg-002-fish10-seg.yaml `
  training/modules/segmentation/seg-jiang/configs/seg-jiang-baseline.yaml
```

修改 `run.name`、`data.root`、`model.weights` 等本机路径；**类顺序不得改**。

### 3.3 训练

```powershell
python training/control/run.py --module seg --action describe
python training/control/run.py --module seg --action dry-run `
  --config training/modules/segmentation/seg-jiang/configs/seg-jiang-baseline.yaml

# GPU
python training/control/run.py --module seg --action train `
  --config training/modules/segmentation/seg-jiang/configs/seg-jiang-baseline.yaml

# 无 GPU 只跑 smoke，不能当效果结论
python training/control/run.py --module seg --action train `
  --config training/modules/segmentation/seg-jiang/configs/seg-jiang-baseline.yaml `
  --override train.device=cpu --override train.epochs=1
```

### 3.4 评估与导出

```powershell
python training/control/run.py --module seg --action evaluate `
  --config training/modules/segmentation/seg-jiang/configs/seg-jiang-baseline.yaml `
  --weights runs/seg/<exp>/weights/best.pt --split test

python training/control/run.py --module seg --action export `
  --weights runs/seg/<exp>/weights/best.pt `
  --output training/modules/segmentation/seg-jiang/weights/<modelId>/best.onnx
```

同时记录：

- val / test 的 box 与 mask `mAP50`、`mAP50-95`；
- 每类 mask mAP50（尤其黑鱼等弱类）；
- 推理耗时、输入尺寸、opset；
- 和 `seg-002-fish10` 的同数据对比，不要只报提升不报回退。

---

## 4. 模型文件怎么命名和入库

### 4.1 modelId

固定格式：

```text
seg-jiang-<优化短名>-<YYYYMMDD>
```

示例：

```text
seg-jiang-uw-20261220        # 水下退化增强
seg-jiang-loss-20261222      # 损失函数优化
seg-jiang-eff-20261228       # 换更轻的 backbone
```

### 4.2 目录

```text
training/modules/segmentation/seg-jiang/weights/<modelId>/
├─ best.pt
├─ best.onnx
├─ model.card.json
└─ README.md
```

### 4.3 必须上传两份

1. **MinIO**（生产直接拉取，不再每次手工传服务器）  
   - bucket：`fish-models`  
   - 路径：`models/seg-jiang/<modelId>/best.onnx`  
   - 同步上传 `model.card.json` 到同目录；
2. **GitHub**（训练代码 + 小体积 ONNX + 模型卡，便于复现和评审）  
   - ONNX ≤ 20 MB 可直接随仓库提交；超过 20 MB 用 Release 资产 / Git LFS，不要硬塞 Git；
   - `.gitignore` 默认忽略 `*.pt/*.onnx`，入库要 `git add -f`，并在 PR 说明原因。

上传 MinIO 用仓库脚本：

```powershell
$env:MINIO_ENDPOINT = "http://47.99.72.89:9000"
$env:MINIO_ACCESS_KEY = "cheng"
$env:MINIO_SECRET_KEY = "<你的 MinIO 密钥>"
pwsh scripts/upload-model-minio.ps1 `
  -ModelId "seg-jiang-uw-20261220" `
  -Onnx "training/modules/segmentation/seg-jiang/weights/seg-jiang-uw-20261220/best.onnx" `
  -Card "training/modules/segmentation/seg-jiang/weights/seg-jiang-uw-20261220/model.card.json"
```

团队现有的通用交付规范见 [`docs/model/model-delivery-spec.md`](../../../../docs/model/model-delivery-spec.md)；本目录的模型文件、模型卡、MinIO 路径和 GitHub 副本按该规范执行。

脚本会打印 sha256 和最终对象路径；把对象路径写进 `model.card.json` 的 `artifactUri`。

### 4.4 模型卡字段

至少包含：

- `modelId`、`displayName`、`module`、`task`、`experiment`、`createdAt`；
- `dataset.name/source/license/variant/images/instances/split`；
- `classes`（id/name/zh，顺序必须与训练一致）；
- `input`（imgsz/format）；
- `weights.pt` / `weights.onnx` 的 bytes、sha256、opset；
- `metrics.val/test` 的 box/mask mAP；
- `artifactUri`（MinIO 路径）；
- `limitations`（真实写清楚，不要写“效果很好”）。

模板：`model.card.template.json`。

---

## 5. 实验记录

每完成一轮：

1. 在 `docs/model/EXP-NNN-<短名>.md` 写实验记录（或先放本目录 `docs/`，合并前迁到 `docs/model/`）；
2. 在 `docs/model/model-registry.md` 追加一行；
3. 在本 README 的「实验索引」加链接；
4. 更新 `model.card.json` 和 MinIO；
5. 用 PR 提交，附对比图/指标/失败案例。

### 实验索引

| modelId | 日期 | 优化点 | mask mAP50 (test) | 状态 | 记录 |
|---|---|---|---|---|---|
| `seg-jiang-baseline-20261213` | 2026-12-13 | 基线复现（50 ep） | 0.9339 | 完成 | [EXP-20261213-01](../../../../docs/model/EXP-20261213-01-seg-jiang-baseline.md) |
| `seg-jiang-mosaic-20261215` | 2026-12-15 | mosaic 0.8 + close_mosaic 10（3 seeds） | 0.8117±0.0030（val，mask） | 候选：+0.0222，已入库 | [EXP-20261215-01](../../../../docs/model/EXP-20261215-01-seg-jiang-mosaic-seeds.md) |

---

## 6. 禁止事项

- 不要把原始数据集、`runs/`、大视频提交到 Git；
- 不要改共享 `configs/`/`src/`/`fish_train/` 来夹带个人实验；
- 不要只上传 `.pt` 不上传 ONNX/模型卡；
- 不要用 CPU smoke 的结果写“超过基线”；
- 不要用未登记的数据版本训练；
- 不要在模型卡里写没有测试数据支撑的结论。

---

## 7. 交付检查单

- [ ] 分支 `train/seg-jiang`，PR 指向 `main`
- [ ] 数据来源、许可、版本、manifest sha256 已记录
- [ ] 配置固定 seed / split / 输入尺寸
- [ ] val 和 test 都有 box + mask 指标
- [ ] `best.pt`、`best.onnx`、`model.card.json`、`README.md` 齐全
- [ ] ONNX 已上传 MinIO，`artifactUri` 已填
- [ ] 模型卡 sha256 与文件一致
- [ ] `docs/model/model-registry.md` 已追加
- [ ] `docs/model/EXP-*.md` 已写，含失败案例
- [ ] 没有提交数据/大文件/密钥
