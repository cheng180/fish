# 十类鱼种实例分割（seg）· 模块详细设计

- 模块：Web/模型训练 / 实例分割
- 功能模块：`seg`（`training/modules/segmentation/`）
- 主责：刘浩洋；协作：潘禹恒
- 数据集：Fish1 v1（Roboflow `yolov8-z3vfi/fish1-pv4ki`，CC BY 4.0）
- 当前部署模型：`seg-002-fish10`（YOLO26n-seg，ONNX 640 输入，10 类）
- 关联需求：在 `det` 十类检测之外提供鱼种实例分割；输出框 + 掩码/多边形，供推理服务、报告和结果视频使用。
- 对应技能：`skills/deep-learning/fish-segmentation/SKILL.md`

## 1. 目标与非目标

### 目标

1. 维护一个自包含的 `seg` 训练模块，与 `det` 同构：独立目录、只暴露 `api.py`、由 `training/control/run.py` 调度；
2. 使用 YOLO26-seg 训练 **十类**鱼种实例分割（Fish1 v1 去掉 caoyu/xunyu 后收敛）；
3. 对 Fish1 v1 做格式/类别校验，按源图分组生成可复现的 train/val/test；
4. 评估同时报告 box 与 mask 的类别级指标，不只报总体 mAP；
5. 为推理契约定义 mask/多边形输出和 model-service 的模型资产规范；
6. 保留数据集来源、许可证、统计、已知限制和模型卡。

### 非目标

- 不在本模块做逐帧推理、结果视频渲染和网页展示（`services/model-service` / `apps/web`）；
- 不与 `det` 共用类别字典：det 与 seg 各自维护 `labels.py`，类别集不同；
- 不把 Fish1 原始图片/标签、权重或 run 产物提交进 Git（`seg_pan` 的权重是用户明确要求入库的特例，按模型卡规范登记）；
- 不在训练层耦合 cls 活死判断；健康状态由 `cls` 独立负责。

## 2. 数据集

| 项 | 值 |
|---|---|
| 名称 | Fish1 v1（Roboflow workspace `yolov8-z3vfi`，project `fish1-pv4ki`） |
| URL | <https://universe.roboflow.com/yolov8-z3vfi/fish1-pv4ki> |
| 许可证 | **CC BY 4.0**（保留 Roboflow/上游署名与许可说明） |
| 本地原始目录 | `D:/deepfish/数据集/Fish1.v1i.yolo26`（只读，不入 Git） |
| 原始规模 | 2857 张图像 / 3164 个实例 / 源 12 类；640×640；YOLO26 分割多边形 |
| 原始划分 | 只有 `train`，无官方 valid/test；必须自建可复现切分 |
| 当前方式 | `make_fish10_source.py` 去掉 caoyu/xunyu 并重编号为 0–9，再由 `prepare_fish12_seg.py` 切分 |

### 2.1 当前十类（顺序即 YOLO 类别 id）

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

类别顺序以 `fish_train/labels.py` 和切分后 `data.yaml` 为准，禁止按字母序重排。源数据中的 caoyu（3 实例）/xunyu（18 实例）因 val/test 无覆盖被剔除，不能把“无覆盖”当 0 分。

### 2.2 当前切分

- **SEG-002 主基线**：`fish10-seg`，按源图分组，train 2278 / val 284 / test 284，2846 图 / 3143 实例；
- **潘禹恒 `seg_pan` 审计版**：先去重（约 6% 重复图），再按源图分组成 `split-grouped`，train 2277 / val 283 / test 286；用于 E0/E1 对照；
- 上游“按源图分组”在 Roboflow `.rf.<hash>` 逐图唯一时近似随机切分，SEG-002 的 test 中约 10.6% 与训练同源；`seg_pan` 报告已量化这部分泄漏，结论是影响约 1.1pp，SEG-002 的 0.933 基本可信但不能和 seg_pan 的 286 张 test 直接横向比较；
- `seg_pan` 另生成 `split-grouped-det`（多边形转框）和 `split-random`（复现上游），只作对照。

生成命令：

```powershell
# 1) 12 类源 → 10 类源
python training/modules/segmentation/src/make_fish10_source.py `
  --source "D:/deepfish/数据集/Fish1.v1i.yolo26" --out runs/seg/data/fish10-source --overwrite

# 2) 校验 + 按源图分组 80/10/10
python training/modules/segmentation/src/prepare_fish12_seg.py `
  --source runs/seg/data/fish10-source --out runs/seg/data/fish10-seg --overwrite
```

`prepare_fish12_seg.py` 是历史命名，当前输入已由 `make_fish10_source.py` 转成 10 类；脚本仍负责校验、分组、分层和 manifest 生成。

## 3. 代码结构

```text
training/modules/segmentation/
├─ api.py                         # 唯一对外接口（TITLE=十类鱼种实例分割）
├─ fish_train/                    # 本模块自带的 YOLO26-seg 框架副本
│  ├─ config.py                   #   task 支持 detect/segment；segment 必须配 -seg 权重
│  ├─ labels.py                   #   10 类契约（唯一真源）
│  ├─ engine/                     #   train/evaluate/export/run
│  └─ datasets/                   #   data.yaml 生成、源图分组
├─ configs/
│  ├─ seg-002-fish10-seg.yaml      #   十类主基线
│  ├─ seg-003-fish10-crops.yaml    #   裁剪数据对照（负结果）
│  └─ seg-004-fish10-all-aug.yaml  #   全增强对照（负结果）
├─ src/
│  ├─ make_fish10_source.py       #   12 类源 → 10 类源
│  ├─ make_crop_dataset.py        #   按 mask 外接框裁剪（SEG-003）
│  └─ prepare_fish12_seg.py       #   校验 + 80/10/10 切分
├─ weights/
│  └─ seg-002-fish10/             #   best.pt + best.onnx + model.card.json
├─ seg_pan/                       #   潘禹恒水下退化增强支线（独立目录，不改现有文件）
│  └─ seg_pan/
│     ├─ docs/工作报告.md
│     ├─ scripts/                 #   审计、去重分组、退化增强、训练/评估
│     └─ weights/                 #   E0/E1/L0 + model.card.json
└─ README.md
```

`fish_train` 是自包含副本，不 import `det`/`cls` 的框架；`seg_pan/` 是个人实验目录，不影响 `api.py` 和主训练路径。

## 4. 接口（`api.py`）

```python
MODULE = "seg"
TITLE = "十类鱼种实例分割"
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

## 5. 配置与训练

基线：`configs/seg-002-fish10-seg.yaml`

- `task: segment`，`model.weights: yolo26n-seg.pt`，`imgsz: 640`；
- `data.root: /root/fish/data/fish10-seg`（先运行数据准备）；
- `data.classes` 与 `labels.py` 完全一致（10 类）；
- 50 epoch，batch 16，SGD lr0 0.01，cos_lr，close_mosaic 0，mosaic/copy_paste 0；
- 输出 `runs/seg/seg-002-fish10/`；正式实验固定 seed、数据版本和 GPU；
- CPU smoke 只能证明链路，不作为效果结论。

`task=segment` 时配置校验要求 `model.weights` 文件名带 `-seg`；检测权重不能误用于本模块。

## 6. 评估口径

1. 总体 + 类别级 **box** mAP50 / mAP50-95 / P / R；
2. 总体 + 类别级 **mask** mAP50 / mAP50-95 / P / R；
3. 每类样本量、val/test 覆盖；黑鱼等弱类单独看；
4. 场景分层：小目标、遮挡、密集鱼群、贴边、反光、浑浊、低照度；
5. mask 边界质量：mask IoU、漏分割、粘连、毛刺、框对但 mask 不贴合；
6. 速度/显存/权重 SHA256/固定样例（原图 + 预测 mask 叠加）必须记录；
7. smoke 只证明链路通，不能当效果结论。

当前 SEG-002（同源 test 284 图 / 316 实例）：

| split | box mAP50 | box mAP50-95 | mask mAP50 | mask mAP50-95 |
|---|---|---|---|---|
| val | 0.873 | 0.789 | 0.869 | 0.793 |
| test | 0.929 | 0.853 | 0.933 | 0.871 |

同源 test 不代表真实水下场景；3.MP4 上类别塌缩、漏检说明域偏移，需按 Playbook 补真实数据。

### 6.1 已完成的受控实验

| 实验 | 唯一变量 | 结果 | 结论 |
|---|---|---|---|
| SEG-003 | 训练集换纯裁剪块（3141 块） | mask mAP50 0.840/0.866；box mAP50-95 0.54~0.56 | **负结果**，尺度分布倒挂 |
| SEG-004 | 原数据 + 全增强 | mask mAP50 0.931/0.949；相对基线 −0.002/+0.016 | **落在种子噪声内**（mask mAP50 ±0.02） |
| Pan E0/E1 | 加水下退化副本 strength 0.6 | T3（训练未见强度 1.0）mask50 0.8874→0.9539（+6.65pp）、召回 +15.27pp；T3 mask50-95 0.7747→0.8851 | **正结果**，但样本量翻倍因素未完全排除 |

Pan 的 E1 只提供 `best.pt`，接入 model-service 前需导出 ONNX；E0/E1/L0 的模型卡和指标见 `seg_pan/seg_pan/weights/INDEX.md`。

## 7. 推理输出边界（后续 model-service 使用）

分割推理结果在检测契约上扩展，不改变已有字段语义：

```json
{
  "schemaVersion": "seg-1.0",
  "task": "segment",
  "instances": [
    {
      "classId": 7,
      "className": "xiahuyu",
      "score": 0.93,
      "box": [x1, y1, x2, y2],
      "mask": { "format": "polygon", "points": [[x1, y1], ["..."]] }
    }
  ]
}
```

约定：

- 坐标统一用原图像素坐标，由推理服务负责缩放回原图；
- 多边形与框可同时输出；
- 没有标定时不输出厘米/真实体积；
- mask 只是轮廓，不等于健康状态；活死判断仍由 `cls` 完成；
- 结果视频在 mask 存在时用半透明掩码 + 鱼种标签，框只作 fallback；
- 结果文件按 job/attempt 隔离。

## 8. 模型资产与模型选择

当前仓库的模型资产：

| 模型 | 类型 | 文件 | 用途 |
|---|---|---|---|
| `seg-002-fish10` | seg 十类 | pt + onnx + model.card | 当前线上默认 |
| `exp22-fish1-E0-grouped` | seg 十类 | pt + model.card | 去重分组基线 |
| `exp22-fish1-E1-grouped-uw06` | seg 十类 | pt + model.card | 浑水场景候选；需导出 ONNX |
| `exp22-fish1-L0-lhy-random` | seg 十类 | pt + model.card | 复现上游随机切分，不是候选 |
| `det-008-yolo26m` | det 十类 | pt + README | 跨源最终选型；需导出 ONNX |

后端模型选择（待实现）：扫描 `training/modules/**/weights/*/model.card.json`，在任务创建时选择 modelId 并展示名称/类型/指标/数据口径/限制；模型卡是唯一元数据来源，不能在前端手写指标。

## 9. 风险与后续

- **数据来源与许可**：Fish1 是网络图/标本照，不代表养殖现场；CC BY 4.0，发布模型卡保留来源；
- **同源指标与现场差距**：SEG-002 test 0.871 mask50-95，但 3.MP4 上类别塌缩；不能把同源数当生产质量；
- **切分口径**：SEG-002 的随机切分有约 10.6% 同源重叠；Pan 的 grouped split 已量化泄漏约 1.1pp，后续统一使用 grouped 口径；
- **小目标/尺度**：原数据鱼体占画幅中位数 59%，纯裁剪导致 SEG-003 失败；需要混合尺度训练；
- **水下退化增强**：E1 是正结果，但样本量翻倍、单 seed、合成退化，不等于真实浑水；需要真实水下数据验证；
- **类别**：黑鱼/弱类仍需补数据；不先加 CBAM/SWA 等无证据结构；
- **模型部署**：seg_pan/det-008 只有 pt，需补 ONNX 导出和哈希后才能进 model-service。

## 10. 验收标准

1. `python training/control/run.py --list` 含 `seg`，`describe` 返回十类、owner 刘浩洋、协作潘禹恒、task segment；
2. `--module seg --action dry-run` 通过，类别/路径/权重任务一致；
3. 数据准备：`make_fish10_source.py` → `prepare_fish12_seg.py` 可复现，12 类源校验无残留；
4. `training/tests/test_module_contract.py`、`test_seg_labels.py` 通过；
5. 新实验有 `docs/model/EXP-*.md`、工作报告和 PNG 证据；
6. 权重有 `model.card.json`、SHA256 和 ONNX（部署模型）；
7. 原始数据/权重/runs 不入库（`seg_pan` 例外按模型卡登记），来源和 CC BY 4.0 已记录。

## 11. 关联设计

- [模型训练/图像识别总模块](./model-image-understanding.md)
- [十类鱼种目标检测（det）](./fish-species-detection.md)
- [活鱼死鱼二分类（cls）](./live-dead-classification.md)
- [水下数据（underwater）](./underwater-data-processing.md)
- [模型训练策略](./model-training-strategy.md)
- [模型优化 Playbook](../../model/model-optimization-playbook.md)
