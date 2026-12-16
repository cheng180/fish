# Fish Farm

> Fish Farm：养殖鱼类视频/照片智能分析系统。TypeScript Web/API + Python 模型 + **JMeter 5.6.3 性能测试** + Qt 客户端；文档、Skill 与代码一起交付。

## 在线访问

- 三项目控制台：<http://47.99.72.89/>
- 鱼类系统：<https://fish.pengweicheng.cn/>
- 登录：<https://fish.pengweicheng.cn/login>
- API 健康检查：<https://fish.pengweicheng.cn/api/v1/health>
- 桌面客户端下载：<https://github.com/cheng180/fish/releases/tag/v0.2.0-remote>
- 阿里云部署说明：[`deploy/aliyun/README.md`](deploy/aliyun/README.md)
- 客户端远程化方案：[`docs/客户端远程化发行方案.md`](docs/客户端远程化发行方案.md)

> 线上后端使用阿里云 MySQL + MinIO 模型仓；邮箱验证码已配置 SMTP，注册/邮箱登录可用。

> GitHub Packages 已发布 API / worker 容器镜像；桌面客户端 zip 在右侧 **Releases** 的 `v0.2.0-remote`。


养殖鱼类视频/照片识别与分析系统。当前阶段以“用户上传养殖场视频或照片批次（单图/多图/ZIP），后台异步分析，播放分割掩码/检测框叠加视频或查看逐张标注图与报告”为交付目标；硬件摄像头实时接入作为后续适配能力。

## 技术栈

**TypeScript 是业务主线**：Web 前端、业务 API、共享契约全部使用 TypeScript；Python 只负责模型推理 worker 和训练工程，不是整个项目只有 Python。

| 层 | 技术 |
|---|---|
| Web 前端 | React 19 + Vite 6 + TypeScript + React Router + CSS |
| 业务 API | NestJS 11 + TypeScript + TypeORM + MySQL 8 + JWT + Zod |
| 共享契约 | TypeScript + Zod（`packages/contracts`） |
| 模型服务 | Python 3.12 + onnxruntime + NumPy + Pillow + imageio-ffmpeg |
| 桌面客户端 | Qt 6.5 + C++17 + QML + Qt WebEngine |
| 存储/部署 | MySQL、MinIO、Docker、Nginx、阿里云 ECS、Let's Encrypt |
| 性能测试 | Apache JMeter 5.6.3、`testing/jmeter` 分层 JMX、站内 `/performance` 快照、`/trace` 调用轨迹 |

代码结构：

```text
apps/web/                 React + Vite + TypeScript 前端
apps/api/                 NestJS + TypeScript 业务 API
packages/contracts/       TypeScript + Zod 前后端共享契约
apps/desktop/             Qt6 + C++/QML 桌面客户端
services/model-service/   Python 模型推理 worker
training/                 Python 训练与模型导出
testing/                  JMeter 测试计划、分层策略、运行器；/performance 与 /trace 的规范
```

GitHub 语言统计里 TypeScript（Web/API/contracts，约 130 个 `.ts/.tsx` 文件）和 Python（模型服务/训练）同时存在；语言栏显示占比会随代码量变化，但技术栈不是单一 Python。

## 测试与性能

Fish Farm 把测试和性能可观察性作为一等交付物，而不是上线后的补丁：

- **JMeter 测试模块**：仓库 [`testing/`](testing/README.md) 包含 Apache JMeter 5.6.3 测试计划（健康、登录、只读矩阵、养殖场写流程、视频异步流、混合读负载、越权负向）、Bat/PowerShell 运行器、验证码/token 辅助和测试规范；
- **不把 JMeter 装到生产服务器**：JMeter 在测试机/CI 上作为负载发生器执行，生产只跑只读冒烟；`05/03/04` 负载和写流程仅在独立测试环境或批准窗口使用；
- **站内性能测试**：`/performance` 页由管理员发起低并发只读性能快照，所有登录用户可看响应时间、吞吐量、错误率、三张 JMeter 风格图表和运行历史；
- **调用轨迹**：`/trace` 页像可回放的调用轨迹一样展示当前浏览器会话的真实 API 请求，包括 HTTP/2 协议、状态、耗时、Resource Timing 瀑布、请求/响应头和脱敏后的 body 预览；
- 规范：[JMeter 测试](testing/README.md)、[性能测试模块](docs/design/performance-testing.md)、[调用轨迹与脱敏](docs/design/request-tracing.md)。

## 文档与 Skill 驱动的协作架构

Fish Farm 是新版软件工程协作架构的实践：**先文档、后实现；先 Skill、后动作；每个交付都可追溯**。

- 需求/设计/接口/实验/模型卡/工作报告都在仓库里，不靠聊天记录和口头约定；
- 每个角色加载对应 Skill：`skills/required/*` 是所有成员必读，模型成员再加载 `skills/deep-learning/*`；
- 模型资产按 `skills/deep-learning/fish-model-management` 管理：modelId、模型卡、MinIO、GitHub 各一份；
- 每个持续工作有 `docs/reports/YYYY-MM-DD-姓名-工作内容/` 报告和 PNG 证据；
- 分支/Issue/PR/验收按 [`CONTRIBUTING.md`](CONTRIBUTING.md) 和 [`docs/team/project-governance.md`](docs/team/project-governance.md) 执行。

## 容器镜像（GitHub Packages）

已发布到 GHCR（public）：

- `ghcr.io/cheng180/fish-api:v0.2.0` / `:latest`
- `ghcr.io/cheng180/fish-worker:v0.2.0` / `:latest`

```bash
docker pull ghcr.io/cheng180/fish-api:v0.2.0
docker pull ghcr.io/cheng180/fish-worker:v0.2.0
```

镜像由 [`.github/workflows/publish-ghcr.yml`](.github/workflows/publish-ghcr.yml) 在手动触发或推送 `ghcr-v*` tag 时构建并发布；客户端 `v*` release tag 不会触发镜像构建。

## 文档入口

- [产品需求文档](docs/requirements/product-requirements.md)
- [详细设计文档](docs/design/technical-design.md)
- [模型模块详细设计](docs/design/modules/model-image-understanding.md)
- [十类鱼种实例分割设计](docs/design/modules/fish-species-segmentation.md)
- [照片批量分析设计](docs/design/photo-analysis.md)
- [团队协作与仓库规范](docs/team/project-governance.md)
- [模型实验记录模板](docs/model/experiment-record-template.md)
- [模型优化 Playbook](docs/model/model-optimization-playbook.md)
- [死鱼数据集选择与维护规范](docs/datasets/dead-fish-dataset-selection.md)
- [工作报告归档](docs/reports/README.md)
- [阶段汇总/周报规范](docs/summaries/README.md)
- [共享 skills 目录](skills/README.md)
- [测试模块：策略、JMeter 规范与运行器](testing/README.md)
- [前端调用轨迹（HTTP Trace）设计与脱敏规范](docs/design/request-tracing.md)
- [站内性能测试模块设计](docs/design/performance-testing.md)
- [模型选择与 worker 动态路由设计](docs/design/model-selection.md)
- [数据集来源总表](docs/datasets/sources.md)
- [数据集版本登记](docs/datasets/dataset-registry.md)
- [模型选择与测试工作台（设计）](docs/model/model-selection-and-testing.md)
- [模型训练交付规范（代码入 Git / 权重入 MinIO）](docs/model/model-delivery-spec.md)
- [模型路线建议（不只 YOLO）](docs/model/model-alternatives.md)
- [模型管理 Skill](skills/deep-learning/fish-model-management/SKILL.md)
- [姜翰镇分割工作区](training/modules/segmentation/seg-jiang/README.md)
- [贡献指南](CONTRIBUTING.md)
- [MIT License](LICENSE)

## 当前范围

- 业务应用：TypeScript monorepo；Web 前端和业务 API、任务编排、共享类型统一使用 TypeScript。
- Agent（可选）：只有需要自然语言报告解读、问答或流程编排时，才增加独立 Java 21 + Spring Boot + Spring AI 服务。
- 模型运行时：`services/model-service`（Python worker，onnxruntime CPU）负责视频探测/抽帧、十类鱼种实例分割（seg-002-fish10）、照片批次逐张分割、掩码+鱼种标签叠加与结构化报告回填；活死分类权重已入库但运行时尚未接入，跟踪和 GPU 推理仍为后续能力（健康状态仍以 `uncertain` + `limitations` 如实标注）。
- 认证：JWT + 用户名/密码 + 图形验证码；邮箱验证码注册/登录已接入 163 SMTP，生产需在 `.env.api` 配置真实发件账号。
- 模型资产：默认 `seg-002-fish10`（ONNX 可部署）；`cls-exp006-seed0` 活死分类（pt/ONNX/model card，运行时未接入）；潘禹恒 `seg_pan` 提供 E0/E1 水下退化增强候选权重（pt + model card，E1 需先导出 ONNX）；det-008 为十类检测最终选型（需导出 ONNX）。
- 模型选择（计划）：工作台当前还不能选模型；需求、命名、API 和 worker 路由设计见 [`docs/model/model-selection-and-testing.md`](docs/model/model-selection-and-testing.md)。
- 训练：AutoDL + Conda + Python；深度学习训练和 GPU 推理保留 Python，不强行改成 TypeScript。
- 详细报告：在检测/分割结果之上提供像素尺寸、相对画面长边/面积、按类别尺寸明细；没有相机标定或景深校正时不输出厘米/体重等物理尺寸。

当前仓库已经包含前后端可运行的基础框架 + 可本地联调的 Python 推理 worker：上传视频或照片批次、创建分析任务后，worker 会领取任务并回填真实检测报告与带标注视频/逐张标注图；没有部署 worker 时任务会停在 `QUEUED`，不会伪造推理结果。

建议的后续目录：

```text
apps/web/                 # React + Vite + TypeScript
apps/api/                 # NestJS/Fastify + TypeScript
packages/contracts/       # 前后端/模型契约
services/model-service/   # Python worker：onnxruntime 检测 + 叠加视频 + 报告（已实现）
services/agent-service/   # 可选：Java + Spring AI
training/                 # Python 训练工程
```

## 本地启动基础框架

前置环境：Node.js 22+、pnpm 10+。项目使用 pnpm workspace，不要在子目录单独初始化另一套包管理器。

### 一键启动（推荐）

Windows 用 `scripts/dev.ps1`，Linux/macOS/WSL 用 `scripts/dev.sh`。脚本会按顺序：检查 node/pnpm → 生成 `.env`（自动填 MySQL 密码和随机 JWT 密钥）→ 启动/复用 MySQL 容器 → 安装依赖 → 建表与种子 → 编译后端 → 同时启动后端（3001）、前端（5173）和 **Python 模型 worker**（自动检测解释器；没有依赖时只警告）。

```powershell
# Windows：前后端 + 模型 worker 一起起
.\scripts\dev.ps1
# 依赖和数据库已就绪时最快启动
.\scripts\dev.ps1 -SkipInstall -SkipSeed
# 只起一端 / 不自动跑模型
.\scripts\dev.ps1 -ApiOnly
.\scripts\dev.ps1 -WebOnly
.\scripts\dev.ps1 -NoWorker
```

```bash
# Linux / macOS / WSL
./scripts/dev.sh
./scripts/dev.sh --skip-install --skip-seed
./scripts/dev.sh --api-only
./scripts/dev.sh --web-only
./scripts/dev.sh --no-worker
```

- 首页：`http://localhost:5173/`（BMF 海洋首页，Vite 直接服务 `public/the-sea-we-breathe`，不需要额外构建）
- 登录：`http://localhost:5173/login`
- 旧版 igloo 首页：`http://localhost:5173/home.html`（legacy 归档，不在主流程）
- 前端：`http://localhost:5173`
- 后端：`http://127.0.0.1:3001/api/v1/health`
- 数据库：默认 `127.0.0.1:3306`，docker 容器名 `mysql-test`，库名 `fish`（可用 `MYSQL_CONTAINER` / `MYSQL_ROOT_PASSWORD` / `MYSQL_DATABASE` 环境变量覆盖）
- 不想用脚本时的等价命令：`pnpm install` → `pnpm --filter @fish/api db:migrate` → `pnpm --filter @fish/api db:seed` → `pnpm dev`
- **启动方式没有变化**：`scripts/dev.ps1` / `scripts/dev.sh` / `pnpm dev` 都可以；新增的 BMF 首页、三条路线页和登录页静态资源都在 `apps/web/public` 下，Vite 直接服务，没有新增 build 步骤。

### 海洋首页与三条路线入口（BMF 参考）

首页 `/` 由 `apps/web/vite.config.ts` 的 `serve3dHome()` 直接返回 BMF 镜像的 `the-sea-we-breathe/index.html`（不走 React）；`/login`、`/register`、`/upload` 等仍走 React SPA。BMF 的 HTML/CSS/theme.js/WebGL 资源在 `apps/web/public/the-sea-we-breathe/`。

- 首页是 BMF 海洋场景，**手动**点 `Let's Begin` 进入；滚到底 `DIVE IN` 跳到 `/the-sea-we-breathe/journeys/` 的三条路线页。
- 三条路线：**养殖场档案** `/farms`、**处理分析系统（视频工作台）** `/upload`、**报告记录** `/reports`。卡片保留 BMF 原生 `journeysToJourney` 粒子转场，转场后先到 `/login?next=模块`，登录/注册完成后再进对应模块（注册同样保留 next）。
- `/login`、`/register` 和业务页背景：`SceneBackground` 用同源 iframe 加载 BMF journey 页 `?section=1`，隐藏原站 header/HUD/loader，**首次用户点击**时把这次手势转给背景 iframe 启动 WebGL（浏览器要求用户手势）；不再让父页面滚动背景 iframe。
- 背景分配：养殖场=BCH 海岸、工作台/任务/记录=SF 鱼群、报告/登录=MPA 珊瑚。
- 模块之间的切换：`AppLayout` 拦截站内链接，app-shell 淡出露出背景 iframe，`postMessage` 让背景 BMF 页播放原站 `journeyToJourney` 水流/粒子转场，约 2.4s 后再切 React 路由。
- 旧的 igloo 3D 首页（含石头/展厅/颗粒鱼）仍保留在 `/home.html` 作为 legacy 对照，**不在主流程中**；原展厅入口已移除。
- 体积粒子展品的烘焙脚本（`scripts/bake-fish-volumes.py`、`scripts/fish-volume-models/`）保留给 legacy 首页，不影响新的海洋首页。

### 业务页面（V2）

登录后使用顶部导航（`AppLayout`）在以下页面间切换；所有页面共用 BMF 动态场景背景，右上角有「返回首页」。

| 页面 | 路由 | 主要功能 | 主要接口 |
|---|---|---|---|
| 我的养殖场 | `/farms` | 养殖场卡片、创建、进入详情 | `GET/POST /farms` |
| 养殖场详情 | `/farms/:id` | 档案编辑、照片、汇总指标、养殖建议、报告归档 | `/farms/:id/{summary,advice,reports,photos}` |
| 视频工作台 | `/upload?farmId=` | 选养殖场 → 上传视频 → 建任务，随后跳转分析等待页 | `/videos`、`/analysis-jobs` |
| 照片工作台 | `/photos?farmId=` | 选养殖场 → 单图/多图/ZIP → 建照片分析任务，随后跳转分析等待页 | `/photo-analysis`、`/analysis-jobs` |
| 分析等待页 | `/analysis/:jobId` | 视频/照片共用：暗色全屏 3D 鱼群 + 雪山背景、真实进度条/阶段、完成后的统计与报告入口 | `GET /analysis-jobs/:id`、`/report` |
| 任务 | `/tasks`、`/tasks/:id` | 任务列表（排队/运行中点击直接进等待页）、attempt、视频结果视频或照片逐张标注图、完整报告 | `/analysis-jobs/:id`、`/report`、`/result-photo/:name` |
| 记录脊柱 | `/records` | 直接改造 activetheory.net 镜像的脊柱界面：每块屏幕播放我们一条分析 overlay 视频，点击进报告 | `GET /reports`、`/analysis-jobs/:id/result-video` |
| 报告中心 | `/reports` | 按关键词/养殖场/状态查询历史报告 | `GET /reports` |
| 个人中心 | `/profile` | 显示名/电话、我的养殖场、最近报告 | `GET/PATCH /users/me` |
| 管理后台 | `/admin`（仅 ADMIN） | 系统总览、用户启停、失败任务重试/取消 | `/admin/**` |

- 视频可以挂到养殖场（`POST /videos` 可选 `farmId`），报告归档、汇总与建议都按养殖场维度聚合；
- `/farms/:id/summary` 汇总视频/任务/报告数、最近报告的平均单帧鱼数、鱼种比例与健康分布；
- `/farms/:id/advice` 是**规则化建议**（按最新报告指标 + 档案完整度生成，`basis` 明确写“非模型预测”），可用于饲料/密度/巡检方向；
- 新增/修改的共享契约在 `packages/contracts/src/index.ts`，后端设计见 `docs/design/modules/backend-farms-v2.md`，页面设计见 `docs/design/modules/web-pages-v2.md`。

### 分析等待页与记录脊柱（V2.1）

- **分析等待页 `/analysis/:jobId`**：上传视频提交任务后自动跳转；暗色全屏界面里一群 3D 低模鱼在首页同款雪山背景前游动，深色进度条直接绑定任务真实 `progress` 与 `stage`（领取任务 → 探测视频 → 加载模型 → 逐帧检测 → 叠加渲染 → 生成报告），下方显示已处理帧数与耗时；完成后展示平均单帧鱼数、抽帧数、主要鱼种、不确定检测数，并给出「查看完整报告 / 打开记录脊柱 / 继续上传」；失败/取消也有对应状态与回退入口。
- **记录脊柱 `/records`**：按 web-craft-skill 流程把 activetheory.net 的 Work/脊柱界面**镜像到本地后直接改造**（`apps/web/public/spine/`，iframe 加载；不复制原站 preview/reel/music 视频）：`records-bridge.js` 读取我们的 `/api/v1/reports` 与 result-video blob，替换屏内文案（视频/养殖场/指标），保留原站螺旋、相机、脊柱和滚动逻辑；点击屏幕打开对应任务报告；整体叠加雪山冷蓝白色系，脊柱/屏幕保留原材质颜色；右上角保留原站自己的导航，右侧原生滚动条即进度条，不再有自定义胶囊。镜像/第三方素材仅本地学习对照，详见文末「第三方参考素材说明」。注入脚本 `records-bridge.js` 的源码是 `apps/web/src/spine/**` 的 TypeScript，用 `pnpm --filter @fish/web build:spine` 生成单文件 IIFE 产物；镜像自带的 `app.*.js`/shader 是第三方压缩产物，保持原 JS 不动。
- 设计说明：`docs/design/modules/analysis-records-page.md`；分析页鱼模型在 `apps/web/public/models/fish/*.glb`，用 `glb.ts` 直接解析、`FishSwimCanvas` 渲染。

### 照片批量分析（V2.2）

照片和视频共用同一套异步任务/attempt/报告链路，不新增数据库表：一次照片批次登记为一条 `videos` 资产（`mimeType=application/x-fish-photo-batch`，`storageKey` 指向 batch 目录下的 `manifest.json`），任务继续用 `analysis_jobs.video_id` 关联。

```text
/photos（照片工作台）
  → POST /api/v1/photo-analysis（files[]：jpg/jpeg/png/webp/zip；可选 farmId）
  → 落盘 uploads/photo-batches/<batchId>/ + manifest.json
  → 创建 assets + analysis_jobs（parameters.extra.mediaType=PHOTO）
  → worker claim（mediaType=PHOTO + photos[]）
  → 图片逐张检测 / ZIP 解压后逐张检测
  → results/<jobId>/<attemptId>/photos/<index>.jpg + report.json（photos[]）
  → /analysis/:jobId 等待页复用视频进度页 → /tasks/:jobId 展示逐张标注图与报告
```

- 前端：`apps/web/src/pages/PhotoUploadPage.tsx`、`PhotoGallery.tsx`；单图/多图/ZIP 都支持，单文件 ≤25MB、一次 ≤50 个文件；
- 后端：`apps/api/src/photo-analysis/`；返回 `{ asset, job }`，报告里的逐张标注图通过 `GET /api/v1/analysis-jobs/:id/result-photo/:name` 鉴权下发；
- 模型服务：`services/model-service/model_service/photo_pipeline.py`；报告保持 `report-1.0` 并新增可选 `mediaType=PHOTO` / `photos[]`，`counts.averageFishPerFrame` 表示平均每张照片鱼数，`trackCount` 固定 0（照片没有轨迹语义），`health` 仍全部计 `uncertain`；
- 设计文档：`docs/design/photo-analysis.md`。

### 本地跑通一次真实分析（Python worker）

`dev.ps1` / `dev.sh` 会**自动检测并启动**模型 worker（脚本不再硬编码某台机器的 DSH Python 路径；用 `MODEL_SERVICE_PYTHON` 或 PATH 里的 `python`/`python3` 指定解释器）：浏览器里上传视频后，任务会从 `QUEUED` 自动变成 `RUNNING → SUCCEEDED`，分析等待页的进度条随之推进。如果上传后一直停在 0% 且任务状态是“排队中”，说明 worker 没在跑，检查启动日志里的 Python 依赖警告。

依赖：Python 3.11+、
umpy`、`Pillow`、`onnxruntime`、`imageio-ffmpeg`（pip 自带 ffmpeg，无需系统安装）。

```powershell
# 1) 安装依赖（本机测试用 DSH 自带 Python，也可用 venv）
$py = "D:\tools\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"
& $py -m pip install -i https://pypi.org/simple -r services/model-service/requirements.txt

# 2) 正常用 dev.ps1 启动即可（会自动拉起 worker）；
#    也可以手动常驻：Set-Location services/model-service; & $py -m model_service.run_worker
#    或只领一个任务处理完退出：& $py -m model_service.run_worker --once
#    指定解释器：$env:MODEL_SERVICE_PYTHON = $py; .\scripts\dev.ps1

# 3)（可选）不经过后端的离线单视频测试
& $py -m model_service.run_once --video "D:\path\sample.mp4" --out-dir test-output/offline
```

- 模型权重：`training/modules/segmentation/weights/seg-002-fish10/best.onnx`（十类实例分割、640×640 输入；模型卡同目录）；
- 报告契约：`report-1.0`，`health` 目前全部 `uncertain`（`cls-exp006-seed0` 权重已入库，但 model-service 尚未接入）、无跟踪（`trackCount=0` 并在 `counts.note` 说明）、尺寸只有 pixel；
- 详细说明：`services/model-service/README.md`、`services/model-service/EVIDENCE.md`、`docs/design/modules/model-service-runtime.md`；
- 服务端单测：`cd services/model-service && python -m unittest discover -s tests -v`。


```powershell
# Windows 用户可先把 pnpm 的依赖 store 和元数据缓存放到 D 盘；路径按本机磁盘调整。
pnpm config set store-dir D:\\pnpm-store
pnpm config set cache-dir D:\\pnpm-cache

pnpm install
pnpm dev
```

如果安装时遇到镜像连接重置，可只对本次安装切换 npm 官方源：

```powershell
pnpm install --registry=https://registry.npmjs.org
```

`store-dir` 和 `cache-dir` 是 pnpm 的全局配置，不会把个人机器路径提交到仓库；`pnpm-lock.yaml` 用于固定依赖版本，正常情况下应使用 `pnpm install --frozen-lockfile` 安装。

- Web：`http://localhost:5173`
- API：`http://localhost:3001/api/v1/health`

### 数据库与本地环境

后端已切到 MySQL（TypeORM + 手写迁移）。本地可以用 docker 起一个 MySQL 8：

```powershell
docker run -d --name mysql-test -p 3306:3306 -e MYSQL_ROOT_PASSWORD=123456 -e MYSQL_DATABASE=coursedb mysql:8.0
docker exec mysql-test mysql -uroot -p123456 -e "CREATE DATABASE IF NOT EXISTS fish CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
```

复制 `.env.example` 为 `.env`（已被 `.gitignore` 忽略，禁止提交真实密码），按本机情况调整后执行：

```powershell
pnpm --filter @fish/api db:migrate   # 建表
pnpm --filter @fish/api db:seed      # 创建管理员账号（默认 admin / ChangeMe123!，登录后立刻改密码）
pnpm dev                             # 启动 web + api
```

- `apps/api` 的开发脚本是 `tsc --watch` + 
ode --watch`，不用 `tsx`：esbuild 不支持 `emitDecoratorMetadata`，Nest 依赖注入会拿不到构造函数类型。
- `packages/contracts` 的 `exports` 指向 `dist`，所以 `pnpm build`/`pnpm dev` 前需要先构建 contracts；`pnpm typecheck` 和 `pnpm dev` 已按顺序处理。
- 上传的原始视频写到 `STORAGE_DIR/uploads/`，worker 产物写到 `STORAGE_DIR/results/<jobId>/<attemptId>/`，两者都在 `.gitignore` 内。

验证命令：

```powershell
pnpm test
pnpm typecheck
pnpm build
```

目前已提供：共享 Zod 契约、JWT 登录注册改密、图形验证码/邮箱验证码认证、视频上传落盘与 Range 下载、分析任务状态机与 attempt、报告查询、管理员接口（用户/任务/模型版本/系统摘要）、Python worker 内部协议（领取、探测、进度、结果）。模型推断已由 `services/model-service` 实现，协议见 [docs/design/model-service-protocol.md](docs/design/model-service-protocol.md)；模型选择/多模型路由、cls 部署和跟踪仍属于后续能力。

## 第三方参考素材说明

`apps/web/public/assets/` 里的 3D 场景、纹理、音频等素材来自第三方站点 igloo.inc 的公开页面，仅用于本项目学习与本地原型对照；这些素材的版权归原站点所有，不应被当作本仓库可再分发的资产，也不代表对原站点做任何授权声明。若要对外发布或商用，需要替换为自有素材。

`apps/web/public/assets/hints/` 里的眼睛/钻石/糖果/骷髅贴纸裁自 [lusion.co](https://lusion.co/) 首页公开的贴纸图集（保留原始 atlas 与来源说明），同样仅用于本地学习/演示；版权归原站点，对外发布或商用需替换为自有或已授权素材。箭头使用 Openclipart 的 Comic Arrow（CC0，已重新着色为灰白）贴图，不是本项目自绘；CLICK HERE 使用 Luckiest Guy 字体（Apache-2.0，经 Fontsource 下载）；CLICK HERE 标签与动态定位逻辑为本项目自写。

`apps/web/public/spine/`（约 30MB）是 `https://activetheory.net/` 公开页面的本地镜像 + Fish Vision 改造（`records-bridge.js`、改过的 `index.html`/shader 常量、补抓的场景贴图），按用户要求用于「记录脊柱」功能页的对照与本地原型。镜像中**不包含**原站 preview/reel/music 视频；原站字体、着色器、贴图同样仅本地学习对照，版权归原站点，不构成再分发授权，对外发布前需替换为自有素材。我们新增的是 bridge 数据注入逻辑、雪山色系覆盖层、页面文案与我们自己的 overlay 视频（来自本项目分析任务）。

我们自己新增的内容包括：体积纹理 `apps/web/public/assets/images/volumes/fish_*.ktx2`（由 `scripts/bake-fish-volumes.py` 从本地鱼模型烘焙）、`App3D-fish40.js`、`index-fish40.js`、`index-fish-shared.js`、`home.html` 与 `fish-entry.js` 的改动、`scripts/fish-volume-models/` 下的鱼模型（来源见该目录 README）。

## 新成员使用方式

本仓库不使用新的外部文档平台；需求、设计、实验和工作报告都以 Markdown 形式提交到 GitHub。

### 1. 获取仓库

有仓库写权限的成员：

```powershell
git clone https://github.com/cheng180/fish.git
cd fish
```

没有写权限的成员先 Fork `cheng180/fish`，再 clone 自己的 fork：

```powershell
git clone https://github.com/<your-account>/fish.git
cd fish
git remote add upstream https://github.com/cheng180/fish.git
```

无论是 clone 官方仓库还是 fork，都不能直接向 `main` 推送。

### 2. 加载对应 skill

所有成员固定加载两个 required skill：`fish-project-governance` 和 `fish-documentation`。之后只加载自己负责的模块 skill；不要把所有 skill 一次性加载。

| 工作内容 | 加载 skill | 主要文档 |
|---|---|---|
| 所有人：Issue、分支、PR、报告 | `required/fish-project-governance` + `required/fish-documentation` | `docs/team/`、`docs/reports/` |
| 潘禹恒、姜瀚镇、刘浩洋：数据集、训练、推理和模型交付 | `deep-learning/fish-deep-learning` | `docs/datasets/`、`docs/model/`、`docs/design/` |
| 程鹏炜：TypeScript 页面 | `owner-only/fish-frontend` | `docs/requirements/`、`docs/design/` |
| 程鹏炜：TypeScript API 和任务编排 | `owner-only/fish-backend` | `docs/design/` |
| 程鹏炜：测试、部署和发布 | `owner-only/fish-testing-deployment` | `docs/requirements/`、`docs/team/` |

如果宿主不会自动发现仓库内的 skill，可将对应目录复制到本机 Agent Skills 根目录。Windows PowerShell 示例：

```powershell
$skillRoot = Join-Path $env:USERPROFILE '.codex\skills'
New-Item -ItemType Directory -Force $skillRoot | Out-Null
Copy-Item .\skills\required\fish-project-governance $skillRoot -Recurse -Force
Copy-Item .\skills\required\fish-documentation $skillRoot -Recurse -Force
Copy-Item .\skills\deep-learning\fish-deep-learning $skillRoot -Recurse -Force
# 程鹏炜按任务额外复制 owner-only 下的 skill，不要求模型成员复制
# Copy-Item .\skills\owner-only\fish-frontend $skillRoot -Recurse -Force
# Copy-Item .\skills\owner-only\fish-backend $skillRoot -Recurse -Force
# Copy-Item .\skills\owner-only\fish-testing-deployment $skillRoot -Recurse -Force
```

只复制当前工作需要的 skill；skill 更新后重新从仓库同步，不在本机私自维护另一份规则。

### 3. 标准工作流程

1. 先创建 Issue：写清背景、目标/非目标、影响模块、验收条件、依赖和风险。
2. 个人分支从最新 `main` 创建（所有人一致）：模型组分支名带模块代号 `train/cls-*`（二分类）、`train/det-*`（十类鱼种目标检测）、`train/seg-*`（十类鱼种实例分割）、`train/underwater-*`（水下数据），其他模块用 `feat/`、`fix/`、`docs/`。示例：`feat/123-video-upload`、`train/cls-ras-mortdb-baseline`、`docs/125-dataset-report`。`model/framework` 已归档只读，不再作为起点。
3. 按工作起始日期、姓名和工作内容创建报告目录：

   ```text
   docs/reports/YYYY-MM-DD-姓名-工作内容/
   ├─ 工作报告.md
   ├─ evidence-01-页面或命令.png
   └─ evidence-02-结果或日志.png
   ```

4. 加载对应 skill，按需求/设计文档中的接口和验收标准工作。
5. 本地验证并把命令、结果、PNG 截图/视频、模型版本或数据集版本写入报告和 PR。截图和 `工作报告.md` 必须放在同级目录；没有截图工具时可以让 Agent 协助截图，提交前由维护者检查并清理敏感信息。
6. 推送个人分支，创建 PR，关联 Issue，邀请对应模块成员 Review。
7. 修复 Review 意见；由仓库维护者合并到 `main`，验证完成后再关闭 Issue。

### 4. 不允许的操作

- 直接推送或直接修改 `main`。
- 把密码、Token、SSH 私钥、用户视频、数据集压缩包或模型权重提交到仓库。
- 用“效果更好”“已经完成”等没有命令和数据支撑的描述替代验证证据。
- 用新的外部文档平台替代本仓库的需求、设计、实验和工作报告。


## License

本项目使用 [MIT License](LICENSE)。第三方数据集/模型/素材仍归原权利人，许可与署名见 [docs/datasets/sources.md](docs/datasets/sources.md) 和各模型卡。
