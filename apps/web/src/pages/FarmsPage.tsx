import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Farm } from "@fish/contracts";
import { Link } from "react-router-dom";
import { ApiError, apiClient } from "../api/client.js";
import { formatDate } from "../lib/format.js";

type FarmForm = {
  name: string;
  location: string;
  areaMu: string;
  waterType: string;
  species: string;
  stockingDensity: string;
  description: string;
};

const EMPTY_FORM: FarmForm = {
  name: "",
  location: "",
  areaMu: "",
  waterType: "",
  species: "",
  stockingDensity: "",
  description: "",
};

/** 养殖场列表页（/farms）：农场主查看/创建自己管理的养殖场。 */
export function FarmsPage() {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<FarmForm>(EMPTY_FORM);
  const [busy, setBusy] = useState(false);

  const describe = (caught: unknown) =>
    caught instanceof ApiError ? `${caught.code}: ${caught.message}` : "请求失败，请稍后重试";

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const page = await apiClient.listFarms(1, 50);
      setFarms(page.items);
      setTotal(page.total);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return;
    setBusy(true);
    setError(undefined);
    try {
      await apiClient.createFarm({
        name: form.name.trim(),
        ...(form.location.trim() ? { location: form.location.trim() } : {}),
        ...(form.areaMu ? { areaMu: Number(form.areaMu) } : {}),
        ...(form.waterType.trim() ? { waterType: form.waterType.trim() } : {}),
        ...(form.species.trim() ? { species: form.species.trim() } : {}),
        ...(form.stockingDensity ? { stockingDensity: Number(form.stockingDensity) } : {}),
        ...(form.description.trim() ? { description: form.description.trim() } : {}),
      });
      setForm(EMPTY_FORM);
      setShowCreate(false);
      await load();
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="hero compact" aria-labelledby="farms-title">
        <p className="eyebrow">My farms</p>
        <h1 id="farms-title">我的养殖场</h1>
        <p className="hero-copy">
          每个养殖场下关联视频、分析任务与报告归档；进入详情可以看照片、汇总指标和养殖建议。
        </p>
        <div className="hero-status">
          <span className="status-dot" />
          {total} 个养殖场
        </div>
      </section>

      {error && <p className="notice error">{error}</p>}

      <div className="section-heading">
        <h2>养殖场档案</h2>
        <button className="primary-button compact" type="button" onClick={() => setShowCreate((value) => !value)}>
          {showCreate ? "收起表单" : "+ 新建养殖场"}
        </button>
      </div>

      {showCreate && (
        <form className="panel form-grid" onSubmit={onCreate}>
          <label className="field">
            <span>养殖场名称 *</span>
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
            <input placeholder="池塘 / 水库 / 网箱 / RAS" value={form.waterType} onChange={(event) => setForm({ ...form, waterType: event.target.value })} maxLength={32} />
          </label>
          <label className="field">
            <span>主养品种</span>
            <input value={form.species} onChange={(event) => setForm({ ...form, species: event.target.value })} maxLength={128} />
          </label>
          <label className="field">
            <span>放养密度（尾/亩）</span>
            <input type="number" min={0} step="1" value={form.stockingDensity} onChange={(event) => setForm({ ...form, stockingDensity: event.target.value })} />
          </label>
          <label className="field field-wide">
            <span>备注</span>
            <input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} maxLength={2000} />
          </label>
          <div className="form-actions">
            <button className="primary-button" type="submit" disabled={busy || !form.name.trim()}>
              {busy ? "创建中…" : "创建养殖场"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="panel-note">加载中…</p>
      ) : farms.length === 0 ? (
        <section className="panel empty-state">
          <h2>还没有养殖场</h2>
          <p className="panel-note">先创建一个养殖场，再上传池塘视频；报告和汇总会自动归档到这里。</p>
          <button className="primary-button" type="button" onClick={() => setShowCreate(true)}>
            新建第一个养殖场
          </button>
        </section>
      ) : (
        <div className="farm-grid">
          {farms.map((farm) => (
            <article className="farm-card" key={farm.id}>
              <div className="farm-card-cover" aria-hidden="true">
                <span>{farm.name.slice(0, 1)}</span>
              </div>
              <div className="farm-card-body">
                <div className="farm-card-title">
                  <h3>{farm.name}</h3>
                  <span className="badge muted">{farm.waterType ?? "未填水域"}</span>
                </div>
                <p className="farm-card-meta">
                  {farm.location ?? "未填位置"}
                  {farm.areaMu !== undefined ? ` · ${farm.areaMu} 亩` : ""}
                  {farm.stockingDensity !== undefined ? ` · ${farm.stockingDensity} 尾/亩` : ""}
                </p>
                <p className="farm-card-species">主养：{farm.species ?? "未填写"}</p>
                <div className="farm-card-stats">
                  <span><strong>{farm.videoCount ?? 0}</strong> 视频</span>
                  <span><strong>{farm.photoCount ?? 0}</strong> 照片</span>
                  <span><strong>{farm.reportCount ?? 0}</strong> 报告</span>
                </div>
                <div className="farm-card-actions">
                  <Link className="primary-button compact" to={`/farms/${farm.id}`}>
                    查看详情
                  </Link>
                  <Link className="ghost-button compact" to={`/upload?farmId=${farm.id}`}>
                    上传视频
                  </Link>
                </div>
                <p className="farm-card-date">创建于 {formatDate(farm.createdAt)}</p>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
