# Active Theory 镜像副本（第三方参考 · 仅本地对照）

- 来源：https://activetheory.net/ （Active Theory v6 作品集站）
- 性质：**无授权的第三方站点**。此目录只作本地对照/研究，用于按 `D:\deepfish\tmp-logs\activetheory-spec.md` 的规格**自行重实现**；不把其代码/字体/视频复制进交付物，不提交到 fish 仓库。
- 生成：2026-12，使用 web-craft-skill 的 `mirror.ps1` + 针对全 WebGL 站点的浏览器 Network 请求补抓。

## 启动（端口 5180，不用 5173/5174/5175/3001）

```powershell
python C:\Users\admin\.claude\skills\web-craft-skill\scripts\serve.py --root D:\deepfish\activetheory-mirror --port 5180
```

打开 <http://127.0.0.1:5180/>

## 已验证

- HTML 200、`assets/js/app.1795632580760.js` 200、`assets/data/uil.1795632580760.json` 200、`assets/video/previews/chile_1.13d05f6d2b.mp4` 200、`/cms/projects-dev.json` 200、`/media/chile_1.jpg` 200。
- 无头 Edge（GPU/ANGLE D3D11，1600×900）打开：`canvas` 正常渲染；滚动 `.FXScroll` 到 5400 时 router=`work`、`Work/scrollProgress=0.1519`，与原站一致；见截图 `D:\deepfish\tmp-shots\activetheory-ref\40-*`、`41-*`。

## 本地化改动（仅此副本）

- `assets/js/app.1795632580760.js`：CMS 远端基址 `https://storage.googleapis.com/activetheory-v6.appspot.com/cms/` → `/cms/`。
- `cms/projects-dev.json` 等：资源地址 `https://storage.googleapis.com/activetheory-v6.appspot.com/` → `/`（媒体落地到 `/media/`）。
- 补下资源：14 条视频预览（`assets/video/previews/`）、14 张封面 + 14 个项目 logo（`media/`）、CMS JSON 3 个（`cms/`）、字体 MSDF json/png、`compiled.vs`、`hydra-thread.js`、draco/basis/qrious、`reel.mp4`/`reel-texture.mp4`、背景音乐 mp3。

## 已知降级

- Home 段部分装饰素材（玻璃环 logo、花）未补全，Home 视觉不完整；Work 脊柱段完整可用。
- `us-central1-at-services.cloudfunctions.net/geo`、Google Analytics 等第三方接口在本地不可用（不影响主体）。
- 镜像不包含 UIL 编辑器需要的全部库与其余 51 个项目的媒体。
