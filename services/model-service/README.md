# Fish Vision 模型服务运行时（Python worker）

`services/model-service` 是 Fish Vision 的**运行时模型服务**：从 TypeScript 后端领取分析任务，
做视频探测/抽帧、YOLO 实例分割、掩码/标签叠加渲染，生成符合 `ReportSchema` 的结构化报告并回填。

> 训练/评估/导出**不在这里**。训练侧入口是 `training/control/run.py` 与
> `training/modules/{detection,classification,underwater}`；本服务只加载导出好的 ONNX 权重做推理。
> 协议与设计见 [docs/design/model-service-protocol.md](../../docs/design/model-service-protocol.md)
> 和 [docs/design/modules/model-service-runtime.md](../../docs/design/modules/model-service-runtime.md)。

## 1. 架构与边界

```text
apps/api (TypeScript)                      services/model-service (Python)
┌───────────────────────────┐   claim    ┌──────────────────────────────────────┐
│ analysis_jobs / videos    │◀──────────│ run_worker：worker 主循环              │
│ /api/v1/internal/worker/**│   probe    │   ├─ WorkerClient（stdlib urllib）     │
│ X-Worker-Token 鉴权       │◀──────────│   ├─ ffmpeg.probe_video（ffmpeg -i）   │
│ 任务状态机 / 报告落库      │ progress   │   ├─ FrameReader（fps 时间抽帧）       │
│ MySQL / storage 目录       │◀──────────│   ├─ YoloOnnxDetector（onnxruntime）   │
└───────────────────────────┘   result   │   ├─ FrameAnnotator（PIL掩码/框）      │
                                           │   ├─ OverlayWriter（ffmpeg 编码）      │
training/control/run.py ── export ONNX ──▶ │   └─ report.build_report（契约自检）   │
（训练/评估/导出，另一条链路）              └──────────────────────────────────────┘
```

- worker **不连数据库**，只通过 worker 内部协议推进任务（claim → probe/progress/心跳 → result）；
- 后端不内嵌 FFmpeg/PyTorch，只做编排、状态机、权限、报告存储与产物下发；
- 训练模块与 worker **不互相 import**：类别顺序在两边各自维护（运行时镜像
  `training/modules/detection/fish_train/labels.py` 的字典，见 `model_service/labels.py`）。

## 2. 目录

```text
services/model-service/
├─ model_service/
│  ├─ config.py        # 配置读取（.env + 环境变量 + CLI 覆盖）与 storageKey 安全解析
│  ├─ api_client.py    # stdlib urllib 的 worker 协议客户端（重试/错误码）
│  ├─ ffmpeg.py        # ffmpeg 定位、探测、抽帧读取器、MP4 编码器
│  ├─ inference.py     # letterbox + onnxruntime + 后处理（布局探测/置信度/NMS）
│  ├─ overlay.py       # PIL 分割掩码/框 + 中文类别名；mask 模式无 HUD
│  ├─ report.py        # ReportSchema 报告生成 + 本地契约自检
│  ├─ pipeline.py      # 探测→推理→叠加→result.json→report.json 编排
│  ├─ run_worker.py    # 循环 worker（claim/progress/心跳/result）
│  ├─ run_once.py      # 离线单视频模式（不依赖后端）
│  └─ labels.py        # 十类鱼中英文名 / 颜色（镜像训练侧类别顺序）
├─ scripts/e2e_backend.py  # 本地端到端联调：登录→上传→建任务→校验报告/产物
├─ tests/                  # 纯逻辑单测：后处理/报告契约/配置
├─ requirements.txt
├─ README.md
├─ EVIDENCE.md             # 实际测试记录（离线 + 后端端到端）
└─ test-output/            # 本地测试产物（已 gitignore）
```

## 3. 依赖安装

```powershell
# 推荐使用本机 DSH Python 3.12（本仓库实际验证过的解释器）
$py = "D:\tools\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"
& $py -m pip install -r requirements.txt
```

依赖：`numpy`、`Pillow`、`onnxruntime`（CPU）、`imageio-ffmpeg`（pip 自带 ffmpeg 二进制，
不需要系统装 ffmpeg/ffprobe/opencv）。

> 本机 `pip` 默认源是清华镜像，但该环境访问镜像会返回 403；实际安装改用官方源：
> `& $py -m pip install -i https://pypi.org/simple -r requirements.txt`
> 若你有可用内网镜像，把 `-i` 换成对应地址即可。

也可以创建隔离虚拟环境（不影响共享解释器）：

```powershell
$py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

## 4. 运行方式一：离线单视频（不依赖后端）

```powershell
Set-Location services/model-service
& $py -m model_service.run_once `
  --video "D:\deepfish\测试使用视频\e38623b919151b872e1113a2e590c28b.mp4" `
  --out-dir test-output/offline-sample `
  --sample-fps 5
```

产物（`<out-dir>` 下）：

```text
results/<jobId>/<attemptId>/overlay.mp4   # 掩码+鱼种标签；无 mask 时回退框/置信度/HUD
results/<jobId>/<attemptId>/result.json   # 逐帧结构化结果（可选产物）
results/<jobId>/<attemptId>/report.json   # ReportSchema 报告
report.json                               # 额外拷到输出根目录，方便查看
```

常用参数：`--conf/--iou/--max-frames/--no-overlay/--model-path/--job-id`。
退出码：0 成功，1 推理失败，2 参数/路径错误。

## 5. 运行方式二：循环 worker（对接后端）

> `scripts/dev.ps1` / `dev.sh` 默认会自动检测并启动这个 worker（`-NoWorker` / `--no-worker` 可关闭），本地浏览器上传后任务会自动被领取；也可以按下文手动运行。
>
> worker 会自动读取 `apps/api/.env` 里的 `WORKER_TOKEN`、`STORAGE_DIR`（优先级：
**命令行 > 进程环境变量 > apps/api/.env > 仓库根 .env > 默认值**），本地联调不用复制 token。

```powershell
# 后端已在 http://127.0.0.1:3001 启动，且队列里有 QUEUED 任务
& $py -m model_service.run_worker --once        # 领 1 个任务处理完退出（联调用）
& $py -m model_service.run_worker               # 常驻循环，无任务时每 10s 轮询
& $py -m model_service.run_worker --max-jobs 3  # 处理 3 个后退出
```

处理流程：`claim` → `videos/probe` → 抽帧推理（每帧可上报进度，按 5s 节流；后台线程
每 5s 发一次 `heartbeatOnly` 续租）→ 写 `overlay.mp4`/`result.json` → `jobs/{id}/result`
（SUCCEEDED + 报告 / FAILED + errorCode）。**任何异常都会提交 FAILED**，不会静默退出。

端到端联调脚本（登录/上传/建任务/校验）：

```powershell
& $py scripts/e2e_backend.py prepare --video "D:\path\sample.mp4" --sample-fps 5
& $py -m model_service.run_worker --once
& $py scripts/e2e_backend.py verify --job-id <jobId>
```

密码/token 从环境变量或 `apps/api/.env` 读取（`SEED_ADMIN_USERNAME`/`SEED_ADMIN_PASSWORD`/
`WORKER_TOKEN`），脚本只打印 `***`，不落盘明文。

## 6. 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `WORKER_TOKEN` | 空 | worker 模式必填，`X-Worker-Token` 鉴权 |
| `API_BASE_URL` | `http://127.0.0.1:3001/api/v1` | 后端 API 根地址 |
| `STORAGE_DIR` | `storage`（相对 `apps/api`） | 与后端共用；相对路径按后端启动目录解析 |
| `MODEL_PATH` | `training/modules/segmentation/weights/seg-002-fish10/best.onnx` | ONNX 权重路径（自动找 segmentation weights 兜底） |
| `MODEL_NAME` | `seg-002-fish10 (YOLO26n-seg ONNX)` | 报告 `processing.modelName` |
| `MODEL_VERSION` | `seg-002-fish10:v0.1` | 离线报告/`modelVersion=default` 时使用 |
| `SAMPLE_FPS` | `2` | 默认抽帧率；任务参数 `parameters.sampleFps` 优先 |
| `CONF_THRESHOLD` | `0.25` | 默认置信度阈值；任务参数优先 |
| `IOU_THRESHOLD` | `0.45` | NMS IoU 阈值 |
| `OVERLAY` | `true` | 是否默认生成结果视频 |
| `OVERLAY_CODEC` | `libx264` | 编码器；无 libx264 的 ffmpeg 可改 `mpeg4` |
| `OVERLAY_FONT_PATH` / `FONT_PATH` | 自动找系统字体 | 中文字体（默认 Windows 微软雅黑） |
| `FFMPEG_PATH` | 空（用 imageio-ffmpeg） | 指定系统 ffmpeg |
| `MAX_FRAMES` | `0` | 最多处理采样帧数（调试用，0=不限） |
| `PROGRESS_INTERVAL_SECONDS` | `5` | 进度/心跳间隔（协议建议 5-10s） |
| `WORKER_POLL_INTERVAL_SECONDS` | `10` | 无任务轮询间隔 |
| `WORKER_API_TIMEOUT_SECONDS` | `60` | 单次 HTTP 超时 |
| `WORKER_ID` | `<主机名>-model-service` | claim 时上报的 worker 标识 |
| `ONNX_INTRA_OP_THREADS` | `0`（ORT 自定） | CPU 推理线程数 |
| `LOG_LEVEL` | `INFO` | 日志级别 |

也支持 `MODEL_SERVICE_*` 前缀别名（如 `MODEL_SERVICE_SAMPLE_FPS`）。

### 模型选择

任务 payload 的 `modelVersion`（`name:version`）现在由 worker 动态路由：

- 不传、`default` 或与部署默认版本相同：使用 `MODEL_PATH`；
- 显式指定其他版本：使用 `MODEL_PATH.parent/<name>.onnx`，找不到文件时任务失败为 `MODEL_VERSION_UNAVAILABLE`，不回退默认模型；
- 模型文件命名约定与登记步骤见 [`docs/design/model-selection.md`](../../docs/design/model-selection.md)。

结果视频收尾顺序：`INFER` 完成后进入 `RENDERING`（关闭 ffmpeg 并校验 `overlay.mp4`），只有视频非空才进入 `REPORTING`；如果期望生成 overlay 但文件缺失，任务直接失败，不会提交“成功但没有结果视频”的报告。

## 7. 报告口径（ReportSchema `report-1.0`）

- `counts.averageFishPerFrame`：抽帧单帧检测数均值；
  `counts.trackCount`：跟踪去重后的视频内个体数。**当前没有跟踪模块，固定 0**，
  并在 `counts.note` / `limitations` 写明两者不可混用；
- `species[].label` 用中文名，`ratio = 该类检测数 / 总检测数`，另有 `averageConfidence`；
- `size.unit` 只输出 `pixel`，`method=box`；除 `averagePixels`/`averageLengthPixels` 外，报告还输出框宽高、
  相对画面长边/面积和 `perClass[]` 类别尺寸明细。没有相机标定**不输出厘米/体重**；
  分割推理接入后 `method=mask` 时面积/相对面积改用 mask，仍不输出物理单位；
- `health`：活/死二分类权重未部署，全部计 `uncertain`（总数=检测总数），不臆造 normal/dead；
- `risks`：连续无检测段（`NO_DETECTION`）、最高置信度 < 0.40 的段（`LOW_CONFIDENCE`）；
- `limitations`：健康不可判、无跟踪、未标定、抽帧非全量、模型实际输入分辨率、需人工复核；
- `artifacts.overlayVideoKey`：相对 storage key，如
  `results/<jobId>/<attemptId>/overlay.mp4`（后端按此约定下发结果视频）。

## 8. 产物与目录约定

```text
<STORAGE_DIR>/
├─ uploads/YYYY/MM/<videoId>.mp4                  # 后端上传的原始视频（worker 只读）
└─ results/<jobId>/<attemptId>/
   ├─ overlay.mp4                                # 结果视频（backend result-video 接口读取）
   └─ result.json                                # 逐帧结果（可选，worker artifacts 接口可读）
```

重试会生成新 `attemptId`，不会覆盖原始视频或其他 attempt 的产物。

## 9. 错误处理

`run_worker` 把内部异常映射为后端 `failureCode`（`errorMessage` 也写可读中文）：

| errorCode | 触发场景 |
|---|---|
| `VIDEO_MISSING` | storageKey 映射不到本地文件 / payload 缺 storageKey |
| `DECODE_FAILED` | ffmpeg 探测失败、坏帧、解码异常 |
| `MODEL_LOAD_FAILED` | ONNX 缺失/格式不支持/onnxruntime 加载失败 |
| `MODEL_VERSION_UNAVAILABLE` | 任务指定的模型版本没有对应 ONNX / 版本名称非法 |
| `INFERENCE_FAILED` | 前处理或推理执行失败 |
| `ENCODE_FAILED` | overlay 编码失败 |
| `REPORT_INVALID` | 报告未通过 ReportSchema 自检 |
| `INVALID_PARAMETERS` | 任务参数非法（sampleFps/conf/iou 越界） |
| `WORKER_API_ERROR` / `WORKER_FAILED` | 后端 API 错误 / 其他未分类异常 |

## 10. 测试

```powershell
# 纯逻辑单测（无需模型/后端/GPU）
& $py -m unittest discover -s tests -v

# 离线端到端（真实权重 + 样例视频）
& $py -m model_service.run_once --video <sample.mp4> --out-dir test-output/offline-sample --sample-fps 5
```

实际测试数据（本机、样例视频、seg-002-fish10 ONNX）见 [EVIDENCE.md](EVIDENCE.md)：
离线 75 帧 / 149 条检测 / 平均 1.987 条每帧 / overlay 3.2MB，且后端端到端链路
（上传→建任务→worker→报告落库→结果视频下载）跑通。

## 11. 已知限制

- 分割模型 ONNX 实际输入是 **640×640**，输出 `[1,46,8400]` + proto `[1,32,160,160]`（代码自适应 shape，不硬编码类别数/输入尺寸）；
- 活/死二分类（cls）权重未部署到运行时，`health` 只能全部 `uncertain`；
- 无多目标跟踪，`trackCount` 固定 0；
- 叠加视频按 `sampleFps` 抽帧后编码（帧率=采样率），不是原视频逐帧；
- 当前默认加载 seg-002-fish10：overlay 以 mask + 鱼种标签为主，不画框/HUD；只有无 mask 时才走框 fallback。
- CPU 推理约 20ms/帧（seg-002 为 640 输入，实际耗时以机器为准）；后端协议/部署说明见设计文档。
