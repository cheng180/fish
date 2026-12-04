import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AnalysisJobsModule } from "../analysis-jobs/analysis-jobs.module.js";
import { ReportArchiveController } from "./report-archive.controller.js";
import { ReportArchiveService } from "./report-archive.service.js";
import { ReportEntity } from "./report.entity.js";
import { ReportsController } from "./reports.controller.js";
import { ReportsService } from "./reports.service.js";

@Module({
  imports: [TypeOrmModule.forFeature([ReportEntity]), AnalysisJobsModule],
  controllers: [ReportsController, ReportArchiveController],
  providers: [ReportsService, ReportArchiveService],
  exports: [ReportsService, ReportArchiveService],
})
export class ReportsModule {}
