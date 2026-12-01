# Fish Farm Video Intelligence

养殖鱼类视频识别与分析系统。当前阶段以“用户上传养殖场视频，后台异步分析，播放带标注的视频并查看汇总报告”为交付目标；硬件摄像头实时接入作为后续适配能力。

## 文档入口

- [产品需求文档](docs/requirements/product-requirements.md)
- [详细设计文档](docs/design/technical-design.md)
- [模型模块详细设计](docs/design/modules/model-image-understanding.md)
- [团队协作与仓库规范](docs/team/project-governance.md)
- [模型实验记录模板](docs/model/experiment-record-template.md)
- [死鱼数据集选择与维护规范](docs/datasets/dead-fish-dataset-selection.md)
- [数据集标注规范 v0.1](docs/datasets/annotation-spec-v0.1.md)
- [数据版本清单 v0.1](docs/datasets/manifests/dataset-v0.1.yaml)
- [数据集来源说明书](docs/datasets/dataset-sources.md)
- [工作报告归档](docs/reports/README.md)
- [共享 skills 目录](skills/README.md)

## 当前范围

- 业务应用：TypeScript monorepo；Web 前端和业务 API、任务编排、共享类型统一使用 TypeScript。
- Agent（可选）：只有需要自然语言报告解读、问答或流程编排时，才增加独立 Java 21 + Spring Boot + Spring AI 服务。
- 模型：独立 Python 推理服务，负责检测/分割、跟踪、健康状态判定和带标注视频生成。
- 训练：AutoDL + Conda + Python 3.10；深度学习训练和 GPU 推理保留 Python，不强行改成 TypeScript。

当前仓库已经包含前后端可运行的基础框架；模型训练和 GPU 推理仍由独立 Python 服务负责，当前 TypeScript API 只创建视频资产元数据和排队任务，不伪造推理结果。

建议的后续目录：

```text
apps/web/                 # React + Vite + TypeScript
apps/api/                 # NestJS/Fastify + TypeScript
packages/contracts/       # 前后端/模型契约
services/model-service/   # Python + PyTorch GPU 推理
services/agent-service/   # 可选：Java + Spring AI
training/                 # Python 训练工程
```

## 本地启动基础框架

前置环境：Node.js 22+、pnpm 10+。项目使用 pnpm workspace，不要在子目录单独初始化另一套包管理器。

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

- `apps/api` 的开发脚本是 `tsc --watch` + `node --watch`，不用 `tsx`：esbuild 不支持 `emitDecoratorMetadata`，Nest 依赖注入会拿不到构造函数类型。
- `packages/contracts` 的 `exports` 指向 `dist`，所以 `pnpm build`/`pnpm dev` 前需要先构建 contracts；`pnpm typecheck` 和 `pnpm dev` 已按顺序处理。
- 上传的原始视频写到 `STORAGE_DIR/uploads/`，worker 产物写到 `STORAGE_DIR/results/<jobId>/<attemptId>/`，两者都在 `.gitignore` 内。

验证命令：

```powershell
pnpm test
pnpm typecheck
pnpm build
```

目前已提供：共享 Zod 契约、JWT 登录注册改密、视频上传落盘与 Range 下载、分析任务状态机与 attempt、报告查询、管理员接口（用户/任务/模型版本/系统摘要）、Python worker 内部协议（领取、探测、进度、结果）。模型推断仍由后续 `services/model-service` 实现，协议见 [docs/design/model-service-protocol.md](docs/design/model-service-protocol.md)。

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
2. 个人分支从对应基线创建：模型组三人（潘禹恒、姜瀚镇、刘浩洋）从 `model/framework` 开，其他模块从 `main` 开。示例：`feat/123-video-upload`、`model/exp-001-ras-mortdb`、`docs/125-dataset-report`。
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
