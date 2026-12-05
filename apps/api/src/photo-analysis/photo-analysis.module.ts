import { Module } from "@nestjs/common";
import { AnalysisJobsModule } from "../analysis-jobs/analysis-jobs.module.js";
import { VideosModule } from "../videos/videos.module.js";
import { PhotoAnalysisController } from "./photo-analysis.controller.js";
import { PhotoAnalysisService } from "./photo-analysis.service.js";

/**
 * 照片批量分析：复用 VideosService（资产/养殖场归属校验）与 AnalysisJobsService（任务创建），
 * 不新增数据库表，也不单独持有 TypeORM 仓储。
 */
@Module({
  imports: [VideosModule, AnalysisJobsModule],
  controllers: [PhotoAnalysisController],
  providers: [PhotoAnalysisService],
})
export class PhotoAnalysisModule {}
