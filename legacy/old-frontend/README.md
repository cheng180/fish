# old-frontend（归档）

从 `943e4d5`（tag `v1-igloo`）复制的旧 igloo 3D 首页入口与自定义脚本：

| 文件 | 说明 |
|---|---|
| `home.html` | 旧 3D 首页 |
| `fish-entry.js` | 最后一屏 6 条颗粒鱼 + 点击进登录 |
| `fish-swarm.js` | 分析等待页鱼群 |
| `home-hints.js` | 石头箭头/贴纸/CLICK HERE 引导 |

运行请用主仓库里的 `apps/web/public/home.html`（资源在 `apps/web/public/assets`、`models`、`volumes`），不要直接双击本目录的 HTML。

这些脚本是旧版 Plain JS，依赖 vendored 的 `App3D-fish40.js`；没有可无痛迁移的 TS 源码。
