# 模型选择（Model Selection）设计

> 适用页面：`/upload`（视频工作台）、`/photos`（照片工作台）  
> 关联：`ModelVersionsModule`、`AnalysisJobsModule`、`services/model-service` 循环 worker

## 1. 目标

让登录用户在创建分析任务时选择**已登记且 ACTIVE 的分割模型版本**，并把选择结果同时写入：

- 任务 `analysis_jobs.model_version`；
- worker 任务 payload；
- 模型输出目录、报告 `processing.modelName/modelVersion` 与结果视频。

默认模型仍由后端 `DEFAULT_MODEL_VERSION` / `model_versions.is_default` 决定；用户不选时保持原有默认模型行为。

## 2. 目录与任务

- `GET /api/v1/model-versions?task=segment`：返回 ACTIVE 模型，默认模型排最前；
- 视频任务：`POST /api/v1/analysis-jobs` 的 `modelVersion`（`name:version`，可选）；
- 照片任务：`POST /api/v1/photo-analysis` 的可选表单字段 `modelVersion`；
- 后端 `ModelVersionsService.resolveModelVersion()` 校验模型存在、ACTIVE 且 `task === "segment"`；非法版本返回 `MODEL_VERSION_NOT_FOUND` / `MODEL_TASK_MISMATCH`；
- 前端上传页的“分析模型”下拉只展示分割模型；默认项标注“默认”，其他项标注“实验”。

## 3. Worker 动态路由

worker 收到 `job.modelVersion` 后：

```text
default / 与部署默认版本相同 → 使用 MODEL_PATH
name:version                   → 使用 MODEL_PATH.parent/<name>.onnx
文件不存在                      → 任务 FAILED，错误码 MODEL_VERSION_UNAVAILABLE
```

- 允许的 `name` 只包含常规文件名字符，拒绝 `/`、`\`、`..`；
- 不静默回退默认模型；找不到权重宁可失败也不混用模型；
- 选中模型后，报告的 `processing.modelName` / `modelVersion` 使用实际选中版本；
- 默认模型复用 worker 启动时预加载的 detector；其他模型为该任务加载对应 ONNX；
- 文件命名约定用于部署侧：`/models/<name>.onnx`。

## 4. 线上模型登记与权重

当前线上已登记：

| name | version | 说明 |
|---|---|---|
| `seg-002-fish10` | `v0.1` | 默认生产分割模型 |
| `seg-jiang-baseline-20261213` | `v0.1` | Fish1 十类基线（实验） |
| `seg-jiang-mosaic-20261215` | `v0.1` | mosaic 三种子确认候选（实验） |

部署步骤（不要在仓库里提交真实服务器凭据）：

1. 把 `best.onnx` 上传为 `/home/ecs-user/fish/models/<name>.onnx`；
2. 用管理员 token 调 `POST /api/v1/admin/model-versions` 登记 `name/version/task/classes/inputSize/artifactUri/sha256/metrics/status`；
3. 确认 API/worker 重启后 `GET /api/v1/model-versions?task=segment` 能看到新模型；
4. 用一个短测试视频选择该模型，核验报告 `processing.modelVersion` 与 `overlay.mp4` 均属于该版本。

可选模型在仓库里是实验模型，不代表它们在真实水下数据上达到默认生产模型的效果；选择前看模型卡与实验记录。

## 5. 验收

- 下拉显示默认模型与实验模型；
- 选择 `seg-jiang-mosaic-20261215:v0.1` 创建视频任务后，任务详情/报告显示该版本；
- worker 使用 `seg-jiang-mosaic-20261215.onnx`，而非默认 `seg-002-fish10.onnx`；
- 指定不存在的版本时任务失败，失败码为 `MODEL_VERSION_UNAVAILABLE`；
- 照片任务传入 `modelVersion` 同样生效；
- 相关单测：`services/model-service/tests/test_worker_model_selection.py`。

## 6. 后续

- 后台管理 UI 中增加模型版本登记/默认切换/退役操作；
- 模型目录显示 val/test 指标、数据集口径和适用域，避免把跨域实验模型误当生产模型；
- 如需按版本上传 MinIO 并运行时下载，可把“文件命名约定”升级为显式 `artifactUri → local file` 映射表。
