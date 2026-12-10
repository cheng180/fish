# Blue Marine Foundation 镜像（本地对照）

- 来源：<https://www.bluemarinefoundation.com/the-sea-we-breathe/>
- 用途：Fish Vision 前端首页/背景/转场镜像改造；只作本地视觉对照/原型，不发布为 Blue Marine 产品。
- 资源：BMF 主题脚本、CSS、字体、WebGL 资源（ktx2/glb/audio/draco/basis）已镜像到 `wp-content/`。

## 2026-12-10 当前流程

- `/`：BMF 海洋首页原代码，Fish Vision 文案/Logo；**手动**点 `Let's Begin`，不再自动点击。
- 滚到底 `DIVE IN` → `/the-sea-we-breathe/journeys/` 三条路线页（普通跳转）。
- 三条路线（只改卡片文案/去向，保留 BMF 原生 `journeysToJourney` 粒子转场）：
  1. `FARM ARCHIVE / 养殖场档案` → BCH 场景 → `/login?next=/farms`
  2. `ANALYSIS SYSTEM / 处理分析系统` → SF 场景 → `/login?next=/upload`
  3. `REPORT ARCHIVE / 报告记录` → MPA 场景 → `/login?next=/reports`
- 路线页 head 里的 `fv-next-watch` 在场景页落地约 3.8s 后跳到登录页；Highway 换页不执行新页面 script，所以 watcher 必须常驻在路线页。
- 登录/注册读取 `?next=`，认证后进入对应模块；登录 ↔ 注册链接都携带 `next`。
- 业务页背景：`SceneBackground` 同源 iframe 加载 journey 页 `?section=1`；养殖场=BCH、工作台/任务/记录=SF、报告/登录=MPA；隐藏原站 header/HUD/loader。
- 背景启动：浏览器要求用户手势，父页面在第一次 `pointerdown` 时把这次手势转给背景 iframe 的 Enter 按钮；不滚动背景 iframe、不无限重复点击（会重新触发 loader）。
- 模块切换：`AppLayout` 淡出 app-shell 露出背景，`postMessage({type:"fv-transition"})` 让背景 BMF 页点击原站 `data-transition` 链接播放 `journeyToJourney`，约 2.4s 后切 React 路由。
- 旧 igloo 3D 首页（石头/展厅/颗粒鱼）保留在 `/home.html` 作 legacy 对照，**不在主流程**；原展厅入口已移除。

## 转场代码位置（theme.js）

- 首页 → journeys：`class La`（注册名 `homeToJourneys`），`Home.transitionPass` 的 `uProgress` 0→1，约 4s，后 `JourneyMenu.revealCurrents()`。
- 路线卡 → journey：`za`（`journeysToJourney`），`CurrentTransition` / `savePass` / `fadeBg` / `bg.vortex*`。
- 模块切换复用 `journeyToJourney`（`_a`）：由背景 journey 页里的原站 `data-transition` 链接触发。

## 已知限制

- BMF 原站 loader 在部分环境很慢（headless 下可能一直停在 `LOADING EXPERIENCE`）；真实浏览器里如果也卡，需要把路线页换成 React 版三卡片。
- 背景 WebGL 依赖用户手势，自动启动不稳定。
- 模块切换转场依赖背景 iframe 的 BMF 引擎已启动。

## 版权

- BMF 站点与素材版权归 Blue Marine Foundation；本项目仅本地学习/原型对照，不对外发布、不再分发。
