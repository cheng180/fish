import { BadRequestException, HttpException, HttpStatus } from "@nestjs/common";
import type { ApiErrorCodeValue } from "@fish/contracts";
import type { ZodType } from "zod";

/** 统一错误体：{ code, message }，前端只看 code 做分支。 */
export function apiError(status: HttpStatus, code: ApiErrorCodeValue | string, message: string) {
  return new HttpException({ code, message }, status);
}

export function unauthorized(message = "请先登录") {
  return apiError(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", message);
}

export function forbidden(message = "没有权限访问该资源") {
  return apiError(HttpStatus.FORBIDDEN, "FORBIDDEN", message);
}

export function notFound(message = "资源不存在") {
  return apiError(HttpStatus.NOT_FOUND, "NOT_FOUND", message);
}

export function conflict(code: ApiErrorCodeValue | string, message: string) {
  return apiError(HttpStatus.CONFLICT, code, message);
}

export function badRequest(code: ApiErrorCodeValue | string, message: string) {
  return apiError(HttpStatus.BAD_REQUEST, code, message);
}

/** zod 校验失败统一转成 400 VALIDATION_FAILED，并保留第一条错误信息。 */
export function parseOrThrow<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const first = result.error.issues[0];
    const path = first?.path.length ? `${first.path.join(".")}: ` : "";
    throw new BadRequestException({
      code: "VALIDATION_FAILED",
      message: `${path}${first?.message ?? "参数不合法"}`,
    });
  }
  return result.data;
}
