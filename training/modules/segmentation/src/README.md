# segmentation/src（本模块专属实现）

- `prepare_fish12_seg.py`：校验 Fish1 v1 的 YOLO 分割标签，按源图分组做 80/10/10
  切分，生成 `data.yaml` + `manifest.json`；原始数据不进入仓库。

不放通用训练逻辑：配置、训练/评估/导出循环在本模块自己的 `fish_train/` 里，
数据通用工具（源图分组、`data.yaml` 生成）在 `fish_train/datasets/` 里。

数据来源、许可证和统计同步登记在 `docs/datasets/dataset-registry.md`，
命令与结果写进 `docs/model/EXP-NNN-*.md`。
