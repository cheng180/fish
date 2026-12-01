import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AuthRegisterRequest } from "@fish/contracts";
import { apiClient, getAccessToken, setAccessToken } from "../api/client.js";

export type AuthUser = {
  id: string;
  username: string;
  role: "USER" | "ADMIN";
};

type AuthStatus = "loading" | "authenticated" | "anonymous";

type AuthContextValue = {
  user?: AuthUser;
  status: AuthStatus;
  login: (username: string, password: string) => Promise<AuthUser>;
  register: (input: AuthRegisterRequest) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * 登录态：token 存 localStorage，启动时用 /auth/me 校验一次。
 * 没有 token 时直接是 anonymous，不发请求（未登录首屏不会闪 loading）。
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
    apiClient
      .me()
      .then((result) => {
        if (cancelled) return;
        setUser(result.user as AuthUser);
        setStatus("authenticated");
      })
      .catch(() => {
        // token 过期或被禁用：清掉，回到登录页。
        if (cancelled) return;
        setAccessToken(undefined);
        setUser(undefined);
        setStatus("anonymous");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const session = await apiClient.login({ username, password });
    const nextUser = session.user as AuthUser;
    setUser(nextUser);
    setStatus("authenticated");
    return nextUser;
  }, []);

  const register = useCallback(async (input: AuthRegisterRequest) => {
    await apiClient.register(input);
  }, []);

  const logout = useCallback(() => {
    apiClient.logout();
    setUser(undefined);
    setStatus("anonymous");
  }, []);

  const value = useMemo(
    () => ({ user, status, login, register, logout }),
    [user, status, login, register, logout],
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
