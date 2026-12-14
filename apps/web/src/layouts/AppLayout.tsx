import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.js";

/**
 * 业务页面布局：顶部导航 + 用户信息，只在登录后出现。
 * 导航分层：首页（3D 站） → 养殖场 → 工作台 → 照片 → 任务 → 报告 → 个人中心 → 管理后台（ADMIN）。
 */
export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="app-shell">
      <header className="topbar topbar-v2">
        <Link className="brand" to="/farms">
          Fish Farm Intelligence
        </Link>
        <nav className="topnav" aria-label="Primary navigation">
          <NavLink to="/farms">养殖场</NavLink>
          <NavLink to="/upload">工作台</NavLink>
          <NavLink to="/photos">照片</NavLink>
          <NavLink to="/tasks">任务</NavLink>
          <NavLink to="/reports">报告</NavLink>
          <NavLink to="/performance">性能测试</NavLink>
          <NavLink to="/trace">调用轨迹</NavLink>
          <NavLink to="/records">记录</NavLink>
          <NavLink to="/profile">个人中心</NavLink>
          {user?.role === "ADMIN" && <NavLink to="/admin">管理后台</NavLink>}
        </nav>
        <div className="topbar-user">
          <a className="ghost-button compact" href="/the-sea-we-breathe/" data-router-disabled>
            返回首页
          </a>
          <span className="badge muted">{user ? `${user.username} · ${user.role}` : ""}</span>
          <button
            className="ghost-button compact"
            type="button"
            onClick={() => {
              logout();
              navigate("/login", { replace: true });
            }}
          >
            退出
          </button>
        </div>
      </header>

      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
