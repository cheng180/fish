import { useCallback, useEffect, useRef } from "react";

/**
 * 全局 3D 背景：直接 iframe 复用首页同一套 3D 代码（public/home.html?bg=1）。
 *
 * - home.html 的 bg 模式会锁住交互、隐藏导航/最后那屏大鱼，并在雪山机位之间缓慢移动；
 * - iframe 设 pointer-events: none，不抢登录/上传表单的点击与滚动；
 * - 音乐用首页同一段 music-highq.ogg：浏览器要求用户手势后才能出声，
 *   所以先尝试播放，失败则在用户第一次点击/按键/触摸时重试；
 * - 3D 首次加载较慢：iframe onLoad（或兜底计时）后给 <html> 加 scene-bg-ready，
 *   同时派发同名自定义事件，让登录/上传页的卡片在背景就绪后再入场。
 */
const MUSIC_SRC = "/assets/audio/music-highq.ogg";
const MUSIC_VOLUME = 0.18;

/**
 * 临时分支：登录/注册/上传页背景改用 Blue Marine 镜像的三个 dive-in 场景。
 * 这三个页面本身是独立 HTML（public/bmf/journeys/*.html），通过 embed=1 隐藏站点 UI，
 * 仅保留 WebGL 背景；父页面仍是同一 origin，可以接收 bmf-bg-ready 消息。
 */
const BMF_BACKGROUNDS: Record<string, string> = {
  "/login": "/bmf/journeys/marine-protected-areas.html?embed=1",
  "/register": "/bmf/journeys/blue-carbon-habitats.html?embed=1",
  "/upload": "/bmf/journeys/sustainable-fisheries.html?embed=1",
};

function backgroundSrcForPath(pathname: string): string {
  if (BMF_BACKGROUNDS[pathname]) return BMF_BACKGROUNDS[pathname];
  if (pathname.startsWith("/upload")) return BMF_BACKGROUNDS["/upload"];
  if (pathname.startsWith("/register")) return BMF_BACKGROUNDS["/register"];
  if (pathname.startsWith("/login")) return BMF_BACKGROUNDS["/login"];
  return "/bmf/journeys/sustainable-fisheries.html?embed=1";
}

/** 3D 背景就绪后挂在 <html> 上的类名，CSS 用它驱动卡片入场/浮动。 */
const SCENE_READY_CLASS = "scene-bg-ready";
/** 暴露给其他模块的“背景已就绪”事件名（与类名保持一致，便于排查）。 */
const SCENE_READY_EVENT = "scene-bg-ready";
/**
 * 兜底超时：3D 资源慢或 iframe 加载失败时，卡片不能一直藏着。
 * 需求上限是 10s，这里取 7.5s 提前兜底，给入场动画留出时间。
 */
const SCENE_READY_FALLBACK_MS = 8000;

type SceneReadyReason = "iframe-load" | "fallback-timeout";

type SceneReadyDetail = { reason: SceneReadyReason };

export function SceneBackground() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const readyRef = useRef(false);
  const fallbackTimerRef = useRef<number | undefined>(undefined);

  /** 就绪只处理一次：加类名 + 派发事件，并取消兜底计时器。 */
  const settleSceneReady = useCallback((reason: SceneReadyReason) => {
    if (readyRef.current) return;
    readyRef.current = true;
    window.clearTimeout(fallbackTimerRef.current);

    const root = document.documentElement;
    root.classList.add(SCENE_READY_CLASS);
    window.dispatchEvent(
      new CustomEvent<SceneReadyDetail>(SCENE_READY_EVENT, { detail: { reason } }),
    );
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string } | null;
      if (data && (data.type === "fish-bg-ready" || data.type === "bmf-bg-ready")) {
        settleSceneReady("iframe-load");
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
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

  useEffect(() => {
    // 缓存命中或组件挂载得较晚时，onLoad 可能已经错过：同源 iframe 直接补一次探测。
    // iframe onLoad 很早（HTML 完成时 3D 还没出画），不能作为就绪信号。
    // 首页 3D 的 canvas 在 shadow DOM 里，父页面 querySelector 看不到；
    // 这里同源轮询 iframe 内的 __fishScenes（3 个场景初始化完说明 3D 已在跑），
    // 再等 1.2s 让第一帧出画，然后才让卡片入场。
    let poll = 0;
    const scenePoll = window.setInterval(() => {
      poll += 1;
      try {
        const win = frameRef.current?.contentWindow as
          | (Window & { __fishScenes?: unknown[] })
          | null;
        if (win && Array.isArray(win.__fishScenes) && win.__fishScenes.length >= 3) {
          window.clearInterval(scenePoll);
          window.setTimeout(() => settleSceneReady("iframe-load"), 1200);
        }
      } catch {
        // iframe 尚未导航到同源文档时访问会抛错，下一轮再试。
      }
      if (poll >= 50) window.clearInterval(scenePoll);
    }, 400);

    fallbackTimerRef.current = window.setTimeout(
      () => settleSceneReady("fallback-timeout"),
      SCENE_READY_FALLBACK_MS,
    );

    return () => {
      window.clearInterval(scenePoll);
      window.clearTimeout(fallbackTimerRef.current);
      // StrictMode 会重复执行 effect，重置标记，保证重新挂载后还能再次就绪。
      readyRef.current = false;
      document.documentElement.classList.remove(SCENE_READY_CLASS);
    };
  }, [settleSceneReady]);

  return (
    <div className="scene-bg" aria-hidden="true">
      <iframe
        ref={frameRef}
        className="scene-bg__frame"
        title="Fish Vision 3D 雪山背景"
        src={backgroundSrcForPath(window.location.pathname)}
        allow="autoplay"
        tabIndex={-1}
      />
      <audio ref={audioRef} src={MUSIC_SRC} loop preload="auto" />
      <div className="scene-bg__veil" />
    </div>
  );
}
