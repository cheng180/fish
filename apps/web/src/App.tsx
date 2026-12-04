import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { RequireAuth } from "./auth/RequireAuth.js";
import { SceneBackground } from "./components/SceneBackground.js";
import { AppLayout } from "./layouts/AppLayout.js";
import { LandingPage } from "./pages/LandingPage.js";
import { LoginPage } from "./pages/LoginPage.js";
import { RegisterPage } from "./pages/RegisterPage.js";
import { TaskDetailPage } from "./pages/TaskDetailPage.js";
import { TasksPage } from "./pages/TasksPage.js";
import { UploadPage } from "./pages/UploadPage.js";

/**
 * 路由表：
 * - /：公开首页，全屏 3D 站（public/home.html 直出，不走 React）
 * - /login、/register：独立认证页面，不带业务导航
 * - /upload、/tasks、/tasks/:id：需要登录，共用 AppLayout
 *
 * 除首页外，其余页面底下都垫一层首页的 3D 场景（雪山/冰屋）当背景，
 * 避免纯色底太单调。那层是 iframe 且 pointer-events: none，
 * 不抢表单的滚动和点击，也不会跟着页面滚。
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
            <Route element={<AppLayout />}>
              <Route path="/upload" element={<UploadPage />} />
              <Route path="/tasks" element={<TasksPage />} />
              <Route path="/tasks/:id" element={<TaskDetailPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </>
  );
}
