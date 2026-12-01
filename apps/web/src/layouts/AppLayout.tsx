import { Link, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.js";

/** 业务页面布局：顶部导航 + 用户信息，只在登录后出现。 */
export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/upload">
          Fish Farm Intelligence
        </Link>
        <nav aria-label="Primary navigation">
          <Link to="/upload">Upload Video</Link>
          <Link to="/tasks">Analysis Tasks</Link>
        </nav>
        <div className="topbar-user">
          <span className="badge muted">{user ? `${user.username} · ${user.role}` : ""}</span>
          <button
            className="ghost-button compact"
            type="button"
            onClick={() => {
              logout();
              navigate("/login", { replace: true });
            }}
          >
            Sign out
          </button>
        </div>
      </header>

      <main>
        <Outlet />
      </main>
    </div>
  );
}
