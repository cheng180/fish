# 照片批量分析模块设计

日期：2026-12-05

## 目标

在现有“视频上传 → 异步分析任务 → 报告”链路上增加照片批量分析：支持单张图片、多张图片，或一个 ZIP 压缩包；ZIP 由模型服务解压后再逐张检测；等待/进度页面复用视频分析页，成功后在任务详情里展示逐张标注图与汇总报告。

## 关键取舍

- **不新增数据库表**：把一次照片批次当作一条 `videos` 记录（`mimeType = application/x-fish-photo-batch`），实际文件放在 `storage/uploads/photo-batches/<batchId>/`，并写 `manifest.json` 记录文件清单；分析任务继续使用 `analysis_jobs.video_id` 指向该批次资产。这样任务状态机、attempt、报告、权限、列表接口都可以复用。
- **报告向后兼容**：`ReportSchema` 继续使用 `report-1.0`，新增可选字段 `mediaType: "PHOTO"`、`photos: PhotoFinding[]`，以及 artifacts 的 `annotatedPhotosKey`。视频报告不填这些字段，旧数据不受影响。
- **worker 协议扩展**：`WorkerJobPayload` 新增可选 `mediaType` 和 `photos[]`（每项含 `storageKey`/`fileName`/`mimeType`）；视频任务字段保持不变。
- **逐张结果**：每张图单独检测一次，保存标注图到 `results/<jobId>/<attemptId>/photos/<index>.jpg`，报告里 `photos[]` 给出文件名、尺寸、鱼数、鱼种分布、标注图文件名（如 `0001.jpg`，文件在 `photos/` 目录下）与人工关注备注。

## API

### 上传并创建照片任务

`POST /api/v1/photo-analysis`（multipart）

- `files`：1~50 个文件，支持 `.jpg/.jpeg/.png/.webp` 和 `.zip`；单文件 ≤ 25MB；ZIP 可包含多张图片。
- `farmId`：可选，归属养殖场。
- 返回 `PhotoAnalysisResponse = { asset, job }`。

后端行为：

1. 校验扩展名、大小、数量；将上传文件移动到 `uploads/photo-batches/<batchId>/`；
2. 写 `manifest.json`（文件名、storageKey、mimeType、sizeBytes）；
3. 插入一条 `videos` 记录（`mimeType=PHOTO_BATCH_MIME`、`storageKey=.../manifest.json`、`status=PROBED`）；
4. 创建分析任务，`parameters.extra.mediaType = "PHOTO"`、`photoCount = 图片文件数`；
5. 队列中由 worker 领取。

### 结果标注图

`GET /api/v1/analysis-jobs/:id/result-photo/:name`

- 校验任务归属；`name` 只允许 `^[A-Za-z0-9._-]+$`；
- 从 `results/<jobId>/<attemptId>/photos/<name>` 读取并返回图片，供前端鉴权后展示。

## worker

- claim 返回的照片任务带 `mediaType=PHOTO` 和 `photos[]`；
- worker 按 manifest 顺序：
  - 图片：直接 PIL 读取（含 EXIF 旋转）；
  - ZIP：解压到临时目录，按文件名排序取图片；
- 复用现有 ONNX 检测器与 `FrameAnnotator`；每张图检测一次，标注图写 `photos/<index:04d>.jpg`；
- 进度：`STARTING → MODEL → INFER（逐张）→ REPORTING`，`processedFrames/totalFrames` 表示已处理/总照片数；
- 报告：在 `report-1.0` 基础上填 `mediaType=PHOTO`、`photos[]`，汇总 `species`/`size`/`health(uncertain)`，`counts.averageFishPerFrame` 表示“平均每张照片鱼数”，`risks` 可为空并在 `photos[].note` 标注无检测/低置信照片。
- 限制说明必须写明：单帧照片无法做视频跟踪；健康分类权重仍缺失；尺寸仅像素；跨域/遮挡可能漏检。

## 前端

- `/photos`：照片工作台，多选图片或 ZIP、选择养殖场、提交后跳 `/analysis/:jobId`；
- `AnalysisPage`：根据任务 `parameters.extra.mediaType` 切换文案与“照片”计数；
- `TaskDetail`：照片任务不显示视频播放器，改为鉴权加载 `photos[].annotatedImageKey` 的逐张标注图卡片 + 汇总报告；
- 导航增加“照片”入口。

## 验证

- 后端/契约/模型服务单元测试与 `pnpm typecheck`/`build`；
- 端到端：单图、多图、ZIP 三种上传各建任务，worker 完成，报告含对应 `photos[]` 数量和标注图可访问；
- 等待页与任务详情截图。
