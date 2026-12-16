import { useEffect, useState } from "react";
import type { AnalysisJob, JobAttempt, Report } from "@fish/contracts";
import { apiClient } from "../api/client.js";
import { PhotoGallery } from "./PhotoGallery.js";
import { ReportView } from "./ReportView.js";
import { StatusPill } from "./TaskList.js";

const TERMINAL_JOB_STATUSES = new Set(["SUCCEEDED", "FAILED", "CANCELLED"]);

/** 照片任务兼容 job.mediaType、parameters.extra.mediaType 与报告的 mediaType/photos。 */
function isPhotoJob(job: AnalysisJob, report: Report | undefined): boolean {
  if (job.mediaType === "PHOTO" || report?.mediaType === "PHOTO") return true;
  if (job.parameters?.extra?.mediaType === "PHOTO") return true;
  return (report?.photos?.length ?? 0) > 0;
}

/**
 * 任务详情：状态、进度、attempt 列表、结果产物、报告。
 * 视频任务加载带标注结果视频；照片任务改为逐张标注图（PhotoGallery），不拉结果视频。
 * 结果产物缺产物时明确提示“尚未生成”，不拿原始素材冒充。
 */
export function TaskDetail({ jobId, onBack }: { jobId: string; onBack: () => void }) {
  const [job, setJob] = useState<AnalysisJob>();
  const [attempts, setAttempts] = useState<JobAttempt[]>([]);
  const [report, setReport] = useState<Report>();
  const [videoUrl, setVideoUrl] = useState<string>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [videoLoading, setVideoLoading] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | undefined;
    let pollTimer: number | undefined;
    let terminalLoaded = false;

    const load = async (initial = false) => {
      if (initial) {
        setLoading(true);
        setError(undefined);
      }
      try {
        const fresh = await apiClient.getAnalysisJob(jobId);
        if (cancelled) return;
        setJob(fresh);

        if (initial) {
          const attemptResult = await apiClient.listJobAttempts(jobId).catch(() => ({ items: [] }));
          if (!cancelled) setAttempts(attemptResult.items);
        }

        if (fresh.status === "SUCCEEDED") {
          if (terminalLoaded) return;
          terminalLoaded = true;
          const fetchedReport = await apiClient.getReport(jobId).catch(() => undefined);
          if (cancelled) return;
          setReport(fetchedReport);

          // 照片任务的产物是逐张标注图，由 PhotoGallery 另行鉴权加载，不请求结果视频。
          if (!isPhotoJob(fresh, fetchedReport)) {
            setVideoLoading(true);
            // 结果视频可能刚生成，后端文件尚未落盘或网络短暂失败时做有限重试，避免一进详情页就误报“尚未生成”。
            for (let attempt = 0; attempt < 3; attempt += 1) {
              objectUrl = await apiClient.fetchResultVideo(jobId).catch(() => undefined);
              if (objectUrl || cancelled) break;
              if (attempt < 2) {
                await new Promise<void>((resolve) => window.setTimeout(resolve, 1200));
              }
            }
            if (cancelled) {
              if (objectUrl) URL.revokeObjectURL(objectUrl);
              return;
            }
            setVideoUrl(objectUrl);
            setVideoLoading(false);
          }
        } else if (!TERMINAL_JOB_STATUSES.has(fresh.status)) {
          pollTimer = window.setTimeout(() => void load(false), 2000);
        }
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "加载失败");
      } finally {
        if (initial && !cancelled) setLoading(false);
      }
    };

    void load(true);
    return () => {
      cancelled = true;
      window.clearTimeout(pollTimer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [jobId, reloadToken]);

  const isPhoto = job ? isPhotoJob(job, report) : false;

  return (
    <section className="panel panel-wide">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Task detail</p>
          <h2 className="mono">{jobId}</h2>
        </div>
        <div className="heading-actions">
          {job && <StatusPill status={job.status} />}
          <button className="ghost-button" type="button" onClick={onBack}>返回列表</button>
        </div>
      </div>

      {error && <p className="notice error">{error}</p>}
      {loading && !job && <p className="panel-note">加载中…</p>}

      {job && (
        <>
          <div className="progress-track large">
            <div className="progress-fill" style={{ width: `${job.progress}%` }} />
          </div>
          <div className="metric-list">
            <div><span>阶段</span><strong>{job.progressDetail?.stage ?? "—"}</strong></div>
            <div><span>进度</span><strong>{job.progress}%</strong></div>
            <div>
              <span>{isPhoto ? "照片进度" : "帧数"}</span>
              <strong>{job.progressDetail?.processedFrames ?? "—"} / {job.progressDetail?.totalFrames ?? "—"}</strong>
            </div>
            <div><span>模型版本</span><strong>{job.modelVersion}</strong></div>
            <div><span>attempt 次数</span><strong>{job.attemptCount ?? 0}</strong></div>
            <div>
              <span>{isPhoto ? "照片批次（资产）" : "视频"}</span>
              <strong className="mono">{job.videoId}</strong>
            </div>
            <div><span>创建时间</span><strong>{new Date(job.createdAt).toLocaleString()}</strong></div>
            {job.startedAt && <div><span>开始时间</span><strong>{new Date(job.startedAt).toLocaleString()}</strong></div>}
            {job.finishedAt && <div><span>结束时间</span><strong>{new Date(job.finishedAt).toLocaleString()}</strong></div>}
            {job.retryOfJobId && <div><span>重试自</span><strong className="mono">{job.retryOfJobId}</strong></div>}
          </div>

          {job.failureMessage && (
            <p className="notice error">{job.failureCode}: {job.failureMessage}</p>
          )}

          <h3 className="section-title">处理记录（attempts）</h3>
          {attempts.length === 0 ? (
            <p className="panel-note">还没有 worker 领取过这个任务。</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr><th>#</th><th>状态</th><th>worker</th><th>领取时间</th><th>心跳</th><th>结束时间</th><th>错误</th></tr>
              </thead>
              <tbody>
                {attempts.map((attempt) => (
                  <tr key={attempt.id}>
                    <td>{attempt.attemptNo}</td>
                    <td>{attempt.status}</td>
                    <td className="mono">{attempt.workerId ?? "—"}</td>
                    <td>{attempt.claimedAt ? new Date(attempt.claimedAt).toLocaleTimeString() : "—"}</td>
                    <td>{attempt.heartbeatAt ? new Date(attempt.heartbeatAt).toLocaleTimeString() : "—"}</td>
                    <td>{attempt.finishedAt ? new Date(attempt.finishedAt).toLocaleTimeString() : "—"}</td>
                    <td>{attempt.errorCode ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {isPhoto ? (
            <>
              <h3 className="section-title">逐张标注结果</h3>
              <PhotoGallery jobId={jobId} photos={report?.photos ?? []} />
            </>
          ) : (
            <>
              <h3 className="section-title">带标注结果视频</h3>
              {videoUrl ? (
                <video className="result-video" src={videoUrl} controls playsInline />
              ) : (
                <p className="panel-note">
                  {videoLoading
                    ? "正在加载结果视频（文件较大时会稍慢，请稍候）…"
                    : job.status === "SUCCEEDED"
                      ? "结果视频尚未生成：worker 需要产出 results/<jobId>/<attemptId>/overlay.mp4。"
                      : "任务完成后才会生成结果视频。"}
                </p>
              )}
              {job.status === "SUCCEEDED" && !videoUrl && !videoLoading && (
                <button
                  className="ghost-button compact"
                  type="button"
                  onClick={() => {
                    setVideoUrl(undefined);
                    setReloadToken((value) => value + 1);
                  }}
                >
                  重新加载结果视频
                </button>
              )}
            </>
          )}

          <h3 className="section-title">报告</h3>
          {report ? <ReportView report={report} /> : <p className="panel-note">该任务还没有报告。</p>}
        </>
      )}
    </section>
  );
}
