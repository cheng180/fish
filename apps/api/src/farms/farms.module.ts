import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ReportsModule } from "../reports/reports.module.js";
import { StorageService } from "../videos/storage.service.js";
import { VideosModule } from "../videos/videos.module.js";
import { FarmPhotoEntity } from "./farm-photo.entity.js";
import { FarmEntity } from "./farm.entity.js";
import { FarmsController } from "./farms.controller.js";
import { FarmsService } from "./farms.service.js";

@Module({
  imports: [
    TypeOrmModule.forFeature([FarmEntity, FarmPhotoEntity]),
    VideosModule,
    ReportsModule,
  ],
  controllers: [FarmsController],
  providers: [FarmsService, StorageService],
  exports: [FarmsService],
})
export class FarmsModule {}
