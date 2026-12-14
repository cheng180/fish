import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { PerformanceRun } from "@fish/contracts";
import { ApiError, apiClient } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.js";
import {
  EndpointTimeChart,
  ResponseTimeChart,
  ThroughputChart,
} from "../components/PerformanceCharts.js";
import { formatDateTime } from "../lib/format.js";

const INTERVAL_MS = 1500;

function percent(value: number): string {
  return `${(value * 100).toFixed(2)}%`;
}

function number(value: number, digits = 2): string {
  return Number.isFinite(value) ? value.toFixed(digits) : "0";
}

export function PerformancePage() {
  const { user } = useAuth();
  const [runs, setRuns] = useState<PerformanceRun[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [concurrency, setConcurrency] = useState(2);
  const [durationSeconds, setDurationSeconds] = useState(8);
  const selected = runs.find((run) => run.id === selectedId) ?? runs[0];

  const describe = (caught: unknown) =>
    caught instanceof ApiError ? `${caught.code}: ${caught.message}` : "请求失败，请稍后重试";

  const load = useCallback(async (selectId?: string) => {
    try {
      const result = await apiClient.listPerformanceRuns();
      setRuns(result.items);
      if (selectId) setSelectedId(selectId);
      else if (!selectedId && result.items[0]) setSelectedId(result.items[0].id);
      setError(undefined);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selected || selected.status !== "RUNNING") return;
    const timer = window.setInterval(() => {
      void load(selected.id);
    }, INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [selected, load]);

  const start = async () => {
    setStarting(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const run = await apiClient.startPerformanceRun({ concurrency, durationSeconds });
      setRuns((current) => [run, ...current.filter((item) => item.id !== run.id)]);
      setSelectedId(run.id);
      setNotice("性能测试已开始，结果通常几秒内完成。");
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setStarting(false);
    }
  };

  const summary = selected?.summary;

  return (
    <>
      <section className="hero compact" aria-labelledby="performance-title">
        <p className="eyebrow">Performance snapshot</p>
        <h1 id="performance-title">性能测试</h1>
        <p className="hero-copy">
          站内只读性能快照：低并发访问健康检查、当前用户、养殖场、报告和模型目录，展示响应时间、吞吐量和接口对比。
          完整压测仍由仓库 <code>testing/jmeter</code> 在测试机/CI 执行，不占用生产服务器。
        </p>
        <div className="perf-hero-actions">
          <Link className="ghost-button compact" to="/trace">查看当前会话调用轨迹</Link>
        </div>
      </section>

      {error && <p className="notice error">{error}</p>}
      {notice && <p className="notice success">{notice}</p>}

      {user?.role === "ADMIN" ? (
        <section className="panel perf-form-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Read-only probe</p>
              <h2>运行性能快照</h2>
            </div>
            <span className="badge muted">管理员</span>
          </div>
          <div className="perf-form">
            <label className="field">
              <span>并发线程（1–3）</span>
              <select value={concurrency} onChange={(event) => setConcurrency(Number(event.target.value))}>
                {[1, 2, 3].map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>持续时间（秒）</span>
              <select value={durationSeconds} onChange={(event) => setDurationSeconds(Number(event.target.value))}>
                {[5, 8, 10, 15].map((value) => (
                  <option key={value} value={value}>{value} 秒</option>
                ))}
              </select>
            </label>
            <button className="primary-button" type="button" onClick={() => void start()} disabled={starting || selected?.status === "RUNNING"}>
              {starting || selected?.status === "RUNNING" ? "测试中…" : "开始性能测试"}
            </button>
          </div>
          <p className="panel-note">
            只读接口固定为 health / auth/me / farms / reports / model-versions；并发和时长有上限，不执行上传、写入或删除。
            结果会写入数据库，所有登录用户都可以查看历史。
          </p>
        </section>
      ) : (
        <p className="panel-note">性能测试由管理员发起；所有登录用户可以查看最近结果。</p>
      )}

      {selected ? (
        <>
          <section className="section-heading">
            <h2>最近一次结果</h2>
            <span className="badge muted">{selected.status === "RUNNING" ? "运行中" : selected.status === "FAILED" ? "失败" : "已完成"}</span>
          </section>
          <section className="panel panel-wide">
            <div className="perf-meta">
              <span>目标：<code>{selected.target}</code></span>
              <span>并发：{selected.concurrency}</span>
              <span>时长：{selected.durationSeconds}s</span>
              <span>开始：{formatDateTime(selected.startedAt)}</span>
            </div>
            {selected.status === "RUNNING" && <p className="panel-note">测试运行中，正在采集样点…</p>}
            {selected.status === "FAILED" && (
              <p className="notice error">测试失败：{selected.errorMessage ?? "未知错误"}</p>
            )}
            {summary && (
              <>
                <div className="stat-grid perf-stats">
                  <div className="stat-card">
                    <span>总请求</span>
                    <strong>{summary.totalRequests}</strong>
                    <small>全部 GET 样本</small>
                  </div>
                  <div className="stat-card">
                    <span>吞吐量</span>
                    <strong>{number(summary.throughput, 1)}</strong>
                    <small>req/s</small>
                  </div>
                  <div className="stat-card">
                    <span>平均响应</span>
                    <strong>{number(summary.avgMs)} ms</strong>
                    <small>P95 {number(summary.p95Ms)} ms</small>
                  </div>
                  <div className="stat-card">
                    <span>P99</span>
                    <strong>{number(summary.p99Ms)} ms</strong>
                    <small>最大 {number(summary.maxMs)} ms</small>
                  </div>
                  <div className="stat-card">
                    <span>错误率</span>
                    <strong>{percent(summary.errorRate)}</strong>
                    <small>{summary.errorCount} 个错误</small>
                  </div>
                  <div className="stat-card">
                    <span>成功吞吐</span>
                    <strong>{number(summary.successThroughput, 1)}</strong>
                    <small>req/s</small>
                  </div>
                </div>

                <div className="perf-chart-grid">
                  <article className="perf-chart-card">
                    <h3>Response Times Over Time</h3>
                    <p>响应时间随时间变化</p>
                    <ResponseTimeChart timeline={summary.timeline} />
                  </article>
                  <article className="perf-chart-card">
                    <h3>Throughput</h3>
                    <p>每秒成功/失败请求</p>
                    <ThroughputChart timeline={summary.timeline} />
                  </article>
                  <article className="perf-chart-card">
                    <h3>Response Times by Endpoint</h3>
                    <p>各接口平均响应与 P95</p>
                    <EndpointTimeChart endpoints={summary.endpoints} />
                  </article>
                </div>

                <div className="section-heading">
                  <h2>接口明细</h2>
                </div>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>接口</th>
                      <th>请求数</th>
                      <th>错误</th>
                      <th>错误率</th>
                      <th>平均</th>
                      <th>P95</th>
                      <th>最大</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.endpoints.map((endpoint) => (
                      <tr key={endpoint.endpoint}>
                        <td>{endpoint.endpoint}</td>
                        <td>{endpoint.requests}</td>
                        <td>{endpoint.errors}</td>
                        <td>{percent(endpoint.errorRate)}</td>
                        <td>{number(endpoint.avgMs)} ms</td>
                        <td>{number(endpoint.p95Ms)} ms</td>
                        <td>{number(endpoint.maxMs)} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </section>
        </>
      ) : (
        <section className="panel empty-state">
          <h2>{loading ? "加载中…" : "还没有性能测试记录"}</h2>
          <p className="panel-note">
            {user?.role === "ADMIN" ? "点击上方按钮运行第一次只读性能快照。" : "管理员运行后，这里会显示最近结果。"}
          </p>
        </section>
      )}

      <div className="section-heading">
        <h2>运行历史</h2>
      </div>
      <section className="panel panel-wide">
        {runs.length === 0 ? (
          <p className="panel-note">暂无历史记录。</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>开始时间</th>
                <th>状态</th>
                <th>并发</th>
                <th>时长</th>
                <th>请求</th>
                <th>错误率</th>
                <th>吞吐</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id} className={run.id === selected?.id ? "perf-row-active" : ""}>
                  <td>{formatDateTime(run.startedAt)}</td>
                  <td>{run.status === "RUNNING" ? "运行中" : run.status === "FAILED" ? "失败" : "完成"}</td>
                  <td>{run.concurrency}</td>
                  <td>{run.durationSeconds}s</td>
                  <td>{run.summary?.totalRequests ?? "—"}</td>
                  <td>{run.summary ? percent(run.summary.errorRate) : "—"}</td>
                  <td>{run.summary ? `${number(run.summary.throughput, 1)} req/s` : "—"}</td>
                  <td>
                    <button className="ghost-button tiny" type="button" onClick={() => setSelectedId(run.id)}>
                      查看
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
