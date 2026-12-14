---
name: fish-testing-deployment
description: Use only for fish integration testing, fixed-video acceptance, TypeScript application deployment, Python GPU Worker deployment, monitoring, rollback, or release verification.
---

# Fish 测试与部署（程鹏炜加载）

覆盖前端、TypeScript API、Python GPU Worker、对象存储和端到端发布。模型成员不需要加载本 skill。

## 必测场景

- 上传到报告：上传 → 任务 → Worker → 回调 → 标注视频 → 报告。
- 视频异常：可变帧率、损坏文件、无音频、旋转元数据、长视频、转码失败。
- 安全：越权访问、伪造 MIME、超大文件、路径穿越、重复请求和过期下载地址。
- 模型回归：固定样例、空结果、低照度、反光、遮挡、密集鱼群和疑似死鱼。

## 测试模块（`testing/`）

- 测试模块独立于业务代码，通过 HTTP 契约验证部署环境；入口见 [testing/README.md](../../../testing/README.md)。
- JMeter 只作为客户端/CI 负载发生器，**不要上传到生产服务器**；生产服务器只接受请求。
- 测试分层：L1 健康/登录/越权，L2 只读 API，L3 staging 写流程/视频，L4 混合读负载，L5 UI E2E。
- 运行时透明化：`/trace` 页面记录当前浏览器会话的 fetch 调用（协议、状态、耗时、Resource Timing 瀑布、脱敏头和 body 预览）；规范见 `docs/design/request-tracing.md`。不得记录 Authorization、Cookie、密码、token、验证码、邮箱/手机号。
- JMX 不写死 host/账号/token；运行器用 `-J` 属性注入，凭据只放环境变量/CI secret。
- 生产默认只跑 `00`/`01`/`02`/`06`；`03`/`04`/`05` 需要 `-AllowWrites` 或独立环境。
- 发布前至少跑 `pnpm test`、`00-health`、`02-farm-read`，并保留脱敏证据。

## 部署规则

业务 Web/API 使用 TypeScript；Python GPU Worker 单独部署。API 和 Worker 不共享本地路径，只通过对象存储 URI/键和任务消息传递文件。发布前执行小样本端到端冒烟测试，回滚时不覆盖原始视频和历史报告。
