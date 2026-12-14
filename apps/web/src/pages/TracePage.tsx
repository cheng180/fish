import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../api/client.js";
import {
  clearHttpTraces,
  getHttpTraces,
  subscribeHttpTraces,
  type HttpTrace,
} from "../lib/http-trace.js";
import { formatDateTime } from "../lib/format.js";

type StatusFilter = "all" | "ok" | "error";

function methodClass(method: string): string {
  return `trace-method trace-method--${method.toLowerCase()}`;
}

function statusClass(trace: HttpTrace): string {
  if (trace.status === 0) return "trace-status trace-status--error";
  if (trace.status >= 500) return "trace-status trace-status--error";
  if (trace.status >= 400) return "trace-status trace-status--warn";
  return "trace-status trace-status--ok";
}

function protocolLabel(protocol: string): string {
  if (protocol === "h2") return "HTTP/2";
  if (protocol === "h3") return "HTTP/3";
  if (protocol === "http/1.1") return "HTTP/1.1";
  if (protocol === "https") return "HTTPS";
  if (protocol === "http") return "HTTP";
  return protocol || "未知";
}

function duration(value: number): string {
  return `${value < 10 ? value.toFixed(1) : value.toFixed(0)} ms`;
}

function phaseWidth(value: number, total: number): string {
  return `${Math.max(0, Math.min(100, total > 0 ? (value / total) * 100 : 0)).toFixed(2)}%`;
}

function headersTable(headers: Record<string, string>) {
  const rows = Object.entries(headers);
  if (!rows.length) return <p className="trace-muted">无</p>;
  return (
    <dl className="trace-headers">
      {rows.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function TracePage() {
  const [traces, setTraces] = useState<HttpTrace[]>(() => getHttpTraces());
  const [selectedId, setSelectedId] = useState<string>();
  const [query, setQuery] = useState("");
  const [protocol, setProtocol] = useState("all");
  const [status, setStatus] = useState<StatusFilter>("all");

  useEffect(() => {
    const unsubscribe = subscribeHttpTraces(() => setTraces(getHttpTraces()));
    // 页面打开时主动做一次轻量只读调用，保证空会话也有可观察样本。
    void apiClient.listPerformanceRuns().catch(() => undefined);
    return unsubscribe;
  }, []);

  const protocols = useMemo(() => {
    const values = new Set(traces.map((trace) => trace.protocol || "unknown"));
    return [...values].sort();
  }, [traces]);

  const visible = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return traces.filter((trace) => {
      if (protocol !== "all" && (trace.protocol || "unknown") !== protocol) return false;
      if (status === "ok" && !trace.ok) return false;
      if (status === "error" && trace.ok) return false;
      if (!keyword) return true;
      return `${trace.method} ${trace.path} ${trace.status} ${trace.protocol}`.toLowerCase().includes(keyword);
    });
  }, [protocol, query, status, traces]);

  const selected = visible.find((trace) => trace.id === selectedId) ?? visible[0];
  const errorCount = traces.filter((trace) => !trace.ok).length;
  const averageMs = traces.length
    ? traces.reduce((sum, trace) => sum + trace.durationMs, 0) / traces.length
    : 0;

  const select = (id: string) => setSelectedId(id);

  const download = () => {
    const blob = new Blob([JSON.stringify(traces, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `fish-http-trace-${Date.now()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <section className="hero compact" aria-labelledby="trace-title">
        <p className="eyebrow">Request trajectory</p>
        <h1 id="trace-title">调用轨迹</h1>
        <p className="hero-copy">
          记录当前浏览器会话里前端实际发起的 API 调用：协议、状态、耗时、分阶段耗时、请求/响应头和脱敏后的 body 预览。
          像一次可回放的调用轨迹，便于理解系统如何工作，也便于发现慢接口和优化方向。
        </p>
        <div className="trace-hero-actions">
          <Link className="ghost-button compact" to="/performance">性能测试</Link>
          <span className="badge muted">仅当前会话 · 最多 200 条</span>
        </div>
      </section>

      <div className="stat-grid trace-stats">
        <div className="stat-card"><span>调用数</span><strong>{traces.length}</strong><small>当前浏览器会话</small></div>
        <div className="stat-card"><span>错误</span><strong>{errorCount}</strong><small>非 2xx / 网络错误</small></div>
        <div className="stat-card"><span>平均耗时</span><strong>{duration(averageMs)}</strong><small>所有已记录调用</small></div>
        <div className="stat-card"><span>协议</span><strong>{protocols.map(protocolLabel).join(" / ") || "—"}</strong><small>来自 Resource Timing</small></div>
      </div>

      <div className="trace-toolbar">
        <label className="field trace-search">
          <span>筛选</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="方法、路径、状态码…"
          />
        </label>
        <label className="field">
          <span>协议</span>
          <select value={protocol} onChange={(event) => setProtocol(event.target.value)}>
            <option value="all">全部</option>
            {protocols.map((item) => (
              <option key={item} value={item}>{protocolLabel(item)}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>结果</span>
          <select value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)}>
            <option value="all">全部</option>
            <option value="ok">成功</option>
            <option value="error">失败</option>
          </select>
        </label>
        <div className="trace-toolbar-actions">
          <button
            className="ghost-button compact"
            type="button"
            onClick={() => {
              clearHttpTraces();
              setTraces([]);
              setSelectedId(undefined);
            }}
          >
            清空
          </button>
          <button className="ghost-button compact" type="button" onClick={download} disabled={!traces.length}>
            导出 JSON
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <section className="panel empty-state">
          <h2>{traces.length ? "没有匹配的轨迹" : "还没有调用轨迹"}</h2>
          <p className="panel-note">
            在养殖场、工作台、报告等页面操作后，这里的 API 调用会自动出现。当前页面只采集前端 fetch/API 调用；
            JMeter 和后台性能探测在“性能测试”页。
          </p>
        </section>
      ) : (
        <div className="trace-layout">
          <section className="panel trace-list-panel" aria-label="调用时间线">
            <div className="trace-list-heading">
              <span>时间线</span>
              <span>{visible.length} 条</span>
            </div>
            <div className="trace-list">
              {visible.map((trace) => (
                <button
                  key={trace.id}
                  type="button"
                  className={`trace-item ${selected?.id === trace.id ? "trace-item--active" : ""}`}
                  onClick={() => select(trace.id)}
                >
                  <span className={methodClass(trace.method)}>{trace.method}</span>
                  <span className="trace-item-main">
                    <strong>{trace.path}</strong>
                    <small>
                      {trace.startedAt ? formatDateTime(new Date(trace.startedAt).toISOString()) : ""}
                      {" · "}
                      {protocolLabel(trace.protocol)}
                    </small>
                  </span>
                  <span className="trace-item-side">
                    <span className={statusClass(trace)}>{trace.status || "ERR"}</span>
                    <small>{duration(trace.durationMs)}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>

          {selected && (
            <section className="panel trace-detail-panel" aria-label="调用详情">
              <div className="trace-detail-head">
                <div>
                  <span className={methodClass(selected.method)}>{selected.method}</span>
                  <h2>{selected.path}</h2>
                </div>
                <span className={statusClass(selected)}>{selected.status || "ERR"}</span>
              </div>
              <p className={selected.ok ? "trace-ok-note" : "trace-error-note"}>
                {selected.ok ? "调用成功" : `调用失败${selected.failure ? `：${selected.failure}` : ""}`}
              </p>
              <div className="trace-meta">
                <span>协议 <strong>{protocolLabel(selected.protocol)}</strong></span>
                <span>总耗时 <strong>{duration(selected.durationMs)}</strong></span>
                <span>类型 <strong>{selected.kind === "blob" ? "二进制资源" : "API"}</strong></span>
                <span>Trace ID <code>{selected.traceId}</code></span>
              </div>
              <p className="trace-url">{selected.url}</p>

              <h3>耗时瀑布</h3>
              <div className="trace-waterfall">
                {([
                  ["DNS", selected.timing.dnsMs],
                  ["连接", selected.timing.connectMs],
                  ["TLS", selected.timing.tlsMs],
                  ["等待（TTFB）", selected.timing.ttfbMs],
                  ["下载", selected.timing.downloadMs],
                ] as const).map(([label, value]) => (
                  <div className="trace-phase" key={label}>
                    <span>{label}</span>
                    <div className="trace-phase-track">
                      <i style={{ width: phaseWidth(value, Math.max(selected.timing.totalMs, selected.durationMs)) }} />
                    </div>
                    <small>{duration(value)}</small>
                  </div>
                ))}
              </div>

              <h3>请求头</h3>
              {headersTable(selected.requestHeaders)}
              <h3>响应头</h3>
              {headersTable(selected.responseHeaders)}

              <h3>请求体预览</h3>
              <pre className="trace-preview">{selected.requestBodyPreview ?? "无请求体"}</pre>
              <h3>响应体预览</h3>
              <pre className="trace-preview">{selected.responseBodyPreview ?? "无响应体 / 二进制资源"}</pre>
              {selected.responseBytes !== undefined && (
                <p className="trace-muted">响应大小：{selected.responseBytes} bytes</p>
              )}
            </section>
          )}
        </div>
      )}
    </>
  );
}
