import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
} from "@nestjs/common";
import type { Response } from "express";
import { CurrentUser } from "../auth/current-user.decorator.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { notFound } from "../common/api-error.js";
import { streamVideo } from "../common/stream-file.js";
import { StorageService } from "../videos/storage.service.js";
import { AnalysisJobsService } from "./analysis-jobs.service.js";

@Controller("analysis-jobs")
export class AnalysisJobsController {
  constructor(
    private readonly jobsService: AnalysisJobsService,
    private readonly storage: StorageService,
  ) {}

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) {
    return this.jobsService.create(user.id, body);
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: unknown) {
    return this.jobsService.listForUser(user, query);
  }

  @Get(":id")
  get(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.jobsService.getForUser(id, user);
  }

  @Get(":id/attempts")
  attempts(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.jobsService.listAttempts(id, user);
  }

  /** 用户只能取消自己的排队任务；运行中任务交给管理员。 */
  @Post(":id/cancel")
  cancel(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.jobsService.cancelByUser(id, user);
  }

  /**
   * 带标注结果视频：只按当前 attempt 的产物目录下发，原始视频不会被覆盖。
   * 文件不存在时明确返回 RESULT_VIDEO_NOT_READY，不拿原始视频冒充结果。
   */
  @Get(":id/result-video")
  async resultVideo(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Headers("range") range: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const job = await this.jobsService.getForUser(id, user);
    if (!job.currentAttemptId) {
      throw notFound("该任务还没有处理记录");
    }

    const key = [this.storage.buildResultPrefix(job.id, job.currentAttemptId), "overlay.mp4"].join("/");
    const absolutePath = this.storage.resolveKey(key);
    if (!(await this.storage.exists(absolutePath))) {
      throw notFound("结果视频尚未生成，等待模型服务产出 overlay.mp4");
    }

    return streamVideo(response, {
      absolutePath,
      size: await this.storage.fileSize(absolutePath),
      mimeType: "video/mp4",
      range,
    });
  }
}
