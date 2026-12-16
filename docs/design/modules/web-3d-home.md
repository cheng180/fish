# Web 海洋首页与三条路线入口（BMF 参考）· 模块详细设计

- 模块：Web 前端（`apps/web`）
- 对应需求：首页由 BMF 海洋动态页替换旧 igloo 雪山首页；保留三条 journey 入口与原生粒子转场；登录/注册后再进入业务模块；业务页背景复用 BMF journey 首屏动态场景。
- 初始主责：程鹏炜（前端）
- 协作者：AI Agent（DSH）
- 本迭代范围：只改前端入口、背景和模块跳转；不改业务 API、数据库与模型推理。

## 工作目标

1. `/` 返回 BMF 镜像的 `apps/web/public/the-sea-we-breathe/index.html`，保留原站 WebGL/滚动/音频，只替换 Fish Vision 文案与 Logo。
2. 首页最后的 `DIVE IN` 跳到 `/the-sea-we-breathe/journeys/` 三条路线页（普通跳转，避免父页面转场与 React 路由打架）。
3. 三条路线与去向：
   - `养殖场档案` → BCH 场景转场 → `/login?next=/farms`
   - `处理分析系统（视频工作台）` → SF 场景转场 → `/login?next=/upload`
   - `报告记录` → MPA 场景转场 → `/login?next=/reports`
4. 卡片点击保留 BMF 原生的 `journeysToJourney` 粒子转场；转场落地到对应 journey 场景页后，由路线页 head 里的 `fv-next-watch` 在约 3.8s 后跳到登录页（Highway 换页不执行新页面脚本，因此 watcher 必须常驻在路线页）。
5. 登录/注册页读取 `?next=`，认证成功后进入对应模块；登录 ↔ 注册链接都携带 `next`。
6. 业务页背景：`SceneBackground` 用同源 iframe 加载 BMF journey 页 `?section=1`，隐藏原站 header/HUD/loader；背景分配：养殖场=BCH、工作台/任务/记录=SF、报告/登录=MPA。
7. 浏览器需要用户手势才能启动 WebGL/音频：父页面在第一次 `pointerdown` 时把这次手势转给背景 iframe 的 `Enter` 按钮；不滚动背景 iframe、不无限重复点击（会重新触发 loader）。
8. 模块切换转场：`AppLayout` 拦截站内链接，app-shell 淡出露出背景 iframe，`postMessage({type:"fv-transition"})` 让背景 BMF 页点击原站 `data-transition` 链接播放 `journeyToJourney`，约 2.4s 后切 React 路由。

## 不做项

- 不重写 BMF 的 theme.js / WebGL 引擎；只做文案、路由、iframe 驱动和 React 连接层。
- 不把 BMF 素材声明为自有授权资产。
- 旧 igloo 3D 首页（石头/展厅/颗粒鱼）保留为 `/home.html` legacy，不放进主流程。

## 关键文件

| 文件 | 作用 |
|---|---|
| `apps/web/public/the-sea-we-breathe/index.html` | BMF 海洋首页镜像 + Fish Vision 文案/Logo |
| `apps/web/public/the-sea-we-breathe/journeys/index.html` | 三条路线页（BMF 原页 + 三卡文案/去向 + `fv-next-watch`） |
| `apps/web/public/the-sea-we-breathe/journeys/{marine-protected-areas,blue-carbon-habitats,sustainable-fisheries}/index.html` | 三个 journey 首屏场景，供转场/背景使用；带 `fv-transition-bridge` |
| `apps/web/vite.config.ts` | `serve3dHome()` 返回首页/路线页/journey 页 |
| `apps/web/src/components/SceneBackground.tsx` | 业务页 BMF 背景 iframe、手势唤醒、隐藏原站 UI |
| `apps/web/src/App.tsx` | 全局模块切换转场（淡出 + postMessage + 路由）；转场锁、最新目标队列、iframe load 握手 |
| `apps/web/src/pages/LoginPage.tsx` / `RegisterPage.tsx` | 读取 `?next=`，认证后进模块 |

## 背景分配

| 路由 | journey 场景 |
|---|---|
| `/login`、`/reports` | `marine-protected-areas`（珊瑚） |
| `/farms`、`/register`、`/photos` | `blue-carbon-habitats`（海岸） |
| `/upload`、`/tasks`、`/records` | `sustainable-fisheries`（鱼群） |

## 验收标准

1. `GET /` 返回 BMF 海洋首页；手动 `Let's Begin` 可进入；滚到底 `DIVE IN` 进入三条路线页。
2. 三条路线页显示 `FARM ARCHIVE / ANALYSIS SYSTEM / REPORT ARCHIVE`，卡片携带 `journeysToJourney` 与 `?scene=1&next=`。
3. 点任一张卡：播放原站粒子转场，随后落到 `/login?next=<模块>`；登录/注册后进入对应模块。
4. 业务页背景按上表加载 BMF journey `?section=1`，首次用户点击后可启动并持续渲染；页面上不再有父页面滚动背景 iframe 的行为。
5. 站内模块切换时 app-shell 淡出、背景播放 `journeyToJourney`，约 2.4s 后路由切换；转场进行中再次点击只记录最新目标，等当前转场和 iframe 新文档 load 完成后再补播，不再并发 postMessage 打断 BMF。
6. BMF 没有切到目标 journey 时（快速连点/引擎停滞），父页面直接把背景 iframe 落到目标 journey，保证路由与背景一致。
7. `pnpm typecheck:web`、`pnpm test:web` 通过。
8. 旧 igloo 首页 `/home.html` 仍可访问但不在导航主流程中。

## 已知限制

- BMF 原站 loader 在部分环境加载很慢；路线页/背景首次进入可能先看到 `LOADING EXPERIENCE`，需要用户点击或等待。
- 背景 WebGL 依赖用户手势；纯自动启动不稳定。
- 模块切换转场依赖背景 iframe 的 BMF 引擎已启动；引擎未启动时只会看到 app-shell 淡出，快速切换时由 iframe 重新加载目标 journey 兜底。
