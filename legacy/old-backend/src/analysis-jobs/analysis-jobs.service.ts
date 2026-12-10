import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { In, Repository } from "typeorm";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import {
  AnalysisJobCreateSchema,
  AnalysisJobListQuerySchema,
  type AnalysisJob,
  type AnalysisJobCreateRequest,
  type AnalysisJobListQuery,
  type AnalysisJobStatus,
} from "@fish/contracts";
import { badRequest, conflict, forbidden, notFound, parseOrThrow } from "../common/api-error.js";
import { ModelVersionsService } from "../model-versions/model-versions.service.js";
import { VideosService } from "../videos/videos.service.js";
import { AnalysisJobEntity } from "./analysis-job.entity.js";
import { JobAttemptEntity } from "./job-attempt.entity.js";
import { toAnalysisJob } from "./analysis-job.mapper.js";

/** 合法状态流转表；非法流转一律 409，避免状态机被绕过。 */
const ALLOWED_TRANSITIONS: Record<AnalysisJobStatus, AnalysisJobStatus[]> = {
  CREATED: ["QUEUED", "CANCELLED"],
  QUEUED: ["RUNNING", "CANCELLED"],
  RUNNING: ["SUCCEEDED", "FAILED", "CANCELLED"],
  SUCCEEDED: [],
  FAILED: [],
  CANCELLED: [],
};

@Injectable()
export class AnalysisJobsService {
  constructor(
    @InjectRepository(AnalysisJobEntity) private readonly jobs: Repository<AnalysisJobEntity>,
    @InjectRepository(JobAttemptEntity) private readonly attempts: Repository<JobAttemptEntity>,
    private readonly videosService: VideosService,
    private readonly modelVersions: ModelVersionsService,
  ) {}

  async create(ownerId: string, input: unknown): Promise<AnalysisJob> {
    const request: AnalysisJobCreateRequest = parseOrThrow(AnalysisJobCreateSchema, input);
    const video = await this.videosService.getOwnedEntity(request.videoId, ownerId);
    if (video.status === "FAILED") {
      throw badRequest("VIDEO_NOT_READY", "视频不可用，请重新上传");
    }

    const modelVersion = await this.modelVersions.resolveModelVersion(request.modelVersion);
    const job = this.jobs.create({
      id: randomUUID(),
      ownerId,
      videoId: video.id,
      modelVersion,
      status: "QUEUED",
      progress: 0,
      progressStage: "QUEUED",
      processedFrames: null,
      totalFrames: null,
      parameters: request.parameters ?? null,
      attemptCount: 0,
      currentAttemptId: null,
      leaseExpiresAt: null,
      startedAt: null,
      finishedAt: null,
      failureCode: null,
      failureMessage: null,
      retryOfJobId: null,
    });
    await this.jobs.insert(job);
    return toAnalysisJob(job);
  }

  async listForUser(user: AuthenticatedUser, query: unknown) {
    const parsed: AnalysisJobListQuery = parseOrThrow(AnalysisJobListQuerySchema, query);
    return this.list({ ownerId: user.role === "ADMIN" ? undefined : user.id, query: parsed });
  }

  async listForAdmin(query: unknown, ownerId?: string) {
    const parsed: AnalysisJobListQuery = parseOrThrow(AnalysisJobListQuerySchema, query);
    return this.list({ ownerId, query: parsed });
  }

  private async list(input: { ownerId?: string; query: AnalysisJobListQuery }) {
    const where = {
      ...(input.ownerId ? { ownerId: input.ownerId } : {}),
      ...(input.query.status ? { status: input.query.status } : {}),
      ...(input.query.videoId ? { videoId: input.query.videoId } : {}),
    };
    const [rows, total] = await this.jobs.findAndCount({
      where,
      order: { createdAt: "DESC" },
      skip: (input.query.page - 1) * input.query.pageSize,
      take: input.query.pageSize,
    });
    return {
      items: rows.map(toAnalysisJob),
      page: input.query.page,
      pageSize: input.query.pageSize,
      total,
    };
  }

  async getEntityOrFail(id: string): Promise<AnalysisJobEntity> {
    const job = await this.jobs.findOne({ where: { id } });
    if (!job) throw notFound("分析任务不存在");
    return job;
  }

  async getForUser(id: string, user: AuthenticatedUser): Promise<AnalysisJob> {
    const job = await this.getEntityOrFail(id);
    if (user.role !== "ADMIN" && job.ownerId !== user.id) {
      throw forbidden("无权访问该任务");
    }
    return toAnalysisJob(job);
  }

  async listAttempts(jobId: string, user: AuthenticatedUser) {
    const job = await this.getEntityOrFail(jobId);
    if (user.role !== "ADMIN" && job.ownerId !== user.id) {
      throw forbidden("无权访问该任务");
    }
    const rows = await this.attempts.find({ where: { jobId }, order: { attemptNo: "ASC" } });
    return {
      items: rows.map((row) => ({
        id: row.id,
        jobId: row.jobId,
        attemptNo: row.attemptNo,
        status: row.status,
        ...(row.workerId ? { workerId: row.workerId } : {}),
        ...(row.claimedAt ? { claimedAt: row.claimedAt.toISOString() } : {}),
        ...(row.heartbeatAt ? { heartbeatAt: row.heartbeatAt.toISOString() } : {}),
        ...(row.finishedAt ? { finishedAt: row.finishedAt.toISOString() } : {}),
        ...(row.errorCode ? { errorCode: row.errorCode } : {}),
        ...(row.errorMessage ? { errorMessage: row.errorMessage } : {}),
      })),
    };
  }

  /** 用户取消排队中的任务；运行中任务只能由管理员取消。 */
  async cancelByUser(jobId: string, user: AuthenticatedUser) {
    const job = await this.getEntityOrFail(jobId);
    if (job.ownerId !== user.id) throw forbidden("无权操作该任务");
    if (job.status === "RUNNING") {
      throw conflict("INVALID_JOB_STATE", "任务正在处理中，请联系管理员取消");
    }
    return this.cancel(job);
  }

  async cancelByAdmin(jobId: string) {
    return this.cancel(await this.getEntityOrFail(jobId));
  }

  private async cancel(job: AnalysisJobEntity) {
    this.assertTransition(job.status, "CANCELLED");
    await this.jobs.update(
      { id: job.id },
      {
        status: "CANCELLED",
        progressStage: "CANCELLED",
        finishedAt: new Date(),
        leaseExpiresAt: null,
      },
    );
    if (job.currentAttemptId) {
      await this.attempts.update(
        { id: job.currentAttemptId, status: "RUNNING" },
        { status: "CANCELLED", finishedAt: new Date() },
      );
    }
    await this.videosService.markStatus(job.videoId, "UPLOADED");
    return toAnalysisJob(await this.getEntityOrFail(job.id));
  }

  /** 管理侧重试：新任务编号 + 独立 attempt，绝不覆盖历史结果。 */
  async retryByAdmin(jobId: string): Promise<AnalysisJob> {
    const original = await this.getEntityOrFail(jobId);
    if (!["FAILED", "CANCELLED"].includes(original.status)) {
      throw conflict("INVALID_JOB_STATE", "只有失败或已取消的任务可以重试");
    }
    const retry = this.jobs.create({
      id: randomUUID(),
      ownerId: original.ownerId,
      videoId: original.videoId,
      modelVersion: original.modelVersion,
      status: "QUEUED",
      progress: 0,
      progressStage: "QUEUED",
      processedFrames: null,
      totalFrames: null,
      parameters: original.parameters,
      attemptCount: 0,
      currentAttemptId: null,
      leaseExpiresAt: null,
      startedAt: null,
      finishedAt: null,
      failureCode: null,
      failureMessage: null,
      retryOfJobId: original.id,
    });
    await this.jobs.insert(retry);
    return toAnalysisJob(retry);
  }

  assertTransition(current: AnalysisJobStatus, next: AnalysisJobStatus) {
    if (!ALLOWED_TRANSITIONS[current].includes(next)) {
      throw conflict("INVALID_JOB_STATE", `任务当前状态 ${current} 不能流转到 ${next}`);
    }
  }

  /** worker 领取任务后的状态推进（内部调用，不对外开放）。 */
  async markRunning(job: AnalysisJobEntity, attemptId: string, leaseExpiresAt: Date) {
    await this.jobs.update(
      { id: job.id },
      {
        status: "RUNNING",
        progressStage: "STARTING",
        currentAttemptId: attemptId,
        leaseExpiresAt,
        startedAt: new Date(),
      },
    );
    await this.videosService.markStatus(job.videoId, "PROCESSING");
  }

  findQueued(limit: number) {
    return this.jobs.find({
      where: { status: In(["QUEUED"]) },
      order: { createdAt: "ASC" },
      take: limit,
    });
  }

  /** worker 进度/心跳上报；只对 RUNNING 中的任务生效。 */
  async updateProgress(
    jobId: string,
    input: {
      stage: string;
      percent: number;
      processedFrames?: number;
      totalFrames?: number;
    },
  ) {
    await this.jobs.update(
      { id: jobId },
      {
        progress: Math.round(input.percent),
        progressStage: input.stage,
        ...(input.processedFrames !== undefined ? { processedFrames: input.processedFrames } : {}),
        ...(input.totalFrames !== undefined ? { totalFrames: input.totalFrames } : {}),
      },
    );
  }

  async finish(
    jobId: string,
    input: {
      status: "SUCCEEDED" | "FAILED" | "CANCELLED";
      failureCode?: string;
      failureMessage?: string;
    },
  ) {
    await this.jobs.update(
      { id: jobId },
      {
        ...(input.status === "SUCCEEDED" ? { progress: 100 } : {}),
        status: input.status,
        progressStage: input.status,
        finishedAt: new Date(),
        leaseExpiresAt: null,
        failureCode: input.failureCode ?? null,
        failureMessage: input.failureMessage ?? null,
      },
    );
  }
}
