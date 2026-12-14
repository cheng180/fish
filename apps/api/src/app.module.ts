import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AdminModule } from "./admin/admin.module.js";
import { AnalysisJobsModule } from "./analysis-jobs/analysis-jobs.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { JwtAuthGuard } from "./auth/jwt-auth.guard.js";
import { RolesGuard } from "./auth/roles.guard.js";
import { DatabaseModule } from "./database/database.module.js";
import { FarmsModule } from "./farms/farms.module.js";
import { HealthModule } from "./health/health.module.js";
import { ModelVersionsModule } from "./model-versions/model-versions.module.js";
import { PhotoAnalysisModule } from "./photo-analysis/photo-analysis.module.js";
import { PerformanceModule } from "./performance/performance.module.js";
import { ReportsModule } from "./reports/reports.module.js";
import { UsersModule } from "./users/users.module.js";
import { VideosModule } from "./videos/videos.module.js";
import { WorkerModule } from "./worker/worker.module.js";

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    UsersModule,
    FarmsModule,
    VideosModule,
    AnalysisJobsModule,
    PhotoAnalysisModule,
    PerformanceModule,
    ReportsModule,
    ModelVersionsModule,
    WorkerModule,
    AdminModule,
    HealthModule,
  ],
  providers: [
    // 默认全站保护：除 @Public() 外都需要 Bearer token；管理员路由再由 RolesGuard 校验。
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
