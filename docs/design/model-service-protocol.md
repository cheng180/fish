# 模型服务任务协议（TypeScript API ↔ Python worker）

## 1. 分工边界

- **TypeScript API（`apps/api`）**：上传、元信息、任务状态机、权限、报告存储、产物下载鉴权、任务调度表。
- **Python worker（`services/model-service`，已实现）**：视频解码、抽帧、目标检测推理（矩形框）、叠加渲染、结构化结果与报告生成；跟踪与活死分类待后续权重/能力接入（报告里以 `uncertain` + `limitations` 标注）。实现说明见 `services/model-service/README.md` 与 `docs/design/modules/model-service-runtime.md`。

API 不内嵌 FFmpeg 和 PyTorch，也不写推理逻辑；worker 不直接连业务表做写操作，只通过本协议接口推进任务。这样模型组换权重、换预处理策略不影响业务后端发布。

## 2. 任务表与状态机

`analysis_jobs.status`：

```text
QUEUED ──claim──> RUNNING ──result(SUCCEEDED)──> SUCCEEDED
                      │
                      ├──result(FAILED)──> FAILED ──admin retry──> 新任务 QUEUED
                      └──租约过期──────> FAILED (LEASE_EXPIRED)
QUEUED ──cancel──> CANCELLED
```

- 用户创建任务即写 `QUEUED`，并保存参数快照（`parameters`）。
- 每次领取生成一条 `job_attempts`（`attempt_no` 递增），一个任务可以有多次 attempt。
- 重试**新建任务编号**（`retry_of_job_id` 指向原任务），不覆盖历史 attempt 和报告。
- 合法流转由服务层校验，非法流转返回 `409 INVALID_JOB_STATE`。

## 3. 鉴权

| 接口 | 鉴权 |
|---|---|
| `/api/v1/internal/worker/**` | 请求头 `X-Worker-Token: <WORKER_TOKEN>` |
| 用户侧接口 | `Authorization: Bearer <JWT>` |
| `/api/v1/health` | 公开 |

worker token 与用户 JWT 完全分离，前端拿不到也不应该拿到。

## 4. 接口

统一前缀 `/api/v1/internal/worker`。

### 4.1 领取任务

```http
POST /jobs/claim
X-Worker-Token: ...
Content-Type: application/json

{ "workerId": "autodl-gpu-01", "limit": 1 }
```

响应：

```json
{
  "jobs": [
    {
      "jobId": "uuid",
      "attemptId": "uuid",
      "attemptNo": 1,
      "modelVersion": "seg-002-fish10:v0.1",
      "parameters": { "sampleFps": 5, "overlay": true },
      "video": {
        "videoId": "uuid",
        "fileName": "pond.mp4",
        "sizeBytes": 104857600,
        "storageKey": "uploads/2026/12/<videoId>.mp4"
      },
      "leaseExpiresAt": "2026-12-01T10:00:00.000Z"
    }
  ]
}
```

- `modelVersion` 当前用于报告登记；后续模型选择功能会把用户选择的 modelId 写入这里，worker 按 modelId → ONNX 映射选择权重（见 `model-service-runtime.md` §11）。
- 领取在事务里用 `SELECT ... FOR UPDATE SKIP LOCKED`，多 worker 并发不会重复拿同一任务。
- 领取时同时回收租约过期的 `RUNNING` 任务：attempt 置 `FAILED`(`LEASE_EXPIRED`)，任务置 `FAILED`，交给管理员重试。
- 只返回**相对** `storageKey`，worker 按自己的挂载点映射本地路径。

照片批次任务的 payload 额外带 `mediaType: "PHOTO"` 与 `photos[]`（每项 `fileName/storageKey/mimeType/sizeBytes`），`video.storageKey` 指向批次的 `manifest.json`；照片任务不调用 `/videos/probe`（没有视频时长/帧率），进度口径为“已处理照片数/照片总数”。

### 4.2 回填视频探测元信息

```http
POST /videos/probe

{ "attemptId": "uuid", "metadata": { "durationMs": 12000, "width": 1280, "height": 720, "frameRate": 25, "frameCount": 300, "codec": "h264" } }
```

时长/分辨率/帧率一律由 worker 用 FFprobe 探测后回填，后端不猜。回填后视频状态变为 `PROBED`。

### 4.3 上报进度（兼心跳）

```http
POST /jobs/{jobId}/progress

{ "attemptId": "uuid", "stage": "INFER", "percent": 45, "processedFrames": 135, "totalFrames": 300 }
```

- `attemptId` 必须等于任务当前 attempt，否则 `409 ATTEMPT_CONFLICT`（防止旧 worker 覆盖新进度）。
- 每次上报刷新租约（`WORKER_LEASE_SECONDS`，默认 300 秒）；`heartbeatOnly: true` 表示只续租不改进度。
- 建议每 5-10 秒或每 N 帧上报一次。

### 4.4 提交结果

```http
POST /jobs/{jobId}/result

{
  "attemptId": "uuid",
  "status": "SUCCEEDED",
  "report": { "schemaVersion": "report-1.0", "...": "见 ReportSchema" }
}
```

- 成功必须带结构化报告（`Report`，schema 见 `packages/contracts`），否则 `409 REPORT_REQUIRED`。
- 报告里的 `jobId`/`videoId` 必须与任务一致，否则 `409 REPORT_MISMATCH`。
- 同一 attempt 重复提交（重发）幂等；任务已终态时直接返回 `{ "idempotent": true }`。
- 不同 attempt 不能覆盖已有报告（一个任务一份报告）。
- 失败提交：`{ "status": "FAILED", "errorCode": "DECODE_FAILED", "errorMessage": "坏帧过多" }`，写入任务 `failureCode`/`failureMessage`。

### 4.5 产物路径约定

```text
<STORAGE_DIR>/results/<jobId>/<attemptId>/overlay.mp4   # 带标注结果视频
<STORAGE_DIR>/results/<jobId>/<attemptId>/result.json   # 可选：逐帧/逐张结构化结果；detection 可带 mask 多边形
<STORAGE_DIR>/results/<jobId>/<attemptId>/photos/0001.jpg  # 照片批次的逐张标注图
```

API 侧读取产物：`GET /jobs/{jobId}/artifacts/{name}`（worker token）。用户侧通过 `GET /api/v1/analysis-jobs/{id}/report` 取报告，结果视频下发接口在前端改造 PR 中接入。原始视频永远写在 `uploads/`，结果产物单独目录，重试不会覆盖原始视频。

## 5. 报告口径要求

- `counts.averageFishPerFrame`：单帧检测数均值；`counts.trackCount`：跟踪轨迹去重后的视频内鱼数。两个指标不能混用，报告里要写 `counts.note`。
- `size.unit` 只有 `pixel` / `relative`；没有相机标定时不允许输出厘米等物理单位。
- `size.method`：`box` 表示基于检测框，`mask` 表示基于实例分割掩码；旧报告没有该字段按 `box` 处理。
- 结果视频展示口径：分割模型输出 mask 时，每帧画半透明 `mask` + 鱼种标签，不画框/HUD；没有 mask 时回退检测框 + 置信度 + HUD。
- `size` 新增可选 `averageWidthPixels`、`averageHeightPixels`、`averageRelativeLength`（长边/画面长边）、`averageRelativeArea`（面积/画面面积）和 `perClass[]` 类别尺寸明细；新旧报告兼容。
- 当前默认 seg-002-fish10 使用 `method=mask` 的 `averagePixels`/`averageRelativeArea`（mask 面积），无 mask 时才使用 box；两者不能混用；mask 只说明轮廓，不代表健康状态。
- `health` 区分 `normal` / `suspectedDead` / `uncertain`，低置信度进 `uncertain`，不直接计入确定死亡。
- `risks` 记录低清晰度、反光、遮挡、低置信度时间段，便于人工复核。
- 照片批次报告：`mediaType="PHOTO"`，`photos[]` 逐张给出 `index`（0-based）/文件名/尺寸/鱼数/鱼种/标注图 basename；`counts.averageFishPerFrame` 表示平均每张照片鱼数，`trackCount=0`，`risks` 可为空，单图复核提示写在 `photos[].note`。
- smoke 数据只能证明链路跑通，报告 `limitations` 里必须写明未使用真实训练权重的部分。

## 6. 错误码

| code | 场景 |
|---|---|
| `WORKER_UNAUTHORIZED` / `FORBIDDEN` | worker token 缺失或不匹配 |
| `ATTEMPT_CONFLICT` | attemptId 不是任务当前 attempt |
| `INVALID_JOB_STATE` | 任务状态不允许该操作 |
| `REPORT_REQUIRED` | 成功结果未带报告 |
| `REPORT_MISMATCH` | 报告 job/video 不匹配，或试图覆盖其他 attempt 的报告 |
| `LEASE_EXPIRED` | 租约过期被回收（写在任务 failureCode） |

## 7. worker 侧实现建议

1. 用 `FFprobe` 探测元信息后先调 `/videos/probe`。
2. 用 `FFmpeg` 解码按时间戳抽帧（不要假设固定帧率），把帧号与 `timestampMs` 一起记录。
3. 推理按批次跑，每批完成后上报进度与心跳。
4. 叠加渲染写到 `results/<jobId>/<attemptId>/overlay.mp4`，再提交结果。
5. 任何异常都要 `status: FAILED` + 可读 `errorMessage`，不要静默退出（否则只能等租约过期）。
