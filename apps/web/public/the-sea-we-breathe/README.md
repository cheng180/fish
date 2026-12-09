# Blue Marine Foundation 镜像（本地对照）

- 来源：<https://www.bluemarinefoundation.com/the-sea-we-breathe/>
- 用途：Fish Vision 前端首页镜像改造；只作本地视觉对照/原型，不发布为 Blue Marine 产品。
- 改造方式：保留 BMF 原始 HTML/CSS/theme.js/WebGL 资源和 loader/滚动/音频逻辑，只定点替换 Fish Vision 文案、品牌和入口链接。
- 资源：BMF 主题脚本、CSS、字体、首页 WebGL 资源（ktx2/glb/audio/draco/basis）已镜像到 `wp-content/`；bch 视频单独放在 `apps/web/public/assets/videos/bmf/`。
- 版权/许可：BMF 站点为第三方站点，镜像仅用于本项目本地原型验证；对外发布前必须替换/授权资源。
- 当前限制：
  - 冰屋/石头尚未合入 BMF WebGL 坐标系，因此没有放在此页；
  - journeys 的 BMF 原始页面没有完整运行，改为本地三选项页（Gallery / Stones / System）；
  - 展厅使用 BMF bch 视频 + 本项目三条鱼 GLB，不是 BMF 原始展厅场景；
  - 粒子转场为项目内 canvas 实现，尚未直接调用 BMF 的 transition 代码。
