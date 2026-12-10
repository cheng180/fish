import { Injectable, Logger, Optional } from "@nestjs/common";
import { DataSource } from "typeorm";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  PHOTO_BATCH_MIME,
  WorkerJobPayloadSchema,
  WorkerPhotoFileSchema,
  type WorkerJobPayload,
  type WorkerPhotoFile,
  type WorkerProgressRequest,
  type WorkerResultRequest,
  type WorkerProbeRequest,
} from "@fish/contracts";
import { conflict } from "../common/api-error.js";
import { loadEnv } from "../config/env.js";
import { AnalysisJobsService } from "../analysis-jobs/analysis-jobs.service.js";
import { ReportsService } from "../reports/reports.service.js";
import { StorageService } from "../videos/storage.service.js";
import { VideosService } from "../videos/videos.service.js";

type QueuedJobRow = {
  id: string;
  video_id: string;
  model_version: string;
  parameters: string | Record<string, unknown> | null;
  attempt_count: number;
};

type VideoRow = {
  id: string;
  file_name: string;
  size_bytes: string | number;
  storage_key: string;
  mime_type: string | null;
};

/**
 * 视频处理专门走“Python worker + MySQL 任务表”：
 * - 领取任务用 `FOR UPDATE SKIP LOCKED`，多 worker 并发不会重复处理；
 * - 每次领取生成独立 attempt，结果按 attempt 幂等，重试不覆盖历史结果；
 * - 心跳超时（租约过期）的任务在下一次领取时自动回收为 FAILED，交给管理员重试。
 * 后端只做编排，不内嵌 FFmpeg/PyTorch。
 */
@Injectable()
export class WorkerService {
  private readonly logger = new Logger(WorkerService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly jobsService: AnalysisJobsService,
    private readonly videosService: VideosService,
    private readonly reportsService: ReportsService,
    // 照片批次要读 manifest；可选注入是为了兼容既有单测的 4 参构造（正常由 VideosModule 提供）。
    @Optional() private readonly storage?: StorageService,
  ) {}

  async claim(workerId: string, limit: number): Promise<WorkerJobPayload[]> {
    const leaseMs = loadEnv().workerLeaseSeconds * 1000;
    return this.dataSource.transaction(async (manager) => {
      const now = new Date();
      await this.reclaimExpired(manager, now);

      const rows: QueuedJobRow[] = await manager.query(
        `SELECT id, video_id, model_version, parameters, attempt_count
           FROM analysis_jobs
          WHERE status = 'QUEUED'
          ORDER BY created_at ASC
          LIMIT ${Math.trunc(limit)}
          FOR UPDATE SKIP LOCKED`,
      );

      const payloads: WorkerJobPayload[] = [];
      for (const row of rows) {
        const attemptId = randomUUID();
        const attemptNo = Number(row.attempt_count) + 1;
        const leaseExpiresAt = new Date(now.getTime() + leaseMs);

        await manager.query(
          `INSERT INTO job_attempts
             (id, job_id, attempt_no, status, worker_id, claimed_at, heartbeat_at, lease_expires_at)
           VALUES (?, ?, ?, 'RUNNING', ?, ?, ?, ?)`,
          [attemptId, row.id, attemptNo, workerId, now, now, leaseExpiresAt],
        );
        await manager.query(
          `UPDATE analysis_jobs
              SET status = 'RUNNING', attempt_count = ?, current_attempt_id = ?,
                  progress_stage = 'STARTING', started_at = COALESCE(started_at, ?), lease_expires_at = ?
            WHERE id = ?`,
          [attemptNo, attemptId, now, leaseExpiresAt, row.id],
        );

        const videoRows: VideoRow[] = await manager.query(
          `SELECT id, file_name, size_bytes, storage_key, mime_type FROM videos WHERE id = ?`,
          [row.video_id],
        );
        const video = videoRows[0];
        if (!video) {
          await manager.query(
            `UPDATE analysis_jobs SET status = 'FAILED', failure_code = 'VIDEO_MISSING',
                    failure_message = '视频记录不存在', finished_at = ? WHERE id = ?`,
            [now, row.id],
          );
          continue;
        }
        await manager.query(`UPDATE videos SET status = 'PROCESSING' WHERE id = ?`, [video.id]);

        const payload: WorkerJobPayload = {
          jobId: row.id,
          attemptId,
          attemptNo,
          modelVersion: row.model_version,
          // mysql2 对 JSON 列可能返回对象，也可能返回字符串，两种都兼容。
          ...(row.parameters
            ? {
                parameters:
                  typeof row.parameters === "string" ? JSON.parse(row.parameters) : row.parameters,
              }
            : {}),
          video: {
            videoId: video.id,
            fileName: video.file_name,
            sizeBytes: Number(video.size_bytes),
            storageKey: video.storage_key,
          },
          leaseExpiresAt: leaseExpiresAt.toISOString(),
        };

        // 照片批次：videos.storage_key 指向 manifest.json，按清单展开 photos；视频任务保持原协议。
        if (video.mime_type === PHOTO_BATCH_MIME) {
          const photos = await this.readPhotoBatchManifest(video.storage_key);
          if (!photos) {
            await this.failPhotoBatchClaim(manager, {
              jobId: row.id,
              attemptId,
              videoId: video.id,
              now,
            });
            continue;
          }
          payloads.push(
            WorkerJobPayloadSchema.parse({ ...payload, mediaType: "PHOTO", photos }),
          );
          continue;
        }

        payloads.push(payload);
      }
      return payloads;
    });
  }

  /**
   * 读取照片批次 manifest：约定是文件数组，每项 fileName/storageKey/mimeType/sizeBytes。
   * 兼容外层包了 `{ files: [...] }` 的写法；为空或格式非法返回 null，由调用方把任务置为失败。
   */
  private async readPhotoBatchManifest(storageKey: string): Promise<WorkerPhotoFile[] | null> {
    if (!this.storage) return null;
    try {
      const raw = await readFile(this.storage.resolveKey(storageKey), "utf8");
      const parsed: unknown = JSON.parse(raw);
      let entries: unknown[] | null = null;
      if (Array.isArray(parsed)) {
        entries = parsed;
      } else if (
        parsed !== null &&
        typeof parsed === "object" &&
        Array.isArray((parsed as { files?: unknown }).files)
      ) {
        entries = (parsed as { files: unknown[] }).files;
      }
      if (!entries || entries.length === 0) return null;

      const photos: WorkerPhotoFile[] = [];
      for (const entry of entries) {
        const result = WorkerPhotoFileSchema.safeParse(entry);
        if (!result.success) return null;
        photos.push(result.data);
      }
      return photos;
    } catch (error) {
      this.logger.warn(`照片批次 manifest 读取失败 ${storageKey}: ${String(error)}`);
      return null;
    }
  }

  /** manifest 缺失/损坏：领取阶段就把任务置失败，避免 worker 拿到空 payload 空跑。 */
  private async failPhotoBatchClaim(
    manager: { query: (sql: string, params?: unknown[]) => Promise<unknown> },
    input: { jobId: string; attemptId: string; videoId: string; now: Date },
  ) {
    const { jobId, attemptId, videoId, now } = input;
    await manager.query(
      `UPDATE job_attempts
          SET status = 'FAILED', error_code = 'PHOTO_MANIFEST_INVALID',
              error_message = '照片批次清单缺失或损坏', finished_at = ?
        WHERE id = ?`,
      [now, attemptId],
    );
    await manager.query(
      `UPDATE analysis_jobs
          SET status = 'FAILED', progress_stage = 'FAILED',
              failure_code = 'PHOTO_MANIFEST_INVALID', failure_message = '照片批次清单缺失或损坏',
              finished_at = ?, lease_expires_at = NULL
        WHERE id = ?`,
      [now, jobId],
    );
    await manager.query(`UPDATE videos SET status = 'FAILED' WHERE id = ?`, [videoId]);
  }

  /** 租约过期的任务回收：标记失败，允许管理员重试产生新任务。 */
  private async reclaimExpired(manager: { query: (sql: string, params?: unknown[]) => Promise<unknown> }, now: Date) {
    await manager.query(
      `UPDATE job_attempts a
         JOIN analysis_jobs j ON a.id = j.current_attempt_id
          SET a.status = 'FAILED', a.error_code = 'LEASE_EXPIRED',
              a.error_message = 'worker 心跳超时', a.finished_at = ?
        WHERE a.status = 'RUNNING' AND j.lease_expires_at IS NOT NULL AND j.lease_expires_at < ?`,
      [now, now],
    );
    await manager.query(
      `UPDATE analysis_jobs
          SET status = 'FAILED', progress_stage = 'FAILED',
              failure_code = 'LEASE_EXPIRED', failure_message = 'worker 心跳超时，任务已回收',
              finished_at = ?, lease_expires_at = NULL
        WHERE status = 'RUNNING' AND lease_expires_at IS NOT NULL AND lease_expires_at < ?`,
      [now, now],
    );
  }

  async probe(request: WorkerProbeRequest) {
    const attempt = await this.requireAttempt(request.attemptId);
    const job = await this.jobsService.getEntityOrFail(attempt.jobId);
    await this.videosService.applyProbe(job.videoId, request.metadata);
    return { ok: true };
  }

  async progress(jobId: string, request: WorkerProgressRequest) {
    const job = await this.jobsService.getEntityOrFail(jobId);
    if (job.currentAttemptId !== request.attemptId) {
      throw conflict("ATTEMPT_CONFLICT", "该任务已被其他 attempt 接管");
    }

    const leaseMs = loadEnv().workerLeaseSeconds * 1000;
    const leaseExpiresAt = new Date(Date.now() + leaseMs);
    await this.dataSource.query(
      `UPDATE job_attempts SET heartbeat_at = ?, lease_expires_at = ? WHERE id = ?`,
      [new Date(), leaseExpiresAt, request.attemptId],
    );
    await this.dataSource.query(
      `UPDATE analysis_jobs SET lease_expires_at = ? WHERE id = ?`,
      [leaseExpiresAt, jobId],
    );

    if (!request.heartbeatOnly) {
      await this.jobsService.updateProgress(jobId, {
        stage: request.stage,
        percent: request.percent,
        ...(request.processedFrames !== undefined ? { processedFrames: request.processedFrames } : {}),
        ...(request.totalFrames !== undefined ? { totalFrames: request.totalFrames } : {}),
      });
    }
    return { ok: true };
  }

  /** 结果提交：状态 + 报告一起落库；同 attempt 重复提交幂等。 */
  async result(jobId: string, request: WorkerResultRequest) {
    const job = await this.jobsService.getEntityOrFail(jobId);
    if (job.currentAttemptId !== request.attemptId) {
      throw conflict("ATTEMPT_CONFLICT", "该任务已被其他 attempt 接管");
    }
    if (["SUCCEEDED", "FAILED", "CANCELLED"].includes(job.status)) {
      return { ok: true, idempotent: true };
    }

    if (request.status === "SUCCEEDED") {
      if (!request.report) {
        throw conflict("REPORT_REQUIRED", "成功结果必须携带结构化报告");
      }
      await this.reportsService.save({
        jobId,
        attemptId: request.attemptId,
        videoId: job.videoId,
        report: request.report,
      });
      await this.jobsService.finish(jobId, { status: "SUCCEEDED" });
      await this.videosService.markStatus(job.videoId, "READY");
    } else {
      await this.jobsService.finish(jobId, {
        status: "FAILED",
        failureCode: request.errorCode ?? "WORKER_FAILED",
        failureMessage: request.errorMessage ?? "模型服务处理失败",
      });
      await this.videosService.markStatus(job.videoId, "UPLOADED");
    }

    await this.dataSource.query(
      `UPDATE job_attempts SET status = ?, finished_at = ?, error_code = ?, error_message = ? WHERE id = ?`,
      [
        request.status,
        new Date(),
        request.errorCode ?? null,
        request.errorMessage ?? null,
        request.attemptId,
      ],
    );
    this.logger.log(`任务 ${jobId} 结果已落库：${request.status}`);
    return { ok: true };
  }

  private async requireAttempt(attemptId: string) {
    const rows: { job_id: string }[] = await this.dataSource.query(
      `SELECT job_id FROM job_attempts WHERE id = ?`,
      [attemptId],
    );
    const row = rows[0];
    if (!row) throw conflict("ATTEMPT_CONFLICT", "attempt 不存在");
    return { jobId: row.job_id };
  }
}
