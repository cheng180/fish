# legacy/ — 旧版本归档

这里保存的是 BMF 海洋首页改造之前的旧版本（igloo 3D 前端 + NestJS 后端），**不要删除**，用于对照和回滚。

- 完整旧版本：git tag `v1-igloo`（提交 `943e4d5`）
- `old-frontend/`：旧 igloo 3D 首页的入口与三个自定义脚本（`home.html`、`fish-entry.js`、`fish-swarm.js`、`home-hints.js`）
- `old-backend/`：`apps/api` 在 `943e4d5` 时的 89 个源码文件快照

## 旧前端怎么跑

旧首页本身仍在 `apps/web/public/home.html`，资源（`assets/`、`models/`、`volumes/`）也在 `apps/web/public` 下，所以直接：

```bash
pnpm dev
# 打开 http://localhost:5173/home.html
```

`legacy/old-frontend/` 里的文件是从 tag 复制出来的归档副本，路径引用的是 `/assets/...` 绝对路径；单独把它们放到别的目录是跑不起来的，运行请用上面的 `/home.html`。

## 旧后端

`legacy/old-backend/` 是 `apps/api` 在旧版本的源码快照（不含 `node_modules`、日志、上传文件）。它只作归档参考，不再维护、不参与 `pnpm` workspace 构建；需要运行旧版后端时使用 tag：

```bash
git checkout v1-igloo
pnpm install
pnpm --filter @fish/api dev
```

## 为什么旧前端没有全量改成 TypeScript

- `apps/web/src/**`（业务页面）本来就是 **React + TypeScript**。
- `apps/web/public/the-sea-we-breathe/**` 是 BMF 原站的静态 HTML/CSS/JS 镜像；`apps/web/public/assets/App3D-*.js` 是 igloo 3D 站的 minified 构建产物，没有 TS 源码。
- 把这些 vendored WebGL 站点“全量改成 TS”等于重写整个站点，不是无痛迁移；目前只保留 JS，并在 `.gitattributes` 里标记为 `linguist-vendored`，避免 GitHub 语言统计被 HTML/JS 淹没。
- 后端 `apps/api` 本来就是 TypeScript（NestJS），不存在 JS→TS 迁移问题。
