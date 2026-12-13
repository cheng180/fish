---
name: fish-model-management
description: Use when registering, versioning, uploading, selecting or retiring Fish Farm model artifacts. Covers modelId/displayName, model.card.json, MinIO fish-models storage, GitHub copy, worker/API deployment, model selection UX and rollback.
---

# Fish Farm 模型资产管理（`fish-model-management`）

所有模型（seg / det / cls）都必须按本 skill 管理。目标：

1. 训练产物有唯一 `modelId` 和可读 `displayName`；
2. 模型卡、权重、哈希、数据集和指标能对上；
3. 生产环境直接从 MinIO 拉取，不再每次人工上传服务器；
4. GitHub 保留一份小体积 ONNX 和模型卡，方便复现和评审；
5. 测试/生产可明确选择哪个模型，避免“默认模型偷偷换掉”。

---

## 1. 命名

### modelId

```text
<task>-<owner>-<short>-<YYYYMMDD>
```

示例：

```text
seg-jiang-uw-20261220
seg-jiang-loss-20261222
det-cheng-yolo26-20261210
cls-pan-grouped-20261208
```

- 只用小写字母、数字、连字符；
- 日期是实验完成/导出日期，不是训练开始日期；
- 同一 modelId 不覆盖，新优化开新 id。

### displayName

面向测试/业务人员：

```text
<短名> · <优化点> · <日期> · <关键指标>
```

示例：

```text
seg-jiang · 水下退化增强 · 2026-12-20 · mask mAP50 0.95
seg-002-fish10 · 十类基线 · 2026-12-07 · mask mAP50 0.93
```

不要用 `best_final_v2_new` 这类无法解释的名字。

---

## 2. 目录与文件

```text
training/modules/<task>/weights/<modelId>/
├─ best.pt
├─ best.onnx
├─ model.card.json
└─ README.md
```

个人实验（如 `seg-jiang`）可以放在：

```text
training/modules/segmentation/seg-jiang/weights/<modelId>/
```

文件要求：

| 文件 | 要求 |
|---|---|
| `best.pt` | 训练权重，记录 sha256；大文件按规则入库 |
| `best.onnx` | 部署权重，记录 opset/输入尺寸/sha256 |
| `model.card.json` | 必须包含 modelId/displayName/classes/metrics/artifactUri |
| `README.md` | 模型用途、指标、限制、复现命令 |

---

## 3. MinIO：生产唯一来源

- Endpoint：`http://47.99.72.89:9000`
- Bucket：`fish-models`
- 路径：

```text
models/<task>/<modelId>/best.onnx
models/<task>/<modelId>/model.card.json
```

上传：

```powershell
$env:MINIO_ENDPOINT = "http://47.99.72.89:9000"
$env:MINIO_ACCESS_KEY = "cheng"
$env:MINIO_SECRET_KEY = "<你的密钥>"
pwsh scripts/upload-model-minio.ps1 `
  -ModelId "seg-jiang-uw-20261220" `
  -Onnx "training/modules/segmentation/seg-jiang/weights/seg-jiang-uw-20261220/best.onnx" `
  -Card "training/modules/segmentation/seg-jiang/weights/seg-jiang-uw-20261220/model.card.json"
```

脚本会打印 sha256 和最终 `artifactUri`，写回模型卡。

规则：

- 生产/测试环境只从 MinIO 拉，不从聊天、网盘或本地临时目录取；
- minio 密钥只放环境变量/CI secret，不提交；
- 上传后必须校验对象大小和 sha256；
- 不在服务器上手工 `scp` 模型作为长期方案。

---

## 4. GitHub 留一份

- `model.card.json` 必须随仓库提交；
- `best.onnx` ≤ 20 MB 可直接入库；超过 20 MB 用 Release 资产或 Git LFS，**不要硬塞普通 Git**；
- `.gitignore` 默认忽略 `*.pt/*.onnx`，入库用 `git add -f` 并在 PR 说明原因；
- 不提交原始数据集、`runs/`、大视频。

---

## 5. 选择与上线

### 当前状态

- 管理后台已有 `model_versions` 表和 `/api/v1/admin/model-versions` 接口；
- 工作台**还没有**模型下拉选择，创建任务目前使用默认模型；
- worker 目前只加载一个 `MODEL_PATH`，不会按任务切换权重。

### 目标流程

1. 管理员登记模型：`name`、`version`、`displayName`、`artifactUri`、`sha256`、`metrics`；
2. 测试工作台创建任务时选择 ACTIVE 模型；
3. worker 按 `modelVersion` 解析 MinIO 对象，下载/缓存到 `/models/<modelId>.onnx`；
4. 任务记录实际 modelId，报告展示 displayName；
5. 只有 `isDefault` 的模型用于生产默认任务；测试模型不自动转正。

详见 `docs/model/model-selection-and-testing.md`。

---

## 6. 检查单

- [ ] modelId/displayName 合规
- [ ] `model.card.json` 完整，classes 顺序与训练一致
- [ ] pt/onnx sha256 与文件一致
- [ ] ONNX 已上传 MinIO，`artifactUri` 已填
- [ ] GitHub 有模型卡 + 小体积 ONNX
- [ ] val/test 指标真实，写了失败案例/限制
- [ ] 已追加 `docs/model/model-registry.md`
- [ ] 测试通过后才允许设为默认生产模型
- [ ] 旧模型 RETIRED 而不是直接删除
