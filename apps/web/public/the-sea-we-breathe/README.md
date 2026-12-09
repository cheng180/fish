# Blue Marine Foundation 镜像（本地对照）

- 来源：<https://www.bluemarinefoundation.com/the-sea-we-breathe/>
- 用途：Fish Vision 前端首页镜像改造；只作本地视觉对照/原型，不发布为 Blue Marine 产品。
- 改造方式：保留 BMF 原始 HTML/CSS/theme.js/WebGL 资源和 loader/滚动/音频逻辑，只定点替换 Fish Vision 文案、品牌和入口链接。
- 资源：BMF 主题脚本、CSS、字体、首页 WebGL 资源（ktx2/glb/audio/draco/basis）已镜像到 `wp-content/`；bch 视频单独放在 `apps/web/public/assets/videos/bmf/`。
- 版权/许可：BMF 站点为第三方站点，镜像仅用于本项目本地原型验证；对外发布前必须替换/授权资源。
- 当前实现：
  - 首页 Dive In 使用 BMF 原生的 `homeToJourneys` 转场：先进入 BMF journey 镜像页，再通过 `?next=` 重定向到旧前端石头场景；
  - 登录/注册/上传背景是三个 BMF journey 页面本身（`?bg=1` iframe），隐藏原站 UI，保留该页自己的首屏动态渲染/视频资源；
  - 展厅复用旧前端三条鱼模型和 `fish-swarm` 三击粒子转场，背景替换为 BMF bch journey 页面；
  - journeys 菜单页仍保留三入口，但入口指向旧前端的 stones / entry 场景。
- 当前限制：
  - 背景页在 WebGL 不可用或首屏未初始化时会显示该页自己的首屏视频作为兜底；
  - 旧前端冰屋/石头仍使用旧渲染；BMF 展厅背景目前只到 iframe 层，还没有把旧 detail 场景透明合成进去；
  - 其他页面目录切换尚未全部套 BMF transition，只有首页 Dive In 使用原生 BMF 转场。

## 2026-12-09 重构说明

- 首页恢复 BMF 原版两步进入（Let's Begin → Dive In），不再加自动跳转/自绘兜底按钮。
- 首页 Dive In 直接进入镜像 MPA journey 页面，不再跳旧前端。
- MPA journey 页面叠加 Fish Vision 的滚动层：两块石头 → 第二块石头 → 文字/团队 → Dive In。
- MPA 文字区 Dive In 使用 BMF `journeyToJourney` 原转场进入 BCH 背景页，再 `?next=/login` 落到我们的登录页。
- 登录背景 = MPA；注册/upload = BCH；`/farms`、`/records` = sustainable-fisheries；均使用 `?bg=1&section=1` 的镜像页面 iframe。
- 隐藏 BMF site-loader 四角方框装饰；音乐保留。

## 架构调查结论（2026-12-09）

### 旧前端
- 完整可运行旧前端：`D:\deepfish\igloo-mirror`（fish35 构建版）；项目内对应 `/apps/web/public/home.html` + `App3D-fish40.js` + `index-fish40.js`。
- 旧 App3D 场景：`igloo`（冰屋）、`cubes`（两块石头）、`entry`（鱼粒子/展厅）；三击鱼后触发 `fish-swarm` 事件。
- 旧前端没有 source map，只有构建产物；因此 stones 模块目前用 iframe 原样加载，不重写。

### BMF 转场
- `theme.js` 是 Webpack + Highway.js + WebGL composer；分页转场类：
  - `homeToJourneys` = `La`
  - `homeToJourney` = `Wa`
  - `journeysToJourney` = `za`
  - `journeyToJourneys` = `Ua`
  - `journeyToJourney` = `_a`
  - `journeyToHome` = `Ba`
- `journeyToJourney` 使用 `CurrentTransition.show/hide`、`savePass`、`fadeBg`、`bg.vortex*` 音频；首页 Dive In 使用 `Home.transitionPass` 的 `uFromScene/uToScene/uProgress` shader 和相机偏移。
- 这些类依赖 BMF runtime 的 `Gl`、composer、`Home`、`JourneyMenu`、render targets，不能单独 copy 出来；当前实现是 iframe 载入 BMF journey 页面，由页面里原生带 `data-transition` 的链接触发转场。
- Gallery 三击：`/sea-gallery.html` 覆盖层加载 MPA 页 `?autoTransition=blue-carbon-habitats`，自动点击原站 `journeyToJourney` 链接，等 6.5s 再进入 `/login`。
