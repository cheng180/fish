import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * 首页（/）直接用 3D 站的 HTML，不经过 React。
 *
 * 为什么不用 iframe 包一层：那层 iframe 会引入第二个视口，
 * 3D 引擎按 iframe 尺寸算画布，滚动与指针事件也要跨一层文档，
 * 结果就是「同样一份代码，直连能全屏、嵌进去尺寸不对」。
 * 这里直接返回原文件，等价于把 3D 站单独跑在 5174 时的效果。
 *
 * /login、/register、/tasks 等仍然走 React 的 SPA。
 */
function serve3dHome(): Plugin {
  // 镜像改造：BMF homepage 完整复用，文案/品牌改为 Fish Vision；原 igloo 页面仍保留在 /home.html。
  const homeHtml = resolve(import.meta.dirname, "public/the-sea-we-breathe/index.html");
  const journeysHtml = resolve(
    import.meta.dirname,
    "public/the-sea-we-breathe/journeys/index.html",
  );
  const bmfJourneyPages: Record<string, string> = {
    "marine-protected-areas": resolve(
      import.meta.dirname,
      "public/the-sea-we-breathe/journeys/marine-protected-areas/index.html",
    ),
    "blue-carbon-habitats": resolve(
      import.meta.dirname,
      "public/the-sea-we-breathe/journeys/blue-carbon-habitats/index.html",
    ),
    "sustainable-fisheries": resolve(
      import.meta.dirname,
      "public/the-sea-we-breathe/journeys/sustainable-fisheries/index.html",
    ),
  };
  return {
    name: "fish-serve-3d-home",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? "/").split("?")[0];
        const bmf = url.match(
          /^\/the-sea-we-breathe\/journeys\/(marine-protected-areas|blue-carbon-habitats|sustainable-fisheries)(?:\/|$)/,
        );
        const page =
          url === "/" || url === "/index.html"
            ? homeHtml
            : url === "/the-sea-we-breathe/journeys" || url === "/the-sea-we-breathe/journeys/"
              ? journeysHtml
              : bmf
                ? bmfJourneyPages[bmf[1]]
                : null;
        if (!page) {
          next();
          return;
        }
        try {
          const html = readFileSync(page, "utf8");
          res.statusCode = 200;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.end(html);
        } catch (error) {
          server.config.logger.warn(`[fish] 读取 home.html 失败：${String(error)}`);
          next();
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [serve3dHome(), react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:3001",
    },
  },
});
