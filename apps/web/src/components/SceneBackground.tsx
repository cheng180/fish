import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 登录/注册/上传背景（镜像改造）：
 * 背景不是视频，也不是另画的渐变，而是 BMF 三个 journey 页面本身；
 * 由父页面（同源）控制 iframe 里的原站流程：
 *   1. 等不到 Let's Begin 就先点一次；
 *   2. 页面加载完成后点原站的两个 .js-enter-site（Let's Begin / Enter Site）；
 *   3. 滚过 intro 大标题，停在 section=1 的珊瑚/海岸/鱼群场景；
 *   4. 把原站 header/HUD/loader 收掉，只留 #gl 的动态场景。
 * 这段顺序是本机实测能稳定出画的路径，不再自己写背景。
 */
const MUSIC_SRC = "/assets/audio/music-highq.ogg";
const MUSIC_VOLUME = 0.18;

const BMF_BACKGROUNDS: Record<string, string> = {
  "/login": "blue-carbon-habitats",
  "/register": "blue-carbon-habitats",
  // 三个模块用三个不同的 section=1 场景，避免工作台/报告背景撞车。
  "/upload": "sustainable-fisheries",
  "/tasks": "sustainable-fisheries",
  "/records": "sustainable-fisheries",
  "/farms": "blue-carbon-habitats",
  "/photos": "blue-carbon-habitats",
  "/reports": "blue-carbon-habitats",
  "/performance": "sustainable-fisheries",
  "/trace": "sustainable-fisheries",
  "/currents": "blue-carbon-habitats",
};

export function journeyForPath(pathname: string): string {
  if (BMF_BACKGROUNDS[pathname]) return BMF_BACKGROUNDS[pathname];
  if (pathname.startsWith("/login")) return BMF_BACKGROUNDS["/login"];
  if (pathname.startsWith("/register")) return BMF_BACKGROUNDS["/register"];
  if (pathname.startsWith("/upload")) return BMF_BACKGROUNDS["/upload"];
  if (pathname.startsWith("/farms")) return BMF_BACKGROUNDS["/farms"];
  if (pathname.startsWith("/records")) return BMF_BACKGROUNDS["/records"];
  if (pathname.startsWith("/photos")) return BMF_BACKGROUNDS["/photos"];
  if (pathname.startsWith("/tasks")) return BMF_BACKGROUNDS["/tasks"];
  if (pathname.startsWith("/reports")) return BMF_BACKGROUNDS["/reports"];
  if (pathname.startsWith("/performance")) return BMF_BACKGROUNDS["/performance"];
  if (pathname.startsWith("/trace")) return BMF_BACKGROUNDS["/trace"];
  if (pathname.startsWith("/currents")) return BMF_BACKGROUNDS["/currents"];
  return BMF_BACKGROUNDS["/register"];
}

const SCENE_READY_CLASS = "scene-bg-ready";
const SCENE_READY_EVENT = "scene-bg-ready";
const SCENE_READY_FALLBACK_MS = 9000;

const HIDE_SELECTORS = [
  ".header",
  ".js-header",
  ".hud",
  ".js-hud",
  ".js-navbar",
  "nav",
  "footer",
  ".footer",
  ".audio-btn-container",
  ".js-audio-btn",
  ".journey-progress-container",
  ".js-project-nav",
  ".js-custom-cursor-container",
  ".js-cursor-controller",
  ".js-fixed-background",
  ".js-site-loader",
  ".site-loader__content",
  ".js-ui",
  ".js-intro-text",
  ".fv-surface-link",
  ".fv-github-link",
];

type SceneReadyReason = "journey-ready" | "fallback-timeout";
type SceneReadyDetail = { reason: SceneReadyReason };

export function SceneBackground() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const wavesRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const readyRef = useRef(false);
  const fallbackTimerRef = useRef<number | undefined>(undefined);
  // 只在挂载时按当前路由选一次背景；SPA 切页不再改 iframe src（否则会整页 reload 变蓝）。
  // 背景切换由 App 的转场 postMessage 在 iframe 内部完成。
  const [slug] = useState(() => journeyForPath(window.location.pathname));


  // 背景 iframe 出画很慢（尤其是登录页），用一层 canvas 海浪占位：
  // 卡片立刻有动态海浪背景，等 iframe 真正 --ready 后再淡出，避免纯蓝等待。
  useEffect(() => {
    const canvas = wavesRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;
    let raf = 0;
    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);
    const particles = Array.from({ length: 190 }, () => ({
      angle: Math.random() * Math.PI * 2,
      radius: 0.14 + Math.random() * 0.92,
      speed: 0.00045 + Math.random() * 0.0016,
      size: 0.6 + Math.random() * 1.8,
      alpha: 0.05 + Math.random() * 0.16,
    }));
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(42, now - last);
      last = now;
      ctx.fillStyle = "rgba(3, 20, 34, 0.20)";
      ctx.fillRect(0, 0, width, height);
      const glow = ctx.createRadialGradient(width * 0.5, height * 0.35, 0, width * 0.5, height * 0.35, Math.max(width, height) * 0.75);
      glow.addColorStop(0, "rgba(36, 156, 220, 0.10)");
      glow.addColorStop(0.6, "rgba(8, 60, 96, 0.05)");
      glow.addColorStop(1, "rgba(2, 16, 28, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      const cx = width * 0.5;
      const cy = height * 0.54;
      for (const p of particles) {
        p.angle += p.speed * dt;
        const rx = width * 0.46 * p.radius;
        const ry = height * 0.44 * p.radius;
        const x = cx + Math.cos(p.angle) * rx;
        const y = cy + Math.sin(p.angle) * ry * 0.62;
        const x2 = cx + Math.cos(p.angle - 0.09) * rx;
        const y2 = cy + Math.sin(p.angle - 0.09) * ry * 0.62;
        ctx.strokeStyle = "rgba(126, 224, 255, " + p.alpha.toFixed(3) + ")";
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);


  const settleSceneReady = useCallback((reason: SceneReadyReason) => {
    if (readyRef.current) return;
    readyRef.current = true;
    window.clearTimeout(fallbackTimerRef.current);
    document.documentElement.classList.add(SCENE_READY_CLASS);
    window.dispatchEvent(
      new CustomEvent<SceneReadyDetail>(SCENE_READY_EVENT, { detail: { reason } }),
    );
  }, []);

  useEffect(() => {
    readyRef.current = false;
    document.documentElement.classList.remove(SCENE_READY_CLASS);
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string } | null;
      if (data && data.type === "fish-bg-ready") {
        settleSceneReady("journey-ready");
        // BMF 场景自己报 ready 时立刻收掉海浪占位，不再死等 20s。
        try {
          const frame = frameRef.current;
          if (frame) {
            frame.style.opacity = "0.94";
            frame.classList.add("scene-bg__frame--ready");
          }
          sceneRef.current?.classList.add("scene-bg--frame-ready");
        } catch {
          /* ignore */
        }
      }
    };
    window.addEventListener("message", onMessage);
    fallbackTimerRef.current = window.setTimeout(
      () => settleSceneReady("fallback-timeout"),
      SCENE_READY_FALLBACK_MS,
    );
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(fallbackTimerRef.current);
      readyRef.current = false;
      document.documentElement.classList.remove(SCENE_READY_CLASS);
    };
  }, [settleSceneReady]);

  // 同源控制背景 iframe：按照实测能出画的顺序驱动原站自己的按钮和滚动。
  useEffect(() => {
    const frame = frameRef.current;
    const frameWin = frame?.contentWindow;
    if (!frame || !frameWin) return;
    const timers: number[] = [];
    let disposed = false;
    let loadCount = 0;
    let lastDocument: Document | null = null;

    const clickEnters = () => {
      try {
        const doc = frame.contentDocument;
        if (!doc) return;
        doc.querySelectorAll(".js-enter-site").forEach((el) => {
          (el as HTMLElement).click();
        });
      } catch {
        /* iframe 尚未可访问 */
      }
    };

    const hideSiteUi = () => {
      try {
        const doc = frame.contentDocument;
        if (!doc) return;
        HIDE_SELECTORS.forEach((selector) => {
          doc.querySelectorAll(selector).forEach((el) => {
            const node = el as HTMLElement;
            node.style.setProperty("opacity", "0", "important");
            node.style.setProperty("pointer-events", "none", "important");
          });
        });
      } catch {
        /* ignore */
      }
    };

    const hideChromeEarly = () => {
      try {
        const doc = frame.contentDocument;
        if (!doc) return;
        let style = doc.getElementById("fv-embed-chrome");
        if (!style) {
          style = doc.createElement("style");
          style.id = "fv-embed-chrome";
          style.textContent =
            ".header,.js-header,.hud,.js-hud,.js-navbar,.audio-btn-container,.js-audio-btn," +
            ".journey-progress-container,.js-project-nav,.js-custom-cursor-container," +
            ".js-cursor-controller,.js-site-loader,.site-loader__content,.cmplz-cookiebanner" +
            "{opacity:0!important;pointer-events:none!important}";
          (doc.head || doc.documentElement).appendChild(style);
        }
      } catch {
        /* ignore */
      }
    };

    const revealDelay = window.location.pathname.startsWith("/login") || window.location.pathname.startsWith("/register") ? 10000 : 14000;
    const onLoad = () => {
      if (disposed) return;
      // iframe 初始会经历一次 about:blank；它不应被当成“第二次加载/reload”。
      // 同一 document 的重复 load 回调也忽略，否则首屏会被误判为 reload，提前 reveal
      // 并跳过 BMF 进入按钮的后续重试点击。
      const currentDocument = frame.contentDocument;
      if (!currentDocument) return;
      if (lastDocument === currentDocument) return;
      try {
        if (currentDocument.location.href === "about:blank") return;
      } catch {
        return;
      }
      lastDocument = currentDocument;
      loadCount += 1;
      // 新 journey 文档接管 iframe 后，上一页的“点进入/隐藏 UI”计时器必须作废；
      // 否则快速切换模块时旧计时器会打断新页面的转场，表现为特效消失/卡住。
      timers.forEach((id) => window.clearTimeout(id));
      timers.length = 0;
      (window as unknown as { __fishSceneLoadCount?: number }).__fishSceneLoadCount =
        ((window as unknown as { __fishSceneLoadCount?: number }).__fishSceneLoadCount ?? 0) + 1;
      window.dispatchEvent(new CustomEvent("fish-scene-load"));
      hideChromeEarly();
      timers.push(window.setTimeout(hideChromeEarly, 1000));
      const isReload = loadCount > 1;
      if (isReload) {
        // 模块切换后的新 journey 已经加载完成，只需一次唤醒并尽快露出场景，避免 14s 空窗。
        timers.push(window.setTimeout(clickEnters, 1200));
        timers.push(window.setTimeout(hideSiteUi, 2400));
        timers.push(window.setTimeout(hideSiteUi, 3200));
      } else {
        // 只在前 14 秒点原站进入按钮让引擎启动；不能一直点，点多了会把已经出画的场景重新拉回 loader。
        [2, 5, 8, 11, 14].forEach((seconds) => {
          timers.push(window.setTimeout(clickEnters, seconds * 1000));
        });
        timers.push(window.setTimeout(hideSiteUi, 16000));
        timers.push(window.setTimeout(hideSiteUi, 20000));
      }
      timers.push(
        window.setTimeout(() => {
          hideChromeEarly();
          hideSiteUi();
          frame.style.opacity = "0.94";
          frame.classList.add("scene-bg__frame--ready");
          sceneRef.current?.classList.add("scene-bg--frame-ready");
          settleSceneReady("journey-ready");
        }, isReload ? 2800 : revealDelay),
      );
    };

    (window as unknown as { __fishSceneFrame?: HTMLIFrameElement }).__fishSceneFrame = frame;
    const wakeBackground = (event: PointerEvent) => {
      // 站内导航/按钮点击是在驱动页面，不应该顺手把背景 BMF 重新拉回 loader。
      if (readyRef.current || document.documentElement.classList.contains("fv-warp")) return;
      if (
        (event.target as Element | null)?.closest(
          "a,button,input,select,textarea,[role='button']",
        )
      ) {
        return;
      }
      clickEnters();
      window.setTimeout(clickEnters, 900);
      window.setTimeout(clickEnters, 2200);
    };
    document.addEventListener("pointerdown", wakeBackground, { passive: true });

    frame.addEventListener("load", onLoad);
    if (frame.contentDocument?.readyState === "complete") onLoad();
    // iframe 的 src 可能在 effect 挂载之前就已加载完成（特别是 Vite 生产构建/缓存命中）；
    // 不能只依赖 load 事件 + 一次 readyState 检查。轮询直到真实 journey document 出现，
    // 否则背景 iframe 永远停在 initial about:blank 之后的等待状态。
    timers.push(window.setInterval(onLoad, 250));

    return () => {
      disposed = true;
      document.removeEventListener("pointerdown", wakeBackground);
      const holder = window as unknown as { __fishSceneFrame?: HTMLIFrameElement };
      if (holder.__fishSceneFrame === frame) delete holder.__fishSceneFrame;
      frame.removeEventListener("load", onLoad);
      timers.forEach((id) => { window.clearTimeout(id); window.clearInterval(id); });
    };
  }, [settleSceneReady]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = MUSIC_VOLUME;
    const play = () => {
      const p = audio.play();
      if (p && typeof p.catch === "function") p.catch(() => void 0);
    };
    play();
    const onFirstGesture = () => play();
    document.addEventListener("pointerdown", onFirstGesture, { once: true, passive: true });
    document.addEventListener("keydown", onFirstGesture, { once: true });
    document.addEventListener("touchstart", onFirstGesture, { once: true, passive: true });
    const onVisibility = () => {
      if (document.hidden) audio.pause();
      else play();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("pointerdown", onFirstGesture);
      document.removeEventListener("keydown", onFirstGesture);
      document.removeEventListener("touchstart", onFirstGesture);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div className="scene-bg" aria-hidden="true" ref={sceneRef}>
      <iframe
        ref={frameRef}
        className="scene-bg__frame"
        title="Blue Marine Foundation journey background"
        src={`/the-sea-we-breathe/journeys/${slug}/?section=1`}
        allow="autoplay"
        tabIndex={-1}
      />
      <canvas ref={wavesRef} className="scene-bg__waves" />
      <audio ref={audioRef} src={MUSIC_SRC} loop preload="auto" />
      <div className="scene-bg__veil" />
    </div>
  );
}
