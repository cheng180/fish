import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  type ExceptionFilter,
  HttpStatus,
  PayloadTooLargeException,
} from "@nestjs/common";
import { AppExceptionFilter } from "../common/app-exception.filter.js";
import {
  PHOTO_BATCH_MAX_FILE_BYTES,
  PHOTO_BATCH_MAX_FILES,
  PHOTO_BATCH_MAX_TOTAL_BYTES,
} from "./photo-batch.js";

/**
 * multer 的上传限制错误在 Nest 11 里已经被包装成 HttpException：
 * - 单文件超过 25MB → PayloadTooLargeException（413）；
 * - 文件数超过 50 → BadRequestException("Unexpected file field - files")。
 * 这里把它们翻译成照片批量接口约定的错误码；其余异常交回全局过滤器。
 */
@Catch()
export class PhotoBatchUploadExceptionFilter implements ExceptionFilter {
  private readonly fallback = new AppExceptionFilter();

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();

    if (exception instanceof PayloadTooLargeException) {
      response.status(HttpStatus.BAD_REQUEST).json({
        code: "IMAGE_TOO_LARGE",
        message: `单个文件不能超过 ${PHOTO_BATCH_MAX_FILE_BYTES / 1024 / 1024} MB，单批总大小不能超过 ${
          PHOTO_BATCH_MAX_TOTAL_BYTES / 1024 / 1024
        } MB`,
      });
      return;
    }

    if (exception instanceof BadRequestException) {
      const message = exception.message;
      if (message.includes("Unexpected file field") || message.includes("Too many files")) {
        response.status(HttpStatus.BAD_REQUEST).json({
          code: "PHOTO_BATCH_TOO_MANY",
          message: `单次最多上传 ${PHOTO_BATCH_MAX_FILES} 个文件`,
        });
        return;
      }
    }

    this.fallback.catch(exception, host);
  }
}
