import { useCallback, useEffect, useState, type FormEvent } from "react";
import type {
  Farm,
  FarmAdvice,
  FarmPhoto,
  FarmSummary,
  ReportListItem,
  ReportListPage,
} from "@fish/contracts";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError, apiClient } from "../api/client.js";
import { StatusPill } from "../components/TaskList.js";
import { formatDateTime, speciesSummary, statusLabel } from "../lib/format.js";

type PhotoWithUrl = { photo: FarmPhoto; url?: string };

type EditForm = {
  name: string;
  location: string;
  areaMu: string;
  waterType: string;
  species: string;
  stockingDensity: string;
  description: string;
};

const STATUS_OPTIONS = ["", "QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "CANCELLED"] as const;

/** 养殖场详情页（/farms/:id）：档案编辑、照片、汇总、报告归档、养殖建议。 */
export function FarmDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [farm, setFarm] = useState<Farm>();
  const [summary, setSummary] = useState<FarmSummary>();
  const [advice, setAdvice] = useState<FarmAdvice>();
  const [photos, setPhotos] = useState<PhotoWithUrl[]>([]);
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [reportTotal, setReportTotal] = useState(0);
  const [reportPage, setReportPage] = useState(1);
  const [reportStatus, setReportStatus] = useState<string>("");
  const [reportQuery, setReportQuery] = useState("");
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<EditForm>({
    name: "",
    location: "",
    areaMu: "",
    waterType: "",
    species: "",
    stockingDensity: "",
    description: "",
  });
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [caption, setCaption] = useState("");

  const describe = (caught: unknown) =>
    caught instanceof ApiError ? `${caught.code}: ${caught.message}` : "请求失败，请稍后重试";

  const fillForm = useCallback((value: Farm) => {
    setForm({
      name: value.name,
      location: value.location ?? "",
      areaMu: value.areaMu !== undefined ? String(value.areaMu) : "",
      waterType: value.waterType ?? "",
      species: value.species ?? "",
      stockingDensity: value.stockingDensity !== undefined ? String(value.stockingDensity) : "",
      description: value.description ?? "",
    });
  }, []);

  const loadPhotos = useCallback(async (farmId: string, old: PhotoWithUrl[]) => {
    const page = await apiClient.listFarmPhotos(farmId, 1, 24);
    const withUrls: PhotoWithUrl[] = [];
    for (const photo of page.items) {
      const url = photo.url ? await apiClient.fetchFarmPhotoUrl(photo.url).catch(() => undefined) : undefined;
      withUrls.push({ photo, ...(url ? { url } : {}) });
    }
    old.forEach((item) => item.url && URL.revokeObjectURL(item.url));
    setPhotos(withUrls);
  }, []);

  const loadReports = useCallback(
    async (farmId: string, page: number, status: string, q: string) => {
      const result: ReportListPage = await apiClient.listFarmReports(
        farmId,
        page,
        10,
        status || undefined,
        q || undefined,
      );
      setReports(result.items);
      setReportTotal(result.total);
    },
    [],
  );

  const loadAll = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(undefined);
    try {
      const [freshFarm, freshSummary, freshAdvice] = await Promise.all([
        apiClient.getFarm(id),
        apiClient.getFarmSummary(id).catch(() => undefined),
        apiClient.getFarmAdvice(id).catch(() => undefined),
      ]);
      setFarm(freshFarm);
      fillForm(freshFarm);
      if (freshSummary) setSummary(freshSummary);
      if (freshAdvice) setAdvice(freshAdvice);
      await Promise.all([
        loadPhotos(id, photos),
        loadReports(id, reportPage, reportStatus, reportQuery),
      ]);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setLoading(false);
    }
    // photos 只用于释放旧 URL，不参与依赖判断
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, fillForm, loadPhotos, loadReports, reportPage, reportStatus, reportQuery]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!id) return;
    void loadReports(id, reportPage, reportStatus, reportQuery).catch((caught) => setError(describe(caught)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportPage, reportStatus]);

  useEffect(() => {
    return () => {
      photos.forEach((item) => item.url && URL.revokeObjectURL(item.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!id || !farm) return;
    setSaving(true);
    setError(undefined);
    try {
      const updated = await apiClient.updateFarm(id, {
        name: form.name.trim(),
        location: form.location.trim(),
        ...(form.areaMu ? { areaMu: Number(form.areaMu) } : {}),
        waterType: form.waterType.trim(),
        species: form.species.trim(),
        ...(form.stockingDensity ? { stockingDensity: Number(form.stockingDensity) } : {}),
        description: form.description.trim(),
      });
      setFarm(updated);
      setEditing(false);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setSaving(false);
    }
  };

  const onUploadPhoto = async (file: File | undefined) => {
    if (!id || !file) return;
    setUploadingPhoto(true);
    setError(undefined);
    try {
      await apiClient.uploadFarmPhoto(id, file, caption.trim() || undefined);
      setCaption("");
      await loadPhotos(id, photos);
      const freshSummary = await apiClient.getFarmSummary(id).catch(() => undefined);
      if (freshSummary) setSummary(freshSummary);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const onDeletePhoto = async (photoId: string) => {
    if (!id) return;
    setError(undefined);
    try {
      await apiClient.deleteFarmPhoto(id, photoId);
      await loadPhotos(id, photos);
      const freshSummary = await apiClient.getFarmSummary(id).catch(() => undefined);
      if (freshSummary) setSummary(freshSummary);
    } catch (caught) {
      setError(describe(caught));
    }
  };

  if (!id) return <p className="notice error">缺少养殖场编号</p>;

  return (
    <>
      <div className="breadcrumb">
        <button className="ghost-button compact" type="button" onClick={() => navigate("/farms")}>
          ← 返回养殖场列表
        </button>
        {farm && <span className="badge muted">{farm.name}</span>}
      </div>

      {error && <p className="notice error">{error}</p>}
      {loading && !farm && <p className="panel-note">加载中…</p>}

      {farm && (
        <>
          <section className="hero compact farm-hero">
            <div>
              <p className="eyebrow">Farm profile</p>
              <h1>{farm.name}</h1>
              <p className="hero-copy">
                {farm.location ?? "未填位置"}
                {farm.areaMu !== undefined ? ` · ${farm.areaMu} 亩` : ""}
                {farm.waterType ? ` · ${farm.waterType}` : ""}
                {farm.species ? ` · 主养 ${farm.species}` : ""}
                {farm.stockingDensity !== undefined ? ` · ${farm.stockingDensity} 尾/亩` : ""}
              </p>
            </div>
            <div className="heading-actions">
              <Link className="primary-button compact" to={`/upload?farmId=${farm.id}`}>
                上传新视频
              </Link>
              <button className="ghost-button compact" type="button" onClick={() => setEditing((value) => !value)}>
                {editing ? "取消编辑" : "编辑档案"}
              </button>
            </div>
          </section>

          {editing && (
            <form className="panel form-grid" onSubmit={onSave}>
              <label className="field">
                <span>名称 *</span>
                <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required maxLength={64} />
              </label>
              <label className="field">
                <span>位置</span>
                <input value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} maxLength={128} />
              </label>
              <label className="field">
                <span>面积（亩）</span>
                <input type="number" min={0} step="0.1" value={form.areaMu} onChange={(event) => setForm({ ...form, areaMu: event.target.value })} />
              </label>
              <label className="field">
                <span>水域类型</span>
                <input value={form.waterType} onChange={(event) => setForm({ ...form, waterType: event.target.value })} maxLength={32} />
              </label>
              <label className="field">
                <span>主养品种</span>
                <input value={form.species} onChange={(event) => setForm({ ...form, species: event.target.value })} maxLength={128} />
              </label>
              <label className="field">
                <span>放养密度（尾/亩）</span>
                <input type="number" min={0} value={form.stockingDensity} onChange={(event) => setForm({ ...form, stockingDensity: event.target.value })} />
              </label>
              <label className="field field-wide">
                <span>备注</span>
                <input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} maxLength={2000} />
              </label>
              <div className="form-actions">
                <button className="primary-button" type="submit" disabled={saving}>
                  {saving ? "保存中…" : "保存档案"}
                </button>
              </div>
            </form>
          )}

          <section className="stat-grid">
            <div className="stat-card">
              <span>视频</span>
              <strong>{summary?.videoCount ?? farm.videoCount ?? 0}</strong>
              <small>已上传池塘视频</small>
            </div>
            <div className="stat-card">
              <span>任务</span>
              <strong>{summary?.jobCount ?? 0}</strong>
              <small>
                成功 {summary?.succeededCount ?? 0} / 失败 {summary?.failedCount ?? 0}
              </small>
            </div>
            <div className="stat-card">
              <span>报告</span>
              <strong>{summary?.reportCount ?? farm.reportCount ?? 0}</strong>
              <small>{summary?.latestReportAt ? `最新 ${formatDateTime(summary.latestReportAt)}` : "还没有报告"}</small>
            </div>
            <div className="stat-card">
              <span>平均单帧鱼数</span>
              <strong>{summary?.averageFishPerFrame !== undefined ? summary.averageFishPerFrame.toFixed(2) : "—"}</strong>
              <small>来自最近一次报告</small>
            </div>
            <div className="stat-card">
              <span>健康状态</span>
              <strong>
                {summary?.health
                  ? `${summary.health.normal} / ${summary.health.suspectedDead} / ${summary.health.uncertain}`
                  : "—"}
              </strong>
              <small>正常 / 疑似死亡 / 不确定</small>
            </div>
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Advice</p>
                <h2>养殖建议与规划</h2>
              </div>
              <span className="badge muted">规则化建议</span>
            </div>
            <p className="panel-note">{advice?.basis ?? "基于已归档报告与养殖场档案的规则建议，非模型预测。"}</p>
            {advice && advice.items.length > 0 ? (
              <ul className="advice-list">
                {advice.items.map((item, index) => (
                  <li key={`${item.title}-${index}`} className={`advice-item level-${item.level}`}>
                    <strong>{item.title}</strong>
                    <p>{item.detail}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="panel-note">积累更多报告后会自动生成饲料、密度与巡检建议。</p>
            )}
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Photos</p>
                <h2>养殖场照片</h2>
              </div>
              <div className="photo-uploader">
                <input
                  type="text"
                  value={caption}
                  onChange={(event) => setCaption(event.target.value)}
                  placeholder="照片说明（可选）"
                  maxLength={200}
                />
                <label className={`ghost-button compact ${uploadingPhoto ? "is-disabled" : ""}`}>
                  {uploadingPhoto ? "上传中…" : "上传照片"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    disabled={uploadingPhoto}
                    onChange={(event) => void onUploadPhoto(event.target.files?.[0])}
                  />
                </label>
              </div>
            </div>
            {photos.length === 0 ? (
              <p className="panel-note">还没有照片。上传池塘、增氧机、投喂点的照片，方便巡检时对照。</p>
            ) : (
              <div className="photo-grid">
                {photos.map(({ photo, url }) => (
                  <figure key={photo.id} className="photo-card">
                    <div className="photo-thumb">
                      {url ? <img src={url} alt={photo.caption ?? photo.fileName} loading="lazy" /> : <span>加载中…</span>}
                    </div>
                    <figcaption>
                      <strong>{photo.caption ?? photo.fileName}</strong>
                      <button className="ghost-button tiny" type="button" onClick={() => void onDeletePhoto(photo.id)}>
                        删除
                      </button>
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Reports</p>
                <h2>报告归档</h2>
              </div>
              <div className="query-bar">
                <input
                  type="search"
                  value={reportQuery}
                  placeholder="搜索视频文件名"
                  onChange={(event) => setReportQuery(event.target.value)}
                />
                <select value={reportStatus} onChange={(event) => setReportStatus(event.target.value)}>
                  {STATUS_OPTIONS.map((value) => (
                    <option key={value || "all"} value={value}>
                      {value ? statusLabel(value as never) : "全部状态"}
                    </option>
                  ))}
                </select>
                <button
                  className="ghost-button compact"
                  type="button"
                  onClick={() => {
                    setReportPage(1);
                    if (id) void loadReports(id, 1, reportStatus, reportQuery);
                  }}
                >
                  查询
                </button>
              </div>
            </div>

            {reports.length === 0 ? (
              <p className="panel-note">该养殖场还没有分析报告。</p>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>视频</th>
                    <th>状态</th>
                    <th>平均鱼数</th>
                    <th>主要鱼种</th>
                    <th>完成时间</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {reports.map((item) => (
                    <tr key={item.jobId}>
                      <td>{item.fileName}</td>
                      <td><StatusPill status={item.status} /></td>
                      <td>{item.averageFishPerFrame !== undefined ? item.averageFishPerFrame.toFixed(2) : "—"}</td>
                      <td>{speciesSummary(item)}</td>
                      <td>{formatDateTime(item.finishedAt ?? item.createdAt)}</td>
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

            {reportTotal > 10 && (
              <div className="pager">
                <button
                  className="ghost-button compact"
                  type="button"
                  disabled={reportPage <= 1}
                  onClick={() => setReportPage((value) => Math.max(1, value - 1))}
                >
                  上一页
                </button>
                <span className="badge muted">
                  {reportPage} / {Math.max(1, Math.ceil(reportTotal / 10))}
                </span>
                <button
                  className="ghost-button compact"
                  type="button"
                  disabled={reportPage >= Math.ceil(reportTotal / 10)}
                  onClick={() => setReportPage((value) => value + 1)}
                >
                  下一页
                </button>
              </div>
            )}
          </section>

          {farm.description && (
            <section className="panel">
              <p className="eyebrow">Notes</p>
              <h2>档案备注</h2>
              <p>{farm.description}</p>
            </section>
          )}
        </>
      )}
    </>
  );
}
