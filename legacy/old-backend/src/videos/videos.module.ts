import { Module } from "@nestjs/common";
import { MulterModule } from "@nestjs/platform-express";
import { TypeOrmModule } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { diskStorage } from "multer";
import { loadEnv } from "../config/env.js";
import { FarmEntity } from "../farms/farm.entity.js";
import { StorageService } from "./storage.service.js";
import { VideoEntity } from "./video.entity.js";
import { VideosController } from "./videos.controller.js";
import { VideosService } from "./videos.service.js";

/**
 * 上传先落到 STORAGE_DIR/tmp，再由服务层移动到最终位置并计算 sha256。
 * 限制来自 MAX_UPLOAD_MB，超限由全局异常过滤器转成 VIDEO_TOO_LARGE。
 */
export function buildMulterOptions() {
  const env = loadEnv();
  const tmpDir = resolve(env.storageDir, "tmp");
  mkdirSync(tmpDir, { recursive: true });
  return {
    storage: diskStorage({
      destination: (_request, _file, callback) => callback(null, tmpDir),
      filename: (_request, file, callback) => {
        const extension = file.originalname.includes(".")
          ? file.originalname.slice(file.originalname.lastIndexOf(".")).toLowerCase()
          : "";
        callback(null, `${randomUUID()}${extension}`);
      },
    }),
    limits: {
      fileSize: env.maxUploadMb * 1024 * 1024,
      files: 1,
    },
  };
}

@Module({
  imports: [
    TypeOrmModule.forFeature([VideoEntity, FarmEntity]),
    MulterModule.register(buildMulterOptions()),
  ],
  controllers: [VideosController],
  providers: [VideosService, StorageService],
  exports: [VideosService, StorageService],
})
export class VideosModule {}
