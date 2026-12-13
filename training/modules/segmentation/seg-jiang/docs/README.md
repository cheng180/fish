# `seg-jiang` 实验记录

每个实验一份 Markdown，建议命名：

```text
docs/EXP-<NNN>-<short>.md
```

至少写：

1. 目标与假设（只改一个主要变量）；
2. 数据版本、split manifest sha256、seed；
3. 配置路径与关键超参；
4. 训练环境（GPU/CUDA/依赖版本）；
5. val/test 的 box + mask 指标，按类拆；
6. 和 `seg-002-fish10` 的同数据对比；
7. 失败案例与回退原因；
8. 产物路径、ONNX sha256、MinIO `artifactUri`；
9. 下一步。

合并前把正式记录迁到 `docs/model/EXP-NNN-*.md`，本目录可保留图和草稿。
