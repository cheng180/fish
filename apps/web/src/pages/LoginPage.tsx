import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.js";
import { AuthLayout } from "../layouts/AuthLayout.js";

type FromState = { from?: { pathname?: string } } | null;

/** 独立登录页（/login），不带业务导航。 */
export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as FromState)?.from?.pathname ?? "/upload";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={from} replace />;

  const describe = (caught: unknown) =>
    caught instanceof ApiError ? `${caught.code}: ${caught.message}` : "登录失败，请稍后重试";

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await login(username.trim(), password);
      navigate(from, { replace: true });
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Sign in" subtitle="Account">
      <form className="auth-form" onSubmit={onSubmit}>
        <label className="field" htmlFor="login-username">
          <span>用户名</span>
          <input
            id="login-username"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
            minLength={3}
          />
        </label>
        <label className="field" htmlFor="login-password">
          <span>密码（至少 8 位）</span>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={8}
          />
        </label>
        {error && <p className="notice error" role="alert">{error}</p>}
        <button
          className="primary-button"
          type="submit"
          disabled={busy || username.trim().length < 3 || password.length < 8}
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <p className="auth-switch">
        还没有账号？<Link to="/register">注册新账号</Link>
      </p>
    </AuthLayout>
  );
}
