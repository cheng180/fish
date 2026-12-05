# 首页石头引导贴纸素材

本目录的卡通贴纸裁自 [lusion.co](https://lusion.co/) 首页最后一屏的贴纸图集，仅用于本项目的本地学习/演示（非自有授权资产，不作为商业素材再分发）。

- 页面：<https://lusion.co/>
- 图集来源：<https://lusion.co/assets/textures/tunnels/stickers.png>（1465×1024，保留为 `lusion-stickers-atlas.png`）
- 图集在页面 bundle 中的用途：`GoalWhiteTunnelStickers`，图集内各贴纸坐标同源可查。

当前裁出的贴纸：

| 文件 | 图集坐标（x,y,w,h） | 用途 |
|---|---|---|
| `lusion-eye.png` | 525,3,213,282 | 石头旁的眼睛贴纸 |
| `lusion-diamond.png` | 945,3,181,249 | 石头旁的钻石贴纸 |
| `lusion-candy.png` | 734,635,165,382 | 石头旁的糖果/棒棒糖贴纸 |
| `lusion-skull.png` | 3,3,233,469 | 石头旁的骷髅贴纸 |

裁剪时保留透明通道并裁掉透明边。页面中这些贴纸由 `home-hints.js` 动态围绕两块可点击石头排列；箭头和 CLICK HERE 均为本项目自绘，不属于上述贴纸图集。
## 箭头资源

- 来源：Openclipart「Arrow set (Comic)」中的单个右向箭头，作者 mystica，CC0 / Public Domain。
- 原文件：<https://openclipart.org/download/15195/mystica-Arrow-set-Comic.svg>
- 本目录保留：
  - `openclipart-comic-arrow-original.svg`：下载原文件；
  - `comic-arrow-grey.svg` / `comic-arrow-grey.png`：只把原来的蓝色/灰色填充改为灰白/冷灰（`#e9f0f6` / `#8595a5`），轮廓和形状不变，再光栅化为透明 PNG。
- 页面中由 `home-hints.js` 作为贴图使用，不是本项目自己画的箭头；箭头根据石头投影动态翻转/定位。

## 石头贴纸分配

- 第一块石头：眼睛 + 钻石糖 + 骷髅（不显示棒棒糖）
- 第二块石头：眼睛 + 棒棒糖 + 骷髅（不显示钻石糖）
- 贴纸位置由 `home-hints.js` 根据 cube 投影动态计算，并避开箭头与 CLICK HERE 区域。

CLICK HERE 使用的 Luckiest Guy 卡通字体见 `assets/fonts/README.md`。
