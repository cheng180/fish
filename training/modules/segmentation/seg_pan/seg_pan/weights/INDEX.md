# `seg_pan/weights` 模型索引

三个模型的 `model.card.json` 与上游 `weights/seg-002-fish10/model.card.json` **同一 schema**，
可直接被脚本扫出来：

```bash
ls training/modules/segmentation/**/weights/*/model.card.json
```

| 目录 | modelId | 训练数据 | 训练集 | 用途 | 可否对外报数 |
|---|---|---|---:|---|---|
| `exp22-fish1-E0-grouped/` | `exp22-fish1-E0-grouped` | 去重分组划分 · 原图 | 2277 | **基线**，与 E1 对照 | ✅ 可（作为无增强基线） |
| `exp22-fish1-E1-grouped-uw06/` | `exp22-fish1-E1-grouped-uw06` | 同上 + 退化 0.6 副本 | 4554 | **浑水场景首选** | ✅ 可（须带「合成退化」限定语） |
| `exp22-fish1-L0-lhy-random/` | `exp22-fish1-L0-lhy-random` | 上游随机切分复现 | 2278 | 核对上游流程 | ❌ **不可**，仅内部核对 |

## 关键指标速查（mask，`T*` 为同一批 286 张 test 图的三档水体）

| 模型 | T1 原图 | T2 退化 0.6 | T3 退化 1.0（训练未见） |
|---|---|---|---|
| E0 | mAP50 0.9699 / R 0.9132 | 0.9427 / 0.8915 | **0.8874 / 0.7637** |
| E1 | mAP50 0.9699 / R 0.9564 | 0.9640 / 0.9251 | **0.9539 / 0.9164** |
| L0 | 0.9913 / 0.9791 | 0.9806 / 0.9079 | 0.8998 / 0.8390 |

> L0 的 `T1_clean` 高达 0.9913，而它自己的随机切分 test 只有 0.9452 —— 这个差额就是
> 「随机切分的测试集与原图集大量重合」的直接证据，**不是 L0 更强**。

## 三条使用禁令

1. **不要拿这里的数去比上游 `seg-002-fish10` 的 test mAP50 0.933。** 测试集不同（去重后 286 张 vs 上游随机 284 张），尺子不同，数字不可通约。
2. **不要跨 `T1`/`T2`/`T3` 横向评判模型强弱。** 档位是「水体条件」不是「难度等级」，E1 在 T2 上见过、E0 没见过，这是设计而非优劣。
3. **不要把 T3 的 +6.65pp 说成「解决真实水下」。** 合成退化下鱼体轮廓始终清晰；真实浑水中小鱼退化成 20–40px 剪影时这套增强救不回来（见 EXP-20）。

## 只提供了 `best.pt`

没有 ONNX。需要部署或进 `model_service` 时自行导出：

```bash
python training/control/run.py --module seg --action export \
  --weights training/modules/segmentation/seg_pan/weights/exp22-fish1-E1-grouped-uw06/best.pt
```

导出后建议把 `bytes` / `sha256` 补进对应 `model.card.json` 的 `weights.onnx` 字段，与上游格式保持一致。
