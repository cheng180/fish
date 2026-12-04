import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

/**
 * 记录脊柱 bridge 的独立 lib build。
 *
 * 页面 `public/spine/index.html` 在镜像 app.js 之前用经典 `<script>` 直接加载
 * `public/spine/records-bridge.js`，所以这里必须产出 **单文件 IIFE**：
 * 不能有 ESM import/export 残留，也不能依赖任何模块加载器。
 *
 * 运行：`pnpm --filter @fish/web build:spine`
 * 产物：`apps/web/public/spine/records-bridge.js`（与源码一起提交，页面直接加载）
 */

const GENERATED_BANNER =
  "/* Generated from apps/web/src/spine/records-bridge.ts — do not edit by hand. */";

/**
 * 给产物首行加「禁止手改」注释。
 *
 * 注：Vite 6 lib 模式下 `rollupOptions.output.banner` 未生效，这里在
 * generateBundle 阶段显式前置一行注释，保证生成物第一行就是提示。
 */
function generatedBanner(): Plugin {
  return {
    name: "fish-spine-generated-banner",
    enforce: "post",
    generateBundle(_options, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type === "chunk") output.code = GENERATED_BANNER + "\n" + output.code;
      }
    },
  };
}

export default defineConfig({
  root: import.meta.dirname,
  // 不把 public/ 当成静态资源目录：镜像自带 assets/cms/media 保持原样，不参与构建。
  publicDir: false,
  plugins: [generatedBanner()],
  build: {
    outDir: resolve(import.meta.dirname, "public/spine"),
    // 输出目录里还有镜像资源，构建时绝不能清空。
    emptyOutDir: false,
    copyPublicDir: false,
    lib: {
      entry: resolve(import.meta.dirname, "src/spine/records-bridge.ts"),
      name: "FishSpineBridge",
      formats: ["iife"],
      // 用函数直接返回最终文件名（Vite 不会再追加 .iife.js 后缀）。
      fileName: () => "records-bridge.js",
    },
    // 保留可读产物，方便审查生成物与迁移前手写 JS 的等价性。
    minify: false,
  },
});
