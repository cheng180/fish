# JMeter 编写规范

版本基线：Apache JMeter **5.6.3**，Java 17+（本机也可用 Java 21）。测试计划文件扩展名 `.jmx`。

## 1. 一条原则

> JMX 只描述“发什么请求、怎么判断成功”，不描述“部署在哪里、密码是什么、结果放哪里”。

环境、账号、token、线程数、持续时间都由运行器用 `-J` 属性注入，保证同一份 JMX 可跑 staging/生产只读环境。

## 2. 文件命名

```text
NN-<场景>.jmx
```

- `00`：公共健康/可用性；
- `01`：认证冒烟；
- `02`：认证后的只读功能；
- `03`：写流程（默认 staging）；
- `04`：视频/分析业务流（需要样片）；
- `05`：混合读负载；
- `06`：权限/负向检查。

一个 plan 只做一件事。不要把登录、写数据、压测和负向测试混在一个 Thread Group 里。

## 3. 属性约定

| 属性 | 默认值 | 说明 |
|---|---|---|
| `protocol` | `https` | `http`/`https` |
| `host` | `fish.pengweicheng.cn` | 目标主机 |
| `port` | `443` | HTTP 80 / HTTPS 443 |
| `username` | 无 | 仅 `01` 登录使用，来自环境变量 |
| `password` | 无 | 仅 `01` 登录使用，来自环境变量 |
| `accessToken` | 无 | Bearer token；`02`/`03`/`05` 使用 |
| `threads` | `1` | 并发线程 |
| `rampUp` | `1` | 爬坡秒数 |
| `loops` | `1` | 循环次数；负载计划由 scheduler 控制 |
| `duration` | `60` | 负载计划持续秒数 |
| `thinkMs` | `300` | 思考时间毫秒 |

JMX 里统一用：

```text
${__P(host,fish.pengweicheng.cn)}
${__P(accessToken,)}
```

不要把 `https://...`、账号密码、真实 token 写死。

## 4. 认证

- `01-auth.jmx` 负责：GET 验证码 → JSR223 解码 SVG → POST 登录 → JSON Extractor 取 `accessToken` → GET `/auth/me`；
- 其他认证计划的 `accessToken` 由运行器通过 `get-token.ps1` 获取，或用 `-AccessToken` 环境变量复用；
- Bearer 头统一：

```text
Authorization: Bearer ${__P(accessToken,)}
```

- token 只在进程内存和请求头中使用，不写入 JMX、JTL 或文档；
- 验证码解析失败立即让 `01` 失败，不要用固定验证码绕过生产行为。

## 5. 断言

每个请求至少有两个层次：

1. **HTTP 状态**：成功场景用 JSR223 Assertion 断言 `200 <= code < 300`；
2. **业务字段**：
   - 健康检查：`$.status == ok`、`$.database == up`；
   - 登录：`$.accessToken` 可提取；
   - 列表：2xx + 可解析 JSON；必要时加 `$.items` 存在；
   - 负向：`401`，并明确标注 `expected failure`。

不要用响应字符串包含 `"undefined"` / `"success":true` 这种弱断言替代 HTTP 状态和 JSON 字段校验。

## 6. 线程与负载

- 冒烟计划固定 1 线程 1 loop；
- 功能计划可以用 `threads` 参数，但默认 1；
- 负载计划使用 Scheduler：

```text
ThreadGroup.num_threads = ${__P(threads,10)}
ThreadGroup.ramp_time = ${__P(rampUp,10)}
ThreadGroup.scheduler = true
ThreadGroup.duration = ${__P(duration,60)}
LoopController.continue_forever = true
```

- 负载计划只做读请求，除非有明确写压测窗口；
- 先 1 线程验证，再 5/10/20 阶梯升压；
- 不要在压测机与服务器同机运行。

## 7. 负向/安全测试

- 未带 token → 401；
- 无效 token → 401；
- 普通用户访问 `/admin/*` → 403；
- 负向计划中 HTTP 401/403 是**预期结果**，必须以断言或 JSR223 显式记录，不能让 JMeter 把 401 直接当未知错误。

## 8. 结果与退出码

- 运行器必须检查 JMeter 进程退出码，非 0 让 CI/脚本失败；
- 每次运行生成独立目录，不覆盖上一次结果；
- 保存 `result.jtl`、HTML report、`jmeter.log`；
- 报告只保存脱敏后的摘要和截图到 `docs/reports`。

## 9. 禁止事项

- 不要把 JMeter 整个程序上传到生产服务器；
- 不要在 JMX 中写死密码/token；
- 不要用生产账号做长时间压测；
- 不要对生产执行 `03`/`04` 写流程，除非有批准和清理方案；
- 不要修改 JMX 默认值来“让测试通过”；通过环境属性和测试数据修复问题。
