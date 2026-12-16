/**
 * 记录脊柱 bridge 主体逻辑。
 *
 * 迁移自 `apps/web/public/spine/records-bridge.js`（手写 JS，659 行）：
 * - 读取 localStorage 里的 fish.accessToken，拉取 /api/v1/reports 与 result-video，
 *   生成原站 CMS 需要的 project JSON；
 * - 拦截 window.fetch 的 /cms/*.json，让原站 Work 脊柱直接渲染我们的分析记录；
 * - 自动滚到 Work 脊柱段并把滚动夹在该段内；
 * - 注入雪山色系覆盖层、页头、返回链接与 loading/error 状态；
 * - 点屏幕时（镜像 app.js 已改为 postMessage）通知父窗口打开 /tasks/:jobId。
 *
 * 行为、消息、DOM 覆盖层与滚动策略必须与迁移前保持一致；vendor 全局只声明
 * 窄接口，不引入 `any` 与第三方类型依赖。本模块必须以经典脚本（IIFE）方式
 * 早于镜像 app.js 执行，入口见 ./records-bridge.ts。
 */
import type { ReportListItem } from "@fish/contracts";
import {
  clamp,
  detectLayout,
  initialProgressForCount,
  paneProgress,
  progressOf,
  scrollTopFor,
} from "./geometry";
import { buildProjects } from "./projects";
import { injectTheme } from "./theme";
import {
  isJsonObject,
  type CmsMetadata,
  type CmsProject,
  type FishSpineVideoStat,
  type SpineLayout,
  type SpineOutboundMessage,
  type VendorWindow,
} from "./types";

const TOKEN_KEY = "fish.accessToken";
const MAX_ITEMS = 12;
const INITIAL_PROGRESS = 0.185;
const READY_PROGRESS = 0.055;
const READY_FRAMES = 10;
const STARTED_AT = Date.now();

// ---------------------------------------------------------------- 模块状态

let realFetch: typeof window.fetch;
let ready = false;
let failed = false;
let projects: CmsProject[] = [];
let lastLayout: SpineLayout | null = null;
let statusEl: HTMLElement | null = null;
let statusTextEl: HTMLElement | null = null;
let jumpDone = false;
let jumpTargetProgress = INITIAL_PROGRESS;
let framesOk = 0;
let metadataPromise!: Promise<CmsMetadata>;
let projectsPromise!: Promise<LoadedProjects>;
let started = false;

interface LoadedProjects {
  projects: CmsProject[];
  items: ReportListItem[];
}

// ---------------------------------------------------------------- 小工具

/** bridge → 父窗口（/records 的 React 外壳）；非 iframe 场景静默跳过。 */
function post(message: SpineOutboundMessage): void {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(message, "*");
    }
  } catch {
    /* ignore */
  }
}

function jsonResponse(payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function emptyMediaResponse(url: string): Response {
  const type = /\.mp3(\?|$)/.test(url) ? "audio/mpeg" : /\.webm/.test(url) ? "video/webm" : "video/mp4";
  return new Response(new Blob([], { type }), { status: 200, headers: { "Content-Type": type } });
}

/** 取错误里的 message（迁移前是 `String((error && error.message) || error)`）。 */
function errorMessageOf(error: unknown): string {
  const detail = error as { message?: unknown } | null | undefined;
  return String((detail && detail.message) || error);
}

/** 校验 /api/v1/reports 响应：取 items 数组并确认每项是对象（字段用类型断言）。 */
function parseReportItems(json: unknown): ReportListItem[] {
  const rawItems = isJsonObject(json) ? json.items : undefined;
  if (rawItems === undefined || rawItems === null) return [];
  if (!Array.isArray(rawItems)) throw new Error("GET /api/v1/reports 返回的 items 不是数组");
  return rawItems.filter((item): item is ReportListItem => isJsonObject(item) && typeof item.jobId === "string");
}

/** 4 路并发 worker，结果保持输入顺序。 */
async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let cursor = 0;
  async function run(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      out[index] = await worker(items[index], index);
    }
  }
  const workers: Promise<void>[] = [];
  for (let i = 0; i < Math.min(limit, items.length); i += 1) workers.push(run());
  await Promise.all(workers);
  return out;
}

// ---------------------------------------------------------------- 数据构建

async function loadProjects(): Promise<LoadedProjects> {
  let token = "";
  try {
    token = localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    token = "";
  }
  if (!token) throw new Error("未登录：localStorage 缺少 fish.accessToken");
  const headers: Record<string, string> = { Authorization: "Bearer " + token };

  const reportsRes = await realFetch("/api/v1/reports?page=1&pageSize=30", {
    headers,
    credentials: "same-origin",
  });
  if (!reportsRes.ok) throw new Error("GET /api/v1/reports 返回 " + reportsRes.status);
  const reportsJson: unknown = await reportsRes.json();
  const items = parseReportItems(reportsJson)
    .filter((item) => item.status === "SUCCEEDED")
    .slice(0, MAX_ITEMS);
  if (!items.length) throw new Error("没有已分析成功的记录（SUCCEEDED=0）");

  const templatesJson: unknown = await realFetch("/spine/cms/projects-dev.json").then(
    (res) => res.json() as Promise<unknown>,
  );
  if (!Array.isArray(templatesJson) || !templatesJson.length) throw new Error("缺少 CMS 模板 projects-dev.json");
  const templates = templatesJson as CmsProject[];

  if (statusTextEl) statusTextEl.textContent = "已获取 " + items.length + " 条记录，正在拉取检测视频…";

  let loaded = 0;
  const videoUrls = await mapLimit(items, 4, async (item) => {
    let blobUrl = "";
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 25000);
    try {
      const videoRes = await realFetch(
        "/api/v1/analysis-jobs/" + encodeURIComponent(item.jobId) + "/result-video",
        { headers, credentials: "same-origin", signal: controller.signal },
      );
      if (videoRes.ok) {
        const blob = await videoRes.blob();
        blobUrl = URL.createObjectURL(blob);
      }
    } catch (error) {
      console.warn("[fish-spine] result-video 获取失败，跳过该记录", item.jobId, error);
    } finally {
      window.clearTimeout(timer);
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

/**
 * 预加载池：原站 Work 区只用一个共享 <video> 纹理（只有最近屏播），
 * 这里额外挂 6 个隐藏 video，让多条检测视频处于可播放状态
 * （验收可 document.querySelectorAll('video') + readyState 检查）。
 */
function mountVideoPool(list: CmsProject[]): void {
  if (document.getElementById("fv-video-pool")) return;
  const pool = document.createElement("div");
  pool.id = "fv-video-pool";
  pool.setAttribute("aria-hidden", "true");
  pool.style.cssText =
    "position:fixed;left:-40px;top:-40px;width:4px;height:4px;overflow:hidden;opacity:.001;pointer-events:none;z-index:-1;";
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
    if (playing && typeof playing.catch === "function") playing.catch(() => undefined);
  }
  document.body.appendChild(pool);
  window.__FISH_SPINE__.videoStats = (): FishSpineVideoStat[] =>
    Array.from(document.querySelectorAll("video")).map((video) => ({
      src: String(video.src || "").slice(0, 64),
      readyState: video.readyState,
      paused: video.paused,
      currentTime: Math.round(video.currentTime * 10) / 10,
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
      pool: video.hasAttribute("data-fish-spine-pool"),
    }));
}

// ---------------------------------------------------------------- DOM 注入

/** 注入 UI 覆盖层（等 body 出现后由 boot 调用）。 */
function injectUi(): void {
  if (document.getElementById("fv-ui")) return;
  const atmo = document.createElement("div");
  atmo.id = "fv-atmo";
  atmo.innerHTML =
    '<div class="fv-layer" id="fv-sky"></div><div class="fv-layer" id="fv-soft"></div>' +
    '<div class="fv-layer" id="fv-vignette"></div><div class="fv-layer" id="fv-grain"></div>';
  document.body.appendChild(atmo);

  const ui = document.createElement("div");
  ui.id = "fv-ui";
  ui.innerHTML =
    '<header id="fv-head">' +
    '<div class="fv-eyebrow">Fish Vision · Record Spine</div>' +
    "<h1>记录脊柱</h1>" +
    "<p>滚动穿行分析记录脊柱 · 每一块屏幕都是已分析视频<br/>点击屏幕可打开对应任务详情</p>" +
    '<div id="fv-actions"><a href="/tasks" target="_top" rel="noopener">返回工作台</a><a href="/the-sea-we-breathe/" target="_top" rel="noopener">返回首页</a></div>' +
    "</header>" +
    '<aside id="fv-info"><div class="fv-tag">Analysis Archive</div><div class="fv-count" id="fv-count">…</div><div class="fv-hint">滚动脊柱查看全部记录<br/>点击屏幕进入任务详情</div></aside>';

  document.body.appendChild(ui);

  const status = document.createElement("div");
  status.id = "fv-status";
  status.innerHTML =
    '<div class="fv-brand">Fish Vision · Record Spine</div>' +
    '<div class="fv-status-line"><span class="fv-spinner"></span><span id="fv-status-text">正在读取分析记录…</span></div>' +
    '<div class="fv-error" id="fv-error-text"></div>' +
    '<button type="button" id="fv-retry">重新加载</button>';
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

// ---------------------------------------------------------------- 滚动 / 状态

function paneProgressForIndex(index: number): number {
  return paneProgress(index, projects.length);
}

function scrollToPane(index: number): number | null {
  const layout = detectLayout();
  if (!layout) return null;
  const p = paneProgressForIndex(index);
  layout.fx.scrollTop = scrollTopFor(layout, p);
  window.__FISH_SPINE__.progress = Math.round(p * 10000) / 10000;
  return window.__FISH_SPINE__.progress;
}

function jumpTo(progress: number): boolean {
  const layout = detectLayout();
  if (!layout) return false;
  layout.fx.scrollTop = scrollTopFor(layout, progress);
  lastLayout = layout;
  return true;
}

function bindClamp(layout: SpineLayout): void {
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
    { passive: true },
  );
  window.addEventListener("resize", () => {
    if (!ready) return;
    const currentLayout = detectLayout();
    if (!currentLayout) return;
    const p = clamp(window.__FISH_SPINE__.progress || INITIAL_PROGRESS, 0.05, 0.95);
    currentLayout.fx.scrollTop = scrollTopFor(currentLayout, p);
  });
}

/**
 * 原站 Router 由 FXScroll 的 view-change 事件驱动；我们用代码直接跳转时可能错过首次事件，
 * 导致 Router/state 停在 "home"（表现：屏上只有标题/静帧，不播放最近屏视频）。这里兜底纠正。
 */
function ensureWorkState(): boolean {
  try {
    const appState = (window as VendorWindow).AppState;
    // 迁移前 AppState 未就绪时抛 TypeError 并被吞掉，效果同样是返回 false。
    if (!appState) return false;
    const state = appState.get("Router/state");
    if (state !== "work" && state !== "work/detail") {
      appState.set("Router/state", "work");
      return true;
    }
  } catch {
    /* AppState 尚未就绪 */
  }
  return false;
}

function exposePaneApi(): void {
  window.__FISH_SPINE__.scrollToPane = scrollToPane;
  window.__FISH_SPINE__.paneProgress = paneProgressForIndex;
  window.__FISH_SPINE__.ensureWorkState = ensureWorkState;
}

function markReady(layout: SpineLayout): void {
  if (ready) return;
  ready = true;
  window.__FISH_SPINE__.ready = true;
  window.__FISH_SPINE__.scrollTop = Math.round(layout.fx.scrollTop);
  window.__FISH_SPINE__.progress = Math.round(progressOf(layout) * 10000) / 10000;
  ensureWorkState();
  window.setTimeout(ensureWorkState, 500);
  window.setTimeout(ensureWorkState, 1500);
  window.setTimeout(ensureWorkState, 3000);
  const guard = window.setInterval(() => {
    if (!ready) return;
    const currentLayout = detectLayout();
    if (!currentLayout) return;
    const current = progressOf(currentLayout);
    if (current > 0.02 && current < 0.99) ensureWorkState();
  }, 1800);
  window.setTimeout(() => {
    window.clearInterval(guard);
  }, 90000);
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
    progress: window.__FISH_SPINE__.progress,
  });
  console.info("[fish-spine] ready", window.__FISH_SPINE__.scrollTop, window.__FISH_SPINE__.progress, projects.length);
}

function showError(error: unknown): void {
  if (failed) return;
  failed = true;
  const detail = error as { message?: unknown } | null | undefined;
  const message = String((detail && detail.message) || error || "未知错误");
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

// ---------------------------------------------------------------- 主循环 / 启动

function tick(): void {
  const layout = detectLayout();
  if (layout) {
    lastLayout = layout;
    if (!jumpDone) {
      layout.fx.scrollTop = scrollTopFor(layout, jumpTargetProgress);
      jumpDone = true;
    } else {
      const progress = progressOf(layout);
      window.__FISH_SPINE__.scrollTop = Math.round(layout.fx.scrollTop);
      window.__FISH_SPINE__.progress = Math.round(progress * 10000) / 10000;
      const hasCanvas = !!document.querySelector("#Stage canvas");
      if (hasCanvas && progress >= READY_PROGRESS) framesOk += 1;
      else framesOk = 0;
      if (framesOk >= READY_FRAMES) {
        markReady(layout);
        return;
      }
      // 页面刚启动时原站可能把 scrollTop 复位，前几秒重复纠正
      if (progress < jumpTargetProgress - 0.08 && Date.now() - STARTED_AT < 20000) {
        layout.fx.scrollTop = scrollTopFor(layout, jumpTargetProgress);
      }
    }
  }
  if (!ready) {
    if (Date.now() - STARTED_AT > 120000) {
      showError(new Error("等待脊柱渲染超时（120s）：记录脊柱在浏览器本地用 WebGL 渲染，请检查结果视频下载速度、浏览器硬件加速/WebGL 与本地性能。"));
      return;
    }
    requestAnimationFrame(tick);
  }
}

function boot(): void {
  injectUi();
  exposePaneApi();
  projectsPromise
    .then((data) => {
      if (!data.projects.length) {
        showError(new Error("暂无可用分析记录"));
        return;
      }
      mountVideoPool(data.projects);
      const countEl = document.getElementById("fv-count");
      if (countEl) countEl.textContent = data.projects.length + " 条";
      // 数据就绪后按实际屏数重新计算“第 2 块屏居中”的初始进度
      jumpTargetProgress = initialProgressForCount(data.projects.length);
      window.__FISH_SPINE__.initialProgress = Math.round(jumpTargetProgress * 10000) / 10000;
      const layout = detectLayout();
      if (layout) {
        layout.fx.scrollTop = scrollTopFor(layout, jumpTargetProgress);
        window.__FISH_SPINE__.scrollTop = Math.round(layout.fx.scrollTop);
      }
    })
    .catch((error) => {
      showError(error);
    });
  requestAnimationFrame(tick);
}

// ---------------------------------------------------------------- fetch 拦截

/** 取 fetch 入参的 URL 字符串（与迁移前同一套判断，URL 对象退回 toString）。 */
function requestUrlOf(input: RequestInfo | URL): string {
  try {
    if (typeof input === "string") return input;
    if (input && typeof input === "object" && "url" in input) {
      return String((input as { url: unknown }).url);
    }
    return String(input);
  } catch {
    return "";
  }
}

/** 同步安装 fetch 拦截：必须早于镜像 app.js 执行，否则原站会直接 404。 */
function installFetchInterceptor(): void {
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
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
      // 镜像未收录原站 reel/preview/music（版权与体积原因），用空媒体占位避免 404 刷屏。
      return Promise.resolve(emptyMediaResponse(url));
    }
    return realFetch(input, init);
  };
}

// ---------------------------------------------------------------- 启动

/** 安装 bridge：只执行一次；与迁移前一样在经典脚本加载时同步完成。 */
export function startSpineBridge(): void {
  if (started) return;
  started = true;

  realFetch = window.fetch.bind(window);

  window.__FISH_SPINE__ = {
    ready: false,
    error: null,
    count: 0,
    scrollTop: 0,
    progress: 0,
    bridgeVersion: "1.0.0",
  };

  metadataPromise = realFetch("/spine/cms/metadata-dev.json")
    .then((res) => res.json() as Promise<unknown>)
    .then((meta) => {
      if (!isJsonObject(meta)) throw new Error("metadata-dev.json 不是对象");
      const record = meta as unknown as CmsMetadata;
      record.title = "Fish Vision · 记录脊柱";
      record.description = "Fish Vision 分析记录脊柱：滚动查看每条分析任务的检测视频与统计。";
      return record;
    })
    .catch(
      (): CmsMetadata => ({ title: "Fish Vision · 记录脊柱", description: "分析记录脊柱" }),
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
