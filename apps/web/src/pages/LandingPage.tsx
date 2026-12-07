import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.js";

/**
 * 首页（/）：直接嵌入 3D 站（public/home.html）。
 *
 * 用 iframe 而不是把 3D 代码搬进 React：
 * 那边的渲染引擎是打包好的 WebGL 运行时（滚轮驱动、Draco 解码、粒子模拟），
 * 硬塞进 React 生命周期只会多出一层不必要的耦合。iframe 同源，
 * 里面点击鱼散开后通过 window.top 跳到 /login，和路由天然打通。
 *
 * 如果 iframe 加载失败（浏览器禁用/资源缺失），退回文字版，不白屏。
 */
export function LandingPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // 兜底：10 秒还没触发 load，就认为 3D 站没起来（资源缺失 / 被拦截）
  useEffect(() => {
    if (loaded) return;
    const timer = window.setTimeout(() => setFailed(true), 10_000);
    return () => window.clearTimeout(timer);
  }, [loaded]);

  const enter = () => navigate(user ? "/tasks" : "/login");

  return (
    <main className="fish-home">
      <iframe
        className="fish-home__frame"
        src="/home.html"
        title="Fish Vision"
        onLoad={() => setLoaded(true)}
        allow="autoplay; fullscreen"
      />

      {/* 仅供降级时显示，正常情况下 iframe 覆盖全屏 */}
      {failed && (
        <div className="fish-home__fallback">
          <span className="fish-home__mark">FISH VISION</span>
          <h1>把每一段养殖视频变成可追溯的鱼类数据</h1>
          <p>十类鱼种检测 · 十二类分割训练 · 相对尺寸报告 · 活死二分类</p>
          <div className="fish-home__actions">
            <button type="button" className="fish-home__cta" onClick={enter}>
              {user ? "进入控制台" : "开始使用"}
            </button>
            {!user && (
              <Link to="/register" className="fish-home__link">
                注册账号
              </Link>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
