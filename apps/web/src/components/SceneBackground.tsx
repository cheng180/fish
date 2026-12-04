import { useEffect, useRef } from "react";

/**
 * 全局 3D 背景：直接 iframe 复用首页同一套 3D 代码（public/home.html?bg=1）。
 *
 * - home.html 的 bg 模式会锁住交互、隐藏导航/最后那屏大鱼，并在雪山机位之间缓慢移动；
 * - iframe 设 pointer-events: none，不抢登录/上传表单的点击与滚动；
 * - 音乐用首页同一段 music-highq.ogg：浏览器要求用户手势后才能出声，
 *   所以先尝试播放，失败则在用户第一次点击/按键/触摸时重试。
 */
const MUSIC_SRC = "/assets/audio/music-highq.ogg";
const MUSIC_VOLUME = 0.18;

export function SceneBackground() {
  const audioRef = useRef<HTMLAudioElement>(null);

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
        className="scene-bg__frame"
        title="Fish Vision 3D 雪山背景"
        src="/home.html?bg=1&debug=1"
        allow="autoplay"
        tabIndex={-1}
      />
      <audio ref={audioRef} src={MUSIC_SRC} loop preload="auto" />
      <div className="scene-bg__veil" />
    </div>
  );
}
