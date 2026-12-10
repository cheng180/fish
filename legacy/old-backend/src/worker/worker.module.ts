import { Module } from "@nestjs/common";
import { AnalysisJobsModule } from "../analysis-jobs/analysis-jobs.module.js";
import { ReportsModule } from "../reports/reports.module.js";
import { VideosModule } from "../videos/videos.module.js";
import { WorkerController } from "./worker.controller.js";
import { WorkerService } from "./worker.service.js";

@Module({
  imports: [AnalysisJobsModule, ReportsModule, VideosModule],
  controllers: [WorkerController],
  providers: [WorkerService],
})
export class WorkerModule {}
