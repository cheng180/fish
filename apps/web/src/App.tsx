import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { RequireAuth } from "./auth/RequireAuth.js";
import { RequireRole } from "./auth/RequireRole.js";
import { SceneBackground, journeyForPath } from "./components/SceneBackground.js";
import { AppLayout } from "./layouts/AppLayout.js";
import { AdminPage } from "./pages/AdminPage.js";
import { AnalysisPage } from "./pages/AnalysisPage.js";
import { FarmDetailPage } from "./pages/FarmDetailPage.js";
import { FarmsPage } from "./pages/FarmsPage.js";
import { LandingPage } from "./pages/LandingPage.js";
import { LoginPage } from "./pages/LoginPage.js";
import { PhotoUploadPage } from "./pages/PhotoUploadPage.js";
import { ProfilePage } from "./pages/ProfilePage.js";
import { PerformancePage } from "./pages/PerformancePage.js";
import { TracePage } from "./pages/TracePage.js";
import { RegisterPage } from "./pages/RegisterPage.js";
import { RecordsPage } from "./pages/RecordsPage.js";
import { ReportsPage } from "./pages/ReportsPage.js";
import { TaskDetailPage } from "./pages/TaskDetailPage.js";
import { TasksPage } from "./pages/TasksPage.js";
import { UploadPage } from "./pages/UploadPage.js";

/**
 * 路由表：
 * - /：公开首页，全屏 3D 站（public/home.html 直出，不走 React）
 * - /login、/register：独立认证页面，不带业务导航
 * - 登录后：养殖场 / 工作台 / 任务 / 报告 / 个人中心 / 管理后台（ADMIN）
 *
 * 除首页外，其余页面底下都垫一层首页的 3D 雪山背景（同源 iframe，pointer-events: none）。
 */
export function App() {
  const { pathname } = useLocation();
  const isLanding = pathname === "/";
  const navigate = useNavigate();

  // 全局站内链接转场：先让 app-shell 淡出露出背景 BMF 页，再播 journeyToJourney，最后切路由。
  // 放在 App 而不是 AppLayout，/records（记录脊柱）这类独立全屏页也能用。
  useEffect(() => {
    let transitionActive = false;
    let pendingHref: string | undefined;
    const timers = new Set<number>();

    const schedule = (callback: () => void, delay: number) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        callback();
      }, delay);
      timers.add(timer);
    };

    const pathOf = (href: string) => href.split("?")[0];

    const finishTransition = (
      href: string,
      waitForSceneLoad: boolean,
      loadCountBefore: number,
      targetJourney: string,
    ) => {
      schedule(() => {
        document.documentElement.classList.remove("fv-warp");
      }, 260);
      const release = () => {
        transitionActive = false;
        const next = pendingHref;
        pendingHref = undefined;
        if (next && pathOf(next) !== window.location.pathname) runWarp(next);
      };
      if (href === "/") {
        // 首页必须整页加载：Vite 才会返回 BMF 海洋首页。
        window.location.assign("/");
      } else {
        navigate(href);
        if (waitForSceneLoad) {
          // 快速切换时 BMF 的 journeyToJourney 偶尔会停在旧场景；直接落到目标 journey，保证背景正确。
          const frame = (window as unknown as { __fishSceneFrame?: HTMLIFrameElement }).__fishSceneFrame;
          try {
            const currentPath = frame?.contentWindow?.location?.pathname ?? "";
            if (frame && !currentPath.includes(`/${targetJourney}`)) {
              frame.src = `/the-sea-we-breathe/journeys/${targetJourney}/?section=1`;
            }
          } catch {
            /* 跨域/iframe 已卸载：交由 SceneBackground 自己兜底 */
          }
        }
      }

      if (
        waitForSceneLoad &&
        ((window as unknown as { __fishSceneLoadCount?: number }).__fishSceneLoadCount ?? 0) ===
          loadCountBefore
      ) {
        // 等 BMF 的新 journey 文档真正 load 后再释放转场锁；最多等 2.5s，避免 iframe 卡死时永久锁住。
        let waited = 0;
        const waitForLoad = () => {
          if (
            ((window as unknown as { __fishSceneLoadCount?: number }).__fishSceneLoadCount ?? 0) >
              loadCountBefore ||
            waited >= 2500
          ) {
            schedule(release, 320);
            return;
          }
          waited += 120;
          schedule(waitForLoad, 120);
        };
        waitForLoad();
      } else {
        schedule(release, 320);
      }
    };

    const runWarp = (href: string) => {
      // 转场进行中再次点击：不复用/打断正在播放的 BMF 转场，只记下最后一个目标。
      // 第一次转场落页后再补播一次到最新目标，避免两次 postMessage 把 WebGL 状态打乱。
      if (transitionActive) {
        if (href !== window.location.pathname) pendingHref = href;
        return;
      }
      if (href !== "/" && pathOf(href) === window.location.pathname) {
        return;
      }
      const frame = (window as unknown as { __fishSceneFrame?: HTMLIFrameElement }).__fishSceneFrame;
      const frameWin = frame?.contentWindow;
      if (!frame || !frameWin) {
        if (href === "/") window.location.assign("/");
        else navigate(href);
        return;
      }
      transitionActive = true;
      pendingHref = undefined;
      document.documentElement.classList.add("fv-warp");
      // 两个路由映射到同一个 journey 时不再触发 BMF 的 fallback 跳转，否则会切到错误的背景。
      const currentJourney = journeyForPath(window.location.pathname);
      const targetJourney = journeyForPath(pathOf(href));
      const needsSceneLoad = targetJourney !== currentJourney;
      const loadCountBefore =
        (window as unknown as { __fishSceneLoadCount?: number }).__fishSceneLoadCount ?? 0;
      if (needsSceneLoad) {
        try {
          frameWin.postMessage({ type: "fv-transition", slug: targetJourney }, window.location.origin);
        } catch {
          /* ignore */
        }
      }
      // 复用个人中心/管理后台的节奏：水流转场先播，约 2.4s 后切页，卡片再出现。
      // 转场计时器不随单次点击重新排队；pendingHref 会在落页后补播。
      schedule(
        () => finishTransition(href, needsSceneLoad, loadCountBefore, targetJourney),
        2400,
      );
    };

    (window as unknown as { __fishWarpTo?: (href: string) => void }).__fishWarpTo = runWarp;

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//")) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      if (anchor.hasAttribute("data-router-disabled")) return;
      if (href === window.location.pathname) return;
      if (href.startsWith("/the-sea-we-breathe") || href.startsWith("/home.html") || href.startsWith("/stones")) return;
      const frame = (window as unknown as { __fishSceneFrame?: HTMLIFrameElement }).__fishSceneFrame;
      if (!frame || !frame.contentWindow) return;
      event.preventDefault();
      event.stopPropagation();
      runWarp(href);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
      document.documentElement.classList.remove("fv-warp");
      transitionActive = false;
      pendingHref = undefined;
      delete (window as unknown as { __fishWarpTo?: (href: string) => void }).__fishWarpTo;
    };
  }, [navigate]);

  return (
    <>
      {!isLanding && <SceneBackground />}
      <div className="app-shell">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route element={<RequireAuth />}>
            {/* 分析等待页 / 记录脊柱都是独立全屏界面，不套 AppLayout */}
            <Route path="/analysis/:id" element={<AnalysisPage />} />
            <Route path="/records" element={<RecordsPage />} />
            <Route element={<AppLayout />}>
              <Route path="/farms" element={<FarmsPage />} />
              <Route path="/farms/:id" element={<FarmDetailPage />} />
              <Route path="/upload" element={<UploadPage />} />
              <Route path="/photos" element={<PhotoUploadPage />} />
              <Route path="/tasks" element={<TasksPage />} />
              <Route path="/tasks/:id" element={<TaskDetailPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/performance" element={<PerformancePage />} />
              <Route path="/trace" element={<TracePage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route element={<RequireRole role="ADMIN" />}>
                <Route path="/admin" element={<AdminPage />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </>
  );
}
