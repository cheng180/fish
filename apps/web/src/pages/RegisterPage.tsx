import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ApiError, apiClient } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.js";
import { AuthLayout } from "../layouts/AuthLayout.js";

/** 独立注册页（/register）：邮箱验证码 + 用户名/密码，注册成功后自动登录。 */
export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [debugCode, setDebugCode] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  if (user) return <Navigate to="/upload" replace />;

  const describe = (caught: unknown) => {
    if (caught instanceof ApiError) return `${caught.code}: ${caught.message}`;
    return "注册失败，请稍后重试";
  };

  const requestCode = async () => {
    setError(undefined);
    if (!email.includes("@")) {
      setError("请先输入有效邮箱");
      return;
    }
    setBusy(true);
    try {
      const result = await apiClient.requestRegisterCode(email.trim());
      setCodeSent(true);
      setCooldown(result.cooldownSeconds);
      setDebugCode(result.debugCode);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setBusy(false);
    }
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
      await register({
        username: username.trim(),
        email: email.trim(),
        emailCode: emailCode.trim(),
        password,
      });
      const next = new URLSearchParams(location.search).get("next");
      navigate(next && next.startsWith("/") ? next : "/upload", { replace: true });
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setBusy(false);
    }
  };

  const tooShort =
    username.trim().length < 3 ||
    !email.includes("@") ||
    emailCode.trim().length !== 6 ||
    password.length < 8 ||
    password !== confirm;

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
        <label className="field" htmlFor="register-email">
          <span>邮箱</span>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setCodeSent(false);
            }}
            required
          />
        </label>
        <label className="field" htmlFor="register-email-code">
          <span>邮箱验证码</span>
          <div className="auth-code-row">
            <input
              id="register-email-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={emailCode}
              onChange={(event) => setEmailCode(event.target.value)}
              maxLength={6}
              required
            />
            <button
              type="button"
              className="ghost-button compact"
              disabled={busy || cooldown > 0 || !email.includes("@")}
              onClick={() => void requestCode()}
            >
              {cooldown > 0 ? `${cooldown}s` : codeSent ? "重新获取" : "获取验证码"}
            </button>
          </div>
        </label>
        {debugCode && (
          <p className="panel-note auth-devtip">
            开发环境验证码：<strong>{debugCode}</strong>（生产环境不会显示）
          </p>
        )}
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
        已有账号？<Link to={"/login" + (new URLSearchParams(location.search).get("next") ? "?next=" + encodeURIComponent(new URLSearchParams(location.search).get("next")!) : "")}>返回登录</Link>
      </p>
    </AuthLayout>
  );
}
