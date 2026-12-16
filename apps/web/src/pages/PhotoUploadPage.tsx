import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import type { Farm, ModelVersion } from "@fish/contracts";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ApiError, apiClient } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.js";
import { appendPhotoFiles } from "../lib/photo-files.js";

/** 与后端/设计文档保持一致：一次 1~50 个文件，单文件 ≤ 25MB。 */
const MAX_FILES = 50;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

type Notice = { kind: "success" | "error"; message: string } | undefined;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function isZipFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return name.endsWith(".zip") || file.type === "application/zip" || file.type === "application/x-zip-compressed";
}

/**
 * 照片工作台（/photos）：选择养殖场 → 多选照片或一个 ZIP → 创建照片分析任务 → 跳转进度页。
 * ZIP 由模型服务解压后逐张检测；本页只负责上传和排队。
 */
export function PhotoUploadPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialFarmId = searchParams.get("farmId") ?? "";

  const [farms, setFarms] = useState<Farm[]>([]);
  const [farmId, setFarmId] = useState(initialFarmId);
  const [files, setFiles] = useState<File[]>([]);
  const [notice, setNotice] = useState<Notice>();
  const [busy, setBusy] = useState(false);
  const [pendingJobId, setPendingJobId] = useState<string>();
  const [models, setModels] = useState<ModelVersion[]>([]);
  const [modelVersion, setModelVersion] = useState("");

  useEffect(() => {
    void apiClient
      .listFarms(1, 100)
      .then((page) => {
        setFarms(page.items);
        setFarmId((current) => current || page.items[0]?.id || "");
      })
      .catch(() => void 0);
  }, []);

  useEffect(() => {
    void apiClient
      .listModelVersions("segment")
      .then((items) => {
        setModels(items);
        setModelVersion((current) => {
          if (current) return current;
          const preferred = items.find((item) => item.isDefault) ?? items[0];
          return preferred ? `${preferred.name}:${preferred.version}` : "";
        });
      })
      .catch(() => void 0);
  }, []);

  /** 提交成功后停一小会儿展示 notice，再跳转到分析进度页。 */
  useEffect(() => {
    if (!pendingJobId) return;
    const timer = window.setTimeout(() => navigate(`/analysis/${pendingJobId}`), 700);
    return () => window.clearTimeout(timer);
  }, [navigate, pendingJobId]);

  const selectedFarm = farms.find((farm) => farm.id === farmId);
  const selectedModel = models.find((model) => `${model.name}:${model.version}` === modelVersion);
  const totalBytes = useMemo(() => files.reduce((sum, file) => sum + file.size, 0), [files]);
  const zipCount = useMemo(() => files.filter(isZipFile).length, [files]);
  const submitting = busy || Boolean(pendingJobId);

  const describe = (caught: unknown) =>
    caught instanceof ApiError ? `${caught.code}: ${caught.message}` : "请求失败，请稍后重试";

  const onFilesChange = (event: ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(event.target.files ?? []);
    const result = appendPhotoFiles(files, incoming, MAX_FILES);
    setFiles(result.files);
    if (result.overflow > 0) {
      setNotice({
        kind: "error",
        message: `一次最多 ${MAX_FILES} 个文件，已保留前 ${MAX_FILES} 个，${result.overflow} 个未加入`,
      });
    } else if (result.added > 0) {
      setNotice({
        kind: "success",
        message: `已追加 ${result.added} 个文件；当前共 ${result.files.length} 个`,
      });
    } else if (result.duplicate > 0) {
      setNotice({ kind: "error", message: "这些文件已经在当前批次里，没有重复加入" });
    }
    // 清空原生 input，允许用户再次选择同一批文件或追加更多文件。
    event.target.value = "";
  };

  const submit = async () => {
    if (files.length === 0) {
      setNotice({ kind: "error", message: "请先选择照片或 ZIP 文件" });
      return;
    }
    if (files.length > MAX_FILES) {
      setNotice({ kind: "error", message: `一次最多上传 ${MAX_FILES} 个文件，当前选择了 ${files.length} 个` });
      return;
    }
    const oversized = files.find((file) => file.size > MAX_FILE_BYTES);
    if (oversized) {
      setNotice({ kind: "error", message: `单个文件不能超过 25 MB：${oversized.name}` });
      return;
    }

    setBusy(true);
    setNotice(undefined);
    try {
      const result = await apiClient.uploadPhotoAnalysis(
        files,
        farmId || undefined,
        modelVersion || undefined,
      );
      setNotice({
        kind: "success",
        message: `已提交 ${files.length} 个文件，照片分析任务已排队，即将跳转到进度页…`,
      });
      setPendingJobId(result.job.id);
    } catch (caught) {
      setNotice({ kind: "error", message: describe(caught) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="hero compact" aria-labelledby="photo-page-title">
        <p className="eyebrow">Photo analysis workspace</p>
        <h1 id="photo-page-title">照片工作台</h1>
        <p className="hero-copy">
          上传单张、多张照片或一个 ZIP 压缩包；ZIP 解压后逐张分割，完成后可在任务详情查看每张掩码标注图与汇总报告。
        </p>
        <div className="hero-status">
          <span className="status-dot" />
          {user ? `${user.username} · ${user.role}` : "已登录"}
        </div>
      </section>

      <section className="workspace-grid">
        <article className="panel" id="photo-upload">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">01 / Input</p>
              <h2>选择照片或 ZIP</h2>
            </div>
            <span className="badge">JPG · PNG · WEBP · ZIP</span>
          </div>

          <label className="field">
            <span>归属养殖场</span>
            <select value={farmId} onChange={(event) => setFarmId(event.target.value)} disabled={submitting}>
              <option value="">不指定养殖场</option>
              {farms.map((farm) => (
                <option key={farm.id} value={farm.id}>
                  {farm.name}
                </option>
              ))}
            </select>
          </label>
          {selectedFarm && (
            <p className="panel-note">
              本次照片批次会归档到 <Link to={`/farms/${selectedFarm.id}`}>{selectedFarm.name}</Link>。
            </p>
          )}
          <label className="field">
            <span>分析模型</span>
            <select
              value={modelVersion}
              onChange={(event) => setModelVersion(event.target.value)}
              disabled={submitting}
            >
              {models.length === 0 && <option value="">默认模型</option>}
              {models.map((model) => {
                const value = `${model.name}:${model.version}`;
                return (
                  <option key={model.id} value={value}>
                    {model.displayName ?? value}{model.isDefault ? "（默认）" : "（实验）"}
                  </option>
                );
              })}
            </select>
          </label>
          {selectedModel && (
            <p className="panel-note">
              本批照片将使用 <code>{selectedModel.name}:{selectedModel.version}</code> 处理；模型版本会写入任务和报告。
            </p>
          )}
          {farms.length === 0 && (
            <p className="panel-note">
              还没有养殖场，先到 <Link to="/farms">养殖场</Link> 新建一个，照片批次才能按农场归档。
            </p>
          )}

          <label className="dropzone" htmlFor="photo-files">
            <span className="dropzone-icon">↥</span>
            <strong>{files.length > 0 ? `已选择 ${files.length} 个文件` : "选择照片或 ZIP"}</strong>
            <span>可多选；再次选择会追加到本批次；单文件 ≤ 25 MB，一次最多 {MAX_FILES} 个</span>
            <input
              id="photo-files"
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,application/zip"
              disabled={submitting}
              onChange={onFilesChange}
            />
          </label>
          <button className="primary-button" type="button" disabled={submitting || files.length === 0} onClick={submit}>
            {pendingJobId ? "即将跳转…" : busy ? "提交中…" : "提交照片分析"}
          </button>
          {notice && (
            <p className={`notice ${notice.kind}`} role="status">
              {notice.message}
            </p>
          )}
          <div className="photo-entry">
            <Link className="ghost-button compact" to="/upload">
              ← 返回视频工作台
            </Link>
            <span className="muted-text">视频分析仍在视频工作台上传。</span>
          </div>
        </article>

        <article className="panel" id="photo-selection">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">02 / Selection</p>
              <h2>本批次文件</h2>
            </div>
            <span className="badge muted">{files.length} 个文件</span>
          </div>
          <div className="metric-list">
            <div><span>文件数</span><strong>{files.length}</strong></div>
            <div><span>总大小</span><strong>{files.length > 0 ? formatBytes(totalBytes) : "—"}</strong></div>
            <div><span>压缩包</span><strong>{zipCount > 0 ? `${zipCount} 个 ZIP` : "无"}</strong></div>
            <div><span>养殖场</span><strong>{selectedFarm?.name ?? "未指定"}</strong></div>
            <div><span>状态</span><strong>{pendingJobId ? "已排队，即将跳转" : busy ? "提交中…" : "待提交"}</strong></div>
          </div>
          {files.length === 0 ? (
            <p className="panel-note">
              先从左侧选择照片；可以继续选择追加到本批次，也可以把多张照片打成一个 ZIP 上传，ZIP 会由模型服务解压后逐张分割。
            </p>
          ) : (
            <>
              <h3 className="section-title">文件名</h3>
              <ul className="photo-file-list">
                {files.map((file) => (
                  <li key={`${file.name}-${file.size}-${file.lastModified}`}>
                    <span className="photo-file-name" title={file.name}>{file.name}</span>
                    <span className="photo-file-size">{formatBytes(file.size)}</span>
                  </li>
                ))}
              </ul>
              <div className="heading-actions">
                <button className="ghost-button compact" type="button" disabled={submitting} onClick={() => setFiles([])}>
                  清空选择
                </button>
              </div>
            </>
          )}
          <p className="panel-note">提交后跳转到分析进度页；逐张分割与掩码标注图生成由模型服务完成，没有 worker 领取时任务会停在排队中。</p>
        </article>

        <article className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">03 / Notes</p>
              <h2>照片批次怎么分析</h2>
            </div>
            <span className="badge muted">单帧检测 · 无跟踪</span>
          </div>
          <div className="stat-grid">
            <div className="stat-card">
              <span>输入</span>
              <strong>1 ~ {MAX_FILES}</strong>
              <small>单张 / 多张图片，或一个 ZIP</small>
            </div>
            <div className="stat-card">
              <span>检测</span>
              <strong>逐张</strong>
              <small>每张图单独检测并生成标注图</small>
            </div>
            <div className="stat-card">
              <span>报告</span>
              <strong>汇总</strong>
              <small>平均每张鱼数、鱼种与不确定检测</small>
            </div>
          </div>
          <p className="panel-note">
            照片是单帧检测：无法做视频轨迹跟踪，像素尺寸不能换算实际体长，跨域/遮挡可能漏检；无检测或低置信的照片会在逐张卡片中标注，需要人工复核。
          </p>
        </article>
      </section>
    </>
  );
}
