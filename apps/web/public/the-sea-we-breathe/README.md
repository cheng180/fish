# Blue Marine Foundation 镜像（本地对照）

- 来源：<https://www.bluemarinefoundation.com/the-sea-we-breathe/>
- 用途：Fish Vision 前端首页/背景/转场镜像改造；只作本地视觉对照/原型，不发布为 Blue Marine 产品。
- 资源：BMF 主题脚本、CSS、字体、WebGL 资源（ktx2/glb/audio/draco/basis）已镜像到 `wp-content/`。

## 2026-12-10 三条路线版

- `/`：BMF 海洋首页原代码，Fish Vision 文案/Logo；外链 Google Fonts、jQuery 已删除，页面可离线加载。
- 首页最后的 **Dive In** 锚点带 `data-transition='homeToJourneys'`，点击后由 BMF 原站转场（粒子涡流）进入 `/the-sea-we-breathe/journeys/`。
- `/the-sea-we-breathe/journeys/`：BMF 原版 journeys 菜单页，只改了三张卡片的标题/说明/去向：
  1. `FARM ARCHIVE / 养殖场档案` → `/farms`
  2. `THE TWO STONES / 两块石头` → `/stones/index.html`
  3. `SYSTEM MODULES / 系统其余模块` → `/system`
  每张卡先落到对应 journey 场景页（保留 `journeysToJourney` 转场），再由 `?scene=1&next=` 跳到我们的路由。
- `/stones/index.html`：只渲染旧前端的两块石头（`home.html?embed=1&stones=1` iframe），背景是 MPA 的 section=1 珊瑚水景；第二块石头的英文详情打开后出现 **Dive Deeper**，点击让背景 MPA 页播放原站 `journeyToJourney` 转场，再落到 `/login`。
- `/system`：React 新增的“系统其余模块”入口页（视频/照片工作台、任务、报告、记录脊柱、个人中心）。
- 登录/注册/上传/养殖场/记录背景：`SceneBackground` 同源驱动三个 journey 原页到 section=1 的动态场景，不用视频。

## 粒子涡流转场（重点）

- 首页 → journeys 的转场类：`theme.js` 里的 `class La extends f.Z.Transition`（注册名 `homeToJourneys`）。
- `out()` 中把 `Home.transitionPass.uniforms.uToScene` 置为 `JourneyMenu.savePass.renderTarget.texture`，用 4 秒把 `uProgress` 从 0 动画到 1，同时推 `Home.cameraYOffset`、`JourneyMenu.cameraYOffset`，播放 `bg.dive` / `bg.journeys` 音频，最后 `JourneyMenu.revealCurrents()`。
- 截图里的海水粒子涡流就是这个 `Home.transitionPass`（`uFromScene/uToScene/uProgress` shader）叠加 JourneyMenu 的 currents 场景，不是单独的粒子系统。
- 所以必须保留 BMF 原版 journeys 页（含 JourneyMenu/theme.js）；我们的三条路线只改卡片文案与 href，转场仍由原站代码播放。
- journey 卡片之间的 `journeysToJourney`（`za`）使用 `CurrentTransition`/`savePass`/`fadeBg`；石头页的 Dive Deeper 复用它。

## 石头（2026-12-10 第二次修正）

- 旧的石头不是并排的，而是同一屏 cube 场景里上下两块，滚动时一块一块出现。
- 旧前端 App3D-fish40.js 里的真实结构：
  - Be.cubes = [
      { hash:"fish-species-detect", obj:"cube3", innerobject:"fish01" },
      { hash:"fish-live-dead", obj:"cube1", innerobject:"overpass_logo" }
    ]；两块石头使用的几何/内部图案本来就不同。
  - class nF = cube 场景：Draco 几何 + ktx2 粗糙度/法线 + 内部图案 mesh3 + smoke + plexus + texts（石头上那圈技术文字）；
  - jL = mouseFrost：鼠标移动时石面结霜/波纹的自定义 shader，材质 uniform tMouseFrost 在 onBeforeRender 里更新；
  - aF = cubes 场景：scrollComposers/camera offset，滚动时两块石头依次进入画面；
  - 点击石头 → webgl_switch_scene portfolio/<hash> → 详情场景（interior 文案 + 字号/错位文字特效），Close 返回；
  - home-hints.js = 箭头、骷髅/糖/钻石贴纸、CLICK HERE，按 cube 世界坐标投影实时定位。
- /stones.html 现在直接加载这个旧 cube 场景（不是 iframe 嵌旧首页）：
  - 启动后 stones-page.js 把滚动锁在两块石头之间（h0 ~ h0+h1），一块一块滑动出现；
  - 隐藏旧站顶部导航、说明、冰屋/展厅入口；
  - 保留鼠标 frost 波纹、点击详情文字特效、CLICK HERE/贴纸/箭头；
  - 第二块石头详情打开时显示 Dive deeper → /login。
- 说明：这些特效属于旧 WebGL 引擎内部，headless Chrome 下旧引擎会卡在 loader（无报错），无法在本机截图验证；真实浏览器（用户截图那套）可正常渲染。若要求不加载旧引擎、纯抽 nF/mouseFrost/KL/详情场景，需要继续做代码级移植。
