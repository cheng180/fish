# 十类鱼种实例分割模块（`seg`）

十类淡水鱼的 **实例分割**（YOLO26 segmentation，输出框 + 掩码/多边形）。本模块是一个独立文件夹，
只暴露 `api.py` 里的接口；其它模块不 import 这里，跨模块动作由 `training/control/run.py` 调度。

**主责：刘浩洋；协作：潘禹恒。**

## 与 det 模块的区别

| 项 | det | seg |
|---|---|---|
| 任务 | 目标检测 `task: detect` | **实例分割** `task: segment` |
| 输出 | 矩形框 | 框 + 掩码/多边形 |
| 类别 | det 自身十类 | **本模块十类**（黑鱼…鲻鱼） |
| 权重 | `yolo26n.pt` | **`yolo26n-seg.pt`** |
| 数据集 | 十类公开检测合并源 | **Fish1 v1**（Roboflow，YOLO26 分割格式，CC BY 4.0） |
| 类别契约 | `fish_train/labels.py` | **本模块自己的 `fish_train/labels.py`** |

两边各自维护一套 `fish_train/`，互不 import。seg 的十类与 det 的十类**不是同一批鱼**，
`cls` 是活死二分类；三套体系互不要求一致。

## 十类类别（`fish_train/labels.py`）

| id | 标签 | 中文名 | 实例数 |
|---|---|---|---:|
| 0 | heiyu | 黑鱼 | 224 |
| 1 | jiyu | 鲫鱼 | 265 |
| 2 | lianyu | 鲢鱼 | 238 |
| 3 | luofeiyu | 罗非鱼 | 364 |
| 4 | luyu | 鲈鱼 | 301 |
| 5 | nianyu | 鲶鱼 | 332 |
| 6 | qingdaofu | 清道夫 | 320 |
| 7 | xiahuyu | 虾虎鱼 | 614 |
| 8 | yongyu | 鳙鱼 | 274 |
| 9 | ziyu | 鲻鱼 | 211 |

顺序即 YOLO 类别 id；`data.yaml` 的 `names` 必须是同一顺序，禁止按字母序猜。

源数据集 Fish1 v1 为 12 类，本模块去掉 `caoyu`（草鱼，3 实例）与 `xunyu`（鲟鱼，18 实例）后
收敛为 10 类：含这两类的 11 张图整张丢弃，其余实例 id 重编号为 0–9。转换脚本
`src/make_fish10_source.py`。

## 接口（`api.py`）

形状与 `det` 完全一致，只有 5 个入口：

| 符号 | 作用 |
|---|---|
| `MODULE="seg"` / `TITLE` / `OWNER` / `TASK="segment"` | 模块元信息 |
| `describe()` | 元信息 + 默认配置 + 框架路径 |
| `load_config(config_path=None, overrides=None)` | 解析配置 |
| `train(config)` | 训练（输出 `best.pt` + 运行目录） |
| `evaluate(config, weights, split=None)` | 评估，返回 eval-2.0 JSON，`box` 与 `mask` 两块指标 |
| `export(weights, output=None, **kwargs)` | 导出 ONNX |

```powershell
python training/control/run.py --module seg --action describe
python training/control/run.py --module seg --action dry-run
python training/control/run.py --module seg --action train --config training/modules/segmentation/configs/seg-002-fish10-seg.yaml
python training/control/run.py --module seg --action evaluate --weights training/modules/segmentation/weights/seg-002-fish10/best.pt --split test
```

**不提供推理函数**：与 det 一样，本模块只负责训练与评估；逐图/逐帧推理由 `model-service`
加载 `best.onnx` 完成，结果契约见 `docs/design/model-service-protocol.md`（`seg-1.0`：
`instances[{classId, className, score, box, mask}]`）。

## 权重与模型卡

`weights/seg-002-fish10/`：

| 文件 | 说明 |
|---|---|
| `best.pt` | 训练权重，6.6 MB，sha256 `f9b2f3a0…56d69` |
| `best.onnx` | 部署权重，opset 12 / imgsz 640，10.6 MB，sha256 `3bbff7de…0fe030` |
| `model.card.json` | 类别表（含中文名）、输入规格、双份哈希、val/test 指标、输出契约 |

### 其他模型资产（模型选择用）

| 目录 | modelId | 文件 | 用途 |
|---|---|---|---|
| `weights/seg-002-fish10/` | `seg-002-fish10` | pt + onnx + card | 当前线上默认，十类 |
| `seg_pan/seg_pan/weights/exp22-fish1-E0-grouped/` | `exp22-fish1-E0-grouped` | pt + card | 潘禹恒去重分组基线 |
| `seg_pan/seg_pan/weights/exp22-fish1-E1-grouped-uw06/` | `exp22-fish1-E1-grouped-uw06` | pt + card | 水下退化增强候选；需导出 ONNX |
| `seg_pan/seg_pan/weights/exp22-fish1-L0-lhy-random/` | `exp22-fish1-L0-lhy-random` | pt + card | 复现上游随机切分，不是候选 |

详细指标、可比性禁令和复现命令见 [`seg_pan/seg_pan/weights/INDEX.md`](seg_pan/seg_pan/weights/INDEX.md) 与 [`seg_pan/seg_pan/docs/工作报告.md`](seg_pan/seg_pan/docs/工作报告.md)。
后端模型选择计划：扫描 `training/modules/**/weights/*/model.card.json`，任务创建时按 modelId 选择并展示模型介绍/指标/限制。

## 数据准备

```powershell
# 1) 12 类源 → 10 类源（丢弃含草鱼/鲟鱼的图并重编号）
python training/modules/segmentation/src/make_fish10_source.py `
  --source "D:/deepfish/数据集/Fish1.v1i.yolo26" --out runs/seg/data/fish10-source --overwrite

# 2) 按源图分组切 80/10/10
python training/modules/segmentation/src/prepare_fish12_seg.py `
  --source runs/seg/data/fish10-source --out runs/seg/data/fish10-seg --overwrite
```

## 结果（EXP-20261207-01）

| split | box mAP50 | box mAP50-95 | mask mAP50 | mask mAP50-95 |
|---|---|---|---|---|
| val | 0.873 | 0.789 | 0.869 | 0.793 |
| test | 0.929 | 0.853 | 0.933 | 0.871 |

同源测试集，不代表真实水下场景表现。分类别最弱的是黑鱼（mask mAP50 0.678，19 个测试实例）。

## 优化方向

模型优化的控制变量顺序、数据域策略和负结果见：
[`docs/model/model-optimization-playbook.md`](../../../docs/model/model-optimization-playbook.md)。

## 边界

- **负责**：分割配置、数据转换与切分、box/mask 类别级指标、实验记录、权重与 ONNX 导出。
- **不负责**：活死判断（`modules/classification/`）、水下数据增强与版本（`modules/underwater/`）、
  逐帧推理、结果视频渲染与网页展示（`model-service` / `apps/web`）。


## 个人工作区：seg-jiang（姜翰镇）

- 目录：`training/modules/segmentation/seg-jiang/`；
- 负责人：姜翰镇；分支：`train/seg-jiang`；
- 只放个人训练/优化代码、配置、实验记录和权重，不改共享 `configs/`/`src/`/`fish_train/`；
- 训练、导出、模型卡和 MinIO 入库步骤见 [`seg-jiang/README.md`](seg-jiang/README.md)。
