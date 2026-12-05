import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { RequireAuth } from "./auth/RequireAuth.js";
import { RequireRole } from "./auth/RequireRole.js";
import { SceneBackground } from "./components/SceneBackground.js";
import { AppLayout } from "./layouts/AppLayout.js";
import { AdminPage } from "./pages/AdminPage.js";
import { AnalysisPage } from "./pages/AnalysisPage.js";
import { FarmDetailPage } from "./pages/FarmDetailPage.js";
import { FarmsPage } from "./pages/FarmsPage.js";
import { LandingPage } from "./pages/LandingPage.js";
import { LoginPage } from "./pages/LoginPage.js";
import { PhotoUploadPage } from "./pages/PhotoUploadPage.js";
import { ProfilePage } from "./pages/ProfilePage.js";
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
