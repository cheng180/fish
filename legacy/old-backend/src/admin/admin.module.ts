import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AnalysisJobsModule } from "../analysis-jobs/analysis-jobs.module.js";
import { UserEntity } from "../users/user.entity.js";
import { VideosModule } from "../videos/videos.module.js";
import { AdminController } from "./admin.controller.js";
import { AdminService } from "./admin.service.js";

@Module({
  imports: [TypeOrmModule.forFeature([UserEntity]), VideosModule, AnalysisJobsModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
