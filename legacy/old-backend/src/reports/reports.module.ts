import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AnalysisJobsModule } from "../analysis-jobs/analysis-jobs.module.js";
import { VideosModule } from "../videos/videos.module.js";
import { ReportArchiveController } from "./report-archive.controller.js";
import { ReportArchiveService } from "./report-archive.service.js";
import { ReportEntity } from "./report.entity.js";
import { ReportsController } from "./reports.controller.js";
import { ReportsService } from "./reports.service.js";

@Module({
  // VideosModule 提供 StorageService：结果标注图接口需要从 results/ 下读取文件并鉴权下发。
  imports: [TypeOrmModule.forFeature([ReportEntity]), AnalysisJobsModule, VideosModule],
  controllers: [ReportsController, ReportArchiveController],
  providers: [ReportsService, ReportArchiveService],
  exports: [ReportsService, ReportArchiveService],
})
export class ReportsModule {}
