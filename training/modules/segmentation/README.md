# 十二类鱼种实例分割模块（`seg`）

十二类淡水鱼的 **实例分割**（YOLO26 segmentation，输出框 + 掩码/多边形）。本模块是一个独立文件夹，只暴露
`api.py` 里的接口；其它模块不 import 这里，跨模块动作由 `training/control/run.py` 调度。

**主责：刘浩洋；协作：潘禹恒。**

## 与 det 模块的区别

| 项 | det | seg |
|---|---|---|
| 任务 | 目标检测 `task: detect` | **实例分割** `task: segment` |
| 输出 | 矩形框 | 框 + 掩码/多边形 |
| 类别 | det 自身十类 | **本数据集十二类**（草鱼…鲻鱼） |
| 权重 | `yolo26n.pt` | **`yolo26n-seg.pt`** |
| 数据集 | 十类公开检测合并源 | **Fish1 v1**（Roboflow，YOLO26 分割格式，CC BY 4.0） |
| 类别契约 | `fish_train/labels.py` | **本模块自己的 `fish_train/labels.py`** |

两边各自维护一套 `fish_train/`，互不 import。seg 的类别是 12 类，det 是 10 类，
`cls` 是活死二分类；三套体系互不要求一致。

## 十二类类别（`fish_train/labels.py`）

| id | 标签 | 中文名 | 实例数 |
|---|---|---|---:|
| 0 | caoyu | 草鱼 | 3 |
| 1 | heiyu | 黑鱼 | 224 |
| 2 | jiyu | 鲫鱼 | 265 |
| 3 | lianyu | 鲢鱼 | 238 |
| 4 | luofeiyu | 罗非鱼 | 364 |
| 5 | luyu | 鲈鱼 | 301 |
| 6 | nianyu | 鲶鱼 | 332 |
| 7 | qingdaofu | 清道夫 | 320 |
| 8 | xiahuyu | 虾虎鱼 | 614 |
| 9 | xunyu | 鲟鱼 | 18 |
| 10 | yongyu | 鳙鱼 | 274 |
| 11 | ziyu | 鲻鱼 | 211 |

顺序即 YOLO 类别 id；`data.yaml` 的 `names` 必须是同一顺序，禁止按字母序猜。
0 类只有 3 个实例、9 类只有 18 个，类别极度不均衡，评估不能只看总 mAP。

## 数据集（不入库）

- 名称：Fish1 v1
- 来源：<https://universe.roboflow.com/yolov8-z3vfi/fish1-pv4ki>（导出 2026-12-07）
- 许可证：CC BY 4.0
- 原始下载：`D:\deepfish\数据集\Fish1.v1i.yolo26`（本机）
- 规模：2857 张 640×640，3164 个实例，12 类
- 格式：YOLO 分割多边形 `class x1 y1 x2 y2 ...`
- **原始导出只有 `train`，没有官方 val/test**；必须用本模块脚本切分，不要直接拿 train 当 val。

## 数据准备

```powershell
# 1) 校验 + 80/10/10 切分（原始数据不动，输出到 runs/，不进 Git）
python training/modules/segmentation/src/prepare_fish12_seg.py `
  --source "D:/deepfish/数据集/Fish1.v1i.yolo26" `
  --out runs/seg/data/fish12-seg

# 只看统计，不复制
python training/modules/segmentation/src/prepare_fish12_seg.py `
  --source "D:/deepfish/数据集/Fish1.v1i.yolo26" --dry-run
```

输出：

```text
runs/seg/data/fish12-seg/
├─ images/{train,val,test}/
├─ labels/{train,val,test}/
├─ data.yaml
└─ manifest.json       # 来源、许可证、类别、各 split 统计、切分规则
```

切分规则：按源图键（去掉 `.rf.<hash>`）分组；按每组稀有主类分层；目标 80/10/10；
分组数 <10 的稀有类不拆 val/test（全部 train），避免把仅有的几张图抽走。
`manifest.json` 记录每个 split 的类别实例数，报告必须写清稀有类覆盖不足。

## 接口（`api.py`）

| 符号 | 作用 |
|---|---|
| `MODULE="seg"` / `TITLE` / `OWNER="刘浩洋"` / `COLLABORATORS=("潘禹恒",)` / `TASK="segment"` | 模块元信息 |
| `describe()` | 元信息 + 默认配置 + 框架路径 |
| `load_config(config_path=None, overrides=None)` | 解析配置 |
| `train(config)` | YOLO26-seg 训练 |
| `evaluate(config, weights, split=None)` | 评估；框与掩码指标分别归一化 |
| `export(weights, output=None, **kwargs)` | 导出 ONNX |

```powershell
python training/control/run.py --module seg --action describe
python training/control/run.py --module seg --action dry-run
python training/control/run.py --module seg --action train
python training/control/run.py --module seg --action evaluate --weights runs/seg/seg-001-fish12/weights/best.pt
```

基线配置：`configs/seg-001-fish12-seg.yaml`（`yolo26n-seg.pt`，640，50 epoch 起点）。
本机无 CUDA 时用 `--override train.device=cpu` 只跑 dry-run/smoke；正式训练用 GPU 覆盖：

```powershell
python training/control/run.py --module seg --action train --override train.device=0
```

## 评估要求

1. 总体 + **类别级** box/mask mAP50、mAP50-95、P/R；不能只看总体。
2. 同时报告 box 和 mask；mask 是分割模块的核心指标。
3. 稀有类 `caoyu`（3）/`xunyu`（18）单独列出样本量和 val/test 覆盖；没有覆盖就写“无覆盖”，不要报 0 当结论。
4. 实例分割的边界质量：小目标、遮挡、密集鱼群、贴边、反光/浑浊场景分层。
5. 报告推理速度、显存、权重 SHA256、固定样例（原图/预测掩码叠加）。
6. smoke 只证明链路通，不能当效果结论。

## 边界

- **负责**：十二类分割数据校验/切分、YOLO26-seg 配置、训练评估、mask 指标、实验记录。
- **不负责**：det 十类检测（`modules/detection/`）、cls 活死二分类（`modules/classification/`）、水下增强（`modules/underwater/`）、业务 API 和结果视频渲染（`model-service`）。
- 原始数据集、权重、训练产物不提交 Git；只提交配置、代码、文档和登记信息。

## 目录约定

```text
modules/segmentation/
├─ README.md
├─ api.py
├─ fish_train/                              # 本模块自带的 YOLO26 框架副本
├─ configs/seg-001-fish12-seg.yaml          # 基线
└─ src/prepare_fish12_seg.py                # 数据校验/切分
```

- 结果目录：`runs/seg/<exp-id>/`（不入库）
- 实验记录：`docs/model/EXP-NNN-<短名>.md`，写明模块代号 `seg`
- 分支：`train/seg-<短名>`，从最新 `main` 开，PR 直对 `main`
- 数据版本：`docs/datasets/dataset-registry.md` 只追加

## 详细设计

- [十二类鱼种实例分割（seg）](../../../docs/design/modules/fish-species-segmentation.md)
- [模型训练/图像识别总模块](../../../docs/design/modules/model-image-understanding.md)
