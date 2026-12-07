# 业务后端总模块详细设计

## 1. 模块定位

`apps/api` 是养殖鱼类视频识别系统的 TypeScript 业务后端（NestJS 11 + TypeORM 1 + MySQL 8）。它负责身份权限、视频资产、分析任务编排、报告、管理台，以及和 Python 模型服务的任务协议；**不做**视频解码、推理和叠加渲染。

```text
apps/api/src/
├─ admin/            管理台：用户、任务、系统状态
├─ analysis-jobs/    任务状态机、attempt、取消/重试
├─ auth/             登录注册、JWT guard、角色守卫
├─ common/           统一错误体、异常过滤器、视频流式下发
├─ config/           环境变量读取与校验（含 .env）
├─ database/         DataSource、手写迁移、幂等种子
├─ health/           健康检查（数据库 + 队列）
├─ model-versions/   模型版本登记、默认生产模型
├─ reports/          报告落库与查询
├─ users/            用户实体
├─ videos/           上传校验、本地存储、元信息、Range 下载
└─ worker/           /internal/worker 任务协议
```

## 2. 分层与约定

| 层 | 职责 | 约定 |
|---|---|---|
| Controller | 取当前用户、解析入参、调用 service | 不写业务判断；参数用 zod schema 校验 |
| Service | 业务规则、状态机、权限判断 | 抛 `common/api-error.ts` 的 helper，返回契约 DTO |
| Entity / Repository | 表结构与查询 | json 列用宽松记录类型，避免 TypeORM DeepPartial 限制 |
| common | 错误体、异常过滤器、流式响应 | 错误一律 `{ code, message }` |
| config | 环境变量 | 生产环境缺 `JWT_SECRET` 直接启动失败 |

## 3. 鉴权模型

- 全局 `JwtAuthGuard`：默认保护所有路由，`@Public()` 显式放行（`/health`、`/auth/register`、`/auth/login`、`/internal/worker/**`）。
- 每次请求回查数据库校验用户状态，账号被禁用后旧 token 立即失效。
- `RolesGuard` + `@Roles("ADMIN")` 做角色校验，`/admin/**` 必须管理员。
- worker 内部接口用 `X-Worker-Token`，与用户 JWT 完全分离，前端拿不到。
- 越权统一 403，未登录 401；不泄露“资源存在但无权”以外的信息。

## 4. 数据表

| 表 | 用途 | 关键约束 |
|---|---|---|
| `users` | 账号 | `username` 唯一；密码只存 bcrypt hash |
| `videos` | 视频资产 | 只存相对 `storage_key`；软删除 `deleted_at` |
| `analysis_jobs` | 分析任务 | 状态枚举 + `current_attempt_id` + 租约 |
| `job_attempts` | 每次领取的记录 | `(job_id, attempt_no)` 唯一 |
| `reports` | 结构化报告 | `job_id` 唯一，一任务一份 |
| `model_versions` | 模型版本 | `(name, version)` 唯一；默认模型唯一 |

迁移是**手写 DDL**（`database/migrations/1750000000000-init-schema.ts`，6 张 `CREATE TABLE`），不使用 `synchronize` 建表；生产必须执行 `pnpm --filter @fish/api db:migrate`。

## 5. 与其它模块的边界

- **前端**：只调用业务后端；不直接访问模型服务、不拼 `storage` 路径。
- **模型服务（worker）**：通过 `/internal/worker/**` 领取任务、回填元信息、上报进度和结果；协议见 [模型服务任务协议](../model-service-protocol.md)。
- **模型训练工程**：不共享代码，只共享各自模块的类别字典（cls/det/seg）和报告口径；报告 payload 的新增尺寸字段是**可选向后兼容字段**，不需要数据库迁移。

## 6. 环境与运行

| 变量 | 说明 |
|---|---|
| `DB_HOST/DB_PORT/DB_USERNAME/DB_PASSWORD/DB_DATABASE` | MySQL 连接 |
| `DB_SYNCHRONIZE` | 只允许开发临时开启，生产必须 false |
| `JWT_SECRET` / `JWT_EXPIRES_IN_SECONDS` | 登录态 |
| `STORAGE_DIR` / `MAX_UPLOAD_MB` | 本地存储与上传上限 |
| `WORKER_TOKEN` / `WORKER_LEASE_SECONDS` | worker 鉴权与租约 |
| `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD` | 首次 seed 的管理员 |

- 开发脚本是 `tsc --watch` + `node --watch`：**不能用 tsx**，esbuild 不支持 `emitDecoratorMetadata`，Nest 依赖注入会拿不到构造函数类型。
- `packages/contracts` 的 `exports` 指向 `dist`，dev 前必须先编译 contracts。

## 7. 验收口径

- `pnpm --filter @fish/api typecheck` / `test` 通过；`pnpm typecheck` / `test` / `build` 全绿。
- 空库上迁移可执行，种子可重复执行（幂等）。
- 未登录 401、越权 403、状态非法 409、上传超限 400。
- `/health` 返回数据库状态和队列数量。
- 服务层单测不依赖真实 MySQL（用假 Repository）。

## 8. 分工与变更

`apps/api` 由程鹏炜维护（前后端与部署负责人）。模型组按 worker 协议接入，不修改业务表结构；需要改动任务协议或报告 schema 时，先改 `packages/contracts` 和本文档，再改实现，并在 PR 中说明对四个模型模块（`cls` 活死二分类、`det` 十类鱼种检测、`seg` 十二类鱼种实例分割、`underwater` 水下数据）的影响。
