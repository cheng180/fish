import { useEffect } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.js";

/**
 * 业务页面布局：顶部导航 + 用户信息，只在登录后出现。
 * 导航分层：首页（3D 站） → 养殖场 → 工作台 → 照片 → 任务 → 报告 → 个人中心 → 管理后台（ADMIN）。
 */
export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // 模块之间切换时，借背景里的 BMF journey 页播一次 journeyToJourney 水流/粒子转场：
  // 先让 app-shell 淡出露出背景 iframe，postMessage 让 iframe 点原站转场链接，约 2.4s 后再换 React 路由。
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//")) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      if (href === window.location.pathname) return;
      if (href.startsWith("/the-sea-we-breathe") || href.startsWith("/home.html") || href.startsWith("/stones")) return;
      const frame = (window as unknown as { __fishSceneFrame?: HTMLIFrameElement }).__fishSceneFrame;
      if (!frame || !frame.contentWindow) return;
      event.preventDefault();
      event.stopPropagation();
      document.documentElement.classList.add("fv-warp");
      try {
        frame.contentWindow.postMessage({ type: "fv-transition" }, window.location.origin);
      } catch {
        /* ignore */
      }
      window.setTimeout(() => {
        navigate(href);
        window.setTimeout(() => document.documentElement.classList.remove("fv-warp"), 260);
      }, 2400);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [navigate]);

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
          <NavLink to="/records">记录</NavLink>
          <NavLink to="/profile">个人中心</NavLink>
          {user?.role === "ADMIN" && <NavLink to="/admin">管理后台</NavLink>}
        </nav>
        <div className="topbar-user">
          <Link className="ghost-button compact" to="/">
            返回首页
          </Link>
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
