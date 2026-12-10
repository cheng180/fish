import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { diskStorage } from "multer";
import { loadEnv } from "../config/env.js";
import { PHOTO_BATCH_MAX_FILE_BYTES, PHOTO_BATCH_MAX_FILES } from "./photo-batch.js";

/**
 * 照片批量上传先落 STORAGE_DIR/tmp（和视频、养殖场照片一致），
 * service 校验扩展名/大小后再移动到 uploads/photo-batches/<batchId>/。
 *
 * 单文件上限 25MB 交给 multer 尽早拒绝；总大小 200MB 需要整批累计，由 service 校验。
 */
export function photoMulterOptions() {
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
      fileSize: PHOTO_BATCH_MAX_FILE_BYTES,
      files: PHOTO_BATCH_MAX_FILES,
    },
  };
}
