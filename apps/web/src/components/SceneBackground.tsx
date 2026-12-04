import { useEffect, useRef } from "react";

/**
 * 全局 3D 背景：播放从首页录制的场景视频（雪山 / 冰屋 / 雪原）。
 *
 * 为什么是视频而不是 iframe：
 * 那套场景靠虚拟滚动驱动，嵌进 iframe 后滚轮推不动它（只认真实用户输入），
 * 永远停在第一幕的空白加载态。录屏能还原画面的动态感，又不抢表单交互。
 *
 * 自动播放兜底：部分浏览器/扩展会拦住 autoplay，这里主动调一次 play()，
 * 再在用户第一次点击/按键时重试，避免一直停在 poster 上。
 */
export function SceneBackground() {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = true;
    video.defaultMuted = true;

    const tryPlay = () => {
      const p = video.play();
      if (p && typeof p.catch === "function") p.catch(() => void 0);
    };

    tryPlay();

    // 被自动播放策略拦住时，等用户第一次交互再试
    const onFirstGesture = () => tryPlay();
    document.addEventListener("pointerdown", onFirstGesture, { once: true, passive: true });
    document.addEventListener("keydown", onFirstGesture, { once: true });
    document.addEventListener("touchstart", onFirstGesture, { once: true, passive: true });

    return () => {
      document.removeEventListener("pointerdown", onFirstGesture);
      document.removeEventListener("keydown", onFirstGesture);
      document.removeEventListener("touchstart", onFirstGesture);
    };
  }, []);

  return (
    <div className="scene-bg" aria-hidden="true">
      <video
        ref={videoRef}
        className="scene-bg__video"
        src="/scene-bg.mp4"
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        disablePictureInPicture
      />
      <div className="scene-bg__veil" />
    </div>
  );
}
