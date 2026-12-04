import { useCallback, useEffect, useState } from "react";
import type { Farm, ReportListItem } from "@fish/contracts";
import { Link } from "react-router-dom";
import { ApiError, apiClient } from "../api/client.js";
import { StatusPill } from "../components/TaskList.js";
import { formatDateTime, speciesSummary, statusLabel } from "../lib/format.js";

const STATUS_OPTIONS = ["", "QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "CANCELLED"] as const;
const PAGE_SIZE = 15;

/** 报告中心（/reports）：按养殖场/状态/关键词查询历史分析报告。 */
export function ReportsPage() {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [items, setItems] = useState<ReportListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [farmId, setFarmId] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  const describe = (caught: unknown) =>
    caught instanceof ApiError ? `${caught.code}: ${caught.message}` : "请求失败，请稍后重试";

  const load = useCallback(
    async (nextPage: number) => {
      setLoading(true);
      setError(undefined);
      try {
        const result = await apiClient.listReports(
          nextPage,
          PAGE_SIZE,
          query || undefined,
          farmId || undefined,
          status || undefined,
        );
        setItems(result.items);
        setTotal(result.total);
        setPage(nextPage);
      } catch (caught) {
        setError(describe(caught));
      } finally {
        setLoading(false);
      }
    },
    [query, farmId, status],
  );

  useEffect(() => {
    void apiClient
      .listFarms(1, 100)
      .then((result) => setFarms(result.items))
      .catch(() => void 0);
  }, []);

  useEffect(() => {
    void load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <section className="hero compact" aria-labelledby="reports-title">
        <p className="eyebrow">Report archive</p>
        <h1 id="reports-title">报告中心</h1>
        <p className="hero-copy">按养殖场、任务状态和视频文件名查询历史报告；点「查看」打开任务详情与完整报告。</p>
        <div className="hero-status">
          <span className="status-dot" />
          {total} 份报告
        </div>
      </section>

      <form
        className="panel query-panel"
        onSubmit={(event) => {
          event.preventDefault();
          void load(1);
        }}
      >
        <label className="field">
          <span>关键词</span>
          <input
            type="search"
            value={query}
            placeholder="视频文件名 / 养殖场名"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label className="field">
          <span>养殖场</span>
          <select value={farmId} onChange={(event) => setFarmId(event.target.value)}>
            <option value="">全部养殖场</option>
            {farms.map((farm) => (
              <option key={farm.id} value={farm.id}>
                {farm.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>状态</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            {STATUS_OPTIONS.map((value) => (
              <option key={value || "all"} value={value}>
                {value ? statusLabel(value as never) : "全部状态"}
              </option>
            ))}
          </select>
        </label>
        <div className="form-actions">
          <button className="primary-button compact" type="submit" disabled={loading}>
            {loading ? "查询中…" : "查询报告"}
          </button>
        </div>
      </form>

      {error && <p className="notice error">{error}</p>}

      <section className="panel panel-wide">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Archive</p>
            <h2>历史报告</h2>
          </div>
          <span className="badge muted">共 {total} 份</span>
        </div>

        {items.length === 0 ? (
          <p className="panel-note">{loading ? "加载中…" : "没有匹配的报告。先上传视频并完成分析任务。"}</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>视频</th>
                <th>养殖场</th>
                <th>状态</th>
                <th>平均鱼数</th>
                <th>主要鱼种</th>
                <th>创建时间</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.jobId}>
                  <td>{item.fileName}</td>
                  <td>{item.farmName ? <Link to={`/farms/${item.farmId}`}>{item.farmName}</Link> : "—"}</td>
                  <td><StatusPill status={item.status} /></td>
                  <td>{item.averageFishPerFrame !== undefined ? item.averageFishPerFrame.toFixed(2) : "—"}</td>
                  <td>{speciesSummary(item)}</td>
                  <td>{formatDateTime(item.createdAt)}</td>
                  <td>
                    <Link className="ghost-button tiny" to={`/tasks/${item.jobId}`}>
                      查看
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {totalPages > 1 && (
          <div className="pager">
            <button className="ghost-button compact" type="button" disabled={page <= 1} onClick={() => void load(page - 1)}>
              上一页
            </button>
            <span className="badge muted">
              {page} / {totalPages}
            </span>
            <button
              className="ghost-button compact"
              type="button"
              disabled={page >= totalPages}
              onClick={() => void load(page + 1)}
            >
              下一页
            </button>
          </div>
        )}
      </section>
    </>
  );
}
