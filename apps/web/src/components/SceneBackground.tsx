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
  "/login": "marine-protected-areas",
  "/register": "marine-protected-areas",
  // 三个模块用三个不同的 section=1 场景，避免工作台/报告背景撞车。
  "/upload": "sustainable-fisheries",
  "/tasks": "sustainable-fisheries",
  "/records": "sustainable-fisheries",
  "/farms": "blue-carbon-habitats",
  "/photos": "blue-carbon-habitats",
  "/reports": "marine-protected-areas",
  "/currents": "marine-protected-areas",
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
  const frameRef = useRef<HTMLIFrameElement>(null);
  const readyRef = useRef(false);
  const fallbackTimerRef = useRef<number | undefined>(undefined);
  // 只在挂载时按当前路由选一次背景；SPA 切页不再改 iframe src（否则会整页 reload 变蓝）。
  // 背景切换由 App 的转场 postMessage 在 iframe 内部完成。
  const [slug] = useState(() => journeyForPath(window.location.pathname));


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
    const isAuthPage = window.location.pathname.startsWith("/login") || window.location.pathname.startsWith("/register");
    if (isAuthPage) {
      document.documentElement.classList.add("auth-channel-pending");
      document.documentElement.classList.remove("auth-channel-started");
    }
    let authFallback = 0;
    if (isAuthPage) {
      authFallback = window.setTimeout(() => document.documentElement.classList.add("auth-channel-started"), 8000);
    }
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string } | null;
      if (data && data.type === "fish-bg-ready") settleSceneReady("journey-ready");
      if (data && data.type === "fish-transition-start") {
        // 先让通道露出 0.7s，再让登录卡片浮现，避免“卡片和通道同时出现”。
        window.setTimeout(() => document.documentElement.classList.add("auth-channel-started"), 700);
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
      if (authFallback) window.clearTimeout(authFallback);
      document.documentElement.classList.remove("auth-channel-pending");
      document.documentElement.classList.remove("auth-channel-started");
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

    const revealDelay = window.location.pathname.startsWith("/login") || window.location.pathname.startsWith("/register") ? 1200 : 14000;
    const onLoad = () => {
      if (disposed) return;
      hideChromeEarly();
      timers.push(window.setTimeout(hideChromeEarly, 1000));
      // 只在前 14 秒点原站进入按钮让引擎启动；不能一直点，点多了会把已经出画的场景重新拉回 loader。
      [2, 5, 8, 11, 14].forEach((seconds) => {
        timers.push(window.setTimeout(clickEnters, seconds * 1000));
      });
      timers.push(window.setTimeout(hideSiteUi, 16000));
      timers.push(window.setTimeout(hideSiteUi, 20000));
      timers.push(
        window.setTimeout(() => {
          hideChromeEarly();
          hideSiteUi();
          frame.style.opacity = "0.94";
          frame.classList.add("scene-bg__frame--ready");
          settleSceneReady("journey-ready");
        }, revealDelay),
      );
    };

    (window as unknown as { __fishSceneFrame?: HTMLIFrameElement }).__fishSceneFrame = frame;
    const wakeBackground = () => {
      clickEnters();
      window.setTimeout(clickEnters, 900);
      window.setTimeout(clickEnters, 2200);
    };
    document.addEventListener("pointerdown", wakeBackground, { passive: true });

    const authTransitionTargets = ["blue-carbon-habitats", "sustainable-fisheries"];
    let authTransitionTimer = 0;
    if (window.location.pathname.startsWith("/login") || window.location.pathname.startsWith("/register")) {
      [3000, 7000].forEach((ms, index) => {
        timers.push(window.setTimeout(() => {
          try {
            frameWin.postMessage({ type: "fv-transition", slug: authTransitionTargets[index % authTransitionTargets.length] }, window.location.origin);
          } catch {
            /* ignore */
          }
        }, ms));
      });
    }

    frame.addEventListener("load", onLoad);
    if (frame.contentDocument?.readyState === "complete") onLoad();

    return () => {
      disposed = true;
      document.removeEventListener("pointerdown", wakeBackground);
      const holder = window as unknown as { __fishSceneFrame?: HTMLIFrameElement };
      if (holder.__fishSceneFrame === frame) delete holder.__fishSceneFrame;
      frame.removeEventListener("load", onLoad);
      timers.forEach((id) => { window.clearTimeout(id); window.clearInterval(id); });
      if (authTransitionTimer) window.clearTimeout(authTransitionTimer);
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
    <div className="scene-bg" aria-hidden="true">
      <iframe
        ref={frameRef}
        className="scene-bg__frame"
        title="Blue Marine Foundation journey background"
        src={`/the-sea-we-breathe/journeys/${slug}/?section=1`}
        allow="autoplay"
        tabIndex={-1}
      />
      <audio ref={audioRef} src={MUSIC_SRC} loop preload="auto" />
      <div className="scene-bg__veil" />
    </div>
  );
}
