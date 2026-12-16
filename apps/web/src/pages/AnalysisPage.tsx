import { useEffect, useMemo, useRef, useState } from "react";
import type { AnalysisJob, Report } from "@fish/contracts";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError, apiClient } from "../api/client.js";
import { FishSwimCanvas } from "../components/FishSwimCanvas.js";
import { formatDateTime, statusLabel } from "../lib/format.js";

/** 分析流水线的阶段顺序（与 services/model-service 上报的 stage 对齐）。 */
type StageDefinition = { key: string; label: string; hint: string };

const VIDEO_STAGES: StageDefinition[] = [
  { key: "STARTING", label: "领取任务", hint: "模型服务已接单" },
  { key: "PROBING", label: "探测视频", hint: "读取时长 / 分辨率 / 帧率" },
  { key: "MODEL", label: "加载模型", hint: "载入十类鱼种分割权重" },
  { key: "INFER", label: "逐帧分割", hint: "抽帧 + 实例分割 + 去重" },
  { key: "RENDERING", label: "生成结果视频", hint: "编码 overlay.mp4（最后一步）" },
  { key: "REPORTING", label: "生成报告", hint: "视频完成后再写报告" },
];

/** 照片批次没有抽帧/跟踪环节，阶段文案换成“读取照片 → 逐张检测 → 生成标注图”。 */
const PHOTO_STAGES: StageDefinition[] = [
  { key: "STARTING", label: "领取任务", hint: "模型服务已接单" },
  { key: "PROBING", label: "读取照片", hint: "读取图片尺寸 / 解压 ZIP" },
  { key: "MODEL", label: "加载模型", hint: "载入十类鱼种分割权重" },
  { key: "INFER", label: "逐张分割", hint: "逐张实例分割并标注鱼种" },
  { key: "RENDERING", label: "生成标注图", hint: "分割掩码/框 + 鱼种标签" },
  { key: "REPORTING", label: "生成报告", hint: "汇总鱼种、健康与逐张备注" },
];

const TERMINAL = new Set(["SUCCEEDED", "FAILED", "CANCELLED"]);

function stageIndex(stages: readonly StageDefinition[], stage: string | undefined, progress: number): number {
  if (!stage) {
    if (progress >= 96) return 5;
    if (progress >= 90) return 4;
    if (progress >= 6) return 3;
    return 0;
  }
  const index = stages.findIndex((item) => item.key === stage);
  if (index >= 0) return index;
  if (stage === "HEARTBEAT") return 3;
  return 0;
}

/** 照片任务兼容新字段 job.mediaType 与旧链路 parameters.extra.mediaType。 */
function isPhotoJob(job: AnalysisJob | undefined, report: Report | undefined): boolean {
  if (job?.mediaType === "PHOTO" || report?.mediaType === "PHOTO") return true;
  if (job?.parameters?.extra?.mediaType === "PHOTO") return true;
  return (report?.photos?.length ?? 0) > 0;
}

function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/**
 * 分析等待页（/analysis/:jobId）：暗色全屏，3D 鱼群在雪山背景中游动，
 * 下方是真实任务进度条与阶段列表；视频/照片任务共用，按 mediaType 切换文案与计数。
 * 成功后直接给报告入口。
 */
export function AnalysisPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [job, setJob] = useState<AnalysisJob>();
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState<string>();
  const [now, setNow] = useState(() => Date.now());
  const reportRequested = useRef(false);

  const describe = (caught: unknown) =>
    caught instanceof ApiError ? `${caught.code}: ${caught.message}` : "请求失败，请稍后重试";

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    let timer: number | undefined;
    reportRequested.current = false;

    const tick = async () => {
      try {
        const fresh = await apiClient.getAnalysisJob(id);
        if (cancelled) return;
        setJob(fresh);
        setError(undefined);
        if (fresh.status === "SUCCEEDED" && !reportRequested.current) {
          reportRequested.current = true;
          apiClient
            .getReport(id)
            .then((value) => !cancelled && setReport(value))
            .catch(() => void 0);
        }
        if (TERMINAL.has(fresh.status)) {
          window.clearInterval(timer);
        }
      } catch (caught) {
        if (!cancelled) setError(describe(caught));
      }
    };

    void tick();
    timer = window.setInterval(() => void tick(), 2000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [id]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isPhoto = useMemo(() => isPhotoJob(job, report), [job, report]);
  const stages = isPhoto ? PHOTO_STAGES : VIDEO_STAGES;
  const activeStage = useMemo(
    () => stageIndex(stages, job?.progressDetail?.stage, job?.progress ?? 0),
    [stages, job?.progressDetail?.stage, job?.progress],
  );
  const finished = job ? TERMINAL.has(job.status) : false;
  const succeeded = job?.status === "SUCCEEDED";
  const percent = Math.round(job?.progress ?? 0);
  const elapsedMs = useMemo(() => {
    if (!job) return 0;
    const startAt = Date.parse(job.startedAt ?? job.createdAt);
    const endAt = job.finishedAt ? Date.parse(job.finishedAt) : now;
    return Number.isNaN(startAt) ? 0 : Math.max(0, endAt - startAt);
  }, [job, now]);

  /** 视频显示抽帧计数，照片任务显示已处理/总照片数。 */
  const processedFrames = job?.progressDetail?.processedFrames;
  const totalFrames = job?.progressDetail?.totalFrames;
  const counterText = isPhoto
    ? `PHOTOS ${processedFrames ?? "—"}${totalFrames ? ` / ${totalFrames}` : ""}`
    : processedFrames !== undefined
      ? `FRAMES ${processedFrames}${totalFrames ? ` / ${totalFrames}` : ""}`
      : "FRAMES —";

  const topSpecies = useMemo(() => {
    const species = report?.species ?? [];
    return [...species].sort((a, b) => b.count - a.count).slice(0, 3);
  }, [report]);

  if (!id) {
    return (
      <div className="analysis-page">
        <div className="analysis-card">
          <p className="notice error">缺少任务编号</p>
          <Link className="analysis-ghost-button" to="/tasks">
            返回任务列表
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="analysis-page">
      <div className="analysis-veil" aria-hidden="true" />
      <FishSwimCanvas className="analysis-fish" />

      <header className="analysis-top">
        <Link className="analysis-brand" to="/">
          <span className="analysis-brand-dot" />
          Fish Vision
        </Link>
        <div className="analysis-top-right">
          <span className="analysis-job-tag mono">JOB {id.slice(0, 8)}</span>
          <Link className="analysis-ghost-button" to="/tasks">
            返回任务列表
          </Link>
          <a className="analysis-ghost-button" href="/the-sea-we-breathe/">
            返回首页
          </a>
        </div>
      </header>

      <main className="analysis-main">
        <section className="analysis-card" aria-labelledby="analysis-title">
          <p className="analysis-eyebrow">
            {isPhoto ? "AI PHOTO ANALYSIS · PIPELINE" : "AI VIDEO ANALYSIS · PIPELINE"}
          </p>
          <h1 id="analysis-title" className="analysis-title">
            {succeeded
              ? isPhoto
                ? "照片分析完成"
                : "分析完成"
              : job?.status === "FAILED"
                ? isPhoto
                  ? "照片分析失败"
                  : "分析失败"
                : job?.status === "CANCELLED"
                  ? isPhoto
                    ? "照片分析已取消"
                    : "分析已取消"
                  : job?.status === "QUEUED"
                    ? isPhoto
                      ? "照片任务排队中"
                      : "任务排队中"
                    : isPhoto
                      ? "正在逐张分析照片"
                      : "正在分析养殖视频"}
          </h1>
          <p className="analysis-subtitle">
            {succeeded
              ? isPhoto
                ? "逐张分割结果、鱼种统计与标注图已写入报告。"
                : "分割结果、鱼种统计与风险片段已写入报告。"
              : job?.status === "FAILED"
                ? `${job.failureCode ?? "ANALYSIS_FAILED"}${job.failureMessage ? ` · ${job.failureMessage}` : ""}`
                : job?.status === "CANCELLED"
                  ? isPhoto
                    ? "任务已被取消，可以回到照片工作台重新上传。"
                    : "任务已被取消，可以回到工作台重新上传。"
                  : job?.status === "QUEUED"
                    ? "模型服务尚未领取任务；启动 worker 后会立即开始。"
                    : isPhoto
                      ? "模型服务正在逐张处理照片，请保持此页面打开。"
                      : "模型服务正在逐帧处理视频，请保持此页面打开。"}
          </p>

          <div className={`analysis-meter ${succeeded ? "is-success" : ""} ${job?.status === "FAILED" ? "is-error" : ""}`}>
            <div className="analysis-percent">
              <span className="analysis-percent-value">{percent}</span>
              <span className="analysis-percent-sign">%</span>
            </div>
            <div className={`analysis-bar ${job?.status === "QUEUED" ? "is-indeterminate" : ""}`}>
              <span className="analysis-bar-fill" style={{ width: `${Math.min(100, Math.max(percent, 2))}%` }} />
            </div>
            <div className="analysis-meta">
              <span>{job ? statusLabel(job.status) : "加载中…"}</span>
              <span className="mono">{counterText}</span>
              <span className="mono">ELAPSED {formatDuration(elapsedMs)}</span>
            </div>
          </div>

          <ol className="analysis-stages" aria-label="分析阶段">
            {stages.map((stage, index) => {
              const state = succeeded || index < activeStage ? "done" : index === activeStage ? "active" : "idle";
              return (
                <li key={stage.key} className={`analysis-stage is-${state}`}>
                  <span className="analysis-stage-dot" aria-hidden="true" />
                  <span className="analysis-stage-text">
                    <strong>{stage.label}</strong>
                    <small>{stage.hint}</small>
                  </span>
                </li>
              );
            })}
          </ol>

          {error && <p className="analysis-note is-error">{error}</p>}

          {succeeded && (
            <div className="analysis-result">
              <div className="analysis-result-grid">
                <div>
                  <span>{isPhoto ? "平均每张鱼数" : "平均单帧鱼数"}</span>
                  <strong>{report?.counts.averageFishPerFrame !== undefined ? report.counts.averageFishPerFrame.toFixed(2) : "—"}</strong>
                </div>
                <div>
                  <span>{isPhoto ? "照片数" : "抽帧数"}</span>
                  <strong>
                    {isPhoto
                      ? report?.photos?.length ?? job?.progressDetail?.totalFrames ?? "—"
                      : job?.progressDetail?.totalFrames ?? "—"}
                  </strong>
                </div>
                <div>
                  <span>主要鱼种</span>
                  <strong>{topSpecies.length > 0 ? topSpecies.map((item) => item.label).join(" / ") : "—"}</strong>
                </div>
                {report?.size.averageRelativeLength !== undefined && (
                  <div>
                    <span>平均相对长边</span>
                    <strong>{(report.size.averageRelativeLength * 100).toFixed(1)}%</strong>
                  </div>
                )}
                <div>
                  <span>不确定检测</span>
                  <strong>{report?.health ? report.health.uncertain : "—"}</strong>
                </div>
              </div>
              <div className="analysis-actions">
                <Link className="analysis-primary-button" to={`/tasks/${id}`}>
                  查看完整报告
                </Link>
                <Link className="analysis-ghost-button" to="/records">
                  打开记录脊柱
                </Link>
                <Link className="analysis-ghost-button" to={isPhoto ? "/photos" : "/upload"}>
                  {isPhoto ? "继续上传照片" : "继续上传"}
                </Link>
              </div>
            </div>
          )}

          {!succeeded && finished && (
            <div className="analysis-actions">
              <Link className="analysis-primary-button" to={isPhoto ? "/photos" : "/upload"}>
                {isPhoto ? "重新上传照片" : "重新上传视频"}
              </Link>
              <Link className="analysis-ghost-button" to={`/tasks/${id}`}>
                查看任务详情
              </Link>
            </div>
          )}
        </section>
      </main>

      <footer className="analysis-footer">
        <span className="mono">任务创建于 {job ? formatDateTime(job.createdAt) : "—"}</span>
        <span className="mono">
          MODEL {job?.modelVersion && job.modelVersion !== "default" ? job.modelVersion : "seg-002-fish10"} · ATTEMPT {job?.attemptCount ?? 0}
        </span>
      </footer>
    </div>
  );
}
