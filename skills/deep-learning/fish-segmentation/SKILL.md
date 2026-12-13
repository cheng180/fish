---
name: fish-segmentation
description: Use for Fish1 v1 ten-class fish instance segmentation: dataset validation/splitting, YOLO26-seg configs, mask/box metrics, ONNX export, experiment records, and the segmentation module contract. Load when working on the seg module (owner Liu Haoyang, collaborator Pan Yuheng).
---

# 十类鱼种实例分割（`seg`）工作说明

本 skill 只负责 **实例分割模块**，不要用它替代检测（`det`）或活死二分类（`cls`）。
主责：**刘浩洋**；协作：**潘禹恒**。主责可变，以 Issue/PR 为准。

## 1. 模块位置与边界

```text
training/modules/segmentation/
├─ api.py                     # 唯一对外入口
├─ fish_train/                # 本模块自带的 YOLO26-seg 框架副本
├─ configs/seg-002-fish10-seg.yaml
├─ src/make_fish10_source.py + prepare_fish12_seg.py  # 12→10 类校验/切分
├─ seg_pan/seg_pan/             # 潘禹恒水下退化增强支线与权重
├─ README.md
```

- 任务：`task: segment`；权重必须使用 `yolo26n-seg.pt` / `yolo26n-seg.yaml`；
- 输出：框 + mask/多边形；
- 模块之间不 import：训练调度只通过 `training/control/run.py` 调用 `api.py`；
- 不改其他模块目录；框架问题只改自己的 `fish_train`，跨模块同步先开 Issue。

## 2. 分支、配置、结果

- 分支：`train/seg-<短名>`，从最新 `main` 开，PR 直对 `main`；
- 配置：`modules/segmentation/configs/seg-NNN-*.yaml`，一实验一文件；
- 结果：`runs/seg/<exp-id>/`（不入库）；
- 实验记录：`docs/model/EXP-NNN-<短名>.md`，写模块代号 `seg`；
- 数据版本登记：`docs/datasets/dataset-registry.md` 只追加；当前 10 类切分见新条目。

## 3. 数据集：Fish1 v1

- 来源：<https://universe.roboflow.com/yolov8-z3vfi/fish1-pv4ki>，导出 2026-12-07；
- 许可证：**CC BY 4.0**；对外报告/模型卡保留署名与来源；
- 本地原始目录：`D:/deepfish/数据集/Fish1.v1i.yolo26`；
- 2857 张 640×640，3164 个实例，YOLO26 分割多边形格式；
- **原始只有 train，没有官方 val/test**；必须用模块脚本切分，不能拿 train 当 val；
- 数据、权重、run 产物默认不得提交 Git；用户明确要求入库的 `seg_pan` 权重/模型卡按 `model.card.json` 规范登记为特例。

### 10 类（顺序固定）

`heiyu, jiyu, lianyu, luofeiyu, luyu, nianyu, qingdaofu, xiahuyu, yongyu, ziyu`
（黑鱼 / 鲫鱼 / 鲢鱼 / 罗非鱼 / 鲈鱼 / 鲶鱼 / 清道夫 / 虾虎鱼 / 鳙鱼 / 鲻鱼）

类别顺序以 `fish_train/labels.py` 和切分后的 `data.yaml` 为准，禁止按字母序重排。
源 12 类中的 caoyu（3 实例）/xunyu（18 实例）已被剔除；不能把它们当 0 分。

## 4. 数据准备

```powershell
python training/modules/segmentation/src/make_fish10_source.py `
  --source "D:/deepfish/数据集/Fish1.v1i.yolo26" `
  --out runs/seg/data/fish10-source --overwrite
python training/modules/segmentation/src/prepare_fish12_seg.py `
  --source runs/seg/data/fish10-source `
  --out runs/seg/data/fish10-seg --overwrite
```

脚本会：

1. 校验每个图像都有标签、类别 id 合法、坐标为成对归一化多边形、至少 3 个点；
2. 按源图键（去掉 `.rf.<hash>`）分组，避免同源图跨 split；
3. 按每组稀有主类分层，目标 80/10/10；
4. 分组 `<10` 的稀有类全部进 train，避免抽空稀有类；
5. 生成 `images/{train,val,test}`、`labels/{train,val,test}`、`data.yaml`、`manifest.json`。

先跑 `--dry-run` 看统计；不要跳过校验直接训练。切分后的 `manifest.json` 是实验记录的一部分。

## 5. 配置与训练

基线：`configs/seg-002-fish10-seg.yaml`

```powershell
python training/control/run.py --module seg --action describe
python training/control/run.py --module seg --action dry-run
# AutoDL/GPU
python training/control/run.py --module seg --action train --override train.device=0
# 本机无 GPU 只跑 smoke 时
python training/control/run.py --module seg --action train --override train.device=cpu --override train.epochs=1
```

要求：

- `task: segment` 与 `-seg` 权重必须匹配，配置校验会拒绝检测权重；
- 数据路径通过 `data.root` 指定；正式实验必须固定数据版本 + seed；
- 每次实验只改一个主要变量，记录命令、GPU/CUDA、依赖版本、数据集 manifest、权重 SHA256；
- CPU smoke 不能当效果结论。

## 6. 评估：box 和 mask 都要看

必须报告：

1. 总体 + 类别级 **box** mAP50 / mAP50-95 / P / R；
2. 总体 + 类别级 **mask** mAP50 / mAP50-95 / P / R；
3. 每类训练/验证样本量、val/test 覆盖情况；
4. 稀有类 caoyu/xunyu 单独写；无覆盖就写“无覆盖”，不能把缺失当 0；
5. 场景分层：小目标、遮挡、密集鱼群、贴边、反光、浑浊；
6. mask 边界质量：漏分割、粘连、毛刺、框对但 mask 不贴合；
7. 推理速度、显存、固定样例（原图 + 预测 mask 叠加）。

只报总体 mAP、只报 box 不报 mask、或用训练集指标冒充验证指标，都不算完成。

## 7. 输出契约（交给 model-service 时）

分割结果在检测结果上扩展，坐标回到原图像素：

```json
{
  "schemaVersion": "seg-1.0",
  "task": "segment",
  "instances": [
    {
      "classId": 7,
      "className": "qingdaofu",
      "score": 0.93,
      "box": [x1, y1, x2, y2],
      "mask": { "format": "polygon", "points": [[x1, y1], ["..."]] }
    }
  ]
}
```

- 多边形的坐标是原图像素，不是 640 输入坐标；
- mask 不等于健康状态；活死判断仍由 `cls` 负责；
- 无标定不输出厘米/真实体积；
- 结果按 job/attempt 隔离，不覆盖历史。

## 8. 常见坑

| 坑 | 处理 |
|---|---|
| 直接拿 train 当 val | 跑 prepare 脚本切分；记录 seed/manifest |
| 类别顺序按字母序猜 | 以 `labels.py` 和 `data.yaml` 为准，顺序不一致直接报错 |
| 检测权重 `yolo26n.pt` 配 `task: segment` | 用 `yolo26n-seg.pt`；配置会校验 |
| 只看总体 mAP | 必须按 10 类分别看 box/mask |
| caoyu/xunyu 指标为 0 就下结论 | 先看 val/test 是否有覆盖；没有就写“无覆盖” |
| 提交数据集/权重/runs | 数据集只登记；权重和 runs 不入库 |
| 直接改 det/cls 的框架 | 只改 seg 自己的 `fish_train`；跨模块先开 Issue |
| 把 mask 当健康结论 | mask 只表示实例轮廓；健康状态由 cls/业务规则判断 |

## 9. 验收清单

- [ ] 分支 `train/seg-*`，Issue/PR 写明主责刘浩洋、协作潘禹恒；
- [ ] 10 类顺序与 `fish_train/labels.py`、`data.yaml` 完全一致；
- [ ] prepare 脚本 dry-run/正式切分通过，manifest 有统计；
- [ ] `python training/control/run.py --module seg --action dry-run` 通过；
- [ ] `test_module_contract.py` 与 seg 单测通过；
- [ ] 实验记录包含命令、数据集版本、seed、GPU、box/mask 类别级指标；
- [ ] 报告有 PNG 验证截图（数据样例/标注可视化或评估图）；
- [ ] 数据集/权重/runs 未进 Git，来源和 CC BY 4.0 已记录。

## 10. 参考

- `docs/design/modules/fish-species-segmentation.md`
- `docs/datasets/dataset-registry.md`
- `training/modules/segmentation/README.md`
- `skills/required/fish-project-governance/SKILL.md`
- `skills/required/fish-documentation/SKILL.md`


## 个人工作区 seg-jiang（姜翰镇）

- 路径：`training/modules/segmentation/seg-jiang/`；
- 分支：`train/seg-jiang`；
- 先读该目录 `README.md`，按其数据准备/训练/导出/模型卡/MinIO 流程执行；
- 个人实验不得修改共享 `configs/`、`src/`、`fish_train/`。
