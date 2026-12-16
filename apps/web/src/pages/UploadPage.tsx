import { useEffect, useState, type ChangeEvent } from "react";
import type { AnalysisJob, Farm, ModelVersion } from "@fish/contracts";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ApiError, apiClient } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.js";
import { StatusPill } from "../components/TaskList.js";

const TERMINAL_STATUSES = new Set(["SUCCEEDED", "FAILED", "CANCELLED"]);

type Notice = { kind: "success" | "error"; message: string } | undefined;

/** 工作台（/upload）：选择养殖场 → 上传视频 → 创建分析任务 → 查看进度与报告。 */
export function UploadPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialFarmId = searchParams.get("farmId") ?? "";

  const [farms, setFarms] = useState<Farm[]>([]);
  const [farmId, setFarmId] = useState(initialFarmId);
  const [selectedFile, setSelectedFile] = useState<File>();
  const [videoId, setVideoId] = useState<string>();
  const [jobId, setJobId] = useState<string>();
  const [job, setJob] = useState<AnalysisJob>();
  const [notice, setNotice] = useState<Notice>();
  const [busy, setBusy] = useState(false);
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

  const selectedFarm = farms.find((farm) => farm.id === farmId);
  const selectedModel = models.find((model) => `${model.name}:${model.version}` === modelVersion);

  /** 提交后的任务每 2 秒拉一次真实状态，终态停止。 */
  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;
    const tick = async () => {
      try {
        const fresh = await apiClient.getAnalysisJob(jobId);
        if (cancelled) return;
        setJob(fresh);
        if (TERMINAL_STATUSES.has(fresh.status)) clearInterval(timer);
      } catch {
        // 轮询失败静默重试。
      }
    };
    const timer = setInterval(() => void tick(), 2000);
    void tick();
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [jobId]);

  const describe = (caught: unknown) =>
    caught instanceof ApiError ? `${caught.code}: ${caught.message}` : "Request failed.";

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setSelectedFile(event.target.files?.[0]);
    setNotice(undefined);
  };

  const submitVideo = async () => {
    if (!selectedFile) {
      setNotice({ kind: "error", message: "请先选择一个视频文件" });
      return;
    }
    setBusy(true);
    setNotice(undefined);
    try {
      const video = await apiClient.uploadVideo(selectedFile, farmId || undefined);
      setVideoId(video.id);
      const created = await apiClient.createAnalysisJob({
        videoId: video.id,
        ...(modelVersion ? { modelVersion } : {}),
      });
      setJobId(created.id);
      setJob(created);
      setNotice({ kind: "success", message: "视频已接收，分析任务已排队。" });
      navigate(`/analysis/${created.id}`);
    } catch (caught) {
      setNotice({ kind: "error", message: describe(caught) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="hero compact" aria-labelledby="page-title">
        <p className="eyebrow">Video analysis workspace</p>
        <h1 id="page-title">视频工作台</h1>
        <p className="hero-copy">
          选择养殖场并上传池塘视频，系统会排队交给 Python 模型服务分析，完成后可在任务详情/报告中心查看结构化报告与带标注视频。
        </p>
        <div className="hero-status">
          <span className="status-dot" />
          {user ? `${user.username} · ${user.role}` : "已登录"}
        </div>
      </section>

      <section className="workspace-grid">
        <article className="panel" id="upload">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">01 / Input</p>
              <h2>上传池塘视频</h2>
            </div>
            <span className="badge">MP4 · MOV · AVI · MKV</span>
          </div>

          <label className="field">
            <span>归属养殖场</span>
            <select value={farmId} onChange={(event) => setFarmId(event.target.value)}>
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
              本次视频会归档到 <Link to={`/farms/${selectedFarm.id}`}>{selectedFarm.name}</Link>。
            </p>
          )}
          <label className="field">
            <span>分析模型</span>
            <select
              value={modelVersion}
              onChange={(event) => setModelVersion(event.target.value)}
              disabled={busy}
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
              任务将使用 <code>{selectedModel.name}:{selectedModel.version}</code> 处理；模型版本会写入任务和报告。
            </p>
          )}
          {farms.length === 0 && (
            <p className="panel-note">
              还没有养殖场，先到 <Link to="/farms">养殖场</Link> 新建一个，视频才能按农场归档。
            </p>
          )}

          <label className="dropzone" htmlFor="video-file">
            <span className="dropzone-icon">↥</span>
            <strong>{selectedFile?.name ?? "选择视频文件"}</strong>
            <span>单个文件最大 500 MB</span>
            <input
              id="video-file"
              type="file"
              accept="video/mp4,video/quicktime,video/x-msvideo,video/x-matroska"
              onChange={onFileChange}
            />
          </label>
          <button className="primary-button" type="button" disabled={busy} onClick={submitVideo}>
            {busy ? "提交中…" : "提交分析"}
          </button>
          {notice && (
            <p className={`notice ${notice.kind}`} role="status">
              {notice.message}
            </p>
          )}
          <div className="photo-entry">
            <Link className="ghost-button compact" to="/photos">
              照片工作台 →
            </Link>
            <span className="muted-text">单张 / 多张照片或 ZIP 可在照片工作台逐张检测。</span>
          </div>
        </article>

        <article className="panel" id="current-task">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">02 / Processing</p>
              <h2>当前任务</h2>
            </div>
            <span className="badge muted">Async job</span>
          </div>
          <div className="metric-list">
            <div><span>养殖场</span><strong>{selectedFarm?.name ?? "—"}</strong></div>
            <div><span>视频</span><strong className="mono">{videoId ?? "—"}</strong></div>
            <div><span>任务</span><strong className="mono">{jobId ?? "—"}</strong></div>
            <div><span>状态</span><strong>{job ? <StatusPill status={job.status} /> : "未提交"}</strong></div>
            <div><span>进度</span><strong>{job ? `${job.progress}%` : "—"}</strong></div>
            <div><span>阶段</span><strong>{job?.progressDetail?.stage ?? "—"}</strong></div>
            <div><span>attempt</span><strong>{job?.attemptCount ?? "—"}</strong></div>
          </div>
          {job?.failureMessage && <p className="notice error">{job.failureCode}: {job.failureMessage}</p>}
          <div className="heading-actions">
            {jobId && (
              <button className="primary-button compact" type="button" onClick={() => navigate(`/tasks/${jobId}`)}>
                查看任务详情与报告
              </button>
            )}
            {selectedFarm && (
              <Link className="ghost-button compact" to={`/farms/${selectedFarm.id}`}>
                查看养殖场档案
              </Link>
            )}
          </div>
          <p className="panel-note">
            状态来自 <code>GET /analysis-jobs/:id</code>，每 2 秒轮询一次；没有 worker 领取时任务会停在 QUEUED。
          </p>
        </article>
      </section>
    </>
  );
}
