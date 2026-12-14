import { Body, Controller, Get, Headers, Param, Post } from "@nestjs/common";
import { CurrentUser } from "../auth/current-user.decorator.js";
import { Roles } from "../auth/roles.decorator.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { PerformanceService } from "./performance.service.js";

/** 性能测试历史：所有登录用户可看；发起测试仅管理员。 */
@Controller("performance-tests")
export class PerformanceController {
  constructor(private readonly performance: PerformanceService) {}

  @Get()
  async list() {
    return { items: await this.performance.list() };
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.performance.get(id);
  }

  @Post()
  @Roles("ADMIN")
  start(
    @CurrentUser() user: AuthenticatedUser,
    @Headers("authorization") authorization: string | undefined,
    @Body() body: unknown,
  ) {
    return this.performance.start(user.id, authorization, body);
  }
}
