# 模型服务运行时（`services/model-service`）详细设计

## 1. 目标与边界

为 Fish Vision 补齐**运行时推理 worker**：接住 TypeScript 后端的分析任务，完成视频探测、按时间抽帧、
十类鱼种实例分割、叠加渲染与结构化报告，并把结果按 `report-1.0` 契约回填。

- **负责**：视频解码/抽帧、YOLO ONNX 推理、分割掩码/矩形框叠加、逐帧结果、报告生成、worker 主循环
  （claim/probe/progress 心跳/result 失败上报）。
- **不负责**：训练、评估、模型导出（`training/control/run.py` + `training/modules/*`）；
  业务状态机、权限、任务表、报告落库与产物鉴权（`apps/api`）；前端展示（`apps/web`）。
- **不做**：多目标跟踪（`trackCount` 暂为 0）、活/死二分类推理（权重未部署，`health` 全 uncertain）、
  相机标定/物理尺寸换算、跟踪与 GPU 推理。

工作空间：`services/model-service/`。协议见 `docs/design/model-service-protocol.md`。

## 2. 职责划分

| 角色 | 职责 | 交互 |
|---|---|---|
| `apps/api`（TypeScript/NestJS） | 上传、元信息、`analysis_jobs` 状态机、权限、报告存储、产物下发、租约回收 | 提供 `/api/v1/internal/worker/**`（`X-Worker-Token`） |
| `services/model-service`（Python） | 解码、抽帧、ONNX 推理、叠加、逐帧结果、报告 | 只调 worker 协议；不直接写业务表 |
| `training/control/run.py` | 训练/评估/导出 ONNX | 产出 `best.pt` / `.onnx`，worker 只加载 ONNX |
| `training/modules/detection/fish_train/labels.py` | **类别顺序唯一事实来源** | 运行时镜像一份 `model_service/labels.py`（不 import） |
| `packages/contracts` | `ReportSchema` / `Worker*Schema` 契约 | 报告在提交前本地自检 |

> 类别口径提醒：`training/README.md` 与 `docs/design/modules/fish-species-detection.md`
> 里的"青鱼…黑鱼"是旧口径；det-002 权重实际类别以
> `training/modules/detection/fish_train/labels.py`（tilapia…european_perch）和
> `training/modules/detection/weights/det-002-ten-class/README.md` 为准。运行时镜像的是后者。

## 3. 代码结构

```text
services/model-service/
├─ model_service/
│  ├─ config.py       # Settings：.env/环境变量/CLI 覆盖；storageKey → 本地路径（防穿越）
│  ├─ api_client.py   # WorkerClient：claim/probe/progress/result/artifact，4xx 不重试、5xx/网络重试
│  ├─ ffmpeg.py       # find_ffmpeg/probe_video/FrameReader/OverlayWriter
│  ├─ inference.py    # letterbox、YoloOnnxDetector、decode_predictions、numpy NMS
│  ├─ overlay.py      # PIL 分割掩码/框 + 中文类别名；mask 模式无 HUD
│  ├─ report.py       # build_report + validate_report（对齐 ReportSchema）+ result.json payload
│  ├─ pipeline.py     # process_job：探测→推理→叠加→result.json→report.json
│  ├─ run_worker.py   # 循环 worker + ProgressReporter（progress/heartbeat）
│  ├─ run_once.py     # 离线单视频 CLI
│  └─ labels.py       # 十类中英文名与颜色
├─ scripts/e2e_backend.py
├─ tests/             # 后处理/报告契约/配置单测（无需模型文件）
├─ requirements.txt
└─ test-output/       # 本地产物（gitignore）
```

分层原则：`pipeline` 只做编排，不依赖 HTTP；`run_worker` 把 pipeline 的回调接到协议上；
离线 `run_once` 复用同一条 pipeline（因此离线与在线结果一致，见 EVIDENCE 中 overlay 哈希相同）。

## 4. 接口调用时序

```mermaid
sequenceDiagram
    participant W as worker (Python)
    participant API as apps/api
    participant FS as STORAGE_DIR

    W->>API: POST /internal/worker/jobs/claim {workerId, limit:1}
    API-->>W: jobs[{jobId, attemptId, modelVersion, parameters, video{storageKey}, leaseExpiresAt}]
    W->>FS: 只读打开 uploads/YYYY/MM/<videoId>.mp4
    W->>W: ffmpeg 探测 duration/width/height/fps/codec
    W->>API: POST /internal/worker/videos/probe {attemptId, metadata}
    loop 每帧推理（进度按 5s 节流）
        W->>API: POST /internal/worker/jobs/{jobId}/progress {stage, percent, processedFrames, totalFrames}
    end
    Note over W: heartbeat 线程每 5s 发 heartbeatOnly 续租
    W->>FS: 写 results/<jobId>/<attemptId>/{overlay.mp4,result.json}
    W->>API: POST /internal/worker/jobs/{jobId}/result {status:SUCCEEDED, report}
    API-->>W: {ok:true}
    alt 处理异常
        W->>API: POST /internal/worker/jobs/{jobId}/result {status:FAILED, errorCode, errorMessage}
    end
```

要点：

- 一次 `claim` 只领 1 个任务（`--once` 时处理完即退出）；
- `probe` 在推理前完成，后端据此把视频状态推进到 `PROBED`；
- `progress` 兼心跳：每次上报刷新租约（`WORKER_LEASE_SECONDS`，默认 300s）；
- `result` 成功后后端把任务置 `SUCCEEDED`、视频置 `READY`、报告落库；失败写 `failureCode/failureMessage`；
- 同 attempt 重复 result 幂等，不同 attempt 不会互相覆盖。

## 5. 处理流水线

1. **参数解析**：任务 `parameters` 快照优先于服务默认值：
   `sampleFps`（默认 2）、`overlay`（默认 true）、`confidenceThreshold`（默认 0.25），
   IoU 默认 0.45（可通过 `parameters.extra.iouThreshold` 覆盖）。非法参数直接失败为 `INVALID_PARAMETERS`。
2. **探测**：`ffmpeg -i` 解析 duration/分辨率/fps/codec；再用首帧 PPM 解码校正显示分辨率
   （手机旋转视频容器宽高可能与解码宽高互换）。`imageio-ffmpeg` 只带 ffmpeg 不带 ffprobe，
   字段口径与 ffprobe 等价。`frameCount = round(duration × fps)` 估算。
3. **抽帧**：`ffmpeg -vf fps=<sampleFps>` 按时间戳抽帧，rawvideo RGB 管道逐帧读取，
   记录目标 `timestampMs` 与折算的 `frameIndex`（不把整段视频读进内存；VFR 也适用）。
4. **推理**：加载 ONNX → 检查输入 shape/布局（NCHW 或 NHWC，静态/动态）→ letterbox（灰边 114）
   → `/255` → CHW → onnxruntime CPU → 后处理：
   - 布局识别：`[1,4+nc,N]` / `[1,N,4+nc]` / 带 objectness 的 `5+nc` / 已 NMS 的 `[N,6]`；
   - 类别 logits 兜底 sigmoid；置信度过滤 + class-aware numpy NMS；坐标反 letterbox 并 clip；
   - **seg-002 的 ONNX 实际输入是 `[1,3,640,640]`，输出 `[1,46,8400]`（4 框 + 10 类 + 32 mask 系数）
     + proto `[1,32,160,160]`**；代码自动识别 seg 双输出并解码 mask polygon。
5. **叠加**：有 mask 时画半透明鱼体多边形 + 鱼种标签，不画框/HUD；无 mask 时回退框 + 置信度 + HUD；原始标注帧通过 rawvideo 管道送
   `libx264` 编码成 `overlay.mp4`（无中间图片文件；奇数宽高 pad 到偶数）。
6. **产物**：`result.json`（逐帧可追溯：frameIndex/timestampMs/classId/confidence/box，可选 mask 多边形）+ `report.json`。
7. **报告自检**：Python 侧 `validate_report` 按 ReportSchema 做必填/类型/范围检查后才提交，
   避免后端 `REPORT_REQUIRED/REPORT_MISMATCH/500`。

进度分阶段（`percent` 为 0-100）：

| stage | percent | 含义 |
|---|---|---|
| `PROBING` | 1 → 4 | ffmpeg 探测 + probe 回填 |
| `MODEL` | 6 | 加载 ONNX（首次约 0.5s） |
| `INFER` | 8 → 90 | 抽帧+推理+渲染（每帧回调，5s 节流） |
| `RENDERING` | 92 → 95 | 关闭编码器、校验 `overlay.mp4` 非空；期望视频但缺失时失败，不继续写报告 |
| `REPORTING` | 96 → 98 | 结果视频确认后才写 result.json / 生成报告（>=95% 强制上报） |
| 后端终态 | 100 | result 提交后由后端置 `SUCCEEDED` |

## 6. 报告口径（`report-1.0`）

| 字段 | 生成规则 |
|---|---|
| `schemaVersion` | 固定 `"report-1.0"` |
| `jobId` / `videoId` | 来自任务 payload，必须与后端任务一致 |
| `generatedAt` | UTC ISO（毫秒 + `Z`） |
| `video` | 文件名 + 探测的 durationMs/width/height |
| `processing.modelName` | 配置 `MODEL_NAME`（seg-002-fish10 · YOLO26n-seg ONNX） |
| `processing.modelVersion` | 任务登记版本；`default` 时用本地 `MODEL_VERSION` |
| `processing.durationMs` | 推理+叠加实际耗时 |
| `processing.parameters` | `sampleFps/overlay/confidenceThreshold` + `extra{iouThreshold,modelInputWidth,modelInputHeight,sampledFrames}` |
| `counts.averageFishPerFrame` | 抽帧单帧检测数均值（保留 3 位） |
| `counts.trackCount` | **固定 0**（无跟踪），`counts.note` 说明不可与平均鱼数混用 |
| `species` | 按类别聚合：中文 `label`、`count`、`ratio=count/总检测数`、`averageConfidence` |
| `size` | `unit=pixel`；有 mask 时 `method=mask`、`averagePixels`=mask 鞋带面积均值，无 mask 时 `method=box`；`averageWidth/HeightPixels`、`averageLengthPixels`、可选 `averageRelativeLength/Area` 与 `perClass[]` 类别明细；按长边分桶；note 说明未标定。 |
| `health` | `normal=0`、`suspectedDead=0`、`uncertain=检测总数`（cls 权重未部署） |
| `risks` | 连续 `NO_DETECTION` 段、最高置信度 <0.40 的 `LOW_CONFIDENCE` 段（含 startMs/endMs/confidence） |
| `limitations` | 健康不可判、无跟踪、未标定、抽帧非全量、实际输入分辨率、需人工复核 |
| `artifacts` | `overlayVideoKey`/`resultJsonKey`，相对 storage key |

## 7. 存储与产物目录

```text
<STORAGE_DIR>/                                   # 与后端同一根目录（apps/api/.env 的 STORAGE_DIR）
├─ uploads/YYYY/MM/<videoId>.mp4                # 后端上传；worker 只读，绝不改写
└─ results/<jobId>/<attemptId>/                  # 一次 attempt 一个目录
   ├─ overlay.mp4                               # 结果视频；后端 /analysis-jobs/{id}/result-video 读取
   └─ result.json                               # 逐帧结果；worker artifacts 接口可读
```

- 报告落 MySQL（`reports` 表），运行时不额外写 `report.json` 到 storage 以外的位置；
  离线模式把 `report.json` 写到 `<out-dir>/results/<jobId>/<attemptId>/` 并另拷一份到 `<out-dir>/report.json`；
- 重试生成新 `attemptId`，不覆盖历史 attempt/原始视频；
- `storageKey` 只接受相对路径，`Settings.storage_path` 拒绝绝对路径与 `..` 穿越。

## 8. 配置

> 模型选择：任务 `modelVersion`（`name:version`）会映射到 `MODEL_PATH.parent/<name>.onnx`；不传/`default` 或与部署默认版本相同才使用 `MODEL_PATH`。找不到文件返回 `MODEL_VERSION_UNAVAILABLE`，不回退默认模型。完整约定见 [`docs/design/model-selection.md`](../model-selection.md)。

完整环境变量表见 [README §6](../../../services/model-service/README.md#6-环境变量)。优先级：
**CLI 覆盖 > 进程环境变量 > `apps/api/.env` > 仓库根 `.env` > 默认值**。
worker 默认自动读后端 `.env` 的 `WORKER_TOKEN`/`STORAGE_DIR`，本地联调零复制。

## 9. 错误处理

- 4xx 协议错误不重试（`ATTEMPT_CONFLICT/REPORT_REQUIRED/...` 直接上抛）；
  `5xx/429/网络错误` 指数退避重试 2 次；
- 心跳线程上报失败只告警，不打断推理；最终 `result` 是关键路径；
- 任何处理异常都提交 `FAILED` + 可读 `errorCode/errorMessage`，避免任务卡到租约过期；
- 失败码映射：`VIDEO_MISSING / DECODE_FAILED / MODEL_LOAD_FAILED / INFERENCE_FAILED /
  ENCODE_FAILED / REPORT_INVALID / INVALID_PARAMETERS / WORKER_API_ERROR / WORKER_FAILED`；
- 失败时清理半成品 overlay/result/report 文件。

## 10. 本地运行

```powershell
Set-Location services/model-service
$py = "D:\tools\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"
& $py -m pip install -i https://pypi.org/simple -r requirements.txt

# 离线：不依赖后端，直接出 report.json + overlay.mp4
& $py -m model_service.run_once --video "D:\path\sample.mp4" --out-dir test-output/offline-sample --sample-fps 5

# 在线：claim 1 个任务处理完退出（自动读 apps/api/.env）
& $py -m model_service.run_worker --once

# 后端端到端联调（上传/建任务/校验）
& $py scripts/e2e_backend.py prepare --video "D:\path\sample.mp4" --sample-fps 5
& $py -m model_service.run_worker --once
& $py scripts/e2e_backend.py verify --job-id <jobId>

# 纯逻辑单测
& $py -m unittest discover -s tests -v
```

## 11. 与训练模块 / control 的边界

- **权重来源**：训练侧 `training/control/run.py --module det --action export --weights ...` 导出
  ONNX；本服务只消费 `MODEL_PATH` 指向的 ONNX，不加载 `.pt`（误配时报 `MODEL_LOAD_FAILED` 并提示先导出）。
- **类别字典**：运行时以 `model_service/labels.py` 为准（当前与 `seg-002-fish10` 十类一致）；训练侧改类别顺序必须同步该文件，否则报告标签错位。两模块不互相 import（独立部署、独立依赖）。
- **模型版本映射**：当前默认部署 seg-002-fish10 一套 ONNX。任务登记 `modelVersion` 会写入报告；
  若与本地 `MODEL_VERSION` 不同，会追加一条 limitation 说明"版本→权重映射由部署配置决定"。
- **模型选择（待实现）**：后端扫描 `training/modules/**/weights/*/model.card.json` 生成模型清单，
  任务创建时选择 modelId（seg/det），展示名称、类型、指标、数据口径和限制；worker 按 modelId → ONNX
  映射选择权重。当前单模型部署暂不启用多权重路由。
- **不做的事**：不在运行时训练/微调/评估，不读训练数据，不写 `runs/`，不改训练模块代码。

## 12. 安全

- `WORKER_TOKEN` 只从 env/.env 读取，不打印、不写入报告/日志/产物；README/EVIDENCE 中敏感值一律 `***`；
- 后端管理密码只在本地 `.env`，`scripts/e2e_backend.py` 运行时读取，不落盘；
- 视频/产物路径全部经 `storageKey` 白名单解析，拒绝绝对路径与目录穿越；
- worker 只能通过协议推进任务，不直接访问 MySQL。

## 13. 已知限制与后续演进

1. **健康判断缺失**：cls 活/死二分类权重未部署，`health.uncertain=检测总数`；后续部署后需在 pipeline
   对每个检测框裁剪送 cls（或在报告中按视频级聚合），并更新 limitations；
2. **无跟踪**：`trackCount=0`；后续可接 ByteTrack/BoT-SORT，用轨迹去重得到视频内个体数；
3. **尺寸未标定**：只输出 pixel 和相对画面比例；后续加相机标定/参考物后才可能给物理单位；分割推理下 method=mask；
4. **640 输入**：seg-002 ONNX 实际导出为 640 输入；运行时以模型 shape 为准，
   若重新导出 640 权重，代码无需改动（报告会记录实际输入尺寸）；
5. **抽帧而非逐帧**：默认 2 fps、任务可配 5 fps；快速游动/遮挡可能漏检，报告 risks 供人工复核；
6. **性能**：CPU（onnxruntime）416 输入约 20ms/帧；样例 15s、5fps、75 帧端到端约 7-9s。
   后续可切 CUDA/TensorRT provider 或批量推理；
7. **probe 用 ffmpeg -i 代替 ffprobe**：`imageio-ffmpeg` 不带 ffprobe；字段口径一致，
   若部署环境已有 ffprobe，可替换不影响协议。

## 14. 相关文档

- [模型服务任务协议](../model-service-protocol.md)
- [后端视频与任务模块](backend-video-and-jobs.md)
- [后端报告与管理](backend-reports-and-admin.md)
- [鱼种目标检测模块（训练侧）](fish-species-detection.md)
- [模型服务 README](../../../services/model-service/README.md)
- [模型服务测试证据](../../../services/model-service/EVIDENCE.md)
