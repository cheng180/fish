# 前端调用轨迹（HTTP Trace）设计

> 模块归属：前端可观测性 / 测试与性能展示  
> 页面：`/trace`（调用轨迹）  
> 关联：`/performance`（性能测试）、`testing/jmeter`（JMeter 测试模块）

## 1. 目标

让登录用户在浏览器里直接看到 Fish Farm **实际运行时前端发起的 API 调用**，并提供接近 DeepSeek Harness 轨迹的可回放视图：

- 调用链：时间线、方法、路径、状态码、耗时；
- 协议：`HTTP/2`、`HTTP/1.1`、HTTPS 等（来自浏览器 Resource Timing 的 `nextHopProtocol`）；
- 性能：总耗时、DNS、连接、TLS、TTFB、下载分阶段瀑布；
- 协议/接口细节：请求头、响应头、脱敏后的请求/响应 body 预览、响应大小；
- 学习价值：专业人员可以据此观察接口组合、协议、慢接口和潜在优化点。

它与 `/performance` 的边界：

| 模块 | 测什么 | 运行位置 |
|---|---|---|
| `/trace` | **当前浏览器会话**实际发起的 fetch/API 调用 | 浏览器前端 |
| `/performance` | 管理员触发的低并发**只读性能快照** | API 后端 |
| `testing/jmeter` | 完整的 JMeter 功能、负载、压力测试 | 测试机/CI |

`/trace` 不是 JMeter 的替代品，也不把 JMeter 搬进浏览器；它负责“透明地看见正在发生的调用”。

## 2. 实现结构

```text
apps/web/src/
├─ lib/http-trace.ts              # 采集、脱敏、计时、环形缓冲、sessionStorage
├─ api/client.ts                  # 在 request()/fetchBlobUrl() 的 fetch 边界埋点
├─ pages/TracePage.tsx            # 时间线 + 详情 + 瀑布
└─ pages/PerformancePage.tsx      # 性能测试页，提供到调用轨迹的入口
```

数据流：

```text
apiClient.request / fetchBlobUrl
        ↓ recordHttpTrace()
http-trace.ts
  ├─ 采集 fetch 状态、响应头、响应大小、脱敏 body
  ├─ 读取 PerformanceResourceTiming：协议、DNS/Connect/TLS/TTFB/Download
  ├─ 环形缓冲最多 200 条（内存 + sessionStorage）
  └─ 通知订阅者
        ↓
TracePage（useEffect 订阅）
  时间线 ↔ 详情面板；筛选/清空/导出 JSON
```

## 3. 数据模型

核心类型见 `apps/web/src/lib/http-trace.ts`：

```text
id / traceId
startedAt / durationMs
method / path / url
protocol
status / ok / failure
requestHeaders / responseHeaders
requestBodyPreview / responseBodyPreview
responseBytes
kind（api / blob）
timing { totalMs, dnsMs, connectMs, tlsMs, ttfbMs, downloadMs }
```

### 协议与阶段耗时

- `fetch` 本身不暴露 HTTP 版本和连接阶段；
- 使用浏览器 `performance.getEntriesByName(url, "resource")` 的 `PerformanceResourceTiming`：
  - `nextHopProtocol` → HTTP/2 (`h2`)、HTTP/3 (`h3`)、HTTP/1.1；
  - `domainLookup*` → DNS；
  - `connect*` → TCP；
  - `secureConnectionStart` → TLS；
  - `requestStart/responseStart` → TTFB；
  - `responseStart/responseEnd` → 下载；
- 如果浏览器因跨域、隐私策略或实现差异不提供某些字段，页面显示 0/未知，不伪造数据。

## 4. 隐私与脱敏规则（必须遵守）

轨迹只用于诊断和学习，不能成为凭据采集器。以下内容**永远不记录**：

- `Authorization`、`Cookie`、`Set-Cookie`；
- `password`、`token`、`accessToken`、`refreshToken`、`secret`；
- `captchaCode`、`captchaImage`、`image`（验证码 data URL）；
- 邮箱、手机号、凭证、签名等敏感字段。

实现细节：

- `sanitizeHeaders()` 按键名过滤敏感头，并截断超长值；
- `sanitizePreview()` 对 JSON 递归脱敏，再截断为 1400 字符；
- 非 JSON 文本替换 Bearer/JWT 形态的 token；
- 上传文件等 `FormData` 只记录 `[multipart/form-data]`，不记录文件内容；
- 二进制图片/视频只记录 `kind=blob`、状态、响应大小和耗时，不记录内容；
- 轨迹只保存在当前浏览器内存/sessionStorage，不回传服务器、不写入数据库；
- 导出 JSON 由用户主动点击触发。

## 5. 边界与限制

- 只采集经由 `apiClient` 发起的 fetch/API 调用，以及 `fetchBlobUrl` 的二进制资源请求；不拦截 iframe/3D 场景自己的网络请求；
- 浏览器 `ResourceTiming` 可能不应答/被跨域策略限制；此时协议回退到 URL scheme，阶段耗时为 0；
- 最多保留 200 条，超出丢弃最旧记录；页面刷新后仅保留当前 sessionStorage 中的最近记录；
- 不能代替浏览器 Network 面板、服务端日志或 APM；如果要做服务端全链路追踪，应另外引入 OpenTelemetry/trace-id 透传；
- 不记录完整响应体，只记录脱敏预览，不用于审计归档。

## 6. 页面交互

- **时间线**：按时间倒序，显示方法徽章、路径、状态码、协议、耗时；
- **详情**：URL、traceId、协议、总耗时、耗时瀑布、请求/响应头、请求/响应预览、响应大小；
- **筛选**：关键字（方法/路径/状态码）、协议、成功/失败；
- **操作**：清空、导出 JSON、跳转性能测试页；
- **空态**：说明需要先在页面操作，或说明当前是空会话；
- 与 `/performance` 的关系：性能测试页是“批量只读快照 + 三图”，调用轨迹页是“当前会话逐条调用 + 瀑布”。

## 7. 与 JMeter 三图的对应

| 调用轨迹元素 | JMeter/性能页对应 |
|---|---|
| 时间线中的响应耗时 | Response Times Over Time |
| 每秒调用数/时间线节奏 | Throughput |
| 各接口耗时分布 | Response Times by Endpoint |
| 错误状态/失败原因 | Errors / Error Rate |

调用轨迹侧重真实用户当前行为，JMeter 侧重可控并发与压测；两者互补，不应互相替代。

## 8. 验收与测试

- 单测：`apps/web/src/lib/http-trace.test.ts`
  - 敏感头与 body 字段脱敏；
  - 新记录在前、订阅通知、清空；
  - 协议/阶段字段容错；
- 类型检查与构建：`pnpm --filter @fish/web typecheck`、`pnpm --filter @fish/web test`、`pnpm --filter @fish/web build`；
- 手工验收：
  1. 登录后访问 `/performance`，再访问 `/trace`；
  2. 确认能看到至少一条 `GET /api/v1/performance-tests`；
  3. 确认 `Authorization` 不出现在请求头；
  4. 确认响应预览中的 token/密码/验证码被 `[redacted]`；
  5. 确认协议显示 `HTTP/2` 或明确未知；
  6. 按协议/成功失败筛选、导出、清空；
  7. 在移动宽度下详情与时间线单列展示。

## 9. 维护约定

- 新增 `apiClient` 请求路径时，必须继续通过 `request()`/`fetchBlobUrl()`，不要绕开埋点直接 fetch；
- 修改数据模型、脱敏字段、存储上限或页面交互，必须同步更新本文、`README.md` 文档入口和测试；
- 涉及正式评测/压测的结论，应引用 `testing/` 的 JMeter 计划或 `/performance` 快照，不要把调用轨迹单次样本当成容量结论；
- 任何新增敏感字段，先加到脱敏规则，再写采集。
