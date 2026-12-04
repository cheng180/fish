import { useCallback, useEffect, useState } from "react";
import type { AdminSystemSummary, AnalysisJob, User } from "@fish/contracts";
import { Link } from "react-router-dom";
import { ApiError, apiClient } from "../api/client.js";
import { StatusPill } from "../components/TaskList.js";
import { formatDateTime } from "../lib/format.js";

type Tab = "overview" | "users" | "jobs";
const PAGE_SIZE = 12;

/** 管理后台（/admin，仅 ADMIN）：系统总览、用户状态、任务重试/取消。 */
export function AdminPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [summary, setSummary] = useState<AdminSystemSummary>();
  const [users, setUsers] = useState<User[]>([]);
  const [userTotal, setUserTotal] = useState(0);
  const [userPage, setUserPage] = useState(1);
  const [jobs, setJobs] = useState<AnalysisJob[]>([]);
  const [jobTotal, setJobTotal] = useState(0);
  const [jobPage, setJobPage] = useState(1);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [loading, setLoading] = useState(false);

  const describe = (caught: unknown) =>
    caught instanceof ApiError ? `${caught.code}: ${caught.message}` : "请求失败，请稍后重试";

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      setSummary(await apiClient.getAdminSummary());
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async (page: number) => {
    setLoading(true);
    setError(undefined);
    try {
      const result = await apiClient.listUsers(page, PAGE_SIZE);
      setUsers(result.items);
      setUserTotal(result.total);
      setUserPage(page);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadJobs = useCallback(async (page: number) => {
    setLoading(true);
    setError(undefined);
    try {
      const result = await apiClient.listAdminJobs(page, PAGE_SIZE);
      setJobs(result.items);
      setJobTotal(result.total);
      setJobPage(page);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === "overview") void loadSummary();
    if (tab === "users") void loadUsers(1);
    if (tab === "jobs") void loadJobs(1);
  }, [tab, loadSummary, loadUsers, loadJobs]);

  const toggleUser = async (user: User) => {
    setError(undefined);
    setNotice(undefined);
    try {
      const next = user.status === "DISABLED" ? "ACTIVE" : "DISABLED";
      await apiClient.setUserStatus(user.id, next);
      setNotice(`用户 ${user.username} 已${next === "ACTIVE" ? "启用" : "停用"}`);
      await loadUsers(userPage);
    } catch (caught) {
      setError(describe(caught));
    }
  };

  const retryJob = async (job: AnalysisJob) => {
    setError(undefined);
    setNotice(undefined);
    try {
      await apiClient.retryAdminJob(job.id);
      setNotice("已创建新的重试任务");
      await loadJobs(jobPage);
    } catch (caught) {
      setError(describe(caught));
    }
  };

  const cancelJob = async (job: AnalysisJob) => {
    setError(undefined);
    setNotice(undefined);
    try {
      await apiClient.cancelAdminJob(job.id);
      setNotice("任务已取消");
      await loadJobs(jobPage);
    } catch (caught) {
      setError(describe(caught));
    }
  };

  const userPages = Math.max(1, Math.ceil(userTotal / PAGE_SIZE));
  const jobPages = Math.max(1, Math.ceil(jobTotal / PAGE_SIZE));

  return (
    <>
      <section className="hero compact" aria-labelledby="admin-title">
        <p className="eyebrow">Admin console</p>
        <h1 id="admin-title">管理后台</h1>
        <p className="hero-copy">系统总览、用户启停、失败任务重试与取消。仅管理员可见。</p>
      </section>

      <div className="tab-bar" role="tablist" aria-label="管理后台分区">
        <button type="button" className={tab === "overview" ? "tab active" : "tab"} onClick={() => setTab("overview")}>
          系统总览
        </button>
        <button type="button" className={tab === "users" ? "tab active" : "tab"} onClick={() => setTab("users")}>
          用户管理
        </button>
        <button type="button" className={tab === "jobs" ? "tab active" : "tab"} onClick={() => setTab("jobs")}>
          任务管理
        </button>
      </div>

      {error && <p className="notice error">{error}</p>}
      {notice && <p className="notice success">{notice}</p>}

      {tab === "overview" && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Overview</p>
              <h2>系统总览</h2>
            </div>
            <button className="ghost-button compact" type="button" onClick={() => void loadSummary()} disabled={loading}>
              刷新
            </button>
          </div>
          {summary ? (
            <>
              <div className="stat-grid">
                <div className="stat-card">
                  <span>用户</span>
                  <strong>{summary.users.total}</strong>
                  <small>启用 {summary.users.active}</small>
                </div>
                <div className="stat-card">
                  <span>养殖场</span>
                  <strong>{summary.farms}</strong>
                  <small>全部农场数量</small>
                </div>
                <div className="stat-card">
                  <span>视频</span>
                  <strong>{summary.videos}</strong>
                  <small>已上传资产</small>
                </div>
                <div className="stat-card">
                  <span>分析任务</span>
                  <strong>{summary.jobs.total}</strong>
                  <small>
                    排队 {summary.jobs.queued} / 运行 {summary.jobs.running}
                  </small>
                </div>
                <div className="stat-card">
                  <span>成功 / 失败</span>
                  <strong>
                    {summary.jobs.succeeded} / {summary.jobs.failed}
                  </strong>
                  <small>累计任务结果</small>
                </div>
                <div className="stat-card">
                  <span>报告</span>
                  <strong>{summary.reports}</strong>
                  <small>已归档报告</small>
                </div>
              </div>
              <div className="quick-links">
                <Link className="ghost-button compact" to="/reports">报告中心</Link>
                <Link className="ghost-button compact" to="/tasks">任务列表</Link>
                <Link className="ghost-button compact" to="/farms">养殖场</Link>
              </div>
            </>
          ) : (
            <p className="panel-note">{loading ? "加载中…" : "暂无数据"}</p>
          )}
        </section>
      )}

      {tab === "users" && (
        <section className="panel panel-wide">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Users</p>
              <h2>用户管理</h2>
            </div>
            <span className="badge muted">共 {userTotal} 人</span>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>用户名</th>
                <th>角色</th>
                <th>状态</th>
                <th>创建时间</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.username}</td>
                  <td>{user.role}</td>
                  <td>{user.status === "DISABLED" ? "已停用" : "正常"}</td>
                  <td>{formatDateTime(user.createdAt)}</td>
                  <td>
                    <button className="ghost-button tiny" type="button" onClick={() => void toggleUser(user)}>
                      {user.status === "DISABLED" ? "启用" : "停用"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {userPages > 1 && (
            <div className="pager">
              <button className="ghost-button compact" type="button" disabled={userPage <= 1} onClick={() => void loadUsers(userPage - 1)}>
                上一页
              </button>
              <span className="badge muted">{userPage} / {userPages}</span>
              <button className="ghost-button compact" type="button" disabled={userPage >= userPages} onClick={() => void loadUsers(userPage + 1)}>
                下一页
              </button>
            </div>
          )}
        </section>
      )}

      {tab === "jobs" && (
        <section className="panel panel-wide">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Jobs</p>
              <h2>任务管理</h2>
            </div>
            <span className="badge muted">共 {jobTotal} 个任务</span>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>任务</th>
                <th>状态</th>
                <th>进度</th>
                <th>创建时间</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id}>
                  <td className="mono">{job.id.slice(0, 8)}…</td>
                  <td><StatusPill status={job.status} /></td>
                  <td>{job.progress}%</td>
                  <td>{formatDateTime(job.createdAt)}</td>
                  <td className="row-actions">
                    <Link className="ghost-button tiny" to={`/tasks/${job.id}`}>详情</Link>
                    {job.status === "FAILED" && (
                      <button className="ghost-button tiny" type="button" onClick={() => void retryJob(job)}>
                        重试
                      </button>
                    )}
                    {(job.status === "QUEUED" || job.status === "RUNNING") && (
                      <button className="ghost-button tiny" type="button" onClick={() => void cancelJob(job)}>
                        取消
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {jobPages > 1 && (
            <div className="pager">
              <button className="ghost-button compact" type="button" disabled={jobPage <= 1} onClick={() => void loadJobs(jobPage - 1)}>
                上一页
              </button>
              <span className="badge muted">{jobPage} / {jobPages}</span>
              <button className="ghost-button compact" type="button" disabled={jobPage >= jobPages} onClick={() => void loadJobs(jobPage + 1)}>
                下一页
              </button>
            </div>
          )}
        </section>
      )}
    </>
  );
}
