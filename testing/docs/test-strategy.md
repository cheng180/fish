# 测试策略（Fish Farm 部署验收）

## 1. 目标

验证已经部署到阿里云 ECS 的 Fish Farm Web/API/Worker 链路：

1. 服务可访问，健康检查和数据库状态正确；
2. 登录、验证码、Bearer 鉴权、越权/无效 token 行为正确；
3. 登录后的养殖场、任务、报告、模型目录等只读接口契约稳定；
4. 关键写流程（创建养殖场、上传视频、创建分析任务、轮询报告）在 staging 可复现；
5. 负载下错误率、延迟和吞吐有基线，不把生产服务器当压测机；
6. 每次发布有可追溯的结果、截图、报告和回滚依据。

## 2. 范围

### In scope

- HTTP API：`/api/v1/health`、`/api/v1/auth/*`、`/api/v1/farms*`、`/api/v1/videos*`、`/api/v1/analysis-jobs*`、`/api/v1/reports*`、`/api/v1/model-versions*`、`/api/v1/admin/*`（负向/权限）；
- 部署环境：生产 `https://fish.pengweicheng.cn`，以及 staging/测试环境（通过 `-Jprotocol/-Jhost/-Jport` 切换）；
- 部署后的验收和回归：健康、登录、读取、越权、写入和性能。

### Out of scope（由其他层负责）

- 单元测试和 TypeScript 类型检查：已有 `pnpm test` / `pnpm typecheck`；
- 3D 海洋转场、WebGL、Canvas、CSS 动画和移动端布局：由 L5 Playwright/人工验证；
- Python 模型精度、训练和数据集评测：由模型模块和实验记录负责；
- 生产服务器上直接运行 JMeter 压测：明确禁止；
- 模型权重/MinIO 管理：见模型管理 skill。

## 3. 分层与边界

```text
L0 单元/契约        pnpm test
L1 部署冒烟         testing/jmeter/plans/00-health.jmx
                    testing/jmeter/plans/01-auth.jmx
                    testing/jmeter/plans/06-security-negative.jmx
L2 API 只读         testing/jmeter/plans/02-farm-read.jmx
L3 写/业务          testing/jmeter/plans/03-farm-write.jmx
                    testing/jmeter/plans/04-video-flow.jmx（需样片）
L4 负载             testing/jmeter/plans/05-mixed-load.jmx
L5 UI E2E           人工/后续 Playwright
```

各层之间通过 HTTP 契约解耦：

- JMX 不 import TypeScript/Python 代码；
- 不依赖数据库直连，不用 SQL 造数；
- 测试数据通过公共 API 创建；
- 环境由 `-J` 属性注入，不在 JMX 中写死 URL 和密码；
- 一个 plan 只验证一个明确目标，失败可独立重跑。

## 4. 测试环境

| 环境 | 用途 | 地址 | 写入策略 |
|---|---|---|---|
| production | 发布后只读冒烟/监控 | `https://fish.pengweicheng.cn` | 只允许 00/01/02/06；默认禁止 03/04/05 |
| staging | 写流程、视频流程、压测 | 由部署配置提供 | 测试账号可写 |
| local | 开发自测 | `http://127.0.0.1:3001` | 可使用本地数据库 |

账号：

- 使用专用测试账号，不用管理员日常账号做压测；
- 账号密码只通过环境变量传入：

```powershell
$env:FISH_USERNAME = "test-user"
$env:FISH_PASSWORD = "********"
# 可选：已有 token 时直接复用
$env:FISH_ACCESS_TOKEN = "..."
```

禁止把真实账号、密码、JWT、服务器地址凭据写进 JMX、properties、CSV 或文档示例。

## 5. 测试数据

- **养殖场**：`03` 用唯一名称创建，避免与人工数据混淆；该接口目前没有删除农场，所以只能在 staging 或批准的生产测试窗口执行；
- **视频**：`04` 需要 `-JvideoFile=<绝对路径>`，样片建议 3–10 秒、无敏感内容；测试完成后按环境策略清理视频/任务/报告；
- **报告/任务**：`04` 轮询 `GET /analysis-jobs/:id`，超时/失败必须保留 JTL、日志和服务端 job id；
- **不要使用真实客户视频**做压测或提交到 Git。

## 6. 入口与退出标准

### 进入测试

- `pnpm test` 和 `pnpm typecheck` 通过；
- 部署健康检查可访问；
- 测试账号已准备，验证码登录可用；
- 已备份/确认测试数据清理策略（写流程）。

### 退出测试（发布门禁）

- L1 全部通过：`00` 无错、`01` 登录与 `/auth/me` 通过、`06` 越权 401 符合预期；
- L2 至少 `02` 全部 2xx，无明显 5xx；
- 生产发布必须有一份人工/自动端到端视频冒烟记录（见 `docs/reports`）；
- 写流程/压测结果记录环境、并发、持续时间、错误率、P95/P99 和资源观察；
- 没有未处理的高危缺陷（数据丢失、越权、任务永久卡死、报告错误）。

## 7. 缺陷分级

| 级别 | 例子 | 处理 |
|---|---|---|
| P0 | 健康检查失败、登录不可用、越权访问、任务数据丢失 | 阻止发布，立即回滚/修复 |
| P1 | 关键读接口 5xx、上传失败、报告不可访问、任务长期 QUEUED | 阻止发布 |
| P2 | 非关键接口慢、空数据文案、低优先级 UI 缺陷 | 记录并计划修复 |
| P3 | 视觉/文案优化 | 迭代处理 |

## 8. 测试节奏

- **每次 push main**：自动部署后跑 `00` + `02` 只读冒烟（CI/人工）；
- **每日**：跑 `01` + `06`，抽查 `02`；
- **发布前**：`pnpm test` + staging `03`/`04` + 人工 UI 验收；
- **发布后**：生产 `00`/`02` + 人工关键路径；
- **压测**：独立测试环境/测试机，先小并发再阶梯升压；生产压测需要窗口、监控和批准。

## 9. 结果与证据

每个测试运行保留：

```text
testing/jmeter/results/<plan>-<timestamp>/
├─ result.jtl
├─ report/               # HTML 仪表盘
└─ jmeter.log
```

发布/阶段报告只在 `docs/reports/YYYY-MM-DD-姓名-工作内容/` 中链接脱敏后的结果摘要和截图；`results/` 默认不入 Git。
