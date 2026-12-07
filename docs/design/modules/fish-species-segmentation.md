# 十二类鱼种实例分割（seg）· 模块详细设计

- 模块：Web/模型训练 / 实例分割
- 功能模块：`seg`（`training/modules/segmentation/`）
- 主责：刘浩洋；协作：潘禹恒
- 数据集：Fish1 v1（Roboflow `yolov8-z3vfi/fish1-pv4ki`，CC BY 4.0）
- 关联需求：在现有 `det` 十类检测之外，新增 12 类鱼种实例分割能力；输出框 + 掩码/多边形，供后续推理服务和报告使用。
- 对应技能：`skills/deep-learning/fish-segmentation/SKILL.md`

## 1. 目标与非目标

### 目标

1. 新增一个自包含的 `seg` 训练模块，与 `det` 同构：独立目录、只暴露 `api.py`、由 `training/control/run.py` 调度；
2. 使用 YOLO26 segmentation（`yolo26n-seg.pt` / `yolo26n-seg.yaml`）训练 12 类鱼种实例分割；
3. 对 Fish1 v1 做格式/类别校验，按源图分组生成可复现的 train/val/test；
4. 评估同时报告 box 与 **mask** 的类别级指标，而不是只看总体 mAP；
5. 为后续推理契约增加 mask/多边形输出字段的具体约定；
6. 保留数据集来源、许可证、统计和已知限制。

### 非目标

- 本次不训练完整模型（本机无 GPU；正式训练在 AutoDL/GPU 上执行）；
- 不修改 `services/model-service` 的推理实现，只定义输出边界；
- 不把 Fish1 原始图片/标签、权重或 run 产物提交进 Git；
- 不与 `det` 共用类别字典：`det` 是十类，`seg` 是十二类，各自维护。

## 2. 数据集

| 项 | 值 |
|---|---|
| 名称 | Fish1 v1（Roboflow workspace `yolov8-z3vfi`，project `fish1-pv4ki`） |
| URL | <https://universe.roboflow.com/yolov8-z3vfi/fish1-pv4ki> |
| 许可证 | **CC BY 4.0**（需保留署名/许可说明） |
| 本地原始目录 | `D:\deepfish\数据集\Fish1.v1i.yolo26`（只读，不入 Git） |
| 规模 | 2857 张图像、2857 个标签文件、3164 个实例 |
| 图像 | 640×640（Roboflow 导出已 resize/stretch，无额外增强） |
| 标签格式 | YOLO26 分割多边形：`class x1 y1 x2 y2 ...`（归一化，每行一个实例） |
| 原始划分 | **只有 `train`**，无官方 `valid/test`；源 `data.yaml` 引用的 val/test 不存在 |
| 采集/导出 | 原始项目日期 2024-06-25；本次导出 2026-12-07 |

### 2.1 十二类（顺序即 YOLO 类别 id）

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

类别顺序以本模块 `fish_train/labels.py` 和切分后 `data.yaml` 为准，禁止按字母序重排。
`caoyu`（3）/`xunyu`（18）实例数极少，val/test 可能没有覆盖，报告必须如实写“无覆盖”。

### 2.2 数据切分

原始只有 train，本模块提供：

`training/modules/segmentation/src/prepare_fish12_seg.py`

- 校验每个图像有标签、类别 id 合法、分割坐标为成对归一化值、多边形至少 3 点；
- 按源图键（去掉 Roboflow `.rf.<hash>`）分组，防止同源增强图跨 split 泄漏；
- 按每组稀有主类分层，目标 **80/10/10**；
- 分组数 `<10` 的稀有类全部进 train，避免把极少数样本抽走；
- 输出目录（默认 `runs/seg/data/fish12-seg`）：
  - `images/{train,val,test}/`
  - `labels/{train,val,test}/`
  - `data.yaml`
  - `manifest.json`（来源、许可证、类别、切分统计、规则、seed）

本机实际切分（2026-12-07，seed=20261207）：

| split | 图像 | 实例 | caoyu | xunyu |
|---|---:|---:|---:|---:|
| train | 2289 | 2495 | 3 | 18 |
| val | 284 | 353 | 0 | 0 |
| test | 284 | 316 | 0 | 0 |

这说明 0/9 类没有验证/测试覆盖；训练和报告要单独标注，不能把“无覆盖”当成 0 分。

## 3. 代码结构

```text
training/modules/segmentation/
├─ api.py                         # 唯一对外接口
├─ fish_train/                    # 本模块自带的 YOLO26-seg 框架副本
│  ├─ config.py                   #   task 支持 detect/segment；segment 必须配 -seg 权重
│  ├─ labels.py                   #   12 类契约（唯一真源）
│  ├─ engine/                     #   train/evaluate/export/run
│  └─ datasets/                   #   data.yaml 生成、源图分组
├─ configs/seg-001-fish12-seg.yaml
├─ src/prepare_fish12_seg.py      #   校验 + 80/10/10 切分
└─ README.md
```

`fish_train` 是自包含副本，不 import `det`/`cls` 的框架；三个训练模块（cls/det/seg）的框架分别维护。

## 4. 接口（`api.py`）

```python
MODULE = "seg"
TITLE = "十二类鱼种实例分割"
OWNER = "刘浩洋"
COLLABORATORS = ("潘禹恒",)
TASK = "segment"

describe()
load_config(config_path=None, overrides=None)
train(config)
evaluate(config, weights, split=None)
export(weights, output=None, **kwargs)
```

控制程序注册：`training/control/run.py` 的 `MODULES["seg"] = "modules.segmentation.api"`。

## 5. 配置

基线：`configs/seg-001-fish12-seg.yaml`

- `task: segment`
- model `yolo26n-seg.pt`，`imgsz: 640`
- `data.root: runs/seg/data/fish12-seg`（先运行 prepare 脚本）
- `data.classes` 与 `labels.py` 完全一致
- 50 epoch 起点，batch 8，`device: "0"`（AutoDL）；本机无 GPU 时用 `--override train.device=cpu` 仅跑 smoke/dry-run
- 输出 `runs/seg/seg-001-fish12/`

> 注意：`task=segment` 时配置校验要求 `model.weights` 文件名带 `-seg`；检测权重不能误用于本模块。

## 6. 评估口径

1. **box 与 mask 分别报告**：整体及类别级的 mAP50、mAP50-95、precision、recall；
2. 类别级是硬要求：12 类各自的指标、样本量、val/test 是否有覆盖；
3. 稀有类 `caoyu`/`xunyu` 单独列；无覆盖就写“无覆盖”，不能把缺失当 0；
4. 场景分层：小目标、遮挡、密集鱼群、贴边、反光、浑浊、低照度；
5. 分割边界质量：mask IoU、边界毛刺、漏分割、粘连实例；
6. 速度/显存/权重 SHA256/固定样例（原图 + 预测 mask 叠加）必须记录；
7. smoke 只证明链路通，不能当效果结论。

## 7. 推理输出边界（后续 model-service 使用）

分割推理结果在现有检测契约上扩展，但不改变已有字段语义：

```json
{
  "schemaVersion": "seg-1.0",
  "task": "segment",
  "classes": ["caoyu", "..."],
  "instances": [
    {
      "classId": 7,
      "className": "qingdaofu",
      "score": 0.93,
      "box": [x1, y1, x2, y2],
      "mask": {
        "format": "polygon",
        "points": [[x1, y1], [x2, y2], "..."]
      }
    }
  ]
}
```

约定：

- 坐标统一用原图像素坐标（不是 640 模型输入坐标）；由推理服务负责缩放回原图；
- 多边形与框可同时输出；下游按需求取用；
- 没有标定时仍不输出厘米/真实体积；
- mask 只是分割结果，不等于健康状态；活死判断仍由 `cls` 独立完成；
- 结果文件按 job/attempt 隔离，不覆盖历史。

## 8. 风险与后续

- **数据仅 train**：切分是自建版本，必须记录 seed/哈希，不能把结果与官方 val 对比；
- **类别极度不均衡**：0 类 3 实例、9 类 18 实例，val/test 无覆盖；需要补数据或做加权/分层采样；
- **来源与授权**：CC BY 4.0；发布模型卡/报告时保留 Roboflow 来源和许可；原始数据不二次分发；
- **标注质量未知**：需要抽样可视化检查多边形是否贴合、是否有漏标/错标；
- **det 与 seg 的关系**：两个模块独立训练；业务侧以后若要同时使用，由推理服务组合结果，不在训练层耦合；
- **本机无 GPU**：正式实验必须在有 CUDA 的机器上跑，不能拿 CPU smoke 当效果。

## 9. 验收标准

1. `python training/control/run.py --list` 含 `seg`，`describe` 返回 owner 刘浩洋、协作潘禹恒、task segment；
2. `--module seg --action dry-run` 通过，类别/路径/权重任务一致；
3. `prepare_fish12_seg.py --dry-run` 校验 2857 图像/3164 实例，切分可复现；
4. `training/tests/test_module_contract.py` 与 seg 单测通过；
5. 设计文档、dataset registry、skill、工作报告齐全；
6. 原始数据/权重/runs 不进 Git；只提交代码、配置、文档与登记。

## 10. 关联设计

- [模型训练/图像识别总模块](./model-image-understanding.md)
- [十类鱼种目标检测（det）](./fish-species-detection.md)
- [活鱼死鱼二分类（cls）](./live-dead-classification.md)
- [水下数据（underwater）](./underwater-data-processing.md)
- [模型训练策略](./model-training-strategy.md)
