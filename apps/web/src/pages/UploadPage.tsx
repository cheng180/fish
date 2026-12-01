import { useEffect, useState, type ChangeEvent } from "react";
import type { AnalysisJob } from "@fish/contracts";
import { useNavigate } from "react-router-dom";
import { ApiError, apiClient } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.js";
import { StatusPill } from "../components/TaskList.js";

const TERMINAL_STATUSES = new Set(["SUCCEEDED", "FAILED", "CANCELLED"]);

type Notice = { kind: "success" | "error"; message: string } | undefined;

/** 工作台：上传视频 + 当前任务状态（登录后 /upload）。 */
export function UploadPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [selectedFile, setSelectedFile] = useState<File>();
  const [videoId, setVideoId] = useState<string>();
  const [jobId, setJobId] = useState<string>();
  const [job, setJob] = useState<AnalysisJob>();
  const [notice, setNotice] = useState<Notice>();
  const [busy, setBusy] = useState(false);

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
      const video = await apiClient.uploadVideo(selectedFile);
      setVideoId(video.id);
      const created = await apiClient.createAnalysisJob({ videoId: video.id });
      setJobId(created.id);
      setJob(created);
      setNotice({ kind: "success", message: "视频已接收，分析任务已排队。" });
    } catch (caught) {
      setNotice({ kind: "error", message: describe(caught) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="hero" aria-labelledby="page-title">
        <p className="eyebrow">Video analysis workspace</p>
        <h1 id="page-title">Fish farm video intelligence</h1>
        <p className="hero-copy">
          上传养殖场视频，提交分析任务，查看结构化报告与带标注结果视频。
        </p>
        <div className="hero-status">
          <span className="status-dot" />
          {user ? `${user.username} · ${user.role}` : "已登录"}
        </div>
      </section>

      <section className="workspace-grid">
        <article className="panel" id="upload">
          <div className="panel-heading">
            <div><p className="eyebrow">01 / Input</p><h2>上传池塘视频</h2></div>
            <span className="badge">MP4 · MOV · AVI · MKV</span>
          </div>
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
          {notice && <p className={`notice ${notice.kind}`} role="status">{notice.message}</p>}
        </article>

        <article className="panel" id="current-task">
          <div className="panel-heading">
            <div><p className="eyebrow">02 / Processing</p><h2>当前任务</h2></div>
            <span className="badge muted">Async job</span>
          </div>
          <div className="metric-list">
            <div><span>视频</span><strong className="mono">{videoId ?? "—"}</strong></div>
            <div><span>任务</span><strong className="mono">{jobId ?? "—"}</strong></div>
            <div><span>状态</span><strong>{job ? <StatusPill status={job.status} /> : "未提交"}</strong></div>
            <div><span>进度</span><strong>{job ? `${job.progress}%` : "—"}</strong></div>
            <div><span>阶段</span><strong>{job?.progressDetail?.stage ?? "—"}</strong></div>
            <div><span>attempt</span><strong>{job?.attemptCount ?? "—"}</strong></div>
          </div>
          {job?.failureMessage && <p className="notice error">{job.failureCode}: {job.failureMessage}</p>}
          {jobId && (
            <button className="ghost-button" type="button" onClick={() => navigate(`/tasks/${jobId}`)}>
              查看任务详情与报告
            </button>
          )}
          <p className="panel-note">
            状态来自 <code>GET /analysis-jobs/:id</code>，每 2 秒轮询一次；没有 worker 领取时任务会停在 QUEUED。
          </p>
        </article>
      </section>
    </>
  );
}
