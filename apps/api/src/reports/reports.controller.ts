import { Controller, Get, Param, Res, StreamableFile } from "@nestjs/common";
import type { Response } from "express";
import { createReadStream } from "node:fs";
import { extname } from "node:path";
import { CurrentUser } from "../auth/current-user.decorator.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { badRequest, notFound } from "../common/api-error.js";
import { AnalysisJobsService } from "../analysis-jobs/analysis-jobs.service.js";
import { StorageService } from "../videos/storage.service.js";
import { ReportsService } from "./reports.service.js";

/** 标注图只允许安全 basename：不含斜杠、不出现 `..`，且必须带图片扩展名。 */
const RESULT_PHOTO_NAME_PATTERN = /^[A-Za-z0-9._-]+$/;
const RESULT_PHOTO_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const RESULT_PHOTO_MIME_BY_EXTENSION: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

@Controller("analysis-jobs")
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly jobsService: AnalysisJobsService,
    private readonly storage: StorageService,
  ) {}

  /** 只有任务可见的人才能拿报告；权限统一走任务归属校验。 */
  @Get(":id/report")
  async get(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    await this.jobsService.getForUser(id, user);
    return this.reportsService.getByJobId(id);
  }

  /**
   * 照片任务的逐张标注图。
   * worker 把文件写到 `results/<jobId>/<currentAttemptId>/photos/<name>`，
   * 报告里的 `photos[].annotatedImageKey` 存的是纯文件名（如 `0001.jpg`），
   * 前端带 Bearer 取 blob，不暴露服务器绝对路径。
   */
  @Get(":id/result-photo/:name")
  async resultPhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Param("name") name: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    // 任务归属校验：普通用户只能看自己的任务，管理员可以看全部。
    const job = await this.jobsService.getForUser(id, user);
    this.assertResultPhotoName(name);
    if (!job.currentAttemptId) {
      throw notFound("该任务还没有生成照片结果");
    }

    const storageKey = [
      this.storage.buildResultPrefix(job.id, job.currentAttemptId),
      "photos",
      name,
    ].join("/");
    const absolutePath = this.storage.resolveKey(storageKey);
    if (!(await this.storage.exists(absolutePath))) {
      throw notFound("标注图不存在");
    }

    response.setHeader(
      "Content-Type",
      RESULT_PHOTO_MIME_BY_EXTENSION[extname(name).toLowerCase()] ?? "application/octet-stream",
    );
    response.setHeader("Content-Length", String(await this.storage.fileSize(absolutePath)));
    response.setHeader("Cache-Control", "private, max-age=60");
    return new StreamableFile(createReadStream(absolutePath));
  }

  private assertResultPhotoName(name: string): void {
    if (!RESULT_PHOTO_NAME_PATTERN.test(name) || name.includes("..")) {
      throw badRequest("INVALID_FILE_NAME", "非法的标注图文件名");
    }
    if (!RESULT_PHOTO_EXTENSIONS.has(extname(name).toLowerCase())) {
      throw badRequest("INVALID_FILE_NAME", "标注图必须是 .jpg / .jpeg / .png / .webp 文件");
    }
  }
}
