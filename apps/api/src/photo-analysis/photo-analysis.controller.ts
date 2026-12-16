import {
  Body,
  Controller,
  Post,
  UploadedFiles,
  UseFilters,
  UseInterceptors,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { z } from "zod";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { CurrentUser } from "../auth/current-user.decorator.js";
import { parseOrThrow } from "../common/api-error.js";
import { decodeOriginalName } from "../common/multipart.js";
import { PhotoAnalysisService } from "./photo-analysis.service.js";
import { PHOTO_BATCH_MAX_FILES, type PhotoBatchUploadFile } from "./photo-batch.js";
import { photoMulterOptions } from "./photo-batch-upload.js";
import { PhotoBatchUploadExceptionFilter } from "./photo-batch-upload.filter.js";

const PhotoBatchUploadBodySchema = z.object({
  /** 可选：归属于当前用户的养殖场。 */
  farmId: z.string().trim().min(1).optional(),
  /** 可选：指定分割模型版本（name:version）；不传则用默认生产模型。 */
  modelVersion: z.string().trim().min(1).max(128).optional(),
});

@Controller("photo-analysis")
@UseFilters(PhotoBatchUploadExceptionFilter)
export class PhotoAnalysisController {
  constructor(private readonly photoAnalysisService: PhotoAnalysisService) {}

  /**
   * 上传 1~50 张照片或一个 ZIP：文件先落 STORAGE_DIR/tmp，
   * 服务层校验后移动到 batch 目录并写 manifest，再建资产和分析任务。
   */
  @Post()
  @UseInterceptors(FilesInterceptor("files", PHOTO_BATCH_MAX_FILES, photoMulterOptions()))
  create(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
    @Body() body: unknown,
  ) {
    const { farmId, modelVersion } = parseOrThrow(PhotoBatchUploadBodySchema, body ?? {});
    const uploads: PhotoBatchUploadFile[] = (files ?? []).map((file) => ({
      originalName: decodeOriginalName(file.originalname),
      mimeType: file.mimetype,
      sizeBytes: file.size,
      absolutePath: file.path,
    }));
    return this.photoAnalysisService.createBatch(user.id, uploads, farmId, modelVersion);
  }
}
