import type { ReactNode } from "react";
import { Link } from "react-router-dom";

/** 登录 / 注册页专用布局：整屏居中，不带业务导航，避免和功能页面混在一起。 */
export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="auth-shell">
      <p className="auth-home-link">
        <a className="ghost-button compact" href="/the-sea-we-breathe/" data-router-disabled>
          ← 返回首页
        </a>
      </p>
      <div className="auth-card">
        <div className="auth-brand">
          <span className="status-dot" />
          Fish Farm Intelligence
        </div>
        <p className="eyebrow">{subtitle}</p>
        <h1 className="auth-title">{title}</h1>
        {children}
      </div>
      <p className="auth-footnote">
        养殖鱼类视频识别系统 · 上传视频后由 Python 模型服务分析并生成报告
      </p>
    </div>
  );
}
