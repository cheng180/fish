# Blue Marine Foundation 镜像（本地原型）

来源：
- https://www.bluemarinefoundation.com/the-sea-we-breathe/
- https://www.bluemarinefoundation.com/the-sea-we-breathe/journeys/
- journeys 下的 marine-protected-areas / blue-carbon-habitats / sustainable-fisheries

## 用途与范围

这是 `feat/bmf-ocean-proto` 分支的**本地视觉原型**，用于验证：
- 海洋首页、冰屋漂浮、石头保留；
- Dive In 粒子隧道；
- 展厅与登录/上传页的 dive-in 动态背景。

页面 HTML、主题 CSS/JS 已镜像到本目录；`globalData.assetsUrl` 仍然指向 Blue Marine 官方资源目录，
因此**不是完全离线镜像**。正式发布前需要：
1. 下载并替换为本地 assets（ktx2/glb/audio/images）；
2. 确认并处理第三方素材许可；
3. 将原型中的临时 CSS/JS 拆成项目正式组件，不在生产环境直接嵌入第三方站点资源。

## embed 模式

`?embed=1` 时页面会：
- 隐藏 BMF 的 header、HUD、loader、footer 等 UI；
- 自动点击 `Let's Begin` 并隐藏 loader；
- 保留 `#gl` WebGL 背景；
- 向父页面发送 `bmf-bg-ready`。

## 页面

- `home.html`：BMF 首页海洋
- `journeys.html`：journeys 目录/通道
- `journeys/marine-protected-areas.html`
- `journeys/blue-carbon-habitats.html`
- `journeys/sustainable-fisheries.html`

对应原型：
- `/sea-home.html`：海洋 + 冰屋 + 石头 + Dive In
- `/sea-exhibit.html`：水下展厅（蓝碳背景 + 模型卡片）
- `/login`、`/register`、`/upload`：SceneBackground 使用三条 dive-in 背景

## 限制

当前分支是视觉原型，不保证：
- BMF 第三方 WebGL 代码在无 GPU/无网络环境可运行；
- 冰屋/石头在 `home.html` 内的原始交互与海洋背景完全同一坐标系（目前是“漂浮冰岛”叠加）；
- 沉船和珊瑚是 CSS 占位，未接真实 3D 模型；
- 真实资源离线化、许可和性能优化完成。
