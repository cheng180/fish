# 模型选择与测试工作台（需求 / 现状 / 落地设计）

## 1. 现在能不能选模型？

**还不能。**

当前状态：

- 管理后台有 `model_versions` 表和 `/api/v1/admin/model-versions` 接口，可登记模型、设默认、退役；
- 工作台 `/upload` 创建视频任务时只带 `videoId`，没有模型下拉框；
- API 用 `DEFAULT_MODEL_VERSION` 或默认模型解析 `modelVersion`；
- worker 只加载启动时固定的 `MODEL_PATH`，不会按任务切换权重。

所以现在测试视频只能用当前部署的默认模型，不能在同一工作台选择 `seg-002` / `seg-jiang` / 其他优化版本。

本文件是这部分功能的正式需求与落地设计；实现前不要在工作台展示“可选模型”的假下拉框。

---

## 2. 目标体验

### 2.1 工作台选择

视频工作台增加「测试模型」下拉：

```text
默认生产模型（seg-002-fish10 · 十类基线 · 2026-12-07 · mask mAP50 0.933）
seg-jiang · 水下退化增强 · 2026-12-20 · mask mAP50 0.95（测试）
seg-jiang · 损失优化 · 2026-12-22 · mask mAP50 0.94（测试）
```

每项显示：

- `displayName`（人话）；
- `modelId`；
- 状态：默认 / 测试 / 已退役；
- 关键指标（mask mAP50 / mAP50-95）；
- 数据集版本 + 限制。

默认选中 `isDefault=true` 的生产模型；用户可主动切到测试模型。

### 2.2 任务详情

任务详情、报告、任务列表都要显示：

```text
模型：seg-jiang · 水下退化增强 · 2026-12-20
modelId：seg-jiang-uw-20261220
数据集：Fish1 v1 / fish10-seg / manifest <sha256>
```

不能只显示 `default`。

### 2.3 管理后台

管理员可以：

- 新建模型版本（`name/version/displayName/task/classes/artifactUri/sha256/metrics`）；
- 设默认（同一时间只有一个）；
- 退役（不删除，保留历史任务可追溯）；
- 查看模型卡和 MinIO 对象路径。

---

## 3. API 设计

### 3.1 可选模型列表

```http
GET /api/v1/model-versions?task=segment
Authorization: Bearer <token>
```

返回 ACTIVE + 当前默认，不返回 RETIRED；字段：

```json
{
  "items": [
    {
      "id": "...",
      "modelId": "seg-jiang-uw-20261220",
      "displayName": "seg-jiang · 水下退化增强 · 2026-12-20 · mask mAP50 0.95",
      "task": "segment",
      "status": "ACTIVE",
      "isDefault": false,
      "dataset": "fish10-seg",
      "metrics": { "maskMap50": 0.95 },
      "artifactId": "minio://fish-models/models/seg/seg-jiang-uw-20261220/best.onnx"
    }
  ]
}
```

管理接口保持 `/api/v1/admin/model-versions`，普通用户只读可选列表。

### 3.2 创建分析任务

```http
POST /api/v1/analysis-jobs
{
  "videoId": "...",
  "modelVersion": "seg-jiang-uw-20261220"
}
```

- 不传：使用默认生产模型；
- 传了但模型不存在/已退役/任务类型不匹配：422/409，不能静默回退默认；
- 任务表保存 `modelVersion` + `modelDisplayName` + `modelArtifactUri` + `modelSha256`；
- worker claim 返回这些字段。

---

## 4. worker 路由

当前 worker 只读 `MODEL_PATH`。目标：

1. claim 到任务后，按 `modelArtifactUri` 找本地缓存：
   - `/models/<modelId>.onnx` 已存在且 sha256 匹配 → 直接用；
   - 不存在 → 从 MinIO 下载到临时文件，校验 sha256，原子 rename；
2. 每个模型一个 `InferenceSession` 缓存（LRU，最多 2 个），避免每任务重复加载；
3. 下载失败 → 任务 FAILED，错误码 `MODEL_ARTIFACT_UNAVAILABLE`，不回退默认模型；
4. 模型卡/类别顺序不一致 → 拒绝，不能拿错类别表硬跑。

环境变量：

```ini
MODEL_CACHE_DIR=/models
MODEL_MINIO_ENDPOINT=http://127.0.0.1:9000
MODEL_MINIO_BUCKET=fish-models
MODEL_MINIO_ACCESS_KEY=...
MODEL_MINIO_SECRET_KEY=...
```

---

## 5. 模型命名与展示

沿用 `fish-model-management` skill：

```text
modelId:    seg-jiang-uw-20261220
displayName: seg-jiang · 水下退化增强 · 2026-12-20 · mask mAP50 0.95
```

要求：

- `displayName` 写“做了什么优化 + 日期 + 关键效果”，不写 `best`/`final`；
- 指标必须来自该模型卡，不能手填；
- 测试模型必须带 `（测试）` 或状态徽章，避免误当生产；
- 退役模型保留，历史任务仍可解析展示。

---

## 6. 验收

- [ ] 工作台能列出默认 + 测试模型，显示 displayName/指标；
- [ ] 创建任务能带 `modelVersion`，任务详情显示 modelId/displayName；
- [ ] 选择退役模型返回明确错误；
- [ ] worker 能按任务下载/缓存不同模型，任务结果记录实际 modelId；
- [ ] 默认模型与测试模型隔离，测试模型不自动转正；
- [ ] 不传模型时行为与当前一致（默认生产）；
- [ ] 断网/模型缺失时任务 FAILED，不静默用旧模型。

## 7. 分阶段

1. **P0（文档）**：命名/选择/测试规则先落地，本文 + model-management skill；
2. **P1（只读列表）**：加 `GET /model-versions`，工作台只显示默认模型信息；
3. **P2（可选测试）**：任务带 modelVersion；worker 支持按模型文件路由；
4. **P3（管理闭环）**：模型卡、MinIO、转正/退役和报告展示全打通。

## 8. 当前实现进度（2026-12-13）

已完成：

- `GET /api/v1/model-versions?task=segment`（登录用户，只返回 ACTIVE，默认模型排前）；
- 返回值带 `displayName = name · version`；
- API 启动 seed 会登记默认 `seg-002-fish10:v0.1`，并设置 `isDefault=true`；
- 创建任务如果显式传 `modelVersion`，会校验 ACTIVE + 分割任务，不存在返回 `MODEL_VERSION_NOT_FOUND`。

尚未完成：

- 工作台模型下拉（前端）；
- worker 按任务加载不同 ONNX；
- 模型管理后台的 displayName/模型卡编辑；
- 报告展示 displayName（目前仍展示 modelVersion 字符串）。

因此**现在仍然只能安全使用默认模型**；不要在工作台把其他模型暴露成“可选”，直到 P2 worker 路由完成。

