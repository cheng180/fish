# `seg-jiang` 权重目录

模型文件放在：

```text
weights/<modelId>/
├─ best.pt
├─ best.onnx
├─ model.card.json
└─ README.md
```

规则：

- `<modelId>` 格式：`seg-jiang-<优化短名>-<YYYYMMDD>`；
- ONNX 必须上传 MinIO：`fish-models/models/seg-jiang/<modelId>/best.onnx`；
- 同一份 ONNX + `model.card.json` 在 GitHub 留一份（≤20 MB 可直接入库，超过走 Release/LFS）；
- `.gitignore` 默认忽略 `*.pt/*.onnx`，入库需 `git add -f` 并在 PR 说明；
- 不要提交 `runs/`、原始数据和大视频。

当前目录为占位；姜翰镇完成第一轮训练后按 `README.md` 建 `<modelId>/`。
