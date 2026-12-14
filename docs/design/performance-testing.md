# 站内性能测试模块设计（/performance）

> 归属：性能测试 / 测试与可观测性  
> 页面：`/performance`  
> 关联：测试资产在 `testing/`；调用轨迹在 `/trace`；完整压测在 `testing/jmeter/plans`

## 1. 定位

站内性能测试是**低并发、只读、短时**的“性能快照”，用于让登录用户在网站里直接看到当前部署的 API 延迟、吞吐和错误率。它不是 JMeter 的替代品，也不在生产 ECS 上运行 JMeter。

```text
JMeter / testing/jmeter → 测试机或 CI，完整功能/负载/压力/稳定性
/performance             → 站内 API，低并发只读快照 + 三图
/trace                   → 浏览器，实际会话的逐条请求和耗时瀑布
```

## 2. 后端

模块：`apps/api/src/performance/`

- `PerformanceModule`：注册 controller/service/entity；
- `PerformanceRunEntity` → 表 `performance_runs`；
- `PerformanceService`：创建运行、后台执行、汇总、存储、查询；
- `PerformanceController`：
  - `GET /api/v1/performance-tests`
  - `GET /api/v1/performance-tests/:id`
  - `POST /api/v1/performance-tests`（`@Roles("ADMIN")`）
- 迁移：`1750000003000-performance-runs.ts`。

### 采样逻辑

- 固定只读 GET：`/health`、`/auth/me`、`/farms`、`/reports`、`/model-versions`；
- 并发 1–3，持续 5–15 秒（请求校验 + 服务端硬限制）；
- 管理员发起时复用请求的 Bearer token；不落库 token；
- 后台异步执行，`POST` 立即返回 `RUNNING`；
- 同一时间只允许一个 `RUNNING`；超过 2 分钟的旧运行自动标记 `FAILED`；
- 结果写入 `summary` JSON，包含总请求、错误、平均/P50/P95/P99/Max、吞吐量、成功吞吐、逐秒时间线、逐接口统计；
- 目标地址来自 `PERFORMANCE_TARGET_URL`，默认 `http://127.0.0.1:3001/api/v1`；生产设置为 `https://fish.pengweicheng.cn/api/v1`。

### 安全与数据

- 只读 GET，不触发上传、分析、写入或删除；
- 所有登录用户可读运行历史；仅 ADMIN 可发起；
- 返回体不含 Authorization、cookie、密码；
- 失败消息截断到 512 字符；
- 不把 JMeter 或压测工具安装到生产服务器。

## 3. 前端

页面：`apps/web/src/pages/PerformancePage.tsx`  
图表：`apps/web/src/components/PerformanceCharts.tsx`  
样式：`apps/web/src/styles/performance.css`

- 管理员表单：并发、时长、开始按钮；
- 运行中每 1.5 秒轮询；
- 六张指标卡：总请求、吞吐量、平均响应、P99、错误率、成功吞吐；
- 三张 SVG 图：
  1. `Response Times Over Time`：每秒平均/P95；
  2. `Throughput`：每秒成功/错误请求；
  3. `Response Times by Endpoint`：逐接口平均/P95；
- 接口明细表、运行历史；
- 入口在 AppLayout 导航“性能测试”。

## 4. 与 JMeter 测试模块的关系

- 站内页面只做低并发读快照，适合发布后快速观察和课堂演示；
- JMeter 计划位于 `testing/jmeter/plans/`，由 `run-jmeter.bat` 在测试机/CI 运行；
- 完整压测、压力、稳定性、写流程和视频流程仍应使用 JMeter/staging；
- 站内页面结果不能当作容量结论，也不与 JMeter 的并发梯度混用。

## 5. 维护约定

- 修改只读接口列表、并发/时长限制、表结构或 API schema，必须同步更新本文件、`testing/docs/test-strategy.md`、前端类型和测试；
- 生产环境修改 `PERFORMANCE_TARGET_URL` 需记录在部署说明；
- 不允许把写接口加入 `/performance`，除非另行设计隔离环境、清理策略和审批；
- 页面指标或图表变更后，补一份 `docs/reports` 验证记录；
- 该模块不是审计系统，不记录用户请求体/响应体；需要逐请求透明化时使用 `/trace`（见 `request-tracing.md`）。

## 6. 验收

- `POST /performance-tests` 仅管理员可用；普通用户 `403`；
- `GET` 列表/详情对所有认证用户可用；
- 2 线程/8 秒运行能生成 `FINISHED` 和完整 summary；
- 页面三图、指标卡、接口明细、历史可见；
- 页面刷新后历史仍在（数据库）；
- 不产生业务写入；
- `pnpm --filter @fish/api typecheck`、`pnpm --filter @fish/web typecheck/build` 通过。
