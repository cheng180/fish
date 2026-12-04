# 模型服务运行时测试证据（2026-12-04）

本文件记录 `services/model-service` 的实际执行结果（不是设计推演）。所有命令在本机
Windows 11 + Python 3.12 下执行；敏感值（WORKER_TOKEN、管理员密码）一律用 `***` 代替，
未写入任何文件。

## 1. 环境

| 项 | 值 |
|---|---|
| Python | 3.12.14（`D:\tools\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`） |
| numpy | 2.3.5 |
| Pillow | 12.3.0 |
| onnxruntime | 1.32.0（CPUExecutionProvider） |
| imageio-ffmpeg | 0.8.2（内置 ffmpeg 9.0.2-essentials_build） |
| 检测权重 | `training/modules/detection/weights/det-002-ten-class/det-002-ten-class.onnx`，9,764,123 B，sha256 `63b315d1…b7c` |
| 样例视频 | `D:\deepfish\测试使用视频\e38623b919151b872e1113a2e590c28b.mp4`，2,101,804 B，sha256 `47a65258…021` |
| 后端 | 已运行 `http://127.0.0.1:3001`（NestJS + 本地 MySQL docker `mysql-test`） |

关键探测结果（`test-output/probe_env.py` / `test-output/probe_ffmpeg_onnx.py`）：

- 视频：**15.04s / 1280×720 / 24fps / hevc**，带音轨；无 ffmpeg/ffprobe 系统命令，全部走 imageio-ffmpeg 自带二进制；
- ONNX 实际 I/O：输入 `images [1,3,416,416]`、输出 `output0 [1,14,3549]`。
  **注意：实际导出输入是 416，不是任务说明里写的 640**；实现按模型 shape 自适应（见
  `model_service/inference.py`），报告 `limitations` 里写明实际输入尺寸；
- 输出 14 = 4 box + 10 类，3549 = 52²+26²+13² 个 anchor；后处理按 `[1,4+nc,N]` 解码 + class-aware NMS；
- 类别顺序以 `training/modules/detection/fish_train/labels.py` 为准：
  tilapia/鲫鱼…european_perch（与 README 旧 10 类不同，运行时不使用旧口径）。

## 2. 依赖安装

第一次用本机默认 pip 源（清华镜像）安装 onnxruntime 失败：

```text
ERROR: Could not find a version that satisfies the requirement onnxruntime (from versions: none)
# pip -vvv 显示镜像返回 403 Client Error: Forbidden
```

改用官方 PyPI 后安装成功：

```powershell
$py = "D:\tools\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"
& $py -m pip install -i https://pypi.org/simple -r services/model-service/requirements.txt
# onnxruntime 1.32.0、imageio-ffmpeg 0.8.2 安装成功
```

## 3. 纯逻辑单元测试

```powershell
Set-Location services/model-service
& $py -m unittest discover -s tests -v
```

结果：`Ran 28 tests in 0.073s` → **OK**（覆盖 letterbox 反算、4 种 YOLO 输出布局、
objectness/logits 兜底、class-aware NMS、ReportSchema 契约、配置/storageKey 防穿越）。
完整日志：`test-output/unit-tests.log`。

## 4. 离线单视频测试（不依赖后端）

```powershell
& $py -m model_service.run_once `
  --video "D:\deepfish\测试使用视频\e38623b919151b872e1113a2e590c28b.mp4" `
  --out-dir test-output/offline-sample --sample-fps 5
```

（`test-output/offline-run.log`，exit code 0）

| 指标 | 结果 |
|---|---|
| 抽帧 / 检测 | 75 帧（5 fps × 15.04s）/ 149 条检测 |
| 平均每帧鱼数 | **1.987** |
| 鱼种 Top | **鲫鱼 135 条（90.6%，avg conf 0.5483）**、鲶鱼 14 条（9.4%，avg conf 0.4394） |
| size | pixel：平均框面积 77,864.8 px²，平均长边 393.0 px |
| health | normal 0 / suspectedDead 0 / **uncertain 149**（cls 权重未部署） |
| risks / limitations | 18 段（NO_DETECTION / LOW_CONFIDENCE）/ 6 条 |
| 端到端耗时 | 8,645 ms（其中 pipeline 报告 durationMs=8,591） |
| 产物 | `overlay.mp4` **3,206,453 B**（sha256 `2ee8381d…757`）、`report.json` 7,065 B、`result.json` 47,124 B |

产物路径：`test-output/offline-sample/results/offline-a554100d7c3f/attempt-1/`
（另有一份 `test-output/offline-sample/report.json`）。从 `overlay.mp4` 抽帧核对中文标签/框：

- ![offline overlay 0.2s](test-output/evidence/overlay-frame-0.2s.png)
- ![offline overlay 7.4s](test-output/evidence/overlay-frame-7.4s.png)

## 5. 后端端到端成功链路

### 5.1 上传 + 创建任务

```powershell
& $py scripts/e2e_backend.py prepare `
  --video "D:\deepfish\测试使用视频\e38623b919151b872e1113a2e590c28b.mp4" --sample-fps 5
```

（`test-output/e2e-prepare-final.log`，exit 0；管理员登录使用本地 .env，密码未落盘）

| 项 | 值 |
|---|---|
| videoId | `ffbb781a-4baa-47fa-bb33-459eccd74ef9`（UPLOADED，2,101,804 B） |
| jobId | `2fc85b24-2203-449b-b346-501251253b08`（QUEUED） |
| modelVersion / parameters | `det-002-ten-class:v0.1` / `{sampleFps: 5}` |

### 5.2 worker 处理一次

```powershell
& $py -m model_service.run_worker --once
```

（`test-output/e2e-worker-final.log`，exit 0）worker 自动从 `apps/api/.env` 读取
`WORKER_TOKEN=***`、`STORAGE_DIR=storage`；日志关键行：

```text
开始处理任务 job=2fc85b24… attempt=b2245b1a… modelVersion=det-002-ten-class:v0.1
视频探测完成：duration=15040ms 1280x720 fps=24.000 codec=hevc
模型已加载：…；输入 NCHW [416,416]；输出 output0 (1, 14, 3549)；类别数 10；CPU provider
任务处理完成：frames=75 detections=149 avg=1.987 elapsed=7682ms
提报成功结果 job=2fc85b24…
worker 退出：success=1 failed=0
```

### 5.3 校验落库/报告/结果视频

```powershell
& $py scripts/e2e_backend.py verify --job-id 2fc85b24-2203-449b-b346-501251253b08
```

（`test-output/e2e-verify-final.log`，exit 0）

| 校验项 | 结果 |
|---|---|
| 任务状态 | **SUCCEEDED**，progress=100，attempts=1，failure 为空 |
| 进度明细 | stage=SUCCEEDED，**processedFrames=75 / totalFrames=75** |
| 报告 | `GET /api/v1/analysis-jobs/{id}/report` 返回 `schemaVersion=report-1.0`，统计与离线一致（avg 1.987、鲫鱼 135/90.6%、鲶鱼 14、health.uncertain=149、risks=18、limitations=6） |
| artifacts | `overlayVideoKey=results/2fc85b24…/b2245b1a…/overlay.mp4`、`resultJsonKey=…/result.json` |
| 结果视频 | `GET /api/v1/analysis-jobs/{id}/result-video` → HTTP 200 / **3,206,453 B**（ftyp 头） |
| worker artifact | `GET /internal/worker/jobs/{id}/artifacts/overlay.mp4` → 3,206,453 B，与结果视频一致 |
| 产物位置 | `apps/api/storage/results/2fc85b24…/b2245b1a…/`（storage 已 gitignore） |

E2E 的 `overlay.mp4` 与离线运行 sha256 完全相同（`2ee8381d…757`），说明两条链路复用同一 pipeline、
结果可复现；`report.json` 因 jobId/videoId/attemptId 不同而哈希不同。

## 6. 后端端到端失败链路（可读 FAILED）

用 64 B 的伪 `corrupt.mp4` 上传并建任务（jobId `8410a71f-5397-4e26-aac5-79b63bd4a5bd`），
运行 `run_worker --once` 后 worker exit code = 1，后端状态：

```json
{
  "status": "FAILED",
  "failure": {
    "code": "DECODE_FAILED",
    "message": "VideoProbeError: 无法从 ffmpeg 输出解析视频时长（文件可能损坏）：b574e20a-…mp4"
  }
}
```

（日志：`test-output/e2e-fail-prepare.log`、`test-output/e2e-fail-worker.log`、
`test-output/e2e-fail-verify.log`）说明异常路径会提交 FAILED，而不是让任务卡到租约过期。

## 7. 结论与遗留

- 交付的运行时服务在真实 det-002 ONNX 权重与用户样例视频上跑通：离线与后端端到端均成功，
  报告通过后端 `ReportSchema.parse` 落库，结果视频可下发且与 worker 产物一致；
- 失败路径（坏视频）能返回 `DECODE_FAILED` 并落库；
- 已知限制（见 README §11 / 设计文档 §13）：健康判断（cls 未部署，全 uncertain）、无跟踪
  （trackCount=0）、size 仅 pixel、抽帧非逐帧、ONNX 实际输入 416、CPU 约 20ms/帧；
- 测试产物（离线报告/overlay、E2E 日志、截图、环境信息）都在
  `services/model-service/test-output/`，已由 `.gitignore` 忽略；上传视频与结果目录在
  `apps/api/storage/`（同样被根 `.gitignore` 忽略），未提交 git、未改 `apps/api`/`apps/web`/
  `packages/contracts`/`training` 源码。
