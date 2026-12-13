# EXP-006 seed0 结果摘要

| 项 | 值 |
|---|---|
| 模型 ID | `cls-exp006-seed0` |
| val mAP50 / mAP50-95 | 0.9460 / **0.7093** |
| test mAP50 / mAP50-95 | 0.9258 / **0.6525** |
| val 分类别 mAP50-95 | `live_fish` 0.6589 / `dead_fish` 0.7597 |
| test 分类别 mAP50-95 | `live_fish` 0.6403 / `dead_fish` 0.6647 |
| 工作点阈值（val） | dead 0.40 / live 0.35 / 采集下限 0.10 |
| 工作点 dead P / R | 0.9450 / 0.9347 |
| val dead 误报 | 35 |
| 训练耗时 | 50.8 分钟（T4，40 epoch） |

详细结论见 `docs/model/EXP-006-training-variance.md`，
权重与部署产物见 `training/modules/classification/weights/cls-exp006-seed0/`。
