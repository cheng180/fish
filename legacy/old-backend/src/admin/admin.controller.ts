import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { CurrentUser } from "../auth/current-user.decorator.js";
import { Roles } from "../auth/roles.decorator.js";
import { AdminService } from "./admin.service.js";

@Controller("admin")
@Roles("ADMIN")
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get("users")
  listUsers(@Query() query: unknown) {
    return this.adminService.listUsers(query);
  }

  @Patch("users/:id/status")
  setUserStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.adminService.setUserStatus(id, body, user.id);
  }

  @Get("jobs")
  listJobs(@Query() query: unknown) {
    return this.adminService.listJobs(query);
  }

  @Post("jobs/:id/retry")
  retryJob(@Param("id") id: string) {
    return this.adminService.retryJob(id);
  }

  @Post("jobs/:id/cancel")
  cancelJob(@Param("id") id: string) {
    return this.adminService.cancelJob(id);
  }

  @Get("system/summary")
  systemSummary() {
    return this.adminService.systemSummary();
  }
}
