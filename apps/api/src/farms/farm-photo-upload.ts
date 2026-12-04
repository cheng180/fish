import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { diskStorage } from "multer";
import { loadEnv } from "../config/env.js";

/** 照片单张上限：契约与产品口径都是 10MB，和视频的 MAX_UPLOAD_MB 分开。 */
export const MAX_FARM_PHOTO_MB = 10;

/**
 * 照片上传先落 STORAGE_DIR/tmp，再由服务层校验并移动到
 * farm-photos/<farmId>/<photoId>.<ext>；这里就限 10MB，避免大文件落盘后才拒绝。
 *
 * 单独一个文件而不是放在 farms.module.ts：controller 在装饰器求值时就需要这些选项，
 * 从 module 反向导入会形成 ESM 循环依赖（MAX_FARM_PHOTO_MB 尚未初始化）。
 */
export function buildFarmPhotoMulterOptions() {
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
      fileSize: MAX_FARM_PHOTO_MB * 1024 * 1024,
      files: 1,
    },
  };
}
