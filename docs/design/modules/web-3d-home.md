# Web 3D 首页（igloo 参考）· 模块详细设计

- 模块：Web 前端（`apps/web`）
- 对应需求：首页 3D 站点换皮为 Fish Vision，最后三个展品为鱼的体积散点雕塑（SHARK / CRUCIAN CARP / CATFISH）；点击鱼 3 次进入登录；顶部 Register / Sign in 导航；最后一屏改为 6 条灰白颗粒鱼游向右上角按钮。
- 初始主责：程鹏炜（前端）
- 协作者：AI Agent（Reasonix / Codex / DSH）
- 本迭代范围：仅首页 3D 体验与相关静态资源/烘焙脚本；不改动业务 API、数据库与模型推理。
- 最后一屏鱼群（`apps/web/public/fish-entry.js`）：复用分析等待页的 `/models/fish/fish.glb`，按三角形面积采样成点云，6 条鱼用冷灰白顶点色 + 法线明暗，沿曲线游向「进入系统」按钮；点击后全屏颗粒散开再跳 `/login`。

## 工作目标

1. `/` 返回 `apps/web/public/home.html`，加载 `assets/index-fish40.js` → `App3D-fish40.js`，与 React 路由（`/login`、`/register`、`/tasks` 等）共存。
2. entry 场景（滚动到最后的展厅）三个展品（SHARK / CRUCIAN CARP / CATFISH）渲染成 15 万→25 万粒子的鱼形体积散点雕塑，而不是散点柱。
3. 展厅内点击鱼模型 3 次后，把加载页鱼模型采样成灰白粒子，颗粒缓慢散开并向右上角漂走，约 3.1s 后跳转 `/login`；右上角 Register / Sign in 使用独立字体与更大字号。
4. 提供可复现的体积纹理烘焙脚本与源模型。
5. 非首页路由（`/login`、`/register`、`/upload`、`/tasks`）复用首页同一套 3D 代码作动态雪山背景（`SceneBackground` iframe `home.html?bg=1`），并播放首页背景音乐。
6. 本地启动脚本 `scripts/dev.ps1` / `scripts/dev.sh` 与 README 启动规范保持可用。

## 不做项

- 不重写 igloo 前端；只在 vendored bundle 上做最小定点修改（`web-craft-skill` 铁律）。
- 不改业务接口、Python 模型服务、数据库结构。
- 不把第三方参考站素材声明为自有授权资产。

## 技术边界与数据契约

- 体积纹理（`volumes/*.ktx2`）由 igloo 的 entry 场景 `class wF` GPGPU computation 着色器消费：
  - 采样：`samplePos = rotMatrix * (particlePos / uCubeSize) * uVolumeScale + 0.5`
  - `RGB = unit outward normal`，`A = signed distance`（编码 `(dist/4+0.5)`，表面 0.5）
  - 粒子在 `dist>0` 时沿 `-grad` 推回表面；粒子域 clamp 到圆柱（半径 0.275、y∈[-0.34,0.35]）
- 烘焙脚本输入：OBJ/GLB 三角网格；输出：64³/128³ RGBA8 3D KTX2（Zstd 超压缩，DFD/KVD 模板来自原始参考体积）。
- 烘焙参数：鱼长轴 → 纹理 X、背鳍 → +Y、侧面 → ±Z；厚度方向放大 1.25~1.35，SDF 外扩 0.004（让散点更饱满）。
- 展品交互代理：`wF.soundControl.mesh`（半径 0.27 的圆柱，位于雕塑中心）已有 `Er` 交互；在其 `onClick` 中累计 3 次后 `window.location.href = "/login"`，只在 entry 场景可见且 `progress>0.6` 时计数。
- 自转：entry `progress` 在 0.64~0.93 时缓慢旋转（`uRotation -= dt*3e-5`），否则复位 0，保证鱼以侧面进入视野。
- 石头引导层：`apps/web/public/home-hints.js` 根据 cube 的投影 bbox 用下载的 Openclipart Comic Arrow 灰白贴图做动态箭头；贴纸素材来自 lusion.co atlas（`apps/web/public/assets/hints/`）：第一块石头眼睛/钻石/骷髅，第二块眼睛/棒棒糖/骷髅，围绕石头做缓慢角度/半径摆动，并避开箭头和 CLICK HERE；CLICK HERE 使用 Luckiest Guy 卡通字体放大显示；点击哪块石头就只隐藏哪块石头的引导，另一块保留并继续环绕/显示；进入 `/portfolio/*` 项目页时隐藏顶部 HTML 导航，让 WebGL 绘制的 Close 完整露出。
- 项目内部 website 外链：React 首页用 iframe 嵌入 `home.html`，项目页的外链必须走顶层导航（`window.top.location.href`）或新标签页；iframe 内直接 `window.location.href` 会被 GitHub 的 `X-Frame-Options` 拒绝，表现为「github.com 拒绝了我们的连接请求」。
- 首页容器：`LandingPage` 用 `<main class="fish-home">` 包 iframe，必须覆盖全局 `main { max-width:1180px; margin:auto; padding:... }`，否则从工作台返回首页会变成 1180px 小屏；`.fish-home` 已显式设置 `width/height:100vw/100vh`、`max-width:none`、`margin/padding:0`。

## 输入 / 输出

- 输入：`scripts/fish-volume-models/{crucian_carp.obj, goldfish.obj, mandarin_fish.glb}`、`volume-template.ktx2`
- 输出：
  - `apps/web/public/assets/images/volumes/fish_grass_carp.ktx2`（64³）
  - `apps/web/public/assets/images/volumes/fish_goldfish.ktx2`（64³）
  - `apps/web/public/assets/images/volumes/fish_mandarin.ktx2`（128³）
  - `apps/web/public/assets/App3D-fish40.js`、`index-fish40.js`、`index-fish-shared.js`、`public/home.html`

## 依赖

- 前端：Vite 6 / React 19（React 只负责 `/login` 等 SPA 路由与 `SceneBackground`）
- 烘焙：Python 3.11+、numpy、pillow、zstd CLI
- 参考：igloo.inc 公开 3D 页面（本地镜像只作对照，不分发为自有资产）

## 验收标准

1. `GET /` 返回 200 且引用 `assets/index-fish40.js`；网络面板只有一份 3D App（`App3D-fish40.js` + `index-fish-shared.js`），无 404。
2. 滚动到最后的展厅，三个展品均呈现可辨识的鱼形散点；换展品时旋转复位、侧面朝向观众。
3. 点击鱼模型 3 次，URL 变为 `/login`。
4. Register / Sign in 导航字体和字号已更新（16px、Gill Sans/Trebuchet 栈）。
5. `pnpm typecheck:web`、`pnpm test:web` 通过。
6. 本地 `scripts/dev.ps1 -SkipInstall -SkipSeed -SkipBuild` 可同时起 5173/3001。
7. `/login` 与 `/upload` 背景为同源 iframe 的首页 3D 雪山（`as-background` 生效、机位在移动、无 console 报错），背景音乐在首次用户手势后开始播放。
