import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AuthRegisterRequest, EmailCodeSent } from "@fish/contracts";
import { apiClient, getAccessToken, setAccessToken } from "../api/client.js";

export type AuthUser = {
  id: string;
  username: string;
  email?: string;
  role: "USER" | "ADMIN";
};

type AuthStatus = "loading" | "authenticated" | "anonymous";

type AuthContextValue = {
  user?: AuthUser;
  status: AuthStatus;
  login: (
    username: string,
    password: string,
    captcha?: { captchaId: string; captchaCode: string },
  ) => Promise<AuthUser>;
  register: (input: AuthRegisterRequest) => Promise<AuthUser>;
  requestRegisterCode: (email: string) => Promise<EmailCodeSent>;
  requestLoginCode: (email: string) => Promise<EmailCodeSent>;
  loginWithEmailCode: (email: string, code: string) => Promise<AuthUser>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** 校验登录态的最长等待时间，超时按未登录处理，避免卡在“正在校验”。 */
const SESSION_CHECK_TIMEOUT_MS = 5000;

/**
 * 登录态：token 存 localStorage，启动时用 /auth/me 校验一次。
 * - 没有 token 时直接是 anonymous，不发请求（未登录首屏不会闪 loading）；
 * - 有 token 且校验成功 → 直接进入工作台（这是“已登录自动恢复”，不会停在登录页）；
 * - 校验失败或超时 → 清 token 并回到登录页。
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser>();
  const [status, setStatus] = useState<AuthStatus>(() => (getAccessToken() ? "loading" : "anonymous"));

  useEffect(() => {
    if (!getAccessToken()) {
      setStatus("anonymous");
      return;
    }
    let cancelled = false;

    const markAnonymous = () => {
      if (cancelled) return;
      setAccessToken(undefined);
      setUser(undefined);
      setStatus("anonymous");
    };

    // 网络挂起时 fetch 不会 reject，用超时兜底。
    const timer = setTimeout(markAnonymous, SESSION_CHECK_TIMEOUT_MS);

    apiClient
      .me()
      .then((result) => {
        if (cancelled) return;
        clearTimeout(timer);
        setUser(result.user as AuthUser);
        setStatus("authenticated");
      })
      .catch(() => {
        clearTimeout(timer);
        // token 过期或被禁用：清掉，回到登录页。
        markAnonymous();
      });

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const login = useCallback(
    async (
      username: string,
      password: string,
      captcha?: { captchaId: string; captchaCode: string },
    ) => {
      const session = await apiClient.login({
        username,
        password,
        ...(captcha ? { captchaId: captcha.captchaId, captchaCode: captcha.captchaCode } : {}),
      });
      const nextUser = session.user as AuthUser;
      setUser(nextUser);
      setStatus("authenticated");
      return nextUser;
    },
    [],
  );

  const register = useCallback(async (input: AuthRegisterRequest) => {
    const session = await apiClient.register(input);
    const nextUser = session.user as AuthUser;
    setUser(nextUser);
    setStatus("authenticated");
    return nextUser;
  }, []);

  const requestRegisterCode = useCallback((email: string) => apiClient.requestRegisterCode(email), []);
  const requestLoginCode = useCallback((email: string) => apiClient.requestLoginCode(email), []);

  const loginWithEmailCode = useCallback(async (email: string, code: string) => {
    const session = await apiClient.loginWithEmailCode(email, code);
    const nextUser = session.user as AuthUser;
    setUser(nextUser);
    setStatus("authenticated");
    return nextUser;
  }, []);

  const logout = useCallback(() => {
    apiClient.logout();
    setUser(undefined);
    setStatus("anonymous");
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      login,
      register,
      requestRegisterCode,
      requestLoginCode,
      loginWithEmailCode,
      logout,
    }),
    [
      user,
      status,
      login,
      register,
      requestRegisterCode,
      requestLoginCode,
      loginWithEmailCode,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth 必须在 AuthProvider 内使用");
  }
  return context;
}
