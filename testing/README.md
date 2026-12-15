# Fish Farm 测试模块（`testing/`）

这是 Fish Farm 的**独立测试模块**：不改业务代码、不 import 应用内部实现，通过 HTTP 契约验证部署到服务器上的网站和 API。设计原则沿用仓库的分层与解耦：

- **测试资产**（JMX）只描述场景，不写死环境、账号和路径；
- **运行器**（Bat/PowerShell）负责取 token、组装参数、执行 JMeter 和落盘结果；
- **文档**定义范围、环境、用例矩阵和验收口径；
- 测试代码不依赖生产服务器上的源代码，也不在生产服务器上运行压测。

> **重要：JMeter 不需要上传到服务器。** JMeter 是负载发生器，应运行在测试机/CI runner；在 2C/1.6G 的生产 ECS 上跑 JMeter 会抢占 API、worker 和 MySQL 的资源，测出来的结果也不可信。仓库只需要 JMeter 测试计划、运行脚本和报告模板。

## 目录

```text
testing/
├─ README.md                         # 本文件
├─ docs/
│  ├─ test-strategy.md               # 分层、范围、入口/退出标准
│  ├─ jmeter-conventions.md          # JMX 写法、命名、变量、断言规范
│  ├─ test-matrix.md                 # 场景矩阵与生产安全等级
│  └─ environment.md                 # 环境、账号、样片、结果保存
└─ jmeter/
   ├─ README.md                      # JMeter 运行说明
   ├─ plans/                         # JMX 测试计划
   │  ├─ 00-health.jmx
   │  ├─ 01-auth.jmx
   │  ├─ 02-farm-read.jmx
   │  ├─ 03-farm-write.jmx
   │  ├─ 04-video-flow.jmx
   │  ├─ 05-mixed-load.jmx
   │  └─ 06-security-negative.jmx
   ├─ config/
   │  └─ jmeter.properties.example   # 环境参数示例，不含真实密码
   ├─ scripts/
   │  ├─ run-jmeter.bat              # Windows 入口
   │  ├─ run-jmeter.ps1              # 参数、token、JMeter 调用
   │  └─ get-token.ps1               # 通过验证码登录获取 Bearer token
   └─ results/                       # JTL/HTML/日志，默认不入库
```

## 分层

| 层 | 内容 | 工具 | 依赖 |
|---|---|---|---|
| L0 单元/契约 | 现有 `pnpm test`，controller/service/契约单测 | Vitest | 本地，无需部署 |
| L1 部署冒烟 | 健康检查、验证码、登录、越权 401 | JMeter `00`/`01`/`06` | 目标环境可访问 |
| L2 API 功能 | 登录后读接口、模型目录、报告/任务列表 | JMeter `02` | 测试账号 token |
| L3 业务写流程 | 养殖场创建/更新/汇总；视频上传/任务/报告 | JMeter `03`/`04` + 手工/后续 Playwright | **仅 staging/经批准环境** |
| L4 性能 | 混合读压测、延迟/吞吐/错误率 | JMeter `05` | 独立测试机或 CI |
| L5 UI E2E | 登录→工作台→上传→分析→报告、转场/空态 | Playwright/人工 | 浏览器环境 |

JMeter **只覆盖 L1–L4**；3D 转场、Canvas 视觉、移动端布局等 DOM/WebGL 行为不能靠 JMeter 断言，应放到 L5，避免把负载工具当 UI 测试工具。

> 最近一次只读阶梯压测记录：[`docs/reports/2026-12-15-fish-read-load/README.md`](../docs/reports/2026-12-15-fish-read-load/README.md)。当前观测在本机 JMeter 组合下 100 并发延迟拐点、250+ 出现 TLS/连接握手错误；受本地客户端吞吐限制，尚不能据此认定服务器极限。

> 前端运行时调用可见性由 [`docs/design/request-tracing.md`](../docs/design/request-tracing.md) 定义：`/trace` 页面采集当前浏览器会话的 API 协议、状态、耗时、Resource Timing 分阶段瀑布和脱敏后的请求/响应预览；它与 [`/performance`](../docs/design/performance-testing.md) 的只读快照、`testing/jmeter` 的压测三者互补。

## 快速开始（Windows）

前置条件：

1. 本机安装 Java 17+ 和 Apache JMeter 5.6.x；
2. 设置 `JMETER_HOME`，或把 `jmeter.bat` 所在目录放入 `PATH`；
3. 测试账号只放在环境变量，不写进仓库。

```powershell
# 1) 公共健康检查，不需要登录
.\testing\jmeter\scripts\run-jmeter.bat -Plan 00-health.jmx

# 2) 登录/验证码冒烟；账号来自环境变量
$env:FISH_USERNAME = "test-user"
$env:FISH_PASSWORD = "********"
.\testing\jmeter\scripts\run-jmeter.bat -Plan 01-auth.jmx

# 3) 登录后的只读功能检查；脚本会先用 01 同样的方式取 token
.\testing\jmeter\scripts\run-jmeter.bat -Plan 02-farm-read.jmx

# 4) 混合读压测（示例：10 并发，持续 60 秒）
.\testing\jmeter\scripts\run-jmeter.bat -Plan 05-mixed-load.jmx -Threads 10 -RampUp 10 -Duration 60
```

运行结果保存在：

```text
testing/jmeter/results/<plan>-<timestamp>/
├─ result.jtl
├─ report/        # JMeter HTML 仪表盘
└─ jmeter.log
```

## 生产安全规则

- `00`、`01`、`06` 可在生产执行（只读/登录/负向检查）；
- `02` 可在生产执行（只读）；
- `03` 会创建养殖场且没有删除接口，**默认禁止生产执行**，必须显式 `-AllowWrites` 且在 staging/测试账号；
- `04`（视频上传/分析）会写入视频、任务和报告，生产执行前必须确认测试数据可保留或有清理方案；
- `05` 是负载测试，**不要让压测机指向生产**，除非有明确窗口、监控和限流；
- 任何 JMX 都不得包含真实密码、token、手机号、邮箱或服务器 IP 凭据；
- 日志和截图进入 `docs/reports/...` 前要脱敏。

## 与现有测试的关系

```text
pnpm test              # L0：契约/API/Web 单测
post-deploy smoke      # L1/L2：本模块 00/01/02/06
staging business test  # L3：03/04
load test              # L4：05（独立环境/测试机）
UI acceptance          # L5：Playwright/人工
```

正式发布前至少跑 `pnpm test`、`00-health`、`02-farm-read`，以及一次人工/自动的端到端视频冒烟；测试记录放进 `docs/reports/YYYY-MM-DD-姓名-工作内容/`。
