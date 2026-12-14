# JMeter 测试模块快速说明

完整策略和规范见：

- [`../README.md`](../README.md)
- [`../docs/test-strategy.md`](../docs/test-strategy.md)
- [`../docs/jmeter-conventions.md`](../docs/jmeter-conventions.md)
- [`../docs/test-matrix.md`](../docs/test-matrix.md)
- [`../docs/environment.md`](../docs/environment.md)

## 运行

Windows：

```powershell
$env:JMETER_HOME = "D:\tools\jmeter\apache-jmeter-5.6.3"
.\testing\jmeter\scripts\run-jmeter.bat -Plan 00-health.jmx
```

带登录：

```powershell
$env:FISH_USERNAME = "test-user"
$env:FISH_PASSWORD = "********"
.\testing\jmeter\scripts\run-jmeter.bat -Plan 01-auth.jmx
.\testing\jmeter\scripts\run-jmeter.bat -Plan 02-farm-read.jmx
```

```powershell
# 4) staging 视频业务流（会写视频/任务；仅测试环境）
.\testing\jmeter\scripts\run-jmeter.bat -Plan 04-video-flow.jmx `
  -AllowWrites -VideoFile "D:\fixtures\short-fish.mp4"
```

负载：

```powershell
.\testing\jmeter\scripts\run-jmeter.bat -Plan 05-mixed-load.jmx -Threads 10 -RampUp 10 -Duration 60
```

## JMeter 安装

本机安装 Apache JMeter 5.6.3 后设置 `JMETER_HOME`。**不要把 JMeter 整个目录上传到生产 ECS**。

如果 CI 需要跑，使用带 JMeter 的 runner/Docker 镜像，目标仍指向测试环境；不要把压测工具和业务服务部署在同一台 2C/1.6G 机器。

## 常见参数

```text
-Plan       计划文件名（可省略 .jmx）
-Protocol   https/http
-HostName   fish.pengweicheng.cn
-Port       443
-Username   测试账号（01）
-Password   测试密码（01）
-AccessToken 已获取的 token（02/03/05）
-Threads    并发
-RampUp     爬坡秒数
-Loops      循环次数
-Duration   负载持续秒数
-ThinkMs    思考时间
-VideoFile  04 用的短 MP4 绝对路径
-AllowWrites 允许执行 03/04 写流程（仅 staging/批准环境）
```

## 结果

默认写入 `testing/jmeter/results/<plan>-<timestamp>/`。发布报告请引用脱敏摘要，不要把 JTL 中的 token/账号信息直接贴进公开文档。
