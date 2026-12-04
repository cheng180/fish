import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReportListItem } from "@fish/contracts";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, apiClient } from "../api/client.js";
import { formatDateTime, speciesSummary } from "../lib/format.js";

/**
 * 记录脊柱（/records）：参考 activetheory.net 的脊柱滚动界面重写。
 * 中间一根发光的“脊椎”缓慢转动，两侧的分析视频屏幕沿脊柱向上滑过；
 * 滚动一整屏换一组屏幕，每个屏幕是该分析任务的 overlay 视频 + 指标。
 * 移动端退化为纵向视频卡片列表。
 */
const STEP = 520;
const SPINE_SEGMENTS = 34;
const PAGE_SIZE = 30;

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window === "undefined" ? false : window.matchMedia("(max-width: 820px)").matches,
  );
  useEffect(() => {
    const query = window.matchMedia("(max-width: 820px)");
    const onChange = () => setIsMobile(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return isMobile;
}

/** 单个视频屏幕：进入视野附近才去拉 overlay 视频 blob，避免一次下载几十条。 */
function RecordScreen({
  item,
  index,
  loadVideo,
  variant,
}: {
  item: ReportListItem;
  index: number;
  loadVideo: boolean;
  variant: "stage" | "mobile";
}) {
  const navigate = useNavigate();
  const [videoUrl, setVideoUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  const fetchedRef = useRef(false);

  useEffect(() => {
    if (!loadVideo || fetchedRef.current) return;
    fetchedRef.current = true;
    let cancelled = false;
    let objectUrl: string | undefined;
    apiClient
      .fetchResultVideo(item.jobId)
      .then((url) => {
        if (cancelled || !url) {
          if (url) URL.revokeObjectURL(url);
          setFailed(true);
          return;
        }
        objectUrl = url;
        setVideoUrl(url);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [loadVideo, item.jobId]);

  const onOpen = () => navigate(`/tasks/${item.jobId}`);

  return (
    <article
      className={`record-screen record-screen-${variant}`}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`查看报告：${item.fileName}`}
    >
      <header className="record-screen-top">
        <span className="record-screen-index mono">
          {String(index + 1).padStart(2, "0")} / {item.farmName ?? "未归档"}
        </span>
        <span className="record-screen-badge">
          <span className="record-screen-dot" />
          {item.status === "SUCCEEDED" ? "ANALYZED" : item.status}
        </span>
      </header>

      <div className="record-media">
        {videoUrl ? (
          <video
            className="record-video"
            src={videoUrl}
            muted
            loop
            playsInline
            autoPlay
            preload="metadata"
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="record-placeholder">
            <span className="record-placeholder-ring" />
            <span className="record-placeholder-label mono">
              {failed ? "OVERLAY UNAVAILABLE" : "LOADING OVERLAY…"}
            </span>
          </div>
        )}
        <span className="record-media-scan" aria-hidden="true" />
      </div>

      <footer className="record-screen-bottom">
        <strong className="record-file" title={item.fileName}>
          {item.fileName}
        </strong>
        <div className="record-metrics">
          <span>
            <small>平均单帧</small>
            {item.averageFishPerFrame !== undefined ? item.averageFishPerFrame.toFixed(2) : "—"}
          </span>
          <span>
            <small>主要鱼种</small>
            {speciesSummary(item) || "—"}
          </span>
          <span>
            <small>生成时间</small>
            {formatDateTime(item.finishedAt ?? item.createdAt)}
          </span>
        </div>
        <span className="record-open">查看报告 →</span>
      </footer>
    </article>
  );
}

export function RecordsPage() {
  const isMobile = useIsMobile();
  const [items, setItems] = useState<ReportListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [localScroll, setLocalScroll] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(() => (typeof window === "undefined" ? 900 : window.innerHeight));
  const viewportRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const page = await apiClient.listReports(1, PAGE_SIZE);
      setItems(page.items.filter((item) => item.status === "SUCCEEDED"));
    } catch (caught) {
      setError(caught instanceof ApiError ? `${caught.code}: ${caught.message}` : "报告加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // 滚动驱动：rAF 节流，只保存一个 localScroll 数字，卡片/脊椎全部由它推导
  useEffect(() => {
    if (isMobile) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const top = viewportRef.current?.offsetTop ?? 0;
      setLocalScroll(Math.max(0, window.scrollY - top));
      setViewportHeight(window.innerHeight);
    };
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [isMobile]);

  const count = items.length;
  const scrollLength = Math.max(3, count) * STEP + viewportHeight * 0.5;
  const progress = Math.min(1, localScroll / Math.max(1, scrollLength - viewportHeight));

  const cardOffset = useMemo(
    () => Math.min(340, Math.max(240, viewportHeight * 0.0 + (typeof window === "undefined" ? 320 : window.innerWidth * 0.21))),
    [viewportHeight],
  );

  const spineShift = localScroll * 0.55;

  return (
    <div className="records-page">
      <section className="records-hero">
        <p className="records-eyebrow mono">RECORD SPINE · OVERLAY ARCHIVE</p>
        <h1 className="records-title">记录脊柱</h1>
        <p className="records-subtitle">
          所有分析完成的视频都存进这条脊柱：向下滚动，每块屏幕是一条 overlay 结果视频，点开可看完整报告。
        </p>
        <div className="records-hero-meta mono">
          <span>{count} SCREENS</span>
          <span>SCROLL TO TRAVERSE</span>
          <span>{loading ? "SYNCING…" : "SYNCED"}</span>
        </div>
      </section>

      {error && <p className="notice error">{error}</p>}

      {loading && count === 0 && (
        <div className="records-loading mono">
          <span className="record-placeholder-ring" />
          LOADING ARCHIVE…
        </div>
      )}

      {!loading && count === 0 && (
        <section className="records-empty">
          <p>脊柱上还没有视频。先到「工作台」上传一条视频并完成分析。</p>
          <Link className="analysis-primary-button" to="/upload">
            去上传视频
          </Link>
        </section>
      )}

      {count > 0 && !isMobile && (
        <div
          className="records-viewport"
          ref={viewportRef}
          style={{ height: `${scrollLength}px` }}
          aria-label="记录脊柱滚动区"
        >
          <div className="records-stage">
            <div className="records-grain" aria-hidden="true" />
            <div className="records-spine" aria-hidden="true">
              <div
                className="records-spine-inner"
                style={{ transform: `translateY(${-(spineShift % 78)}px) rotateX(${8 + progress * 6}deg)` }}
              >
                {Array.from({ length: SPINE_SEGMENTS }).map((_, i) => (
                  <span
                    key={i}
                    className="records-vertebra"
                    style={{
                      transform: `rotateZ(${i % 2 === 0 ? -7 : 7}deg) scaleX(${i % 3 === 0 ? 1 : 0.82})`,
                      opacity: 0.35 + ((i * 37) % 60) / 100,
                    }}
                  />
                ))}
              </div>
              <span className="records-spine-glow" />
            </div>

            {items.map((item, index) => {
              const delta = index * STEP - localScroll;
              const distance = Math.abs(delta);
              const near = distance < viewportHeight * 0.95;
              const focus = distance < 170;
              const side = index % 2 === 0 ? -1 : 1;
              const opacity = Math.max(0.18, Math.min(1, 0.35 + (1 - distance / (viewportHeight * 0.95)) * 0.75));
              const translateY = delta * 0.62;
              const translateZ = -Math.min(420, distance * 0.32);
              const rotateY = focus ? side * 6 : side * -26;
              const scale = (focus ? 1.04 : 1) - Math.min(0.18, distance / 5200);
              return (
                <div
                  key={item.jobId}
                  className={`record-node ${focus ? "is-focus" : ""}`}
                  style={{
                    transform: `translate(-50%, -50%) translate3d(${side * cardOffset}px, ${translateY}px, ${translateZ}px) rotateY(${rotateY}deg) rotateZ(${side * -1.4}deg) scale(${scale})`,
                    opacity: near ? opacity : 0,
                    pointerEvents: near ? "auto" : "none",
                    zIndex: 20 - Math.round(distance / 120),
                  }}
                >
                  <RecordScreen item={item} index={index} loadVideo={near} variant="stage" />
                </div>
              );
            })}

            <div className="records-hud">
              <span className="records-hud-label mono">SPINE PROGRESS</span>
              <span className="records-hud-bar">
                <span style={{ transform: `scaleX(${progress})` }} />
              </span>
              <span className="records-hud-value mono">
                {String(Math.min(count, Math.floor(localScroll / STEP) + 1)).padStart(2, "0")} / {String(count).padStart(2, "0")}
              </span>
            </div>
          </div>
        </div>
      )}

      {count > 0 && isMobile && (
        <section className="records-mobile-list">
          {items.map((item, index) => (
            <RecordScreen key={item.jobId} item={item} index={index} loadVideo variant="mobile" />
          ))}
        </section>
      )}

      {count > 0 && (
        <footer className="records-footer">
          <span className="mono">滚动查看所有已分析视频；点击屏幕进入任务报告。</span>
          <div className="records-footer-actions">
            <Link className="ghost-button compact" to="/reports">
              报告中心
            </Link>
            <Link className="ghost-button compact" to="/upload">
              继续上传
            </Link>
          </div>
        </footer>
      )}
    </div>
  );
}
