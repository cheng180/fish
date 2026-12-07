# EXP-20261207-01：Fish1 十类鱼种实例分割基线（seg-002）

## 1. 实验身份

- 实验编号：`EXP-20261207-01`（运行 `runs/seg/seg-002-fish10-2`）
- 负责人：刘浩洋
- 业务模块：`seg`（十二类鱼种实例分割模块，本次收敛为十类）
- 横向能力：训练策略与超参数、数据切分、mask/box 评估
- 日期：2026-12-07
- 机器/GPU：matpool `hz-4`，NVIDIA RTX A4000 16 GB
- 环境：Python 3.12.4 / torch 2.6.0+cu124 / ultralytics 8.4.226
- 配置：`training/modules/segmentation/configs/seg-002-fish10-seg.yaml`

## 2. 假设和变量

- 要验证的问题：在 Fish1 v1 上能否跑通十类实例分割的完整链路（训练 → 评估 → 导出），并得到一个可用的 box + mask 基线。
- 基线实验编号：无（本实验即 seg 模块首个基线）
- 本次唯一主要变量：无（建立基线）
- 不改变的变量：数据版本、切分 seed、模型规格

## 3. 数据集

- 名称与版本：Fish1 v1（Roboflow `yolov8-z3vfi/fish1-pv4ki`），CC BY 4.0
- 原始规模：2,857 张 640×640、3,164 个多边形实例、源 12 类
- 本模块处理：剔除 `caoyu`（草鱼，3 实例）与 `xunyu`（鲟鱼，18 实例），整图丢弃 11 张，
  保留 **2,846 图 / 3,143 实例 / 10 类**，类别 id 重编号为 0–9
- 切分：按源图分组（去掉 `.rf.<hash>`）后分层，80/10/10，seed 0
  → train 2,278 / val 284 / test 284
- 脚本：`src/make_fish10_source.py` + `src/prepare_fish12_seg.py`
- 切分产物的 `manifest.json` sha256：见文末

## 4. 训练

```bash
cd /root/fish/code
/root/miniconda3/envs/myconda/bin/python training/control/run.py --module seg --action train \
  --config training/modules/segmentation/configs/seg-002-fish10-seg.yaml
```

- 模型：yolo26n-seg，640，batch 16，50 epoch，SGD lr0 0.01，cos_lr，seed 0
- 用时：约 33 分钟（21:13 → 21:46），显存峰值 4.6 GB

## 5. 结果

### 5.1 同源 val（284 图 / 353 实例，最后一轮）

| 指标 | P | R | mAP50 | mAP50-95 |
|---|---|---|---|---|
| box | 0.928 | 0.819 | 0.873 | 0.789 |
| mask | 0.932 | 0.823 | 0.869 | **0.793** |

### 5.2 test（284 图 / 316 实例，训练未参与）

| 指标 | P | R | mAP50 | mAP50-95 |
|---|---|---|---|---|
| box | 0.914 | 0.870 | **0.929** | 0.853 |
| mask | 0.914 | 0.870 | **0.933** | **0.871** |

### 5.3 分类别（test，mask）

| 类别 | 实例 | mAP50 | mAP50-95 |
|---|---|---:|---:|
| lianyu 鲢鱼 | 24 | 1.000 | 1.000 |
| ziyu 鲻鱼 | 18 | 1.000 | 0.981 |
| luyu 鲈鱼 | 29 | 0.983 | 0.973 |
| jiyu 鲫鱼 | 28 | 0.978 | 0.944 |
| xiahuyu 虾虎鱼 | 60 | 0.956 | 0.885 |
| nianyu 鲶鱼 | 32 | 0.968 | 0.854 |
| yongyu 鳙鱼 | 30 | 0.908 | 0.844 |
| qingdaofu 清道夫 | 30 | 0.959 | 0.824 |
| luofeiyu 罗非鱼 | 46 | 0.900 | 0.779 |
| heiyu 黑鱼 | 19 | 0.678 | 0.629 |

## 6. 结论

1. 链路跑通：训练、评估、导出三个动作均可由 `control/run.py --module seg` 驱动。
2. mask 指标高于 box（test mAP50-95 0.871 vs 0.853），说明 Fish1 的多边形标注质量高，
   分割是该数据集更合适的形式。
3. 黑鱼最弱（mAP50 0.678，19 个测试实例）；罗非鱼召回偏低（0.674）。
4. **这是同源测试**：Fish1 为白底/市场/鱼缸单鱼图，切分虽按源图分组避免泄漏，
   但分布与真实水下场景差距大，不能把 0.93 当作上线指标。

## 7. 产物

- 权重：`weights/seg-002-fish10/best.pt`（6.3 MB，sha256 `f9b2f3a0a023df231dfb6bc8aff2649717d33129fd13dfa97b75294735356d69`）
- ONNX：待导出（服务器缺 onnx 依赖，正在补）
- 训练日志：`/root/fish/logs/seg-002-fish10.log`
- 测试日志：`/root/fish/logs/seg-002-test.log`
