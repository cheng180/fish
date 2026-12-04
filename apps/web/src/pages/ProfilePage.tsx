import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Farm, ReportListItem, UserProfile } from "@fish/contracts";
import { Link } from "react-router-dom";
import { ApiError, apiClient } from "../api/client.js";
import { StatusPill } from "../components/TaskList.js";
import { formatDateTime } from "../lib/format.js";

/** 个人中心（/profile）：账号信息、显示名/联系电话、我的养殖场与最近报告。 */
export function ProfilePage() {
  const [profile, setProfile] = useState<UserProfile>();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const describe = (caught: unknown) =>
    caught instanceof ApiError ? `${caught.code}: ${caught.message}` : "请求失败，请稍后重试";

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const [freshProfile, farmPage, reportPage] = await Promise.all([
        apiClient.getProfile(),
        apiClient.listFarms(1, 6).catch(() => undefined),
        apiClient.listReports(1, 6).catch(() => undefined),
      ]);
      setProfile(freshProfile);
      setDisplayName(freshProfile.displayName ?? "");
      setPhone(freshProfile.phone ?? "");
      if (farmPage) setFarms(farmPage.items);
      if (reportPage) setReports(reportPage.items);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onSave = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const updated = await apiClient.updateProfile({
        displayName: displayName.trim(),
        phone: phone.trim(),
      });
      setProfile(updated);
      setNotice("个人资料已保存");
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <section className="hero compact" aria-labelledby="profile-title">
        <p className="eyebrow">My account</p>
        <h1 id="profile-title">个人中心</h1>
        <p className="hero-copy">维护显示名和联系电话；这里汇总你管理的养殖场与最近的报告。</p>
      </section>

      {error && <p className="notice error">{error}</p>}
      {notice && <p className="notice success">{notice}</p>}
      {loading && !profile && <p className="panel-note">加载中…</p>}

      <div className="profile-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Account</p>
              <h2>{profile?.displayName || profile?.username || "账号信息"}</h2>
            </div>
            {profile && <span className="badge muted">{profile.role}</span>}
          </div>
          {profile && (
            <div className="metric-list">
              <div><span>用户名</span><strong>{profile.username}</strong></div>
              <div><span>角色</span><strong>{profile.role === "ADMIN" ? "管理员" : "普通用户"}</strong></div>
              <div><span>状态</span><strong>{profile.status === "DISABLED" ? "已停用" : "正常"}</strong></div>
              <div><span>养殖场数</span><strong>{profile.farmCount ?? farms.length}</strong></div>
              <div><span>注册时间</span><strong>{formatDateTime(profile.createdAt)}</strong></div>
            </div>
          )}
          <form className="form-grid profile-form" onSubmit={onSave}>
            <label className="field">
              <span>显示名</span>
              <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={64} placeholder="例如：程鹏炜" />
            </label>
            <label className="field">
              <span>联系电话</span>
              <input value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={32} placeholder="选填" />
            </label>
            <div className="form-actions">
              <button className="primary-button compact" type="submit" disabled={saving}>
                {saving ? "保存中…" : "保存个人资料"}
              </button>
            </div>
          </form>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">My farms</p>
              <h2>我的养殖场</h2>
            </div>
            <Link className="ghost-button compact" to="/farms">
              全部
            </Link>
          </div>
          {farms.length === 0 ? (
            <p className="panel-note">还没有养殖场，去「养殖场」页面新建一个。</p>
          ) : (
            <ul className="simple-list">
              {farms.map((farm) => (
                <li key={farm.id}>
                  <Link to={`/farms/${farm.id}`}>{farm.name}</Link>
                  <span className="muted-text">
                    {farm.location ?? "未填位置"} · {farm.reportCount ?? 0} 份报告
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel panel-wide">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Recent reports</p>
              <h2>最近报告</h2>
            </div>
            <Link className="ghost-button compact" to="/reports">
              报告中心
            </Link>
          </div>
          {reports.length === 0 ? (
            <p className="panel-note">还没有报告。</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>视频</th>
                  <th>养殖场</th>
                  <th>状态</th>
                  <th>创建时间</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {reports.map((item) => (
                  <tr key={item.jobId}>
                    <td>{item.fileName}</td>
                    <td>{item.farmName ?? "—"}</td>
                    <td><StatusPill status={item.status} /></td>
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
        </section>
      </div>
    </>
  );
}
