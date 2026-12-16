import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useNavigate } from "react-router-dom";

/**
 * 记录脊柱（/records）：全屏 iframe 承载 `public/spine/index.html`。
 *
 * 页面本身只做三件事：
 * 1. 以 100vw × 100vh 铺满 iframe（不套 AppLayout，路由在 App.tsx 中已独立）；
 * 2. 首屏黑底 loading / 失败提示，等 iframe 内 bridge 的 `fish-spine-ready` 消息再淡出；
 * 3. 接收 `fish-spine-open-task` 消息，把点击屏幕映射成 `/tasks/:jobId` 路由。
 *
 * 脊柱界面本体来自 activetheory.net 的本地镜像（public/spine，仅作对照改造），
 * 数据/视频/主题由 public/spine/records-bridge.js 注入。
 */

type SpineMessage =
  | { type: "fish-spine-ready"; count?: number; scrollTop?: number; progress?: number }
  | { type: "fish-spine-error"; message?: string }
  | { type: "fish-spine-open-task"; jobId?: string }
  | { type: "fish-spine-navigate"; href?: string };

const FRAME_SRC = "/spine/index.html";

const shellStyle: CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 9000,
  background: "#c3d3e2",
  overflow: "hidden",
  isolation: "isolate"
};

const frameStyle: CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  border: 0,
  display: "block",
  background: "#c3d3e2"
};

const overlayBase: CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 18,
  color: "#1e3a4f",
  fontFamily:
    "Inter, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif",
  letterSpacing: "0.12em",
  textAlign: "center",
  padding: "0 24px",
  background:
    "radial-gradient(ellipse at 50% 36%, #f4f9fd 0%, #dfeaf4 56%, #c3d3e2 100%)",
  transition: "opacity .6s ease"
};

const brandStyle: CSSProperties = {
  fontSize: 11,
  letterSpacing: "0.42em",
  textTransform: "uppercase",
  color: "rgba(40,74,100,.72)"
};

const titleStyle: CSSProperties = {
  fontSize: "clamp(24px, 3.2vw, 40px)",
  fontWeight: 600,
  letterSpacing: "0.14em",
  margin: 0
};

const hintStyle: CSSProperties = {
  fontSize: 12,
  lineHeight: 1.9,
  color: "rgba(34,62,84,.7)",
  letterSpacing: "0.06em",
  maxWidth: 520
};

const spinnerStyle: CSSProperties = {
  width: 22,
  height: 22,
  borderRadius: "50%",
  border: "2px solid rgba(70,110,140,.22)",
  borderTopColor: "#35637f",
  animation: "fv-records-spin 1s linear infinite"
};

const actionsStyle: CSSProperties = {
  display: "flex",
  gap: 10,
  marginTop: 6
};

const actionStyle: CSSProperties = {
  padding: "9px 18px",
  borderRadius: 999,
  fontSize: 12,
  letterSpacing: "0.14em",
  color: "#21405a",
  textDecoration: "none",
  background: "rgba(255,255,255,.72)",
  border: "1px solid rgba(120,152,180,.34)"
};

export function RecordsPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frameKey, setFrameKey] = useState(0);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const readyRef = useRef(false);

  const retry = useCallback(() => {
    readyRef.current = false;
    setReady(false);
    setError(null);
    setFrameKey((value) => value + 1);
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as SpineMessage | null;
      if (!data || typeof data !== "object" || typeof data.type !== "string") return;
      if (data.type === "fish-spine-ready") {
        readyRef.current = true;
        setReady(true);
        setError(null);
      } else if (data.type === "fish-spine-error") {
        setError(data.message || "脊柱加载失败");
      } else if (data.type === "fish-spine-open-task" && typeof data.jobId === "string" && data.jobId) {
        navigate(`/tasks/${encodeURIComponent(data.jobId)}`);
      } else if (data.type === "fish-spine-navigate" && typeof data.href === "string" && data.href.startsWith("/")) {
        // 交给 App 的全局转场 handler：合成一次站内 anchor 点击，先播 BMF 水流/粒子再切路由。
        const anchor = document.createElement("a");
        anchor.href = data.href;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [navigate]);

  // 记录脊柱在浏览器里用 WebGL 渲染；浏览器禁用硬件加速/WebGL 时原站会跳到 unsupported，
  // 这里提前给出明确提示，避免用户等到通用超时才看到“后端服务”误导信息。
  useEffect(() => {
    let available = false;
    try {
      const canvas = document.createElement("canvas");
      available = Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
    } catch {
      available = false;
    }
    if (!available) {
      setError(
        "当前浏览器没有可用的 WebGL：记录脊柱的渲染在浏览器本地进行。请开启浏览器硬件加速/WebGL，或换用 Chrome/Edge 后重试。",
      );
    }
  }, [frameKey]);

  // 兜底：首次要读取报告并下载多条结果视频，再初始化本地 WebGL 脊柱，给足等待时间。
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!readyRef.current) {
        setError(
          (current) =>
            current ??
            "脊柱界面加载超时：渲染发生在浏览器本地，通常是结果视频较大/网络较慢或本地 WebGL 初始化失败；请重试并检查浏览器硬件加速。",
        );
      }
    }, 120000);
    return () => window.clearTimeout(timer);
  }, [frameKey]);

  const onFrameLoad = useCallback(() => {
    // iframe 文档加载完成不代表脊柱渲染完成，ready 仍以 postMessage 为准；
    // 但原站明确跳到 unsupported.html 时尽快告诉用户，不要继续空等。
    try {
      const path = frameRef.current?.contentWindow?.location.pathname ?? "";
      if (path.includes("/spine/unsupported")) {
        setError(
          "当前浏览器无法运行记录脊柱所需的 WebGL 特性；请开启硬件加速、更新显卡驱动，或换用 Chrome/Edge 后重试。",
        );
      }
    } catch {
      /* iframe 尚未可访问 */
    }
  }, []);

  return (
    <div style={shellStyle} className="records-spine-shell">
      <style>
        {`@keyframes fv-records-spin { to { transform: rotate(360deg); } }
          .records-spine-shell iframe { outline: none; }
          body:has(.records-spine-shell) { overflow: hidden; }`}
      </style>
      <iframe
        key={frameKey}
        ref={frameRef}
        src={FRAME_SRC}
        title="Fish Vision · 记录脊柱"
        style={frameStyle}
        allow="autoplay; fullscreen; encrypted-media"
        onLoad={onFrameLoad}
      />
      {!ready && (
        <div style={overlayBase}>
          <div style={brandStyle}>Fish Vision · Record Spine</div>
          <h1 style={titleStyle}>记录脊柱</h1>
          {error ? (
            <>
              <p style={{ ...hintStyle, color: "#9c3a3a" }}>{error}</p>
              <div style={actionsStyle}>
                <button
                  type="button"
                  onClick={retry}
                  style={{ ...actionStyle, cursor: "pointer", background: "rgba(255,255,255,.85)" }}
                >
                  重新加载
                </button>
                <a href="/tasks" style={actionStyle}>
                  返回工作台
                </a>
                <a href="/the-sea-we-breathe/" style={actionStyle}>
                  返回首页
                </a>
              </div>
            </>
          ) : (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={spinnerStyle} />
                <span style={{ fontSize: 13, letterSpacing: "0.14em" }}>正在加载分析记录脊柱…</span>
              </div>
              <p style={hintStyle}>
                首次加载会读取分析记录与检测视频，约需数秒。滚动屏幕可穿行脊柱，点击屏幕进入任务详情。
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
