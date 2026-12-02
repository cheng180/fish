# detection/src（本模块专属实现）

放**鱼种检测专属**的代码，例如：

- 数据转换（按本模块选定的数据集把标注转成 YOLO 格式，含类别映射与校验）
- 框后处理（NMS 参数、小目标合并、跨帧去重前的过滤）
- 误检/漏检分析（混淆矩阵、容易混淆品种的专项统计）
- 类别级指标汇总（十类分别的 P/R/mAP）

不放通用训练逻辑：配置、训练/评估/导出循环在本模块自己的 `fish_train/` 里，
数据通用工具（源图分组、`data.yaml` 生成）在 `fish_train/datasets/` 里。

数据来源**由本模块负责人自行确定**，转换脚本落地后同步更新
`modules/detection/README.md` 与 `docs/datasets/dataset-registry.md`。
