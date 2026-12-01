import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.js";
import { AuthLayout } from "../layouts/AuthLayout.js";

/** 独立注册页（/register）：注册成功后自动登录并进入工作台。 */
export function RegisterPage() {
  const { user, register, login } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/upload" replace />;

  const describe = (caught: unknown) => {
    if (caught instanceof ApiError) return `${caught.code}: ${caught.message}`;
    return "注册失败，请稍后重试";
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);
    if (password !== confirm) {
      setError("两次输入的密码不一致");
      return;
    }
    setBusy(true);
    try {
      await register({ username: username.trim(), password });
      await login(username.trim(), password);
      navigate("/upload", { replace: true });
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setBusy(false);
    }
  };

  const tooShort = username.trim().length < 3 || password.length < 8 || password !== confirm;

  return (
    <AuthLayout title="Create account" subtitle="Register">
      <form className="auth-form" onSubmit={onSubmit}>
        <label className="field" htmlFor="register-username">
          <span>用户名（3-64 位）</span>
          <input
            id="register-username"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
            minLength={3}
            maxLength={64}
          />
        </label>
        <label className="field" htmlFor="register-password">
          <span>密码（至少 8 位）</span>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={8}
          />
        </label>
        <label className="field" htmlFor="register-confirm">
          <span>确认密码</span>
          <input
            id="register-confirm"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            required
            minLength={8}
          />
        </label>
        {error && <p className="notice error" role="alert">{error}</p>}
        <button className="primary-button" type="submit" disabled={busy || tooShort}>
          {busy ? "Creating…" : "Create account"}
        </button>
      </form>
      <p className="auth-switch">
        已有账号？<Link to="/login">返回登录</Link>
      </p>
    </AuthLayout>
  );
}
