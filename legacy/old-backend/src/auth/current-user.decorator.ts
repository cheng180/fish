import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import { unauthorized } from "../common/api-error.js";
import type { RequestWithUser } from "./jwt-auth.guard.js";
import type { AuthenticatedUser } from "./auth.types.js";

/** 取当前登录用户；理论上有全局 guard 兜底，这里再防一次。 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    if (!request.user) throw unauthorized();
    return request.user;
  },
);
