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
