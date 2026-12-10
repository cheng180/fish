# 养殖鱼类视频识别系统详细设计

## 1. 设计概览

- **版本**：技术设计 v0.1
- **日期**：2026-11-30
- **目标版本**：上传视频分析 MVP
- **前端负责人**：程鹏炜
- **后端负责人**：程鹏炜
- **部署与测试负责人**：程鹏炜
- **模型训练与推理协作**：潘禹恒、姜瀚镇、刘浩洋

### 1.1 架构决策

采用三部分核心服务，业务应用层统一使用 TypeScript；模型训练和 GPU 推理保留 Python：

1. TypeScript 前端：只调用业务后端，负责页面和任务状态展示。
2. TypeScript 业务后端：建议 NestJS/Fastify，负责账号、权限、视频资产、分析任务、报告和管理员能力。
3. Python 模型服务：负责视频解码、目标检测/实例分割、跟踪、健康状态推断、结构化结果和带叠加视频。

选择独立模型服务的原因是模型训练和推理依赖 Python、CUDA、PyTorch 等运行环境，模型成员需要高频替换权重和预处理策略；前后端不应随着每次模型实验重新发布。

如果后续确实需要自然语言报告解读、问答或 Agent 工作流，增加独立的 Java 21 + Spring Boot + Spring AI `agent-service`。它只通过版本化 HTTP/事件契约调用 TypeScript 后端，不直接访问数据库、GPU Worker 或用户文件；首版不引入 Agent。

### 1.2 技术栈边界

- `apps/web`：React + Vite + TypeScript。
- `apps/api`：NestJS/Fastify + TypeScript。
- `packages/contracts`：前端、业务 API、模型结果共享类型和 schema。
- `services/model-service`：Python 3.10 + PyTorch/Ultralytics + FFmpeg/OpenCV。
- `services/agent-service`：可选 Java 21 + Spring Boot + Spring AI。
- `training`：AutoDL 上的 Python 训练工程。

### 1.3 本期处理方式

第一期使用“上传完整视频 → 后台异步处理 → 播放带标注结果视频”的方式。处理期间前端显示进度。后续如果需要边处理边观看，再把结果视频替换为按时间切片的 HLS/MP4 片段，前端接口不变。

### 1.4 关键限制

- 未标定的单目视频不能可靠地得到厘米等真实尺寸；系统默认输出像素面积、像素长度或相对大小。
- 健康状态和死鱼标记属于模型推断，页面必须显示置信度和人工复核提示。
- “当前数量”是单帧检测数量；“视频内鱼数量”应使用跟踪轨迹去重，两个指标不能混用。

### 1.5 当前实现状态

第一版 TypeScript 前后端骨架 + 第二版后端持久化已完成：

- Web 已提供登录/注册、视频上传、创建分析任务和任务状态展示（页面改造仍属后续前端 PR）。
- API 已切到 MySQL（TypeORM 迁移 + 种子），提供健康检查、JWT 登录注册改密、视频上传/列表/下载、分析任务状态机、报告查询、管理员接口和 worker 内部协议。
- 登录态为 JWT + 角色守卫：`x-user-id` 开发头已移除，受保护接口无 token 返回 401，越权返回 403。
- 视频按 `MAX_UPLOAD_MB` 校验后落盘到 `STORAGE_DIR/uploads/`，原始视频与结果产物分目录，重试不覆盖原始文件。
- 任务表 + attempt 表支撑“Python worker + MySQL 任务表”的调度方式，协议见 [模型服务任务协议](model-service-protocol.md)。
- 时长/分辨率/帧率由 worker 用 FFprobe 探测后回填，后端不猜测。
- 模型推断本身尚未实现：没有 worker 时任务停在 `QUEUED`，任何页面都不会伪造检测结果。

下一阶段：实现 `services/model-service`（解码、抽帧、推理、叠加渲染），并接入结果视频播放和报告页面。

## 2. 系统边界与主要流程

```mermaid
flowchart TD
    U[用户] --> F[TypeScript 前端]
    F --> B[TypeScript 业务后端]
    B --> S[(对象存储)]
    B --> D[(业务数据库)]
    B --> Q[任务队列/任务表]
    Q --> M[Python 模型服务]
    M --> S
    M --> B
    B --> F
```

主流程：

1. 前端申请上传或直接上传视频，后端保存视频元信息。
2. 后端创建分析任务，保存模型版本和参数快照。
3. 任务执行器向模型服务提交原始视频地址和输出目录。
4. 模型服务逐帧处理，写入进度、结构化结果和带叠加视频。
5. 后端将结果状态置为成功，生成可查询报告。
6. 前端按权限获取结果视频地址、报告和结构化结果。

## 3. 模块划分

### 3.0 当前已落地的 API 路由

```text
GET    /api/v1/health

POST   /api/v1/auth/register
POST   /api/v1/auth/login
GET    /api/v1/auth/me
PATCH  /api/v1/auth/password

POST   /api/v1/videos                       # multipart 上传或元信息登记
GET    /api/v1/videos                       # 分页 + status 过滤
GET    /api/v1/videos/:id
GET    /api/v1/videos/:id/file              # 原始视频，支持 Range
DELETE /api/v1/videos/:id                   # 软删除

POST   /api/v1/analysis-jobs
GET    /api/v1/analysis-jobs
GET    /api/v1/analysis-jobs/:id
GET    /api/v1/analysis-jobs/:id/attempts
GET    /api/v1/analysis-jobs/:id/report
POST   /api/v1/analysis-jobs/:id/cancel

GET    /api/v1/admin/users
PATCH  /api/v1/admin/users/:id/status
GET    /api/v1/admin/jobs
POST   /api/v1/admin/jobs/:id/retry
POST   /api/v1/admin/jobs/:id/cancel
GET    /api/v1/admin/system/summary
GET    /api/v1/admin/model-versions
POST   /api/v1/admin/model-versions
PATCH  /api/v1/admin/model-versions/:id/default
PATCH  /api/v1/admin/model-versions/:id/retire

POST   /api/v1/internal/worker/jobs/claim          # Python worker 领取任务（X-Worker-Token）
POST   /api/v1/internal/worker/videos/probe
POST   /api/v1/internal/worker/jobs/:id/progress
POST   /api/v1/internal/worker/jobs/:id/result
GET    /api/v1/internal/worker/jobs/:id/artifacts/:name
```

除 `/health`、`/auth/register`、`/auth/login` 和 `/internal/worker/**`，所有接口都需要 `Authorization: Bearer <JWT>`；`/admin/**` 还要求 `ADMIN` 角色。worker 内部接口用 `X-Worker-Token`，协议细节见 [模型服务任务协议](model-service-protocol.md)。

上传接口接收 `multipart/form-data` 的 `file` 字段；联调时也允许用 `fileName`、`sizeBytes` 和 `durationMs` 传入元信息。错误统一返回 `{ code, message }`。

### 3.1 前端模块

- 账号模块：注册、登录、退出、当前用户。
- 视频工作台：上传、文件校验提示、任务提交。
- 任务中心：任务列表、状态筛选、进度、失败原因、重试入口。
- 结果播放：原始/标注视频切换、时间轴、图例、当前帧指标。
- 报告模块：摘要、数量、种类、大小、健康、风险和模型信息。
- 管理台：用户、任务、模型版本和系统状态。

前端技术建议：React + Vite + TypeScript；请求层使用统一 API client 和 TanStack Query；页面状态和上传状态分开管理。若用户提供视觉参考网站，先按 `web-craft-skill` 的“来源判定 → 基线 → 定点改造 → 运行时验收”执行，不凭空重写参考页面。
前端入口与背景（2026-12-10）：

- 首页 `/` 直接返回 BMF 镜像的 `apps/web/public/the-sea-we-breathe/index.html`（`vite.config.ts` 的 `serve3dHome()`），保留原站 WebGL/滚动/音频，只替换 Fish Vision 文案。
- 首页 `DIVE IN` 进入 `/the-sea-we-breathe/journeys/` 三条路线页：养殖场档案 `/farms`、处理分析系统 `/upload`、报告记录 `/reports`。
- 路线卡片保留 BMF 原生 `journeysToJourney` 粒子转场；落场景页后由路线页 head 的 `fv-next-watch` 跳到 `/login?next=模块`，登录/注册后再进模块。
- 业务页背景由 `SceneBackground` 用同源 iframe 加载 BMF journey 页 `?section=1`（养殖场=BCH、工作台/任务/记录=SF、报告/登录=MPA），首次用户手势启动 WebGL，不在父页面滚动背景。
- 模块切换由 `AppLayout` 触发：app-shell 淡出、背景 BMF 页播放 `journeyToJourney`，约 2.4s 后切 React 路由。
- 详细设计见 `docs/design/modules/web-3d-home.md` 与 `docs/design/modules/web-pages-v2.md`。

### 3.2 TypeScript 业务后端模块

代码目录（NestJS 11 + TypeORM 1 + MySQL 8）：

- `auth`：用户、角色、登录态、改密；JWT Guard 全局生效，`@Public()` 显式放行；每次请求回查数据库，禁用账号立即失效。
- `users`：用户实体与状态（`ACTIVE`/`DISABLED`），密码只存 bcrypt hash。
- `videos`：上传校验、落盘、sha256、元信息、软删除、Range 下载；`StorageService` 负责相对 storageKey 与绝对路径转换，禁止越界。
- `analysis-jobs`：任务状态机、参数快照、attempt 列表、用户取消、管理员重试；非法流转返回 409。
- `reports`：结构化报告落库，一任务一份，不同 attempt 不能覆盖。
- `model-versions`：模型版本登记、默认生产模型唯一、退役规则。
- `admin`：用户禁用/恢复、任务查询/重试/取消、系统状态摘要（队列、worker 心跳、存储占用）。
- `worker`：`/internal/worker/**` 协议，`FOR UPDATE SKIP LOCKED` 领取、租约回收、attempt 幂等。
- `database`：TypeORM DataSource、手写迁移、幂等种子（管理员账号）。
- `common`：统一错误体 `{ code, message }`、zod 校验、全局异常过滤器（含上传超限）。

数据表：`users`、`videos`、`analysis_jobs`、`job_attempts`、`reports`、`model_versions`。迁移脚本手写 DDL，不使用 `synchronize` 建表；开发可临时开 `DB_SYNCHRONIZE=true`，生产必须执行迁移。

后端模块详细设计：

- [业务后端总模块](modules/backend-application.md)
- [账号与权限](modules/backend-auth-and-access.md)
- [视频资产与分析任务](modules/backend-video-and-jobs.md)
- [报告与管理台](modules/backend-reports-and-admin.md)
- [模型服务任务协议](../model-service-protocol.md)

后端不解析模型权重，不把 Python 训练代码复制到 TypeScript 工程。若启用 Agent，Agent 作为独立服务接入，不改变核心业务后端边界。

### 3.3 Python 模型服务模块

- `decode`：使用 FFmpeg/ffprobe 读取容器、编码、分辨率、帧率、时长和时间基；按真实时间戳处理可变帧率视频，并记录坏帧。
- `detect`：目标检测推理，输出矩形框 + 类别 + 置信度（不做实例分割）。
- `track`：跨帧跟踪和轨迹去重。
- `health`：健康状态/疑似死亡规则或分类模型。
- `measure`：像素尺寸、相对尺寸和标定尺寸接口。
- `overlay`：绘制鱼体分割掩码 + 鱼种标签；无 mask 时回退矩形框/置信度/HUD。
- `report_export`：输出 JSON、摘要和结果视频。

模型服务把每次推理视为不可变任务：输入视频、模型版本和参数固定后，输出目录由任务编号和 attempt 编号决定；重试不能覆盖上一次的输出。

### 3.4 模型训练/图像识别业务模块

模型工作拆成**四个功能模块**，一个模块一个主文件夹、只暴露 `api.py` 接口，各有一名初始主责（可变更），共享同一套环境、配置、数据版本、实验记录和评估口径：

```text
模型训练/图像识别总模块
├─ cls        活鱼死鱼二分类    training/modules/classification/   （主责：姜瀚镇）
├─ det        十类鱼种目标检测  training/modules/detection/        （主责：刘浩洋）
├─ seg        十类鱼种实例分割 training/modules/segmentation/       （主责：刘浩洋，协作：潘禹恒）
├─ underwater 水下数据          training/modules/underwater/       （主责：潘禹恒）
│  (框架)     各模块自带 fish_train（cls、det、seg 各一份）
└─ control/   控制程序          training/control/run.py
```

- **`cls`**：`live_fish` / `dead_fish` 二分类（`task: detect`）的配置、数据转换与校验、类别级指标、死鱼误报漏报和场景分层评估。基线由刘浩洋提交（EXP-001）。
- **`det`**：十类淡水鱼种的**矩形框检测**（`task: detect`）配置、数据转换与校验、类别级 mAP、易混品种与误检漏检；自带 `fish_train` 框架，接口形状与 `cls` 相同。
- **`seg`**：十类鱼种**实例分割**（`task: segment`，YOLO26-seg）配置、Fish1 数据校验/切分、box+mask 类别级指标与 mask 输出约定；当前部署 seg-002-fish10，主责刘浩洋，潘禹恒协作。
- **`underwater`**：水下数据清洗、增强算法、数据集版本与 manifest；当前只有接口声明（`status: not_implemented`），只做数据不做训练。

**隔离与接口化**：模块之间**不互相 import**，跨模块动作由 `training/control/run.py` 调用各模块 `api.py` 的 `describe`/`load_config`/`train`/`evaluate`/`export`；模块之间只通过数据契约协作（`underwater` 产出数据集版本，`cls`/`det`/`seg` 引用路径）。`cls`、`det`、`seg` 各自带一份 `fish_train` 框架，**类别体系解耦**（`cls`：`live_fish`/`dead_fish`；`det`：十类鱼种；`seg`：十二类鱼种），互不引用、不要求一致。

防覆盖约定：分支 `train/<cls|det|seg|underwater>-<短名>` 直接从 `main` 开、PR 直对 `main`；配置一实验一文件（`modules/<module>/configs/<cls|det|seg|underwater>-NNN-*.yaml`）；结果目录 `runs/<cls|det|seg|underwater>/<exp-id>/`；跨模块改动单独 PR。`model/framework` 已归档只读。

模块详细设计：

- [模型训练/图像识别总模块](modules/model-image-understanding.md)
- [活鱼死鱼二分类（cls）](modules/live-dead-classification.md)
- [十类鱼种目标检测（det）](modules/fish-species-detection.md)
- [十类鱼种实例分割（seg）](modules/fish-species-segmentation.md)
- [水下数据（underwater）](modules/underwater-data-processing.md)
- [框架包与调参规范](modules/model-training-strategy.md)
- [历史：死鱼识别](modules/dead-fish-recognition.md)（已并入 `cls`，仅作参考）

## 4. 页面改造导致的变动

### 4.1 账号与任务工作台

#### 页面改造

- `/login`：登录表单、错误提示和注册入口。
- `/register`：账号、密码和确认密码。
- `/videos`：视频上传、上传记录、分析任务入口。
- `/tasks`：任务列表、状态、进度和失败原因。

#### 接口设计

- **签名**：`POST /api/v1/auth/register`

```json5
{
  username: "fish-user",     // String, 必填, 账号
  password: "********",      // String, 必填, 由后端校验强度
}
```

```json5
{
  code: "OK",                // String, 状态码
  data: { userId: "u_001" }, // Object, 新用户标识
}
```

- **签名**：`POST /api/v1/auth/login`

```json5
{
  username: "fish-user",     // String, 必填
  password: "********",      // String, 必填
}
```

```json5
{
  code: "OK",
  data: {
    accessToken: "<opaque-token>", // String, 短期访问令牌
    expiresIn: 3600,                 // Integer, 秒
    user: { id: "u_001", role: "USER" },
  },
}
```

- **签名**：`POST /api/v1/videos`

```json5
// multipart/form-data
{
  file: "video.mp4",        // File, 必填, 后端重新校验格式/大小
  pondName: "A-01",          // String, 可选, 用户填写的池塘名称
  batchName: "2026-11-30",   // String, 可选, 批次或观察日期
}
```

```json5
{
  code: "OK",
  data: {
    videoId: "v_001",
    status: "UPLOADED",
    durationMs: 120000,
    width: 1920,
    height: 1080,
    frameRate: 25,
  },
}
```

- **签名**：`POST /api/v1/analysis-jobs`

```json5
{
  videoId: "v_001",          // String, 必填
  modelVersion: "default",  // String, 可选, 普通用户只能使用可见版本
  options: {
    sampleFps: 5,            // Number, 可选, 帧采样率
    overlay: true,            // Boolean, 必填, 是否生成带叠加视频
  },
}
```

```json5
{
  code: "OK",
  data: {
    jobId: "job_001",
    status: "QUEUED",
    createdAt: "2026-11-30T10:00:00+08:00",
  },
}
```

- **签名**：`GET /api/v1/analysis-jobs/{jobId}`

```json5
{
  code: "OK",
  data: {
    jobId: "job_001",
    status: "RUNNING",          // CREATED/QUEUED/RUNNING/SUCCEEDED/FAILED/CANCELLED
    stage: "OVERLAY_RENDER",    // String, 当前阶段
    processedFrames: 1250,
    totalFrames: 3000,
    progress: 41.67,
    message: "正在生成标注视频",
    updatedAt: "2026-11-30T10:04:00+08:00",
  },
}
```

- **签名**：`GET /api/v1/analysis-jobs`

```json5
{
  status: "SUCCEEDED",       // String, 可选
  page: 1,                    // Integer, 必填
  pageSize: 20,               // Integer, 必填
}
```

#### 服务流程设计

1. 后端校验登录态和用户权限。
2. 上传接口校验扩展名、MIME、大小、可读性，并提取视频元信息。
3. 任务接口确认视频属于当前用户，并冻结模型版本和 options 快照。
4. 任务执行器提交模型任务；失败时记录可重试错误。
5. 查询接口只返回当前用户可访问的任务。

#### 代码改造点

- 前端：路由、上传组件、任务查询 hook、统一错误提示。
- 后端：`AuthModule`、`VideoController`、`AnalysisJobController`、DTO/schema、权限 guard、任务状态枚举。
- 集成：对象存储适配、模型服务客户端、超时和重试配置。

#### DB 变动

首次使用以下表：

- `user_account`：用户、密码哈希、角色、状态和时间。
- `video_asset`：原始视频元信息、对象存储键、上传人。
- `analysis_job`：任务状态、当前 attempt、模型版本、参数快照、进度和错误摘要。
- `analysis_attempt`：每次执行尝试的编号、Worker、状态、开始/结束时间、错误和产物键；重试生成新 attempt。

新增系统只写上线后的数据，不需要老数据迁移。

### 4.2 结果播放与报告

#### 页面改造

- `/tasks/{jobId}/result`：标注视频播放器、图例、当前帧指标、报告摘要和下载入口。
- 播放器支持原始视频与结果视频切换；结构化结果用于后续时间轴和明细展示。

#### 接口设计

- **签名**：`GET /api/v1/analysis-jobs/{jobId}/result`

```json5
{
  code: "OK",
  data: {
    jobId: "job_001",
    annotatedVideoUrl: "/api/v1/files/result_001.mp4",
    rawVideoUrl: "/api/v1/files/raw_001.mp4",
    resultJsonUrl: "/api/v1/files/result_001.json",
    report: {
      currentCountMean: 12.4,
      uniqueTrackCount: 31,
      deadFishCount: 2,
      sizeUnit: "pixel",      // pixel/relative/cm；无标定时不能使用 cm
      reviewRequired: true,
    },
  },
}
```

- **签名**：`GET /api/v1/analysis-jobs/{jobId}/report`

```json5
{
  code: "OK",
  data: {
    schemaVersion: "1.0",
    summary: {
      species: [{ name: "species-a", count: 20, confidenceMean: 0.87 }],
      health: [{ status: "SUSPECTED_DEAD", count: 2, confidenceMean: 0.71 }],
      size: { unit: "relative", mean: 0.52, p50: 0.50, p90: 0.81 },
    },
    events: [{ type: "SUSPECTED_DEAD", startMs: 12000, endMs: 18000, reviewStatus: "PENDING" }],
    warnings: ["水下反光较强，部分结果需要人工复核"],
    model: { name: "fish-detector", version: "2026.11.30-baseline", weightsSha256: "<sha256>" },
  },
}
```

#### 服务流程设计

1. 后端验证任务权限和状态。
2. 结果接口返回已签名或受权限保护的文件地址。
3. 报告查询读取结构化结果聚合表或结果 JSON，不重新调用模型。
4. 报告中的每个汇总指标保存统计口径和单位，避免把单帧数量当成视频总数量。

#### 代码改造点

- 前端：播放器、指标栏、报告卡片、表格/图表、下载按钮、低置信度提示。
- 后端：结果聚合服务、文件授权下载、报告 DTO 和单位枚举。
- 模型服务：结构化结果 schema、叠加渲染模板、报告摘要导出。

#### DB 变动

- `analysis_result`：结果文件键、报告摘要 JSON、完成时间和校验值。
- `fish_observation`：可选的逐帧/逐轨迹结果；首版可以按任务保存 JSON，数据量达到查询需求后再拆表。
- 仅保存新任务结果，无老数据迁移。

## 5. 非页面改造导致的变动

### 5.1 模型任务接口

#### 接口设计

- **签名**：`POST /internal/v1/inference/jobs`

```json5
{
  jobId: "job_001",            // String, 必填, 后端生成且全局唯一
  attemptId: "attempt_001",    // String, 必填, 本次执行尝试编号
  schemaVersion: "1.0",        // String, 必填, 模型任务契约版本
  input: { uri: "s3://fish/raw/v_001.mp4" },
  output: { prefix: "s3://fish/result/job_001/" },
  model: { name: "fish-detector", version: "2026.11.30-baseline" },
  options: {
    sampleFps: 5,
    renderOverlay: true,
    calibration: null,         // Object/null, 没有标定时只输出像素或相对大小
  },
  callback: { url: "http://backend/internal/v1/inference/callback" },
}
```

```json5
{
  accepted: true,
  inferenceJobId: "infer_001",
  status: "QUEUED",
}
```

- **签名**：`POST /internal/v1/inference/callback`

```json5
{
  jobId: "job_001",
  status: "SUCCEEDED",          // RUNNING/SUCCEEDED/FAILED/CANCELLED
  progress: 100,
  artifacts: {
    annotatedVideoUri: "s3://fish/result/job_001/annotated.mp4",
    resultJsonUri: "s3://fish/result/job_001/result.json",
  },
  error: null,
}
```

#### 服务流程设计

1. 后端为任务生成幂等的 `jobId`，重复提交同一任务时先查询已有状态。
2. 模型服务先写 `RUNNING`，每个阶段更新进度。
3. 处理每个视频时使用独立输出目录，避免并发任务互相覆盖。
4. 成功后先校验结果文件存在、JSON 可解析、视频可读，再回调后端。
5. 后端回调按 `jobId + statusVersion` 幂等更新，旧回调不能覆盖新状态。

#### 代码改造点

- TypeScript API：模型服务客户端、回调控制器、状态机和超时策略。
- Python：请求 schema、队列执行器、模型适配器、视频写出和结果 schema。
- 约束：模型服务接口只暴露推理，不暴露训练命令和服务器文件系统路径。

#### DB 变动

- `inference_callback_log`：保存回调幂等键、请求摘要、处理结果和时间，便于排查重复回调。
- 无老数据迁移。

### 5.2 模型版本管理

#### 接口设计

- **签名**：`POST /api/v1/admin/model-versions`

```json5
{
  name: "fish-detector",
  version: "2026.11.30-baseline",
  artifactUri: "s3://fish/models/2026.11.30-baseline/weights.pt",
  classes: ["species-a", "species-b", "suspected-dead"],
  inputSize: 640,
  metrics: { map50: 0.0, note: "首版记录实际指标，不用空值冒充" },
  status: "CANDIDATE",          // CANDIDATE/ENABLED/DISABLED
}
```

#### 服务流程设计

1. 管理员登记模型版本和实验记录地址。
2. 后端校验版本号唯一、文件地址属于允许的存储前缀。
3. 启用模型前执行固定样例视频验收，并记录结果。
4. 启用新模型时保留旧模型记录，历史报告继续显示原模型版本。

#### DB 变动

- `model_version`：模型名称、版本、权重地址、类别、输入尺寸、指标摘要和状态。
- 新系统无历史模型迁移。

## 6. 数据模型总览

| 表 | 用途 | 关键唯一约束 |
|---|---|---|
| `user_account` | 用户和角色 | `username` |
| `video_asset` | 原始视频及元信息 | `id` |
| `analysis_job` | 分析任务和状态 | `job_id` |
| `analysis_attempt` | 任务执行尝试和产物 | `(job_id, attempt_no)` |
| `analysis_result` | 结果文件和报告摘要 | `job_id` |
| `model_version` | 可用模型版本 | `(name, version)` |
| `inference_callback_log` | 模型回调审计 | `(job_id, status_version)` |

```mermaid
erDiagram
    USER_ACCOUNT ||--o{ VIDEO_ASSET : uploads
    VIDEO_ASSET ||--o{ ANALYSIS_JOB : analyzes
    MODEL_VERSION ||--o{ ANALYSIS_JOB : uses
    ANALYSIS_JOB ||--|| ANALYSIS_RESULT : produces
    ANALYSIS_JOB ||--o{ INFERENCE_CALLBACK_LOG : receives
```

### 6.1 状态与统计口径

- `currentCount`：某一帧内检测到的鱼数量。
- `uniqueTrackCount`：同一视频内根据跟踪 ID 去重后的轨迹数量，不等同于池塘真实鱼数。
- `deadFishCount`：满足死鱼/疑似死亡规则且达到阈值的轨迹数；首版默认显示“疑似”并支持人工复核。
- `size`：默认像素面积或相对大小。只有存在标定参数时才允许显示厘米等单位。
- `eventTime`：使用视频媒体时间戳，单位为毫秒；可变帧率视频不能只用 `frameIndex / fps` 推算。

## 7. 模型训练和数据规范

### 7.1 AutoDL 环境

- Conda 环境名建议：`fish-py310`。
- Python：3.10。
- 每次实验记录 GPU 型号、CUDA/PyTorch 版本、代码提交号和数据集版本。
- 训练启动必须由可复制命令完成，不把命令只留在聊天记录里。

### 7.2 训练顺序

1. 固定类别定义和标注格式，建立数据集版本。
2. 按视频/池塘/拍摄批次划分 train、val、test，禁止把同一视频相邻帧随机拆到不同集合造成泄漏。
3. 写最小 baseline，固定随机种子、输入尺寸、评估脚本和样例视频。
4. 每次只改变一个主要变量，记录学习率、epoch、batch size、weight、image size 等。
5. 再评估 EMA、Cosine 退火、warmup 等训练策略。
6. 再评估 CutMix、MixUp、水下颜色/折射/反光增强等数据处理。
7. 最后再做模型结构调整、模型融合或导出优化；只有在业务收益明确时才增加复杂度。

### 7.3 评估要求

不能只看单一准确率。至少同时记录检测指标（含类别级）、不同水下场景表现、死鱼误报/漏报、推理速度、显存占用和结果视频可读性。

## 8. 部署、测试和回滚

### 8.1 环境

- `local`：前后端和模型服务可用最小样例运行。
- `test`：使用固定样例视频和候选模型做接口、任务、渲染验收。
- `online`：只启用通过样例视频验收的模型版本。

### 8.2 测试层次

- 前端：组件、上传校验、任务状态映射、移动端播放。
- 后端：权限、状态机、上传元信息、回调幂等、报告口径。
- 模型：固定图片/视频样例、类别和位置 schema、异常视频、低清晰度和空结果。
- 视频：可变帧率、损坏文件、无音频、旋转元数据、长视频和转码失败。
- 安全：越权访问、伪造 MIME、超大文件、路径穿越、重复请求和过期文件地址。
- 联调：上传 → 任务 → 模型 → 回调 → 结果播放 → 报告。
- 发布验收：从零部署、失败重试、模型回滚、存储权限和日志检查。

### 8.3 回滚

- 应用回滚不删除原始视频和历史报告。
- 模型回滚只切换默认模型版本，新任务使用旧版本；已经完成的报告保持原模型版本。
- 结果渲染失败时保留结构化 JSON，并允许重新生成叠加视频。
- API 与 GPU Worker 不共享本地路径；双方只通过对象存储 URI/键和任务消息传递文件位置。

## 9. 开发排期

| 功能 | 所属页面/服务组 | 承接项目 | 工时(h) | 备注 |
|---|---|---|---|---|
| 账号与权限 | 账号模块 | fish | *（待填）* | 含 `user_account` DDL 出稿和权限验收 |
| 视频上传与资产 | 视频工作台 | fish | *（待填）* | 含 `video_asset` DDL 出稿和对象存储配置 |
| 分析任务状态机 | 任务中心 | fish | *（待填）* | 含 `analysis_job` DDL 出稿、重试和取消 |
| Python 模型任务接口 | 模型服务 | fish | *（待填）* | 先固定 schema，再接 baseline 模型 |
| 标注视频与结构化结果 | 结果播放 | fish | *（待填）* | 含 `analysis_result` DDL 出稿和固定样例视频 |
| 报告查询与统计口径 | 报告模块 | fish | *（待填）* | 需要确认当前数量、轨迹数量和死鱼数量口径 |
| 管理员用户/任务/模型 | 管理台 | fish | *（待填）* | 含模型启用前固定样例验收 |
| AutoDL baseline | 模型训练 | fish | *（待填）* | 记录数据集版本、命令、权重和结果 |
| 联调和发布验收 | 部署与测试 | fish | *（待填）* | 依赖前后端接口和模型服务均可独立启动 |

## 10. 老数据迁移方案

本项目当前仓库只有初始 README，业务库尚未建立，因此本次新增表只承接上线后的新数据，不需要老数据回填、旧枚举转换或历史关系重建。以后如果把已有视频或报告导入本系统，必须单独增加迁移设计，说明源数据、字段映射、分批、幂等、校验 SQL、补偿和发布顺序。
