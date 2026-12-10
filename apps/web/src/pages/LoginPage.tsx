import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AuthCaptcha } from "@fish/contracts";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ApiError, apiClient } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.js";
import { AuthLayout } from "../layouts/AuthLayout.js";

type FromState = { from?: { pathname?: string } } | null;
type LoginMode = "password" | "email-code";

/** 独立登录页（/login）：支持用户名/邮箱+密码（带图形验证码），或邮箱验证码登录。 */
export function LoginPage() {
  const { user, login, loginWithEmailCode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const nextParam = new URLSearchParams(location.search).get("next");
  const safeNext = nextParam && nextParam.startsWith("/") ? nextParam : null;
  const from = safeNext ?? (location.state as FromState)?.from?.pathname ?? "/farms";

  const [mode, setMode] = useState<LoginMode>("password");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [captcha, setCaptcha] = useState<AuthCaptcha>();
  const [captchaCode, setCaptchaCode] = useState("");
  const [email, setEmail] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [debugCode, setDebugCode] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const refreshCaptcha = useCallback(async () => {
    try {
      setCaptcha(await apiClient.getCaptcha());
      setCaptchaCode("");
    } catch {
      setError("图形验证码加载失败，请稍后重试");
    }
  }, []);

  useEffect(() => {
    void refreshCaptcha();
  }, [refreshCaptcha]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  // 已登录时普通 /login 仍然回跳；但从三条路线带 ?next= 进来时强制显示登录卡片，
  // 避免 Demo 里“还没看到登录就被直接送进模块”。
  if (user && !safeNext && !leaving) return <Navigate to={from} replace />;

  const describe = (caught: unknown) =>
    caught instanceof ApiError ? `${caught.code}: ${caught.message}` : "登录失败，请稍后重试";

  const onPasswordLogin = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await login(
        username.trim(),
        password,
        captcha ? { captchaId: captcha.captchaId, captchaCode } : undefined,
      );
      // 登录成功也复用个人中心/管理后台的水流转场，等背景渲染完再结束。
      const warpTo = (window as unknown as { __fishWarpTo?: (href: string) => void }).__fishWarpTo;
      if (warpTo) {
        setLeaving(true);
        warpTo(from);
      } else {
        navigate(from, { replace: true });
      }
    } catch (caught) {
      setError(describe(caught));
      void refreshCaptcha();
    } finally {
      setBusy(false);
    }
  };

  const onRequestCode = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const result = await apiClient.requestLoginCode(email.trim());
      setCodeSent(true);
      setCooldown(result.cooldownSeconds);
      setDebugCode(result.debugCode);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setBusy(false);
    }
  };

  const onCodeLogin = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await loginWithEmailCode(email.trim(), emailCode.trim());
      const warpTo = (window as unknown as { __fishWarpTo?: (href: string) => void }).__fishWarpTo;
      if (safeNext && warpTo) warpTo(from);
      else navigate(from, { replace: true });
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Sign in" subtitle="Account">
      <div className="auth-tabs" role="tablist" aria-label="登录方式">
        <button
          type="button"
          className={mode === "password" ? "is-active" : ""}
          onClick={() => setMode("password")}
        >
          密码登录
        </button>
        <button
          type="button"
          className={mode === "email-code" ? "is-active" : ""}
          onClick={() => setMode("email-code")}
        >
          邮箱验证码
        </button>
      </div>

      {mode === "password" ? (
        <form className="auth-form" onSubmit={onPasswordLogin}>
          <label className="field" htmlFor="login-username">
            <span>用户名或邮箱</span>
            <input
              id="login-username"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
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
          <label className="field" htmlFor="login-captcha">
            <span>图形验证码</span>
            <div className="auth-captcha-row">
              <input
                id="login-captcha"
                autoComplete="off"
                value={captchaCode}
                onChange={(event) => setCaptchaCode(event.target.value)}
                maxLength={8}
                required
              />
              {captcha ? (
                <button
                  type="button"
                  className="auth-captcha-image"
                  title="点击刷新验证码"
                  onClick={() => void refreshCaptcha()}
                >
                  <img src={captcha.image} alt="图形验证码" />
                </button>
              ) : (
                <button type="button" className="ghost-button compact" onClick={() => void refreshCaptcha()}>
                  刷新
                </button>
              )}
            </div>
          </label>
          {error && <p className="notice error" role="alert">{error}</p>}
          <button
            className="primary-button"
            type="submit"
            disabled={
              busy ||
              username.trim().length < 1 ||
              password.length < 8 ||
              captchaCode.trim().length < 1
            }
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      ) : (
        <form className="auth-form" onSubmit={onCodeLogin}>
          <label className="field" htmlFor="login-email">
            <span>注册邮箱</span>
            <input
              id="login-email"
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
          <label className="field" htmlFor="login-email-code">
            <span>邮箱验证码</span>
            <div className="auth-code-row">
              <input
                id="login-email-code"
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
                onClick={() => void onRequestCode()}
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
          {error && <p className="notice error" role="alert">{error}</p>}
          <button
            className="primary-button"
            type="submit"
            disabled={busy || !email.includes("@") || emailCode.trim().length !== 6}
          >
            {busy ? "Signing in…" : "使用验证码登录"}
          </button>
        </form>
      )}

      <p className="auth-switch">
        还没有账号？<Link to={"/register" + (safeNext ? "?next=" + encodeURIComponent(safeNext) : "")}>注册新账号</Link>
      </p>
    </AuthLayout>
  );
}
