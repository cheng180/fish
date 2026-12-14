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
    const runWarp = (href: string) => {
      const frame = (window as unknown as { __fishSceneFrame?: HTMLIFrameElement }).__fishSceneFrame;
      const frameWin = frame?.contentWindow;
      if (!frame || !frameWin) {
        if (href === "/") window.location.assign("/");
        else navigate(href);
        return;
      }
      document.documentElement.classList.add("fv-warp");
      const targetJourney = journeyForPath(href.split("?")[0]);
      try {
        frameWin.postMessage({ type: "fv-transition", slug: targetJourney }, window.location.origin);
      } catch {
        /* ignore */
      }
      // 复用个人中心/管理后台的节奏：水流转场先播，约 2.4s 后切页，卡片再出现。
      window.setTimeout(() => {
        // "/" 必须整页加载：Vite 才会返回 BMF 海洋首页；React 路由的 "/" 仍是旧 LandingPage。
        if (href === "/") window.location.assign("/");
        else navigate(href);
        window.setTimeout(() => document.documentElement.classList.remove("fv-warp"), 260);
      }, 2400);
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
