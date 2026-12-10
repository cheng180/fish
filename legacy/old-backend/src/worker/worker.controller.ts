import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Res,
  StreamableFile,
} from "@nestjs/common";
import type { Response } from "express";
import { createReadStream } from "node:fs";
import {
  WorkerClaimRequestSchema,
  WorkerProbeRequestSchema,
  WorkerProgressRequestSchema,
  WorkerResultRequestSchema,
  type WorkerJobPayload,
} from "@fish/contracts";
import { forbidden, parseOrThrow } from "../common/api-error.js";
import { Public } from "../auth/public.decorator.js";
import { loadEnv } from "../config/env.js";
import { AnalysisJobsService } from "../analysis-jobs/analysis-jobs.service.js";
import { StorageService } from "../videos/storage.service.js";
import { VideosService } from "../videos/videos.service.js";
import { WorkerService } from "./worker.service.js";

/**
 * 模型服务（Python worker）内部接口：用 X-Worker-Token 鉴权，不是用户 JWT。
 * 流程：claim → probe/progress（心跳） → result。
 * 整类标 @Public() 跳过用户 JWT guard，鉴权由 assertWorkerToken 单独完成。
 */
@Public()
@Controller("internal/worker")
export class WorkerController {
  constructor(
    private readonly workerService: WorkerService,
    private readonly jobsService: AnalysisJobsService,
    private readonly videosService: VideosService,
    private readonly storage: StorageService,
  ) {}

  @Post("jobs/claim")
  async claim(
    @Headers("x-worker-token") token: string | undefined,
    @Body() body: unknown,
  ): Promise<{ jobs: WorkerJobPayload[] }> {
    this.assertWorkerToken(token);
    const request = parseOrThrow(WorkerClaimRequestSchema, body);
    return { jobs: await this.workerService.claim(request.workerId, request.limit) };
  }

  /** worker 用 FFprobe 探测的音视频参数，后端不自己猜。 */
  @Post("videos/probe")
  async probe(@Headers("x-worker-token") token: string | undefined, @Body() body: unknown) {
    this.assertWorkerToken(token);
    return this.workerService.probe(parseOrThrow(WorkerProbeRequestSchema, body));
  }

  @Post("jobs/:jobId/progress")
  progress(
    @Headers("x-worker-token") token: string | undefined,
    @Param("jobId") jobId: string,
    @Body() body: unknown,
  ) {
    this.assertWorkerToken(token);
    return this.workerService.progress(jobId, parseOrThrow(WorkerProgressRequestSchema, body));
  }

  @Post("jobs/:jobId/result")
  result(
    @Headers("x-worker-token") token: string | undefined,
    @Param("jobId") jobId: string,
    @Body() body: unknown,
  ) {
    this.assertWorkerToken(token);
    return this.workerService.result(jobId, parseOrThrow(WorkerResultRequestSchema, body));
  }

  /** 结果视频下发：worker 只按当前 attempt 读取自己的产物，不暴露绝对路径。 */
  @Get("jobs/:jobId/artifacts/:name")
  async artifact(
    @Headers("x-worker-token") token: string | undefined,
    @Param("jobId") jobId: string,
    @Param("name") name: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertWorkerToken(token);
    const job = await this.jobsService.getEntityOrFail(jobId);
    if (!job.currentAttemptId) {
      throw forbidden("任务没有进行中的 attempt");
    }
    const key = [this.storage.buildResultPrefix(job.id, job.currentAttemptId), name].join("/");
    const absolutePath = this.storage.resolveKey(key);
    const size = await this.storage.fileSize(absolutePath);
    response.setHeader("Content-Type", "video/mp4");
    response.setHeader("Content-Length", String(size));
    return new StreamableFile(createReadStream(absolutePath));
  }

  private assertWorkerToken(token: string | undefined) {
    if (!token || token !== loadEnv().workerToken) {
      throw forbidden("worker token 无效");
    }
  }
}
