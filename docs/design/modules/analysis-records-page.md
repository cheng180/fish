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
- 已完成：平均单帧鱼数、抽帧数、主要鱼种、相对长边/面积（报告有该字段时）、不确定检测数 + 「查看完整报告 / 打开记录脊柱 / 继续上传」；
- 失败/取消：展示 `failureCode/message` 与「重新上传 / 查看任务详情」。

### 状态与数据

- 每 2s 轮询 `GET /analysis-jobs/:id`，终态（SUCCEEDED/FAILED/CANCELLED）停止轮询；
- 成功后拉一次 `GET /analysis-jobs/:id/report` 取统计；
- 阶段映射：`STARTING → PROBING → MODEL → INFER → RENDERING → REPORTING`（与 `services/model-service` 上报 stage 对齐），当前阶段脉冲、已完成打勾；
- 进度条宽度 = 任务 `progress`；`QUEUED` 时用 indeterminate 动画表示“等待 worker 领取”。

## 2. 记录脊柱 `/records`（镜像直接改造）

> 交付方式按用户要求与 web-craft-skill 流程：**先完整镜像 activetheory.net 的 Work/脊柱界面，再在镜像代码上改**（不做“参考参数自实现”）。
> 镜像只保留 Work 段运行所需资源（`apps/web/public/spine/`，220 files / 30.2MB），不包含原站 preview/reel/music 视频；第三方字体着色器贴图仅本地学习/对照使用。

### 镜像与裁剪

- 源：`https://activetheory.net/`（本地完整镜像 88 files / 55.5MB，另补抓 147 个动态图片资源后共 30.2MB 进仓库 `public/spine/`）；
- 保留：`index.html`（改 base/标题/清空 VIDEO_PREVIEWS）、`assets/js/app.*.js`（2 处点击补丁）、`assets/js/hydra|lib/**`（basis/draco/qrious）、`assets/data/uil.*.json`、`assets/fonts/**`、`assets/shaders/compiled.vs`（2 条 WorkItem 亮度常量）、`assets/images/**`（补抓的 PBR/场景贴图）、`cms/*.json`（仅作模板）、`media/*.jpg`；
- 不保留：`assets/video/previews/**`、`assets/video/reel*.mp4`、`assets/music/**`（体积/版权；视频全部走我们的 API blob，目录内 mp4/webm/mp3 数量为 0）。

### bridge（`public/spine/records-bridge.js`，app loader 之前加载）

- 读 `localStorage['fish.accessToken']` → `GET /api/v1/reports?page=1&pageSize=30` 过滤 `SUCCEEDED` → 对每条 `result-video` 取 blob（4 并发；历史 404 记录跳过）；
- 用 `cms/projects-dev.json` 的真实 project 对象做模板，覆盖 `name`（ASCII 如 `GAOYOUHU 12/5`、`E386 12/4`）、`slug=jobId`、`clientName`（养殖场英文缩写）、`description`（AVG/鱼种/时间）、`priority`、`video.url=blob:`，保留模板 `uiColor`/`tags` 等；
  屏内文字使用原站 NBArchitekt 字体（无中文字形），所以屏内标题必须 ASCII；中文只放在注入的 DOM 层；
- `window.fetch` 拦截：`/cms/*.json` 返回我们生成的数据、`/assets/video|music/**` 返回空媒体占位，避免 404；
- 跳过加载屏/首页：读 `.FXScroll` 各页高度，自动定位“第 2 块屏居中”（7 条记录时 workProgress≈0.288，1600×900 scrollTop≈6806，390×844≈3334），并把滚动夹在 0.03–0.972；`Router/state` 兜底到 `work`；
- 视觉：注入雪山色系覆盖层（冷蓝白 `#c3d3e2~#f4f9fd`、暗角、噪点、`#Stage canvas` 轻微提亮），用 radial mask 让中央脊柱/屏幕保留原材质色彩（脊柱本体不动）；
- DOM：左上 `FISH VISION · RECORD SPINE / 记录脊柱 / 返回工作台|首页`，左下 `ANALYSIS ARCHIVE · N 条` 遮挡原站 AI 菜单；**右上角不再注入自定义胶囊**，保留原站自己的 `WORK — CONTACT` 导航；页面右侧露出原站 `.FXScroll` 原生滚动条（即它的滚动进度条），移动端也不加顶部胶囊；
- 点击屏幕：原站点击逻辑已补丁为 `postMessage({type:'fish-spine-open-task',jobId})`，由 React 父页面 `RecordsPage` 路由到 `/tasks/:jobId`。

### React 外层（`apps/web/src/pages/RecordsPage.tsx`）

- `/records` 路由在 `AppLayout` 之外，全屏 iframe（100vw×100vh）+ 雪山色 loading/失败重试态；
- 进入时隐藏 App 级 `.scene-bg`，避免两个 WebGL 页面同时跑；
- 监听 `fish-spine-ready / fish-spine-error / fish-spine-open-task` 三消息，30s 超时兜底。

### bridge TypeScript 化（工程实现）

- 源码：`apps/web/src/spine/**`（`types.ts` / `geometry.ts` / `projects.ts` / `theme.ts` / `bridge.ts` / `records-bridge.ts`；vendor 全局用窄接口，JSON 用 `unknown` + 校验/断言）
- 构建：`apps/web/vite.spine.config.ts`（Vite lib build，单文件 IIFE，`outDir=public/spine`、`emptyOutDir:false`、`publicDir:false`），命令 `pnpm --filter @fish/web build:spine` → `public/spine/records-bridge.js`（29.5KB，首行 `Generated … do not edit`，无 ESM 残留）
- 测试：`geometry.test.ts` 14 + `projects.test.ts` 15，覆盖滚动几何与 report→CMS project 映射；`pnpm test:web` 共 33 tests 通过
- 等价性：生成物注入的 CSS 字符串与迁移前逐字节一致（6138 chars）；44 个行为常量/钩子（fetch URL、`Router/state`、`fish-spine-*`、`fv-*`、`__FISH_SPINE__` 字段、中文文案）一致；页面回归 `bridgeReady=true / count=7 / playing=7 / scrollTop=6806 / progress=0.2881` 与基线一致；截图覆盖层像素差 <7/255（镜像自身随机 `workids` 导致屏上记录顺序不同，属于迁移前既有行为）
- 镜像自带的 `assets/js/app.*.js`、shader 是第三方压缩产物，按 web-craft-skill 规则保持原样，不参与 TS 构建
- 改 bridge 逻辑时：改 `src/spine/**` → `pnpm --filter @fish/web build:spine` → 提交生成物
### 验收结果

- `bridgeReady=true`，count=7；iframe 内 9 个 `<video>`，其中 7 条 `blob:` 1280×720 `readyState=4 && !paused`；
- 截图 `01-spine-overview / 02-spine-scrolled / 03-spine-video-playing / 04-mobile`（见工作报告）；
- 已知非致命异常：原站 `AntimatterAttribute` 缺粒子数据、CookieNotice 警告、THREE 日志；不影响脊柱与视频。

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
