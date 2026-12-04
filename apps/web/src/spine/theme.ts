/**
 * 记录脊柱主题 CSS（雪山冷蓝白色系）。
 *
 * 样式字符串逐条沿用迁移前的 `public/spine/records-bridge.js`，仅做类型化与
 * 模块化；注入点、规则顺序、选择器都保持不变，改动会直接影响页面视觉。
 */

/** 原样式数组：每条规则（或规则组）一行，注入时用换行拼接。 */
const THEME_RULES: readonly string[] = [
    "html,body{background:#c3d3e2;}",
    "#Stage canvas{filter:brightness(1.08) contrast(1) saturate(1.05);}",
    ".CookieBanner,.VideoModal,.MusicPlayerDOM,.ChatDOM{display:none!important;}",
    "#fv-atmo{position:fixed;inset:0;z-index:6;pointer-events:none;overflow:hidden;}",
    "#fv-atmo .fv-layer{position:absolute;inset:0;}",
    "#fv-sky{background:radial-gradient(1250px 840px at 10% -12%,rgba(248,252,255,.95),rgba(214,231,245,.6) 42%,rgba(120,152,180,.2) 72%,rgba(0,0,0,0) 88%),radial-gradient(1050px 760px at 102% 114%,rgba(238,247,253,.72),rgba(150,182,208,.2) 68%,rgba(0,0,0,0) 86%);mix-blend-mode:screen;opacity:.88;mask-image:radial-gradient(ellipse 66% 62% at 50% 48%,transparent 0%,transparent 26%,rgba(0,0,0,.55) 52%,#000 78%);-webkit-mask-image:radial-gradient(ellipse 66% 62% at 50% 48%,transparent 0%,transparent 26%,rgba(0,0,0,.55) 52%,#000 78%);}",
    "#fv-soft{background:linear-gradient(180deg,rgba(236,245,252,.6) 0%,rgba(198,220,238,.22) 34%,rgba(0,0,0,0) 60%,rgba(120,150,178,.26) 100%);mix-blend-mode:soft-light;opacity:.62;mask-image:radial-gradient(ellipse 70% 66% at 50% 48%,transparent 0%,transparent 24%,#000 70%);-webkit-mask-image:radial-gradient(ellipse 70% 66% at 50% 48%,transparent 0%,transparent 24%,#000 70%);}",
    "#fv-vignette{background:radial-gradient(ellipse at 50% 42%,rgba(0,0,0,0) 36%,rgba(96,124,150,.42) 100%);mix-blend-mode:multiply;opacity:.32;}",
    "#fv-grain{opacity:.055;mix-blend-mode:overlay;background-image:url(\"data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\");}",
    "#fv-ui{position:fixed;inset:0;z-index:30;pointer-events:none;font-family:Inter,'Segoe UI','PingFang SC','Microsoft YaHei',system-ui,sans-serif;color:#eef6fd;}",
    "#fv-head{position:fixed;left:clamp(18px,3vw,56px);top:clamp(16px,4vh,46px);max-width:min(560px,60vw);text-shadow:0 2px 18px rgba(4,12,22,.55);}",
    "#fv-head .fv-eyebrow{font-size:11px;letter-spacing:.36em;text-transform:uppercase;color:rgba(38,62,84,.72);}",
    "#fv-head h1{margin:10px 0 8px;font-size:clamp(26px,2.6vw,40px);font-weight:700;letter-spacing:.06em;line-height:1.1;color:#1d3547;text-shadow:0 1px 18px rgba(255,255,255,.55);}",
    "#fv-head p{margin:0;font-size:13px;line-height:1.7;color:rgba(34,58,78,.76);letter-spacing:.04em;text-shadow:0 1px 12px rgba(255,255,255,.65);}",
    "#fv-actions{pointer-events:auto;display:flex;gap:10px;margin-top:16px;}",
    "#fv-actions a{display:inline-flex;align-items:center;gap:6px;padding:9px 16px;border-radius:999px;font-size:12px;letter-spacing:.12em;color:#21405a;text-decoration:none;background:rgba(255,255,255,.72);border:1px solid rgba(120,152,180,.34);backdrop-filter:blur(10px);box-shadow:0 6px 22px rgba(96,124,150,.16);transition:background .2s ease,border-color .2s ease;}",
    "#fv-actions a:hover{background:rgba(255,255,255,.94);border-color:rgba(90,130,164,.5);}",
    "#fv-nav{position:fixed;right:clamp(14px,2.4vw,40px);top:clamp(14px,3.4vh,38px);z-index:35;display:flex;align-items:center;gap:14px;padding:11px 20px;border-radius:999px;background:rgba(255,255,255,.74);border:1px solid rgba(120,152,180,.34);box-shadow:0 10px 40px rgba(96,124,150,.2);backdrop-filter:blur(12px);font-size:12px;letter-spacing:.2em;color:#24445e;white-space:nowrap;}",
    "#fv-nav b{font-weight:700;color:#163248;letter-spacing:.26em;font-size:11px;}",
    "#fv-nav a{color:#2f5a78;text-decoration:none;pointer-events:auto;}",
    "#fv-nav a:hover{color:#fff;}",
    "#fv-cover{display:none;}","#fv-cover b{font-weight:700;letter-spacing:.26em;font-size:11px;color:#183347;}","#fv-cover span{letter-spacing:.22em;font-size:10px;color:rgba(40,74,100,.72);margin-left:10px;}","#fv-info{position:fixed;left:clamp(18px,3vw,56px);bottom:clamp(18px,4vh,44px);z-index:32;width:min(252px,46vw);padding:16px 18px;border-radius:16px;background:linear-gradient(160deg,rgba(255,255,255,.86),rgba(226,237,246,.78));border:1px solid rgba(120,152,180,.3);backdrop-filter:blur(12px);box-shadow:0 18px 50px rgba(96,124,150,.22);color:#1f3a4e;}",
    "#fv-info .fv-tag{font-size:10px;letter-spacing:.32em;text-transform:uppercase;color:rgba(46,76,100,.62);}",
    "#fv-info .fv-count{margin:8px 0 4px;font-size:22px;font-weight:600;letter-spacing:.08em;}",
    "#fv-info .fv-hint{font-size:11px;line-height:1.7;color:rgba(38,66,88,.7);letter-spacing:.04em;}",
    "#fv-status{position:fixed;inset:0;z-index:70;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:radial-gradient(ellipse at 50% 38%,#f4f9fd 0%,#dfeaf4 55%,#c3d3e2 100%);color:#1e3a4f;font-family:Inter,'Segoe UI','PingFang SC','Microsoft YaHei',system-ui,sans-serif;transition:opacity .6s ease;font-size:13px;letter-spacing:.12em;}",
    "#fv-status.is-hidden{opacity:0;pointer-events:none;}",
    "#fv-status .fv-brand{font-size:11px;letter-spacing:.42em;color:rgba(40,74,100,.7);text-transform:uppercase;}",
    "#fv-status .fv-status-line{display:flex;align-items:center;gap:12px;}",
    "#fv-status .fv-spinner{width:18px;height:18px;border-radius:50%;border:2px solid rgba(70,110,140,.22);border-top-color:#35637f;animation:fv-spin 1s linear infinite;}",
    "@keyframes fv-spin{to{transform:rotate(360deg)}}",
    "#fv-status.is-error .fv-spinner{display:none;}",
    "#fv-status .fv-error{max-width:min(560px,80vw);text-align:center;line-height:1.8;color:#9c3a3a;letter-spacing:.04em;display:none;}",
    "#fv-status.is-error .fv-error{display:block;}",
    "#fv-status button{margin-top:6px;padding:9px 18px;border-radius:999px;border:1px solid rgba(90,130,164,.4);background:rgba(255,255,255,.7);color:#1e3a4f;font-size:12px;letter-spacing:.14em;cursor:pointer;}",
    "@media (max-width:820px){#fv-head{left:16px;top:92px;max-width:calc(100vw - 32px);}#fv-head h1{font-size:22px;}#fv-head p{font-size:12px;}#fv-info{display:none;}#fv-nav{display:none;}#fv-cover{display:flex;align-items:center;justify-content:center;position:fixed;top:16px;right:12px;width:min(256px,74vw);height:54px;border-radius:999px;background:rgba(11,22,35,.82);border:1px solid rgba(190,216,240,.22);backdrop-filter:blur(10px);z-index:35;}#fv-actions a{padding:8px 12px;font-size:11px;}}"
];

/** 注入到 `<style data-fish-spine="theme">` 的完整 CSS 文本。 */
export const SPINE_THEME_CSS: string = THEME_RULES.join("\n");

/** 把主题样式追加到文档（与迁移前相同的插入点：head，退回 documentElement）。 */
export function injectTheme(doc: Document = document): HTMLStyleElement {
  const styleEl = doc.createElement("style");
  styleEl.setAttribute("data-fish-spine", "theme");
  styleEl.textContent = SPINE_THEME_CSS;
  (doc.head || doc.documentElement).appendChild(styleEl);
  return styleEl;
}
