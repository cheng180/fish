import { Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { unauthorized } from "../common/api-error.js";
import { AuthService } from "./auth.service.js";
import type { AuthenticatedUser, JwtPayload } from "./auth.types.js";
import { IS_PUBLIC_KEY } from "./public.decorator.js";

export type RequestWithUser = Request & { user?: AuthenticatedUser };

/**
 * 全局默认保护：除 @Public() 标记的路由外都必须带 Bearer token。
 * 每次请求回查数据库，账号被禁用后 token 立即失效。
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      throw unauthorized();
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(header.slice("Bearer ".length).trim());
    } catch {
      throw unauthorized("登录状态已过期，请重新登录");
    }

    const user = await this.authService.findActiveUser(payload.sub);
    if (!user) {
      throw unauthorized("账号不存在或已被禁用");
    }
    request.user = user;
    return true;
  }
}
