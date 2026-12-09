import { useCallback, useEffect, useRef } from "react";

/**
 * 全局背景（镜像改造分支）：
 * - 登录/注册/上传改用 Blue Marine 三个 dive-in 的水下视频资源，直接复用镜像视频；
 * - 其余非首页路由使用 bch 视频兜底；
 * - 视频静音自动循环，不抢表单点击；音乐仍沿用项目原有 music-highq.ogg；
 * - 视频 ready 后给 <html> 加 scene-bg-ready，让认证卡片按原动效入场。
 */
const MUSIC_SRC = "/assets/audio/music-highq.ogg";
const MUSIC_VOLUME = 0.18;

const BMF_VIDEOS: Record<string, string> = {
  "/login": "/assets/videos/bmf/mpa-desktop.mp4",
  "/register": "/assets/videos/bmf/bch-desktop.mp4",
  "/upload": "/assets/videos/bmf/mpa-mobile.mp4",
};

function videoForPath(pathname: string): string {
  if (BMF_VIDEOS[pathname]) return BMF_VIDEOS[pathname];
  if (pathname.startsWith("/login")) return BMF_VIDEOS["/login"];
  if (pathname.startsWith("/register")) return BMF_VIDEOS["/register"];
  if (pathname.startsWith("/upload")) return BMF_VIDEOS["/upload"];
  return BMF_VIDEOS["/register"];
}

const SCENE_READY_CLASS = "scene-bg-ready";
const SCENE_READY_EVENT = "scene-bg-ready";
const SCENE_READY_FALLBACK_MS = 2200;

type SceneReadyReason = "video-ready" | "fallback-timeout";
type SceneReadyDetail = { reason: SceneReadyReason };

export function SceneBackground() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const readyRef = useRef(false);
  const fallbackTimerRef = useRef<number | undefined>(undefined);
  const src = videoForPath(window.location.pathname);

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
    fallbackTimerRef.current = window.setTimeout(
      () => settleSceneReady("fallback-timeout"),
      SCENE_READY_FALLBACK_MS,
    );
    // 背景视频即使还没出画，也不能让认证卡片一直藏着；提前放行。
    const kick = window.setTimeout(() => settleSceneReady("fallback-timeout"), 1200);
    return () => {
      window.clearTimeout(kick);
      window.clearTimeout(fallbackTimerRef.current);
      readyRef.current = false;
      document.documentElement.classList.remove(SCENE_READY_CLASS);
    };
  }, [src, settleSceneReady]);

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
      <video
        ref={videoRef}
        className="scene-bg__frame"
        src={src}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        onLoadedData={() => settleSceneReady("video-ready")}
        onCanPlay={() => settleSceneReady("video-ready")}
        onError={() => settleSceneReady("fallback-timeout")}
      />
      <audio ref={audioRef} src={MUSIC_SRC} loop preload="auto" />
      <div className="scene-bg__veil" />
    </div>
  );
}
