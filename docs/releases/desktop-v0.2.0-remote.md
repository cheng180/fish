# Fish Vision 桌面客户端 v0.2.0-remote

Windows 64 位桌面客户端（Qt6 + Qt Quick），**默认连接已部署的云端 HTTPS API**，不再依赖用户本机启动 NestJS / MySQL / Python worker。

## 与 v0.1.0/v0.1.1 的差异

- `config.ini` 默认：

```ini
[server]
baseUrl=https://fish.pengweicheng.cn

[auth]
token=
```

- API 路径由客户端自动拼接为 `https://fish.pengweicheng.cn/api/v1`。
- 用户机器不需要安装 Node、MySQL、Docker 或模型文件。
- 3D 海洋背景仍由客户端内置的 `webui/` 提供（本地 HTTP 服务），不依赖云端静态资源；业务 API 走云端。
- 登录页仍是启动首屏；无有效 token 不能进入业务页。

## 构建

需要 Qt 6.5 MSVC 2022 x64（含 Qt WebEngine）：

```powershell
pwsh scripts/package-desktop.ps1 -Version v0.2.0-remote `
  -QtPrefix E:/Qt/6.5.3/msvc2019_64 `
  -ServerUrl https://fish.pengweicheng.cn
```

产出：`build/release/fish-desktop-win64-v0.2.0-remote.zip`

如需切回其他服务地址，只改 `-ServerUrl` 重新打包。

## 发布资产

- GitHub Release：`https://github.com/cheng180/fish/releases/tag/v0.2.0-remote`
- 资产：`fish-desktop-win64-v0.2.0-remote.zip`

> 本 zip 基于已有 Qt 客户端二进制重新写入 `config.ini`（HTTPS 地址）；源码中的默认地址、README 和打包脚本已同步改为 HTTPS。

## 验收

在**没有** Node/MySQL/Docker 的干净 Windows 10/11 x64 机器：

1. 解压 zip，双击 `fish-desktop.exe`；
2. 能打开登录页；
3. 用管理员或已创建账号登录；
4. 进入养殖场/分析/报告页面，接口不报 DNS/连接错误；
5. 上传一个小视频，任务能进入队列；worker 处理期间页面可轮询。

## 已知限制

- 服务端是 HTTPS `https://fish.pengweicheng.cn`；IP `http://47.99.72.89` 也可访问控制台。
- Qt WebEngine 依赖 D3D11；老机器/部分虚拟机可能黑屏。
- 暂无自动更新；本版为 zip 便携版。
- 服务器 2C/1.6G，内存紧张；大视频分析并发不宜高。
