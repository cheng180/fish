import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { PerformanceRunEntity } from "./performance-run.entity.js";
import { PerformanceController } from "./performance.controller.js";
import { PerformanceService } from "./performance.service.js";

@Module({
  imports: [TypeOrmModule.forFeature([PerformanceRunEntity])],
  controllers: [PerformanceController],
  providers: [PerformanceService],
})
export class PerformanceModule {}
