# Windows 桌面客户端（Qt6 + Qt Quick）· 模块详细设计

- 模块：桌面客户端 `apps/desktop`
- 对应需求：给现有系统做一个 Windows 桌面客户端，连同一个后端 API，复刻网页前端核心业务功能；后端代码零改动。
- 初始主责：业务应用侧（前端）
- 协作人：AI Agent（DSH）
- 参考基线：BMF（Blue Marine）海洋化前端（`apps/web/public/the-sea-we-breathe/`），深色深海蓝、水/鱼群/珊瑚/海岸视觉语言、三条路线入口、顶部导航。

## 1. 工作目标

用 C++17 + Qt6 + Qt Quick（QML）实现一个 Windows 桌面客户端：

1. 连同一个后端 HTTP API（`/api/v1`，JWT Bearer），后端代码零改动，严格对齐 `packages/contracts/src/index.ts`。
2. 复刻网页前端核心业务全功能：认证、养殖场、视频/照片工作台、分析等待页、任务、报告中心、个人中心、管理后台。
3. 深色深海蓝「水主题」UI：海洋风首页启动器（三条模块入口卡）、顶部导航、轻量水波/气泡动画、平滑过渡。
4. 免安装便携版：目录 + Qt 依赖 DLL，双击 exe 即用；服务器地址与 token 存 exe 旁 `config.ini`。

## 2. 不做项

- 不复刻 3D WebGL 海洋首页 / 记录脊柱（activetheory.net 镜像）/ 雪山粒子展品。
- 不做本地推理（推理仍在后端 Python worker）。
- 不做自动更新、多语言、离线缓存。
- 不改后端任何代码与契约；只通过 HTTP API 交互。

## 3. 模块边界、输入输出、依赖

| 项 | 说明 |
|---|---|
| 边界 | 纯客户端：Qt GUI + HTTP 客户端 + 本地 QSettings 配置，无服务端职责 |
| 输入 | 用户操作（登录/注册/上传文件/查询/建任务）；后端 API 响应 JSON |
| 输出 | GUI 展示；上传文件到后端；创建分析任务；读取任务/报告/二进制结果 |
| 依赖 | 现有后端 `apps/api`（NestJS，`http://<host>:3001/api/v1`）+ Python worker；Qt 6.5 LTS（Quick、Network、Multimedia）；CMake + MinGW/MSVC |

## 4. 技术选型与结构

```
apps/desktop/
├─ CMakeLists.txt            # Qt 6.5、C++17、QML、Resources、windeployqt 便携打包
├─ src/
│  ├─ main.cpp               # 入口：注册 Backend 单例、加载 QML
│  ├─ backend.h/.cpp         # QML 门面：封装全部 API + 认证 + 配置（QVariantMap 直通 JSON 契约）
│  └─ imageprovider.h/.cpp   # 鉴权二进制图（养殖场照片/逐张标注图）的 QQuickImageProvider
├─ qml/
│  ├─ main.qml               # 根窗口 + 页面路由 + 顶部导航
│  ├─ Theme.qml              # 深海蓝配色/字号/圆角
│  ├─ components/            # TopBar、GlassCard、ProgressRing、WaveBg、Bubbles、Toast 等
│  └─ pages/                 # HomeLauncher、Login、Register、Farms、FarmDetail、Upload、
│                            # PhotoUpload、Analysis、Tasks、TaskDetail、Reports、Profile、Admin
└─ resources.qrc
```

### 4.1 数据通道

- `Backend` 作为 QML 单例，暴露 `Q_INVOKABLE` 方法，返回 `QVariantList`/`QVariantMap`（由 API JSON 经 `QJsonValue::toVariant()` 直通，与契约字段名 1:1），QML 用 `modelData.field` 访问。
- 分页接口统一返回 `{ items, page, pageSize, total }`。
- 认证：`Authorization: Bearer <token>`；token 用 QSettings（`IniFormat`，exe 旁 `config.ini`）持久化。

### 4.2 鉴权二进制资源

- 图片（`/farms/:id/photos`、`/analysis-jobs/:id/result-photo/:name`）：`FishImageProvider` 带 token 拉取字节并缓存，QML `Image.source = "image://fish/<encode(apiPath)>"`。
- 结果视频（`/analysis-jobs/:id/result-video`）：`Backend` 先下载到本地缓存文件，再用 Qt Multimedia `VideoOutput` 播放。

### 4.3 界面结构

- 未登录：`HomeLauncher`（海洋风首页启动器，三张模块入口卡）→ `Login`/`Register`。
- 已登录：顶部导航 `TopBar`（养殖场 / 工作台 / 照片 / 任务 / 报告 / 个人中心 / 管理后台[ADMIN] + 返回首页 + 退出），页面切换走 `StackView`/`Loader`。

## 5. 接口契约（后端不变，直接对齐）

| 域 | 端点（前缀 `/api/v1`） |
|---|---|
| 认证 | `POST /auth/register`、`/auth/login`、`/auth/login/email-code/verify`、`GET /auth/captcha`、`POST /auth/register/email-code`、`/auth/login/email-code/request`、`GET /auth/me` |
| 个人 | `GET/PATCH /users/me` |
| 养殖场 | `GET/POST /farms`、`GET/PATCH /farms/:id`、`GET /farms/:id/{summary,advice,reports,photos}`、`POST /farms/:id/photos`、`DELETE /farms/:id/photos/:pid` |
| 视频 | `POST /videos`、`GET /videos`、`GET /videos/:id` |
| 照片分析 | `POST /photo-analysis`、`GET /analysis-jobs/:id/result-photo/:name` |
| 任务 | `POST /analysis-jobs`、`GET /analysis-jobs`、`GET /analysis-jobs/:id`、`GET /analysis-jobs/:id/attempts`、`POST /analysis-jobs/:id/cancel`、`GET /analysis-jobs/:id/report`、`GET /analysis-jobs/:id/result-video` |
| 报告中心 | `GET /reports` |
| 管理后台 | `GET /admin/system/summary`、`GET /admin/users`、`PATCH /admin/users/:id/status`、`GET /admin/jobs`、`POST /admin/jobs/:id/{retry,cancel}` |

## 6. 验收标准

1. 免安装便携版在 Windows 10/11 双击 exe 可运行。
2. 全页面走通真实后端闭环：注册→登录→养殖场→视频/照片上传→分析等待（真实进度）→任务→报告→个人中心→管理后台。
3. 关键页面（首页启动器、登录、养殖场、上传、分析等待、任务/报告）达到深色深海蓝水主题标准。
4. 后端代码零改动；`pnpm typecheck`/`pnpm test`（后端）仍通过。

## 7. 风险、回滚、下一步

- 风险：Qt Multimedia 对个别视频编码兼容性（Windows WMF 后端）；GitHub 网络不稳（与后端联调需本机 API 可达）；鉴权二进制资源需额外下载（非浏览器同源缓存）。
- 回滚：删除 `apps/desktop` 目录即可，不影响 web/api/contracts。
- 下一步：编译通过后逐页联调，补工作报告与验证截图，PR 到 `main`（仓库维护者合并）。

## 8. 远程化与登录验证码（2026-12-13）

- 默认后端改为云端 `http://47.99.72.89`（客户端自动拼 `/api/v1`），`config.ini` 的 `[server] baseUrl` 可覆盖；用户机器无需本地 Node/MySQL/worker。
- 密码登录新增图形验证码：登录页从 `/auth/captcha` 拉取 SVG 渲染，登录携带 `captchaId` + `captchaCode`；后端返回 `CODE_INVALID` 时自动刷新验证码。
- 3D 背景仍用包内本地 `webui/`（本地 HTTP 服务），不依赖云端静态资源。
- 发行版：`v0.1.1`（zip 便携包），已上传 GitHub Release。

## 9. 结果视频加载与播放器（0.2.3，2026-12-16）

- 结果视频请求改为流式写盘（`QSaveFile`），缓存到 `<CacheLocation>/result-<jobId>.mp4`，同名 `.json` 记录任务 `updatedAt`；命中且一致时直接播放，不发网络请求。
- 下载状态属性：`resultVideoDownloading` / `resultVideoProgress` / `resultVideoReceived` / `resultVideoTotal` / `resultVideoError`；`fetchResultVideo(id, updatedAt)`、`cancelResultVideo()`。取消删临时文件，失败/取消后显示重试入口。
- 结果视频下载不调用全局 `startBusy()/endBusy()`，不触发全窗口遮罩，状态只在视频卡片内。
- 播放器控件：`qml/components/PlayerControls.qml`（播放/暂停、进度拖动、时间、静音、音量、全屏）；任务详情页支持单击播放/暂停、双击全屏，快捷键 空格/←→/F/M；全屏为独立 `Window` + 第二个 `MediaPlayer`，ESC/按钮/关闭窗口退出。
- 进度稳定性：`loadJob` 增加请求序号丢弃过期回包；分析页仅在前台（`StackView.Active`）轮询、只接受 `id === jobId` 的回包、进度显示单调不回退（重新排队时重置）；上传页右栏同样仅前台轮询。
- 版本号 0.2.3，仅代码内改动，未重新打包发布。

需求说明：`docs/requirements/desktop-video-player-0.2.3.md`。

## 10. 同步 web 新功能（2026-12-16）

- **模型选择**：`Backend.listModelVersions(task)` 调 `GET /model-versions?task=segment` 存入 `modelVersions`；新增 `components/ModelSelector.qml`（显示「名称:版本」，默认选 `isDefault`，否则第一个）。视频上传经 `createAnalysisJob(videoId, modelVersion)`，照片上传经 `uploadPhotoAnalysis(urls, farmId, modelVersion)`（multipart 字段 `modelVersion`）传给后端。
- **模型版本展示**：任务列表行、任务详情「分析统计」、分析进度页 `MODEL … · ATTEMPT …`。
- **性能测试页**：`PerformancePage.qml` + `components/PerfChart.qml`（Canvas 折线/堆叠柱）。后端新增 `listPerformanceRuns()`、`startPerformanceRun(concurrency, durationSeconds)`、属性 `performanceRuns` / `performanceStarting`、信号 `performanceRunsChanged` / `performanceStateChanged` / `performanceRunStarted`。接口：`GET /performance-tests`、`POST /performance-tests`（仅 ADMIN，1–3 并发、5–15 秒）。运行中 1.5 秒轮询；六项指标 + 三图 + 接口明细 + 运行历史。
- **调用轨迹页**：`TracePage.qml`。后端在 `getJson/postJson/patchJson/deleteJson/postMultipart` 与结果视频下载处埋点 `tagTrace`/`recordTrace`，环形缓冲 200 条，属性 `httpTraces`，`clearHttpTraces()`、`exportHttpTraces(path)`。脱敏规则对齐 `docs/design/request-tracing.md`：敏感头（Authorization/Cookie/Set-Cookie 等）不进轨迹，JSON 中 password/token/captcha/email/phone/image 等字段替换为 `[redacted]`，Bearer/JWT 字符串脱敏，multipart 只记录占位。Qt 不提供 DNS/连接/TLS 分阶段耗时，仅记录总耗时。
- **任务详情收尾流程**：未终态时 2 秒轮询 `loadJob`；进入终态后停止；SUCCEEDED 后拉取报告并自动加载结果视频；结果视频失败自动重试 2 次（共 3 次尝试；用户取消不重试）。
- **导航**：顶部标签新增「性能测试」「调用轨迹」，位置在报告之后、个人中心之前。
- 未同步项：web 3D 场景转场与「记录脊柱」页（依赖 web 3D 镜像与路由转场，桌面端不适用）；未做后端/契约改动。

## 11. 视频播放花屏修复（2026-12-16）

- 现象：任务详情播放结果视频时偶发花屏/绿色噪点块，重进/重载后有时正常。
- 定位：`qml.log` 出现 `failed to get textures for frame; format: 172 textureConverter null`；`format 172` 为 `AV_PIX_FMT_D3D11`。Qt 6.5.3 的 FFmpeg 后端在 Windows 默认启用 D3D11 硬解，但 D3D11 纹理转换在该版本默认关闭，帧池被占用时取纹理失败（QTBUG-125956，Qt 6.8 修复）。
- 修复：`main.cpp` 在创建应用前设置 `QT_FFMPEG_DECODING_HW_DEVICE_TYPES=,`（若用户未显式设置），关闭 FFmpeg 解码硬件加速；结果视频为低帧率视频，软件解码开销可接受。
- 同时：全屏播放器的 `MediaPlayer` 改为进入全屏时才设置 `source`、退出时清空，避免常驻第二个解码器。
- 验证：缓存文件经 ffmpeg 解码无错误；重新编译通过；启动烟雾测试通过。

## 12. 更新模块去重（2026-12-16）

- 现状流程：启动时若存在 `pending/update.zip`：`tar` 解压到 `pending/extracted` → 写 `apply.bat` → 等 2 秒后 `robocopy /E` 覆盖安装目录 → 启动新 exe；zip 在写脚本前删除，extracted 原样残留。
- 问题：robocopy 默认按「大小 + 最后写入时间」判断是否复制。zip 时间戳只有 2 秒精度，解压后的文件与已安装文件可能差 1 秒（例如 Qt6Core.dll 14:35:20 vs 14:35:21），未变化的 DLL 会被当作 Newer/Older 重新复制，等同于每次都重写一遍 Qt 运行库。
- 修复：`main.cpp` 新增 `sameFileContent()` 与 `pruneUnchangedExtracted()`。写 bat 之前遍历 `extracted`，与安装目录同相对路径比较：大小不同视为变化；大小相同按 SHA-256 比较内容；内容相同就从 `extracted` 删除，robocopy 只会复制新增/变化的文件。更新脚本在启动新 exe 后额外 `rd /s /q` 清理解压目录。
- 限制：仍会整包解压到 `pending/extracted`（zip 无清单，解压前无法按内容判断），只是不再把重复文件复制到安装目录。若需连解压都跳过，需要发布包附带文件清单/哈希后按条目解压。
