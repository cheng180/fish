# 测试环境与运行准备

## 1. 本机/CI（推荐）

- Java 17+（本机 Java 21 已验证）；
- Apache JMeter 5.6.3（本仓库验证版本）；
- JMeter 不部署到生产服务器。

Windows：

```powershell
$env:JMETER_HOME = "D:\tools\jmeter\apache-jmeter-5.6.3"
# 或者把 jmeter.bat 所在 bin 目录加入 PATH
```

Linux/CI：

```bash
export JMETER_HOME=/opt/apache-jmeter-5.6.3
# 或把 jmeter 加入 PATH
```

## 2. 目标环境

生产：

```text
protocol=https
host=fish.pengweicheng.cn
port=443
base path=/api/v1
```

也可以对部署后的 IP/HTTP 地址做冒烟：

```powershell
.\testing\jmeter\scripts\run-jmeter.bat -Plan 00-health.jmx `
  -Protocol http -HostName 47.99.72.89 -Port 80
```

staging：

```powershell
.\testing\jmeter\scripts\run-jmeter.bat -Plan 02-farm-read.jmx `
  -Protocol https -HostName staging.example.com -Port 443
```

## 3. 账号

- 生产只读测试用专用只读/普通账号；不要用管理员日常账号做压测；
- 测试账号通过环境变量：

```powershell
$env:FISH_USERNAME = "test-user"
$env:FISH_PASSWORD = "********"
```

- 密码不要写进 JMX、文档、CSV 或 Git；
- `01-auth.jmx` 会真实请求验证码并登录；
- 其他计划由运行器调用 `get-token.ps1` 获取 token，或复用：

```powershell
$env:FISH_ACCESS_TOKEN = "eyJ..."
```

## 4. 测试资源

- 样片视频：3–10 秒、无敏感信息、`H.264/AAC MP4` 优先；
- 视频计划通过 `-JvideoFile=<绝对路径>` 指定；
- 测试账号需要足够的存储配额和任务额度；
- 生产执行写流程前，先确认没有客户数据会被覆盖，并记录回滚/清理方案。

## 5. 结果目录

```text
testing/jmeter/results/<plan>-<timestamp>/
├─ result.jtl
├─ report/
└─ jmeter.log
```

- `results/` 默认不提交 Git；
- 发布记录只摘录脱敏摘要；
- 失败时保留 JTL 和 `jmeter.log`，不要只截屏报错文字。

## 6. 测试账号/权限矩阵

| 用途 | 角色 | 权限 | 使用计划 |
|---|---|---|---|
| 只读冒烟 | USER | 读取自己的 farms/reports/jobs | 02、05 |
| 写流程 | USER（staging） | 创建 farm/video/job | 03、04 |
| 管理负向 | USER | 访问 `/admin` 应 403 | 06 扩展 |
| 登录验证 | 任意有效账号 | 验证码登录 | 01 |

## 7. 故障排查

| 现象 | 排查 |
|---|---|
| 401/403 | token 是否过期、账号角色是否正确、是否漏了 `-JaccessToken` |
| 429/5xx | 降低并发/先跑单线程，查看 API health 和服务日志 |
| 连接失败 | host/protocol/port 参数、TLS、DNS、服务器安全组 |
| 验证码失败 | `01-auth.jmx` 的 SVG 解码日志；确认 CAPTCHA 配置未改 |
| JMeter 命令找不到 | 设置 `JMETER_HOME` 或 `JMETER_BIN` |
| 报告目录已存在 | 每次运行使用新时间戳目录，不覆盖旧结果 |
