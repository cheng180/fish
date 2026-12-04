import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { ZodError } from "zod";

/**
 * 统一错误响应体：{ code, message }。
 * 未预期异常只记录日志，对外不暴露堆栈和 SQL。
 */
@Catch()
export class AppExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger("AppExceptionFilter");

  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();

    if (exception instanceof ZodError) {
      response.status(HttpStatus.BAD_REQUEST).json({
        code: "VALIDATION_FAILED",
        message: exception.issues[0]?.message ?? "参数不合法",
      });
      return;
    }

    // multer 的 LIMIT_FILE_SIZE 等错误统一转成业务错误码。
    if (
      exception instanceof Error &&
      typeof (exception as { code?: unknown }).code === "string" &&
      String((exception as { code?: string }).code).startsWith("LIMIT_")
    ) {
      const code = (exception as { code?: string }).code;
      // 养殖场照片和视频上传上限不同，错误码分开，前端才能给出正确提示。
      const isFarmPhoto = /\/farms\/[^/]+\/photos/.test(request.originalUrl ?? "");
      response.status(HttpStatus.BAD_REQUEST).json({
        code:
          code === "LIMIT_FILE_SIZE"
            ? isFarmPhoto
              ? "IMAGE_TOO_LARGE"
              : "VIDEO_TOO_LARGE"
            : "VIDEO_UPLOAD_INVALID",
        message:
          code === "LIMIT_FILE_SIZE"
            ? isFarmPhoto
              ? "照片超过 10MB 上限，请压缩后重试"
              : "视频超过允许的最大体积，请压缩后重试"
            : "上传失败，请检查文件后重试",
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === "object" && body !== null && "code" in body) {
        response.status(status).json(body);
        return;
      }
      const message =
        typeof body === "string"
          ? body
          : ((body as { message?: string | string[] }).message ?? exception.message);
      response.status(status).json({
        code: status === 401 ? "UNAUTHORIZED" : status === 403 ? "FORBIDDEN" : status === 404 ? "NOT_FOUND" : "HTTP_ERROR",
        message: Array.isArray(message) ? message.join("; ") : message,
      });
      return;
    }

    this.logger.error(
      `未处理异常 ${request.method} ${request.originalUrl}`,
      exception instanceof Error ? exception.stack : String(exception),
    );
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      code: "INTERNAL_ERROR",
      message: "服务内部错误，请稍后重试",
    });
  }
}
