import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { App } from "./App.js";
import { AuthProvider } from "./auth/AuthContext.js";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("App routing", () => {
  beforeEach(() => {
    // 没有 token 就是未登录状态，AuthProvider 不会发请求。
    localStorage.clear();
  });

  it("renders the standalone login page", () => {
    renderAt("/login");

    expect(screen.getByRole("heading", { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /注册新账号/ })).toBeInTheDocument();
    expect(screen.getByLabelText(/用户名/)).toBeInTheDocument();
  });

  it("renders the standalone register page", () => {
    renderAt("/register");

    expect(screen.getByRole("heading", { name: /create account/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /返回登录/ })).toBeInTheDocument();
    expect(screen.getByLabelText(/确认密码/)).toBeInTheDocument();
  });

  it("redirects protected routes to the login page when signed out", () => {
    renderAt("/tasks");

    expect(screen.getByRole("heading", { name: /sign in/i })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /任务列表/ })).not.toBeInTheDocument();
  });

  it("renders the public landing page at the root path", () => {
    // / 整屏嵌入 3D 站（public/home.html）；父页面只负责容器与降级兜底。
    // jsdom 不会真的加载 iframe，所以断言容器和 src 即可。
    renderAt("/");

    const frame = document.querySelector("iframe.fish-home__frame");
    expect(frame).not.toBeNull();
    expect(frame?.getAttribute("src")).toBe("/home.html");
    expect(frame?.getAttribute("title")).toBe("Fish Vision");
  });
});
