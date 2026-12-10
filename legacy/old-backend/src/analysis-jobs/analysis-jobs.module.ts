import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ModelVersionsModule } from "../model-versions/model-versions.module.js";
import { VideosModule } from "../videos/videos.module.js";
import { AnalysisJobEntity } from "./analysis-job.entity.js";
import { JobAttemptEntity } from "./job-attempt.entity.js";
import { AnalysisJobsController } from "./analysis-jobs.controller.js";
import { AnalysisJobsService } from "./analysis-jobs.service.js";

@Module({
  imports: [
    TypeOrmModule.forFeature([AnalysisJobEntity, JobAttemptEntity]),
    VideosModule,
    ModelVersionsModule,
  ],
  controllers: [AnalysisJobsController],
  providers: [AnalysisJobsService],
  exports: [AnalysisJobsService],
})
export class AnalysisJobsModule {}
