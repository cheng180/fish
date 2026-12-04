# 分析等待页 + 记录脊柱（V2.1）· 模块详细设计

- 模块：Web 前端（`apps/web`）
- 关联需求：分析视频时给一个独立的暗色等待界面（动态 3D + 进度条）；参考 activetheory.net 的「脊柱」做存储记录页
- 主责：程鹏炜（前端）；AI Agent 协作
- 相关文件：
  - `apps/web/src/pages/AnalysisPage.tsx`、`apps/web/src/components/FishSwimCanvas.tsx`、`apps/web/src/lib/glb.ts`、`apps/web/src/styles/analysis.css`
  - `apps/web/src/pages/RecordsPage.tsx`、`apps/web/src/styles/records.css`
  - `scripts/dev.ps1`、`scripts/dev.sh`（自动拉起 Python worker）
- 参考站点说明：`https://studio.tripo3d.ai/`（生成等待界面）、`https://activetheory.net/`（脊柱滚动界面）均只作**视觉参考**；activetheory 做了本地镜像用于截图/参数研究（镜像不提交仓库），交付物为自有的 CSS 3D + HTML overlay 实现，未复制其代码/素材。

## 1. 分析等待页 `/analysis/:jobId`

### 目标与流程

`工作台提交分析 → 创建 job → navigate(/analysis/:jobId) → 轮询 GET /analysis-jobs/:id → 完成后展示报告摘要`。
任务列表里 `QUEUED/RUNNING` 的任务点击也直接进入此页；管理后台、任务详情仍保留原入口。

### 结构

- 全屏暗色界面（独立于 `AppLayout`，但仍在 `RequireAuth` 内），底层复用首页同款动态 3D 雪山背景（`SceneBackground` 同源 iframe），上面盖半透明暗色 veil；
- `<FishSwimCanvas>`：透明 Three.js canvas，`public/models/fish/*.glb`（fish / koi / mandarin-fish / catfish）解析后归一化，11 条鱼在镜头前游动；材质用 `onBeforeCompile` 在顶点着色器加 `sin(z*5.5 + time)` 摆动模拟鱼尾；220 个浮游微光粒子；
- 中间玻璃卡片：标题（排队中 / 正在分析 / 分析完成 / 失败 / 取消）、百分比 + 进度条、阶段列表、`FRAMES processed/total`、`ELAPSED`；
- 已完成：平均单帧鱼数、抽帧数、主要鱼种、不确定检测数 + 「查看完整报告 / 打开记录脊柱 / 继续上传」；
- 失败/取消：展示 `failureCode/message` 与「重新上传 / 查看任务详情」。

### 状态与数据

- 每 2s 轮询 `GET /analysis-jobs/:id`，终态（SUCCEEDED/FAILED/CANCELLED）停止轮询；
- 成功后拉一次 `GET /analysis-jobs/:id/report` 取统计；
- 阶段映射：`STARTING → PROBING → MODEL → INFER → RENDERING → REPORTING`（与 `services/model-service` 上报 stage 对齐），当前阶段脉冲、已完成打勾；
- 进度条宽度 = 任务 `progress`；`QUEUED` 时用 indeterminate 动画表示“等待 worker 领取”。

## 2. 记录脊柱 `/records`

### 参考拆解（activetheory.net）

研究结论（详见本地规格 `D:\deepfish\tmp-logs\activetheory-spec.md`）：

- 脊柱是 **WebGL 场景**：14 块屏幕（CMS 项目）排成螺旋，R≈3.8、每屏绕 Y −50°、垂直步进 0.84 世界单位；中央 40 层玻璃“脊椎柱”每层 rotY≈22.9° + 彩色粒子；
- 相机 FOV 35°，滚动进度 `p` 经 `smoothStep(0.06,0.94)` 映射到 13 段，相机在相邻屏目标间 lerp/slerp，帧间再插值 0.2；
- Work 段高约 1050vh（10.5 屏高），原生 1:1 滚动无吸附；屏幕入场 scale 0→1（1200ms easeOutQuint，逐屏延迟 200ms）；
- 只有离相机最近的屏播放视频（共用一个隐藏 video，150ms 去抖切 src），其余屏用封面静帧 + tint；文字是烘焙在 1024² 纹理里的 UI 层；
- 黑底 + 青紫雾 + 噪点 + fresnel 玻璃亮边。

### 我们的实现（不复制其 WebGL 引擎）

采用更轻的 **CSS 3D + DOM 视频卡片**，保留“脊椎 + 屏幕 + 滚动驱动”的核心体验：

- 页面全宽暗色区（`records.css`），中间 `.records-spine` 是 34 段椭圆“脊椎”组成的发光柱，随滚动 `translateY`/`rotateX` 缓慢移动；
- 视频卡片来自 `GET /reports?pageSize=30`（前端过滤 `SUCCEEDED`），每张卡 = overlay 结果视频 + 养殖场/文件名/平均单帧/主要鱼种/时间；
- 滚动映射：`localScroll = window.scrollY - viewportTop`，每卡 `delta = index*520 - localScroll`；`translateY = delta*0.62`、`translateZ = -min(420, |delta|*0.32)`、左右交替 `translateX ± min(340, 21vw)`、`rotateY` 左右 ±26°（聚焦时 ±6°），`scale/opacity` 随距离衰减；卡片在 `.records-stage`（sticky + perspective 1500px）里；
- 视频懒加载：只对 `|delta| < 0.95*viewportHeight` 的卡片 `fetchResultVideo(jobId)` 拉 blob，卸载时 revoke；
- HUD：底部滚动进度条 + `当前 / 总数`；点击屏幕进入 `/tasks/:jobId`；
- 移动端（≤820px）：隐藏 3D stage，退化为纵向视频卡片列表。

## 3. 模型 worker 自动启动（解决“上传一直 0%”）

此前 worker 只能手动 `run_worker --once`，所以浏览器上传后任务一直 `QUEUED`、进度 0%。现在：

- `scripts/dev.ps1` / `dev.sh` 增加模型 worker 检测：优先级 `MODEL_SERVICE_PYTHON` → DSH 自带 Python → `python/python3/py`；逐个执行 `import onnxruntime, imageio_ffmpeg, numpy, PIL` 验证依赖；
- 完整启动模式下自动后台拉起 `python -m model_service.run_worker`，退出时一并清理；`-NoWorker` / `--no-worker` 可关闭；
- 没有可用 Python 依赖时只打印警告与安装命令，不阻塞前后端启动；
- 启动顺序：API → worker → 前端，避免 worker 早于 API 存活而报错退出。

## 4. 验收标准

1. 工作台提交视频后跳转 `/analysis/:jobId`，在 worker 运行时进度从 0→100、阶段依次点亮，完成后展示统计数据；
2. 等待页背景可见暗色雪山 + 3D 鱼群游动，无控制台错误；
3. `/records` 滚动时脊椎/屏幕视差正常，视野内视频可播放，点击进入任务报告；移动端为卡片列表；
4. 新机器按 README 用 `dev.ps1` 启动后，浏览器上传→等待→报告全自动完成；上传后 0% 时按 README 排查 worker；
5. `pnpm typecheck:web`、`pnpm test:web`、`pnpm --filter @fish/web build` 通过。
