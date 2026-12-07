# 鱼种目标检测模块（`det`）

十类淡水鱼种的**目标检测**（矩形框，不输出掩码）。本模块是一个独立文件夹，只暴露
`api.py` 里的接口；其它模块不 import 这里，跨模块动作由 `training/control/run.py` 调度。

**主责（初始建议）：刘浩洋。**

## 与之前分割模块的区别

| 项 | 之前 | 现在 |
|---|---|---|
| 任务 | 实例分割（`task: segment`） | **目标检测**（`task: detect`） |
| 输出 | 掩码 + 框 | **只有矩形框** |
| 类别 | 单类 `live_fish` | **十类淡水鱼种**（青鱼…黑鱼） |
| 权重 | `yolo26n-seg.pt` / `.yaml` | `yolo26n.pt` / `.yaml` |
| 与二分类关系 | 共用类别契约 | **完全解耦**（各自 `labels.py`，互不引用） |

## 十类类别（`fish_train/labels.py`）

| id | 英文名 | 中文名 |
|---|---|---|
| 0 | black_carp | 青鱼 |
| 1 | grass_carp | 草鱼 |
| 2 | silver_carp | 鲢鱼 |
| 3 | crucian_carp | 鲫鱼 |
| 4 | common_carp | 鲤鱼 |
| 5 | sea_bass | 鲈鱼 |
| 6 | mandarin_fish | 鳜鱼 |
| 7 | catfish | 鲶鱼 |
| 8 | tilapia | 罗非鱼 |
| 9 | snakehead | 黑鱼 |

顺序即 YOLO 的类别 id，`data.yaml` 的 `names` 必须一致，禁止按字母序猜。
中文名在 `CLASSES_ZH` 里，只用于报告和前端展示。

**与二分类模块解耦**：二分类关心「活的还是死的」（`live_fish`/`dead_fish`），
本模块关心「是哪一种鱼」。两边类别体系不同是正常的，各自维护自己的 `labels.py`，
不要求一致，也不要互相 import。

## 接口（`api.py`）

| 符号 | 作用 |
|---|---|
| `MODULE="det"` / `TITLE` / `OWNER` / `TASK="detect"` | 模块元信息 |
| `describe()` | 元信息 + 默认配置 + 框架路径 |
| `load_config(config_path=None, overrides=None)` | 解析配置 |
| `train(config)` | 训练 |
| `evaluate(config, weights, split=None)` | 评估（类别级 mAP / P / R） |
| `export(weights, output=None, **kwargs)` | 导出 ONNX |

```powershell
python training/control/run.py --module det --action describe
python training/control/run.py --module det --action dry-run
python training/control/run.py --module det --action train --override train.epochs=5
```

## 边界

- **负责**：十类鱼种的检测配置、数据转换与校验（自主选择数据来源）、类别级指标、框后处理、误检漏检分析、实验记录。
- **不负责**：活死判断（`modules/classification/`）、水下数据增强与版本（`modules/underwater/`）、掩码相关能力、跟踪与结果视频渲染（`model-service`）。

## 目录约定

```text
modules/detection/
├─ README.md
├─ api.py                                    # 唯一对外接口
├─ fish_train/                               # 本模块自带的 YOLO26 框架（独立维护）
├─ configs/exp-002-fish-species-detect.yaml  # 基线
├─ configs/det-NNN-*.yaml                    # 本模块新实验；一实验一文件
└─ src/                                      # 数据转换、框后处理、小目标分析
```

- 结果目录：`runs/det/<exp-id>/`（不入库）
- 实验记录：`docs/model/EXP-NNN-<短名>.md`，写明模块代号 `det`
- 分支：`train/det-<短名>`，直接从最新 `main` 开，PR 直对 `main`

## 数据

**数据来源和格式由本模块负责人确定**（本项目暂不指定数据集）。约定：

1. 转换脚本放本模块 `src/`（或 `fish_train/datasets/`），不引用二分类模块的转换代码。
2. 数据版本登记到 `docs/datasets/dataset-registry.md`（只追加）。
3. 按视频/池塘/批次切分，防止相邻帧泄漏；空标注负样本要保留。
4. 类别顺序以本模块 `labels.py` 为准，`data.yaml` 的 `names` 必须一致。

## 评估要求

1. 类别级：十类各自的 precision / recall / mAP50 / mAP50-95。
2. 整体指标之外，必须给出**每个品种**的结果和样本量（品种不平衡很常见）。
3. 场景分层：低照度、反光、浑浊、遮挡、密集鱼群、小目标。
4. 误检/漏检专项：容易混淆的品种单独分析。
5. smoke 只证明链路通，不能当效果结论。

## 详细设计

- [鱼种目标检测（det）](../../../docs/design/modules/fish-species-detection.md)
- 本模块只做矩形框检测；十二类实例分割是独立的 `seg` 模块（`training/modules/segmentation/`），不共用类别字典、不输出 det 的 mask。
