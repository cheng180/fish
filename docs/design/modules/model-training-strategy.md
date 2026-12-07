# 框架与调参规范（`modules/<module>/fish_train/`）

> 本文件不是独立功能模块，而是**每个训练模块自带框架副本**的通用规范：
> `modules/classification/fish_train/` 与 `modules/detection/fish_train/` 当前内容相同，
> 但**分别维护、互不引用**。
> 模块边界与接口契约见 [总模块](./model-image-understanding.md)。

## 1. 定位

框架副本只提供**与业务无关**的通用能力：配置结构与校验、类别契约、随机种子、环境信息、训练/评估/导出循环、数据格式转换。

两份副本最初都由刘浩洋提交（YOLO26 实现），现在分别由 `cls`、`det` 的主责维护；改一份不影响另一份。框架不 import 任何模块，也不含二分类/鱼种检测/水下数据的业务判断。

## 2. 组成与归属

| 路径 | 内容 | 维护方 |
|---|---|---|
| `modules/<module>/fish_train/config.py` | `Config`、`AugmentConfig`、校验、`train_kwargs` 映射 | 各模块主责 |
| `modules/<module>/fish_train/labels.py` | 类别契约：`live_fish`=0、`dead_fish`=1、RAS-MortDB 源索引映射 | 各模块主责 |
| `modules/<module>/fish_train/seed.py` / `envinfo.py` | 随机种子、环境信息采集 | 各模块主责 |
| `modules/<module>/fish_train/engine/` | `train` / `evaluate` / `export_onnx` / run 目录与证据落盘 | 各模块主责 |
| `modules/<module>/fish_train/datasets/` | RAS-MortDB 等格式转换、源图键、`data.yaml` 生成 | 各模块主责 |
| `modules/classification/tools/` | 数据准备工具：`prepare_ras_mortdb.py`（RAS-MortDB 转 YOLO）、`make_smoke_dataset.py`（合成 smoke 数据）、`fast_download.py`（下载）、`_path.py`（把本模块目录加进 sys.path 的 shim） | 各模块主责 |
| `tests/` | 框架回归测试（配置、覆盖、CSV、数据转换）+ 模块接口契约自检 | 各模块主责 |
| `modules/classification/configs/exp-001-*`、`modules/detection/configs/exp-002-*`、`smoke*` | 各模块基线配置（随模块迁移） | 各模块主责 |

## 3. 现有能力（已实现）

- 配置校验：取值域、必填项、`close_mosaic <= epochs` 等规则；命令行 `--override key=value` 覆盖。
- 增强参数：`AugmentConfig` 提供 Ultralytics 内置字段（`hsv_h/s/v`、`scale`、`fliplr`、`flipud`、`mosaic`、`mixup`、`copy_paste`），直接透传给训练。
- 训练证据：run 目录写元信息（配置、环境）、`results.csv` → `metrics.jsonl`、`best.pt`/`last.pt` 的 SHA256。
- 评估/导出：`engine/evaluate.py`、`engine/export.py`（`task` 决定 detect/segment；本项目 cls/det 用 `detect`，seg 用 `segment`）。
- 数据转换：`datasets/ras_mortdb.py` 把 RAS-MortDB 转成 YOLO 格式；`datasets/source_key.py` 防源图键泄漏。

## 4. 调参规范（四个模块共用）

1. 先固定基线：数据版本、类别字典、切分、随机种子、输入尺寸、样例视频。
2. 单一变量：学习率、epoch、batch、weight decay、imgsz、optimizer、预训练权重，一次只改一个。
3. 训练策略：EMA、Cosine 退火（`cos_lr`）、warmup、`close_mosaic`。
4. 模型层：结构、融合、导出优化；收益不明确时不要合入基线配置。
5. 比较口径：速度、显存、指标、误报漏报、固定样例，不只比单一 mAP。
6. 配置一实验一文件，放各自模块 `configs/`；基线配置改动单独 PR。

## 5. 内核变更流程

1. 只改自己模块的那份副本；如果另一份也需要同步，在 Issue 里说明，由另一边自行提交（不跨模块改代码）。
2. 邀请相关模块主责 review；涉及类别顺序变化时同步 [总模块](./model-image-understanding.md)。
3. 补/更新 `training/tests/` 的对应用例。
4. 需要新增扩展点时（例如给 `underwater` 的 `build_augmentation(config)` 钩子、给 `cls` 的类别级指标输出），在 PR 里写清接口签名和默认行为。

> **未实现的能力**：`engine/` 目前**没有**增强钩子，`underwater` 只能走离线数据版本 + 内置增强字段；分类任务的类别级/分层指标脚本也还没在模块 `src/` 落地。落地前不要在文档或实验里假设它们存在。

## 6. 验收口径

- 干净环境能跑通 smoke 与真实数据前置检查。
- 每个实验有配置、命令、环境、数据集版本、指标 JSON、权重 SHA256 和固定样例。
- `python -m pytest training/tests` 通过。
- 基线配置（`exp-001`/`exp-002`）被改动时，PR 里必须说明影响范围。
- `python training/control/run.py --list` 能正常列出四个功能模块（接口契约未被破坏）。

## 7. 风险与后续

- 内核是多个训练模块的公共依赖，改动影响面大，必须单独 PR，不能夹在实验 PR 里。
- 基线漂移会让历史实验不可比；基线改动要保留旧配置或明确标注替代关系。
- 扩展点（增强钩子、分类指标输出）缺失会限制 `underwater`/`cls`，应优先在内核侧补齐。
