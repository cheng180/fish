/* Generated from apps/web/src/spine/records-bridge.ts — do not edit by hand. */
(function() {
  "use strict";
  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }
  function smoothStep(x) {
    const t = clamp(x, 0, 1);
    return t * t * (3 - 2 * t);
  }
  function inverseSmoothStep(s) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 26; i += 1) {
      const mid = (lo + hi) / 2;
      if (smoothStep(mid) < s) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }
  function initialProgressForCount(count) {
    if (!count || count < 2) return 0.5;
    const s = 1 / (count - 1);
    return 0.06 + 0.88 * inverseSmoothStep(s);
  }
  function progressOf(layout) {
    return clamp(
      (layout.fx.scrollTop + layout.stageHeight - layout.start) / (layout.workHeight + layout.stageHeight),
      0,
      1
    );
  }
  function scrollTopFor(layout, progress) {
    return layout.start - layout.stageHeight + progress * (layout.workHeight + layout.stageHeight);
  }
  function paneProgress(index, projectCount) {
    if (!projectCount || projectCount < 2) return 0.5;
    const s = clamp(index / (projectCount - 1), 0, 1);
    return 0.06 + 0.88 * inverseSmoothStep(s);
  }
  function detectLayout(doc = document, viewHeight = window.innerHeight) {
    const fx = doc.querySelector(".FXScroll");
    if (!fx) return null;
    const kids = Array.from(fx.children).filter(
      (node) => Boolean(node.classList && node.classList.contains("scrollElement"))
    );
    if (kids.length < 3) return null;
    const stageHeight = viewHeight || 900;
    const start = kids[0].getBoundingClientRect().height + kids[1].getBoundingClientRect().height;
    const workHeight = kids[2].getBoundingClientRect().height;
    if (!start || !workHeight) return null;
    return { fx, stageHeight, start, workHeight };
  }
  const FARM_LATIN = {
    "高邮湖网箱区": "GAOYOUHU",
    "阳澄湖示范养殖场": "YANCHENG",
    "Fish Vision": "FISH VISION"
  };
  const SPECIES_LATIN = {
    "鲫鱼": "CRUCIAN",
    "鲶鱼": "CATFISH",
    "草鱼": "GRASS CARP",
    "鲤鱼": "CARP",
    "live_fish": "LIVE FISH",
    "dead_fish": "DEAD FISH"
  };
  function isAscii(value) {
    return /^[\x00-\x7F]*$/.test(String(value || ""));
  }
  function latinFarm(name) {
    const raw = String(name || "");
    const mapped = FARM_LATIN[raw];
    if (mapped) return mapped;
    const stripped = raw.replace(/[^\x00-\x7F]/g, "").trim();
    return stripped || "FARM";
  }
  function latinSpecies(label) {
    const raw = String(label || "");
    const mapped = SPECIES_LATIN[raw];
    if (mapped) return mapped;
    return isAscii(raw) && raw ? raw.toUpperCase() : "FISH";
  }
  function formatDate(date) {
    const pad = (n) => n < 10 ? "0" + n : String(n);
    return date.getFullYear() + "/" + pad(date.getMonth() + 1) + "/" + pad(date.getDate()) + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
  }
  function formatSpeciesText(topSpecies) {
    return (topSpecies || []).map((species) => latinSpecies(species.label) + " " + Math.round((species.ratio || 0) * 100) + "%").join(" · ");
  }
  function cloneCmsProject(template) {
    return JSON.parse(JSON.stringify(template));
  }
  function deepRewriteMedia(value) {
    if (typeof value === "string") {
      if (value.indexOf("/spine/") === 0) return value;
      return value.replace(/(^|\/)media\//g, "$1spine/media/");
    }
    if (Array.isArray(value)) {
      return value.map((entry) => deepRewriteMedia(entry));
    }
    if (value && typeof value === "object") {
      const record = value;
      Object.keys(record).forEach((key) => {
        record[key] = deepRewriteMedia(record[key]);
      });
      return value;
    }
    return value;
  }
  function buildProject(input) {
    const { item, videoUrl, template: templateSource, index, nameCounts } = input;
    const template = deepRewriteMedia(cloneCmsProject(templateSource));
    template.projectLogo = null;
    const fileName = item.fileName || "report-" + (index + 1) + ".mp4";
    const fileBase = fileName.replace(/\.[^.]+$/, "");
    const frameLabel = fileBase.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase();
    const farmName = item.farmName ? latinFarm(item.farmName) : "";
    const farmLabel = farmName && farmName !== "FARM" ? farmName : frameLabel || "ARCHIVE";
    const speciesText = formatSpeciesText(item.topSpecies);
    const finished = new Date(item.finishedAt || item.createdAt || Date.now());
    const dateText = formatDate(finished);
    const nameBase = farmLabel + " " + (finished.getMonth() + 1) + "/" + finished.getDate();
    nameCounts[nameBase] = (nameCounts[nameBase] || 0) + 1;
    let name = nameCounts[nameBase] > 1 ? nameBase + " #" + nameCounts[nameBase] : nameBase;
    if (name.length < 4) name = fileBase.slice(0, 12).toUpperCase();
    const project = Object.assign({}, template, {
      id: item.jobId,
      name,
      slug: item.jobId,
      clientName: farmLabel,
      description: "AVG " + Number(item.averageFishPerFrame || 0).toFixed(2) + (speciesText ? " · " + speciesText : "") + " · " + dateText,
      completionDate: item.finishedAt || item.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
      priority: index + 1,
      projectLogo: null
    });
    project.video = Object.assign({}, template.video || {}, {
      filename: fileName,
      url: videoUrl,
      thumbnail: "/spine/media/fish-record-cover.jpg"
    });
    return project;
  }
  function buildProjects(items, videoUrls, templates) {
    const usable = [];
    for (let i = 0; i < items.length; i += 1) {
      if (!videoUrls[i]) continue;
      usable.push({ item: items[i], videoUrl: videoUrls[i] });
    }
    if (!usable.length) return [];
    const nameCounts = {};
    return usable.map(
      (entry, i) => buildProject({
        item: entry.item,
        videoUrl: entry.videoUrl,
        template: templates[i % templates.length],
        index: i,
        nameCounts
      })
    );
  }
  const THEME_RULES = [
    "html,body{background:#c3d3e2;}",
    "#Stage canvas{filter:brightness(1.08) contrast(1) saturate(1.05);}",
    ".CookieBanner,.VideoModal,.MusicPlayerDOM,.ChatDOM{display:none!important;}",
    "#fv-atmo{position:fixed;inset:0;z-index:6;pointer-events:none;overflow:hidden;}",
    "#fv-atmo .fv-layer{position:absolute;inset:0;}",
    "#fv-sky{background:radial-gradient(1250px 840px at 10% -12%,rgba(248,252,255,.95),rgba(214,231,245,.6) 42%,rgba(120,152,180,.2) 72%,rgba(0,0,0,0) 88%),radial-gradient(1050px 760px at 102% 114%,rgba(238,247,253,.72),rgba(150,182,208,.2) 68%,rgba(0,0,0,0) 86%);mix-blend-mode:screen;opacity:.88;mask-image:radial-gradient(ellipse 66% 62% at 50% 48%,transparent 0%,transparent 26%,rgba(0,0,0,.55) 52%,#000 78%);-webkit-mask-image:radial-gradient(ellipse 66% 62% at 50% 48%,transparent 0%,transparent 26%,rgba(0,0,0,.55) 52%,#000 78%);}",
    "#fv-soft{background:linear-gradient(180deg,rgba(236,245,252,.6) 0%,rgba(198,220,238,.22) 34%,rgba(0,0,0,0) 60%,rgba(120,150,178,.26) 100%);mix-blend-mode:soft-light;opacity:.62;mask-image:radial-gradient(ellipse 70% 66% at 50% 48%,transparent 0%,transparent 24%,#000 70%);-webkit-mask-image:radial-gradient(ellipse 70% 66% at 50% 48%,transparent 0%,transparent 24%,#000 70%);}",
    "#fv-vignette{background:radial-gradient(ellipse at 50% 42%,rgba(0,0,0,0) 36%,rgba(96,124,150,.42) 100%);mix-blend-mode:multiply;opacity:.32;}",
    `#fv-grain{opacity:.055;mix-blend-mode:overlay;background-image:url("data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E");}`,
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
    "#fv-cover{display:none;}",
    "#fv-cover b{font-weight:700;letter-spacing:.26em;font-size:11px;color:#183347;}",
    "#fv-cover span{letter-spacing:.22em;font-size:10px;color:rgba(40,74,100,.72);margin-left:10px;}",
    "#fv-info{position:fixed;left:clamp(18px,3vw,56px);bottom:clamp(18px,4vh,44px);z-index:32;width:min(252px,46vw);padding:16px 18px;border-radius:16px;background:linear-gradient(160deg,rgba(255,255,255,.86),rgba(226,237,246,.78));border:1px solid rgba(120,152,180,.3);backdrop-filter:blur(12px);box-shadow:0 18px 50px rgba(96,124,150,.22);color:#1f3a4e;}",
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
  const SPINE_THEME_CSS = THEME_RULES.join("\n");
  function injectTheme(doc = document) {
    const styleEl = doc.createElement("style");
    styleEl.setAttribute("data-fish-spine", "theme");
    styleEl.textContent = SPINE_THEME_CSS;
    (doc.head || doc.documentElement).appendChild(styleEl);
    return styleEl;
  }
  function isJsonObject(value) {
    return typeof value === "object" && value !== null;
  }
  const TOKEN_KEY = "fish.accessToken";
  const MAX_ITEMS = 12;
  const INITIAL_PROGRESS = 0.185;
  const READY_PROGRESS = 0.055;
  const READY_FRAMES = 10;
  const STARTED_AT = Date.now();
  let realFetch;
  let ready = false;
  let failed = false;
  let projects = [];
  let statusEl = null;
  let statusTextEl = null;
  let jumpDone = false;
  let jumpTargetProgress = INITIAL_PROGRESS;
  let framesOk = 0;
  let metadataPromise;
  let projectsPromise;
  let started = false;
  function post(message) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(message, "*");
      }
    } catch {
    }
  }
  function jsonResponse(payload) {
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }
  function emptyMediaResponse(url) {
    const type = /\.mp3(\?|$)/.test(url) ? "audio/mpeg" : /\.webm/.test(url) ? "video/webm" : "video/mp4";
    return new Response(new Blob([], { type }), { status: 200, headers: { "Content-Type": type } });
  }
  function errorMessageOf(error) {
    const detail = error;
    return String(detail && detail.message || error);
  }
  function parseReportItems(json) {
    const rawItems = isJsonObject(json) ? json.items : void 0;
    if (rawItems === void 0 || rawItems === null) return [];
    if (!Array.isArray(rawItems)) throw new Error("GET /api/v1/reports 返回的 items 不是数组");
    return rawItems.filter((item) => isJsonObject(item) && typeof item.jobId === "string");
  }
  async function mapLimit(items, limit, worker) {
    const out = new Array(items.length);
    let cursor = 0;
    async function run() {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        out[index] = await worker(items[index], index);
      }
    }
    const workers = [];
    for (let i = 0; i < Math.min(limit, items.length); i += 1) workers.push(run());
    await Promise.all(workers);
    return out;
  }
  async function loadProjects() {
    let token = "";
    try {
      token = localStorage.getItem(TOKEN_KEY) || "";
    } catch {
      token = "";
    }
    if (!token) throw new Error("未登录：localStorage 缺少 fish.accessToken");
    const headers = { Authorization: "Bearer " + token };
    const reportsRes = await realFetch("/api/v1/reports?page=1&pageSize=30", {
      headers,
      credentials: "same-origin"
    });
    if (!reportsRes.ok) throw new Error("GET /api/v1/reports 返回 " + reportsRes.status);
    const reportsJson = await reportsRes.json();
    const items = parseReportItems(reportsJson).filter((item) => item.status === "SUCCEEDED").slice(0, MAX_ITEMS);
    if (!items.length) throw new Error("没有已分析成功的记录（SUCCEEDED=0）");
    const templatesJson = await realFetch("/spine/cms/projects-dev.json").then(
      (res) => res.json()
    );
    if (!Array.isArray(templatesJson) || !templatesJson.length) throw new Error("缺少 CMS 模板 projects-dev.json");
    const templates = templatesJson;
    if (statusTextEl) statusTextEl.textContent = "已获取 " + items.length + " 条记录，正在拉取检测视频…";
    let loaded = 0;
    const videoUrls = await mapLimit(items, 4, async (item) => {
      let blobUrl = "";
      try {
        const videoRes = await realFetch(
          "/api/v1/analysis-jobs/" + encodeURIComponent(item.jobId) + "/result-video",
          { headers, credentials: "same-origin" }
        );
        if (videoRes.ok) {
          const blob = await videoRes.blob();
          blobUrl = URL.createObjectURL(blob);
        }
      } catch (error) {
        console.warn("[fish-spine] result-video 获取失败，跳过该记录", item.jobId, error);
      }
      loaded += 1;
      if (statusTextEl) statusTextEl.textContent = "正在拉取检测视频（" + loaded + "/" + items.length + "）…";
      return blobUrl;
    });
    const result = buildProjects(items, videoUrls, templates);
    if (!result.length) throw new Error("所有分析视频都不可用（result-video 获取失败）");
    projects = result;
    window.__FISH_SPINE__.count = result.length;
    window.__FISH_SPINE__.projects = result;
    if (statusTextEl) statusTextEl.textContent = "视频就绪，正在跳转到脊柱…";
    return { projects: result, items };
  }
  function mountVideoPool(list) {
    if (document.getElementById("fv-video-pool")) return;
    const pool = document.createElement("div");
    pool.id = "fv-video-pool";
    pool.setAttribute("aria-hidden", "true");
    pool.style.cssText = "position:fixed;left:-40px;top:-40px;width:4px;height:4px;overflow:hidden;opacity:.001;pointer-events:none;z-index:-1;";
    const count = Math.min(6, list.length);
    for (let i = 0; i < count; i += 1) {
      const entry = list[i];
      const url = entry.video && entry.video.url;
      if (!url) continue;
      const video = document.createElement("video");
      video.muted = true;
      video.loop = true;
      video.autoplay = true;
      video.playsInline = true;
      video.preload = "auto";
      video.setAttribute("muted", "");
      video.setAttribute("playsinline", "");
      video.setAttribute("webkit-playsinline", "");
      video.setAttribute("data-fish-spine-pool", String(i));
      video.src = url;
      video.style.cssText = "width:4px;height:4px;object-fit:cover;";
      pool.appendChild(video);
      const playing = video.play();
      if (playing && typeof playing.catch === "function") playing.catch(() => void 0);
    }
    document.body.appendChild(pool);
    window.__FISH_SPINE__.videoStats = () => Array.from(document.querySelectorAll("video")).map((video) => ({
      src: String(video.src || "").slice(0, 64),
      readyState: video.readyState,
      paused: video.paused,
      currentTime: Math.round(video.currentTime * 10) / 10,
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
      pool: video.hasAttribute("data-fish-spine-pool")
    }));
  }
  function injectUi() {
    if (document.getElementById("fv-ui")) return;
    const atmo = document.createElement("div");
    atmo.id = "fv-atmo";
    atmo.innerHTML = '<div class="fv-layer" id="fv-sky"></div><div class="fv-layer" id="fv-soft"></div><div class="fv-layer" id="fv-vignette"></div><div class="fv-layer" id="fv-grain"></div>';
    document.body.appendChild(atmo);
    const ui = document.createElement("div");
    ui.id = "fv-ui";
    ui.innerHTML = '<header id="fv-head"><div class="fv-eyebrow">Fish Vision · Record Spine</div><h1>记录脊柱</h1><p>滚动穿行分析记录脊柱 · 每一块屏幕都是已分析视频<br/>点击屏幕可打开对应任务详情</p><div id="fv-actions"><a href="/tasks" target="_top" rel="noopener">返回工作台</a><a href="/" target="_top" rel="noopener">返回首页</a></div></header><div id="fv-nav"><b>FISH VISION</b><span>SPINE</span><a href="/records" target="_top" rel="noopener">全屏</a></div><aside id="fv-info"><div class="fv-tag">Analysis Archive</div><div class="fv-count" id="fv-count">…</div><div class="fv-hint">滚动脊柱查看全部记录<br/>点击屏幕进入任务详情</div></aside><div id="fv-cover" aria-hidden="true"><b>FISH VISION</b><span>SPINE</span></div>';
    document.body.appendChild(ui);
    const status = document.createElement("div");
    status.id = "fv-status";
    status.innerHTML = '<div class="fv-brand">Fish Vision · Record Spine</div><div class="fv-status-line"><span class="fv-spinner"></span><span id="fv-status-text">正在读取分析记录…</span></div><div class="fv-error" id="fv-error-text"></div><button type="button" id="fv-retry">重新加载</button>';
    document.body.appendChild(status);
    statusEl = status;
    statusTextEl = document.getElementById("fv-status-text");
    const retry = document.getElementById("fv-retry");
    if (retry) retry.addEventListener("click", () => location.reload());
    if (window.__FISH_SPINE__.count) {
      const countEl = document.getElementById("fv-count");
      if (countEl) countEl.textContent = window.__FISH_SPINE__.count + " 条";
    }
    projectsPromise.then((data) => {
      const countEl = document.getElementById("fv-count");
      if (countEl) countEl.textContent = data.projects.length + " 条";
      if (statusTextEl && !ready && !failed) {
        statusTextEl.textContent = data.projects.length ? "视频就绪，正在跳转到脊柱…" : "暂无可用分析记录";
      }
      if (!data.projects.length && !failed) showError(new Error("暂无可用分析记录"));
    });
  }
  function paneProgressForIndex(index) {
    return paneProgress(index, projects.length);
  }
  function scrollToPane(index) {
    const layout = detectLayout();
    if (!layout) return null;
    const p = paneProgressForIndex(index);
    layout.fx.scrollTop = scrollTopFor(layout, p);
    window.__FISH_SPINE__.progress = Math.round(p * 1e4) / 1e4;
    return window.__FISH_SPINE__.progress;
  }
  function bindClamp(layout) {
    layout.fx.addEventListener(
      "scroll",
      () => {
        if (!ready) return;
        const currentLayout = detectLayout();
        if (!currentLayout) return;
        const p = progressOf(currentLayout);
        if (p < 0.02) {
          currentLayout.fx.scrollTop = scrollTopFor(currentLayout, 0.03);
        } else if (p > 0.985) {
          currentLayout.fx.scrollTop = scrollTopFor(currentLayout, 0.972);
        }
      },
      { passive: true }
    );
    window.addEventListener("resize", () => {
      if (!ready) return;
      const currentLayout = detectLayout();
      if (!currentLayout) return;
      const p = clamp(window.__FISH_SPINE__.progress || INITIAL_PROGRESS, 0.05, 0.95);
      currentLayout.fx.scrollTop = scrollTopFor(currentLayout, p);
    });
  }
  function ensureWorkState() {
    try {
      const appState = window.AppState;
      if (!appState) return false;
      const state = appState.get("Router/state");
      if (state !== "work" && state !== "work/detail") {
        appState.set("Router/state", "work");
        return true;
      }
    } catch {
    }
    return false;
  }
  function exposePaneApi() {
    window.__FISH_SPINE__.scrollToPane = scrollToPane;
    window.__FISH_SPINE__.paneProgress = paneProgressForIndex;
    window.__FISH_SPINE__.ensureWorkState = ensureWorkState;
  }
  function markReady(layout) {
    if (ready) return;
    ready = true;
    window.__FISH_SPINE__.ready = true;
    window.__FISH_SPINE__.scrollTop = Math.round(layout.fx.scrollTop);
    window.__FISH_SPINE__.progress = Math.round(progressOf(layout) * 1e4) / 1e4;
    ensureWorkState();
    window.setTimeout(ensureWorkState, 500);
    window.setTimeout(ensureWorkState, 1500);
    window.setTimeout(ensureWorkState, 3e3);
    const guard = window.setInterval(() => {
      if (!ready) return;
      const currentLayout = detectLayout();
      if (!currentLayout) return;
      const current = progressOf(currentLayout);
      if (current > 0.02 && current < 0.99) ensureWorkState();
    }, 1800);
    window.setTimeout(() => {
      window.clearInterval(guard);
    }, 9e4);
    if (statusEl) {
      statusEl.classList.add("is-hidden");
      setTimeout(() => {
        if (statusEl && statusEl.parentNode) statusEl.parentNode.removeChild(statusEl);
      }, 700);
    }
    bindClamp(layout);
    post({
      type: "fish-spine-ready",
      count: projects.length,
      scrollTop: window.__FISH_SPINE__.scrollTop,
      progress: window.__FISH_SPINE__.progress
    });
    console.info("[fish-spine] ready", window.__FISH_SPINE__.scrollTop, window.__FISH_SPINE__.progress, projects.length);
  }
  function showError(error) {
    if (failed) return;
    failed = true;
    const detail = error;
    const message = String(detail && detail.message || error || "未知错误");
    window.__FISH_SPINE__.error = message;
    if (statusEl) {
      statusEl.classList.add("is-error");
      statusEl.classList.remove("is-hidden");
      const errEl = document.getElementById("fv-error-text");
      if (errEl) {
        errEl.textContent = "记录脊柱加载失败：" + message + "\\n请确认已登录且后端 API 可用（/api/v1/reports）。";
      }
      if (statusTextEl) statusTextEl.textContent = "加载失败";
    }
    post({ type: "fish-spine-error", message });
    console.error("[fish-spine] failed", message);
  }
  function tick() {
    const layout = detectLayout();
    if (layout) {
      if (!jumpDone) {
        layout.fx.scrollTop = scrollTopFor(layout, jumpTargetProgress);
        jumpDone = true;
      } else {
        const progress = progressOf(layout);
        window.__FISH_SPINE__.scrollTop = Math.round(layout.fx.scrollTop);
        window.__FISH_SPINE__.progress = Math.round(progress * 1e4) / 1e4;
        const hasCanvas = !!document.querySelector("#Stage canvas");
        if (hasCanvas && progress >= READY_PROGRESS) framesOk += 1;
        else framesOk = 0;
        if (framesOk >= READY_FRAMES) {
          markReady(layout);
          return;
        }
        if (progress < jumpTargetProgress - 0.08 && Date.now() - STARTED_AT < 2e4) {
          layout.fx.scrollTop = scrollTopFor(layout, jumpTargetProgress);
        }
      }
    }
    if (!ready) {
      if (Date.now() - STARTED_AT > 6e4) {
        showError(new Error("等待脊柱渲染超时（60s）"));
        return;
      }
      requestAnimationFrame(tick);
    }
  }
  function boot() {
    injectUi();
    exposePaneApi();
    projectsPromise.then((data) => {
      if (!data.projects.length) {
        showError(new Error("暂无可用分析记录"));
        return;
      }
      mountVideoPool(data.projects);
      const countEl = document.getElementById("fv-count");
      if (countEl) countEl.textContent = data.projects.length + " 条";
      jumpTargetProgress = initialProgressForCount(data.projects.length);
      window.__FISH_SPINE__.initialProgress = Math.round(jumpTargetProgress * 1e4) / 1e4;
      const layout = detectLayout();
      if (layout) {
        layout.fx.scrollTop = scrollTopFor(layout, jumpTargetProgress);
        window.__FISH_SPINE__.scrollTop = Math.round(layout.fx.scrollTop);
      }
    }).catch((error) => {
      showError(error);
    });
    requestAnimationFrame(tick);
  }
  function requestUrlOf(input) {
    try {
      if (typeof input === "string") return input;
      if (input && typeof input === "object" && "url" in input) {
        return String(input.url);
      }
      return String(input);
    } catch {
      return "";
    }
  }
  function installFetchInterceptor() {
    window.fetch = (input, init) => {
      const url = requestUrlOf(input);
      if (url.indexOf("/spine/") === 0 || url.indexOf(location.origin + "/spine/") === 0) {
        return realFetch(input, init);
      }
      if (url.indexOf("/cms/projects-dev.json") !== -1) {
        return projectsPromise.then((data) => jsonResponse(data.projects));
      }
      if (url.indexOf("/cms/metadata-dev.json") !== -1) {
        return metadataPromise.then((meta) => jsonResponse(meta));
      }
      if (url.indexOf("/cms/contact-dev.json") !== -1) {
        return realFetch("/spine/cms/contact-dev.json", init);
      }
      if (/(^|\/)assets\/(video|music)\//.test(url)) {
        return Promise.resolve(emptyMediaResponse(url));
      }
      return realFetch(input, init);
    };
  }
  function startSpineBridge() {
    if (started) return;
    started = true;
    realFetch = window.fetch.bind(window);
    window.__FISH_SPINE__ = {
      ready: false,
      error: null,
      count: 0,
      scrollTop: 0,
      progress: 0,
      bridgeVersion: "1.0.0"
    };
    metadataPromise = realFetch("/spine/cms/metadata-dev.json").then((res) => res.json()).then((meta) => {
      if (!isJsonObject(meta)) throw new Error("metadata-dev.json 不是对象");
      const record = meta;
      record.title = "Fish Vision · 记录脊柱";
      record.description = "Fish Vision 分析记录脊柱：滚动查看每条分析任务的检测视频与统计。";
      return record;
    }).catch(
      () => ({ title: "Fish Vision · 记录脊柱", description: "分析记录脊柱" })
    );
    projectsPromise = loadProjects().catch((error) => {
      window.__FISH_SPINE__.error = errorMessageOf(error);
      console.error("[fish-spine] 数据加载失败", error);
      return { projects: [], items: [] };
    });
    installFetchInterceptor();
    injectTheme();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", boot, { once: true });
    } else {
      boot();
    }
  }
  startSpineBridge();
})();
