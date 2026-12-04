import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "./AuthContext.js";

/** 角色门禁：ADMIN 页面用；未登录去登录、非管理员回养殖场首页。 */
export function RequireRole({ role }: { role: "ADMIN" | "USER" }) {
  const { user, status } = useAuth();
  if (status === "loading") return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to="/farms" replace />;
  return <Outlet />;
}
