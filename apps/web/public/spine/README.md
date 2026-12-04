# Active Theory 镜像参考（记录脊柱页）

> 本目录是 **本地参考/功能实现素材**，来源为 `https://activetheory.net/` 的公开页面。
> 仅用于本项目内部演示「记录脊柱」页的交互与视觉，不随 Fish Vision 对外发布其原始素材；
> 未包含任何原站 preview 视频、reel 视频或音乐文件（本目录内 mp4/webm/mp3 数量为 0）。

## 目录说明

- `index.html`：镜像入口，已改 `<base href="/spine/">`、标题、清空 `VIDEO_PREVIEWS`，并前置加载 `records-bridge.js`
- `records-bridge.js`：Fish Vision 注入层（**由 `apps/web/src/spine/` 的 TypeScript 源码构建的产物，不要手改**）
  - 读取 `localStorage['fish.accessToken']`
  - 请求 `/api/v1/reports` 与 `/api/v1/analysis-jobs/<jobId>/result-video`，生成原站 CMS 需要的 project 数据
  - 拦截 `/cms/*.json`、空媒体占位、`Router/state` 兜底、滚动夹取、雪山色系覆盖、页头/返回链接
  - 暴露 `window.__FISH_SPINE__` 供验收
- `assets/js/app.*.js`：原站引擎（2 处补丁：点击屏幕改为 `postMessage` 打开我们的任务详情）
- `assets/shaders/compiled.vs`：仅调 WorkItem 两条亮度常量，让检测框可辨；脊柱/螺旋/粒子未改
- `assets/images/**`：原站 PBR/场景贴图（本地研究用；共约 25MB）
- `cms/*.json`：原站 CMS 模板（我们只借用项目字段模板，内容由 bridge 覆盖）
- `media/*.jpg`：原站缩略图 + `fish-record-cover.jpg`（自绘占位封面）

## bridge 源码与构建（TypeScript）

`records-bridge.js` 不再是手写 JS，而是由 `apps/web/src/spine/` 的 TypeScript 源码构建出的 **单文件 IIFE 产物**；页面仍以经典 `<script>` 直接加载它，不依赖模块加载器，也没有 ESM import/export 残留。

- `apps/web/src/spine/records-bridge.ts`：浏览器入口（脚本执行时同步启动 bridge）
- `apps/web/src/spine/bridge.ts`：数据加载、fetch 拦截、滚动定位/夹取、Router 兜底、DOM/主题注入、postMessage、`__FISH_SPINE__` 调试 API
- `apps/web/src/spine/geometry.ts`：滚动几何与 `.FXScroll` 布局探测（纯计算，含单测）
- `apps/web/src/spine/projects.ts`：report → 原站 CMS project 映射（纯函数，含单测）
- `apps/web/src/spine/theme.ts`：雪山色系 CSS 注入（样式字符串沿用迁移前手写 JS）
- `apps/web/src/spine/types.ts`：vendor 全局 / CMS 模板 / postMessage / `__FISH_SPINE__` 类型
- `apps/web/vite.spine.config.ts`：构建配置（Vite lib build、iife、outDir=`public/spine`、`emptyOutDir:false`、`publicDir:false`）

重新生成产物：

```bash
pnpm --filter @fish/web build:spine
```

**`public/spine/records-bridge.js` 是生成物，不要手改**（首行有注释提示）：改逻辑请改 `apps/web/src/spine/` 后重新构建，并把生成物一起提交。镜像自带的 `assets/js/app.*.js`、shader 等第三方压缩产物保持原样，不参与构建。

## 使用方式

- Fish Vision 的 `/records` 全屏 iframe 加载本目录；需要先登录拿 token
- 独立打开：`http://localhost:5173/spine/index.html`（无 token 会显示错误提示）
- 视觉：整体雪山冷蓝白覆盖层；脊柱、屏幕、视频保持原材质的颜色

## 风险 / 边界

- 第三方站点素材（字体、着色器、贴图）仅本地学习/对照参考；如需对外发布请替换为自有素材或取得授权
- 原站 WebGL 导航/AI 菜单/音频按钮无法从 DOM 删除，已用覆盖层遮挡，滚动过程中可能短暂透出
- 原站存在非致命异常（`AntimatterAttribute` 缺粒子数据、CookieNotice 等），不影响脊柱与视频渲染
