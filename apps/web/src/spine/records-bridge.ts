/**
 * 记录脊柱 bridge 的浏览器入口。
 *
 * `apps/web/public/spine/index.html` 在镜像 app.js 之前以经典脚本加载构建产物
 * `public/spine/records-bridge.js`（IIFE，无 ESM import/export 残留）。
 * 这里只负责启动，具体逻辑在 ./bridge。
 *
 * 源码：apps/web/src/spine/**；构建：`pnpm --filter @fish/web build:spine`。
 */
import { startSpineBridge } from "./bridge";

startSpineBridge();
