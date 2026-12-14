# 测试矩阵

| Plan | 场景 | 身份 | 默认线程/循环 | 生产可跑 | 关键断言 |
|---|---|---|---|---|---|
| `00-health.jmx` | 公共健康检查 | 匿名 | 1 / 1 | 是 | HTTP 2xx；`status=ok`；`database=up` |
| `01-auth.jmx` | 验证码→登录→`/auth/me` | 匿名→登录 | 1 / 1 | 是（会消耗验证码/登录） | captcha 可解析；登录 2xx；token 可提取；`/auth/me` 2xx |
| `02-farm-read.jmx` | 登录后只读矩阵 | Bearer | 1 / 1 | 是 | `/auth/me`、`/users/me`、`/farms`、`/reports`、`/analysis-jobs`、`/model-versions` 全部 2xx |
| `03-farm-write.jmx` | 创建/读取/修改/汇总/建议/报告列表 | Bearer | 1 / 1 | **否，默认 staging** | 创建返回 `id`；后续全部 2xx；唯一名称 |
| `04-video-flow.jmx` | 上传视频→创建分析任务→轮询→报告 | Bearer | 1 / 1 | **否，需样片/批准** | 上传成功；任务最终 `SUCCEEDED`；报告可读（见后续扩展） |
| `05-mixed-load.jmx` | 混合读负载 | Bearer | 10 / scheduler 60s | **否**（独立负载环境） | 全部 2xx；错误率、P95/P99、吞吐留档 |
| `06-security-negative.jmx` | 无 token/坏 token/未授权访问 | 匿名/坏 token | 1 / 1 | 是 | 预期 401；负向样本标记 expected |

## 当前实现状态

已纳入仓库并经过 JMeter 5.6.3 CLI 验证：

- `00-health.jmx`
- `01-auth.jmx`
- `02-farm-read.jmx`
- `03-farm-write.jmx`（staging-only）
- `04-video-flow.jmx`（staging-only，需要 `-VideoFile` 样片；会写视频/任务并删除视频）
- `05-mixed-load.jmx`
- `06-security-negative.jmx`

`04-video-flow.jmx` 已提供 multipart 上传、创建分析任务、While 轮询、报告读取和视频清理的 JMX 结构；已用本地 mock API 验证 upload/poll/assert 流程，未在生产执行。第一次真实运行请在 staging 或批准的测试窗口进行，并确认任务状态、报告和清理结果。

## 建议手工/后续 E2E（L5）

| 场景 | 步骤 | 验收 |
|---|---|---|
| 登录转场 | 登录→工作台 | 登录后能看到海洋背景/水波转场，卡片正常出现 |
| 养殖场空态 | 新账号打开 `/farms` | 空态标题和说明保留，无白色标题底块 |
| 养殖场创建 | 打开表单创建 | 列表/详情出现，刷新后仍然存在 |
| 视频分析 | 上传固定样片→创建任务→任务详情→报告 | 状态从 QUEUED→RUNNING→SUCCEEDED，报告可打开 |
| 报告下载 | 结果视频/照片/JSON | 可播放/下载，不用原始视频冒充结果 |
| 个人中心 | 打开 `/profile` | 资料、修改密码、会话正常 |
| 退出 | 退出后访问 `/farms` | 跳登录，不接受旧 token |

## 结果判定

- 冒烟/功能：计划中所有样本 `success=true`，且负向计划 401/403 符合预期；
- 负载：错误率 ≤ 1%（窗口阈值可配置），P95 在基线内，无服务端 5xx/任务永久卡住；
- 任何 P0/P1 缺陷都记为阻塞发布。
