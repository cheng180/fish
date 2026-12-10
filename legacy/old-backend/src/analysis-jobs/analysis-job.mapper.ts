import type { AnalysisJob, AnalysisJobParameters, MediaType } from "@fish/contracts";
import type { AnalysisJobEntity } from "./analysis-job.entity.js";

/**
 * mediaType 不由独立列存储：照片任务创建时写 parameters.extra.mediaType = "PHOTO"，
 * 这里从参数快照派生，只接受契约里的 PHOTO / VIDEO，脏数据按未设置处理。
 */
function deriveMediaType(parameters: Record<string, unknown> | null): MediaType | undefined {
  const extra = parameters?.extra;
  if (!extra || typeof extra !== "object") return undefined;
  const value = (extra as Record<string, unknown>).mediaType;
  return value === "PHOTO" || value === "VIDEO" ? value : undefined;
}

export function toAnalysisJob(entity: AnalysisJobEntity): AnalysisJob {
  const mediaType = deriveMediaType(entity.parameters as Record<string, unknown> | null);
  return {
    id: entity.id,
    ownerId: entity.ownerId,
    videoId: entity.videoId,
    modelVersion: entity.modelVersion,
    status: entity.status,
    progress: entity.progress,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
    attemptCount: entity.attemptCount,
    ...(mediaType ? { mediaType } : {}),
    ...(entity.parameters ? { parameters: entity.parameters as AnalysisJobParameters } : {}),
    ...(entity.progressStage
      ? {
          progressDetail: {
            stage: entity.progressStage,
            percent: entity.progress,
            updatedAt: entity.updatedAt.toISOString(),
            ...(entity.processedFrames !== null ? { processedFrames: entity.processedFrames } : {}),
            ...(entity.totalFrames !== null ? { totalFrames: entity.totalFrames } : {}),
          },
        }
      : {}),
    ...(entity.currentAttemptId ? { currentAttemptId: entity.currentAttemptId } : {}),
    ...(entity.startedAt ? { startedAt: entity.startedAt.toISOString() } : {}),
    ...(entity.finishedAt ? { finishedAt: entity.finishedAt.toISOString() } : {}),
    ...(entity.failureCode ? { failureCode: entity.failureCode } : {}),
    ...(entity.failureMessage ? { failureMessage: entity.failureMessage } : {}),
    ...(entity.retryOfJobId ? { retryOfJobId: entity.retryOfJobId } : {}),
  };
}
