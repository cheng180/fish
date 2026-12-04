import { Controller, Get, Query } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { CurrentUser } from "../auth/current-user.decorator.js";
import { ReportArchiveService } from "./report-archive.service.js";

@Controller("reports")
export class ReportArchiveController {
  constructor(private readonly reportArchive: ReportArchiveService) {}

  /** 报告中心：分页 + q（视频文件名/养殖场名）+ farmId + status。 */
  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: unknown) {
    return this.reportArchive.listForUser(user, query);
  }
}
