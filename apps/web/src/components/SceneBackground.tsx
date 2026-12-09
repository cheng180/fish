import { useCallback, useEffect, useRef } from "react";

/**
 * 登录/注册/上传背景（镜像改造）：
 * 不再播放单独下载的视频，而是把 Blue Marine 三个 journey 页面本身放进 iframe。
 * journey 页面带 ?bg=1 时只保留它自己的 WebGL / video 背景，隐藏 header、HUD、文字和滚动 UI，
 * 这样背景就是原站进入目录后的第一屏动态场景，而不是重新做的一段循环视频。
 *
 * 首页仍然是完整 BMF 首页；这里复用的是三个 journey 的同一个渲染代码。
 */
const MUSIC_SRC = "/assets/audio/music-highq.ogg";
const MUSIC_VOLUME = 0.18;

const BMF_BACKGROUNDS: Record<string, string> = {
  "/login": "marine-protected-areas",
  "/register": "blue-carbon-habitats",
  // 用户指定：upload 用 blue-carbon section=1，养殖场档案用 sustainable-fisheries section=1
  "/upload": "blue-carbon-habitats",
  "/farms": "sustainable-fisheries",
  "/records": "sustainable-fisheries",
  "/photos": "blue-carbon-habitats",
};

function journeyForPath(pathname: string): string {
  if (BMF_BACKGROUNDS[pathname]) return BMF_BACKGROUNDS[pathname];
  if (pathname.startsWith("/login")) return BMF_BACKGROUNDS["/login"];
  if (pathname.startsWith("/register")) return BMF_BACKGROUNDS["/register"];
  if (pathname.startsWith("/upload")) return BMF_BACKGROUNDS["/upload"];
  if (pathname.startsWith("/farms")) return BMF_BACKGROUNDS["/farms"];
  if (pathname.startsWith("/records")) return BMF_BACKGROUNDS["/records"];
  if (pathname.startsWith("/photos")) return BMF_BACKGROUNDS["/photos"];
  return BMF_BACKGROUNDS["/register"];
}

const SCENE_READY_CLASS = "scene-bg-ready";
const SCENE_READY_EVENT = "scene-bg-ready";
const SCENE_READY_FALLBACK_MS = 6000;

type SceneReadyReason = "journey-ready" | "fallback-timeout";
type SceneReadyDetail = { reason: SceneReadyReason };

export function SceneBackground() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const readyRef = useRef(false);
  const fallbackTimerRef = useRef<number | undefined>(undefined);
  const slug = journeyForPath(window.location.pathname);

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
      if (data && data.type === "fish-bg-ready") settleSceneReady("journey-ready");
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
  }, [slug, settleSceneReady]);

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
        src={`/the-sea-we-breathe/journeys/${slug}/?bg=1&section=1`}
        allow="autoplay"
        tabIndex={-1}
      />
      <audio ref={audioRef} src={MUSIC_SRC} loop preload="auto" />
      <div className="scene-bg__veil" />
    </div>
  );
}
