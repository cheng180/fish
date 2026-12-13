# Fish Vision 桌面客户端 v0.2.0-remote

Windows 64 位桌面客户端（Qt6 + Qt Quick），**默认连接已部署的云端 API**，不再依赖用户本机启动 NestJS / MySQL / Python worker。

## 与 v0.1.0 的差异

- `config.ini` 默认：

```ini
[server]
baseUrl=http://47.99.72.89

[auth]
token=
```

- API 路径由客户端自动拼接为 `http://47.99.72.89/api/v1`。
- 用户机器不需要安装 Node、MySQL、Docker 或模型文件。
- 3D 海洋背景仍由客户端内置的 `webui/` 提供（本地 HTTP 服务），不依赖云端静态资源；业务 API 走云端。
- 登录页仍是启动首屏；无有效 token 不能进入业务页。

## 构建

需要 Qt 6.5 MSVC 2022 x64（含 Qt WebEngine）：

```powershell
pwsh scripts/package-desktop.ps1 -Version v0.2.0-remote `
  -QtPrefix E:/Qt/6.5.3/msvc2019_64 `
  -ServerUrl http://47.99.72.89
```

产出：`build/release/fish-desktop-win64-v0.2.0-remote.zip`

如需切到 HTTPS 域名，只改 `-ServerUrl https://fish.pengweicheng.cn` 重新打包。

## 验收

在**没有** Node/MySQL/Docker 的干净 Windows 10/11 x64 机器：

1. 解压 zip，双击 `fish-desktop.exe`；
2. 能打开登录页；
3. 用管理员或已创建账号登录；
4. 进入养殖场/分析/报告页面，接口不报 DNS/连接错误；
5. 上传一个小视频，任务能进入队列；worker 处理期间页面可轮询。

## 已知限制

- `fish.pengweicheng.cn` 需要先把 DNS `fish` A 记录指向 `47.99.72.89`；当前可直接用 IP。
- 当前服务是 HTTP，token 会明文传输；对外发行前应切换到 HTTPS。
- Qt WebEngine 依赖 D3D11；老机器/部分虚拟机可能黑屏。
- 暂无自动更新；本版为 zip 便携版。
- 服务器 2C/1.6G，内存紧张；大视频分析并发不宜高。
