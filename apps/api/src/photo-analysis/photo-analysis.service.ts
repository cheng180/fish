import { Injectable, Logger } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import {
  PhotoAnalysisResponseSchema,
  type PhotoAnalysisResponse,
} from "@fish/contracts";
import { badRequest } from "../common/api-error.js";
import { AnalysisJobsService } from "../analysis-jobs/analysis-jobs.service.js";
import { StorageService } from "../videos/storage.service.js";
import { VideosService } from "../videos/videos.service.js";
import {
  assertPhotoBatchFileAllowed,
  isExpectedPhotoBatchMimeType,
  mimeTypeForPhotoBatchFile,
  PHOTO_BATCH_MAX_FILES,
  PHOTO_BATCH_MAX_TOTAL_BYTES,
  photoBatchDirKey,
  photoBatchFileKey,
  photoBatchManifestKey,
  toSafeStorageFileName,
  type PhotoBatchManifestEntry,
  type PhotoBatchUploadFile,
} from "./photo-batch.js";

type ValidatedUpload = {
  fileName: string;
  safeName: string;
  sizeBytes: number;
  absolutePath: string;
};

/**
 * 照片批量分析入口：把一次上传变成一条 `videos` 资产 + 一条分析任务。
 *
 * 不新增数据库表：资产用 `mimeType = application/x-fish-photo-batch` 标记，
 * 实际文件放 `uploads/photo-batches/<batchId>/`，`videos.storage_key` 指向 manifest.json，
 * 分析任务继续用 `analysis_jobs.video_id` 指向该资产，worker 按 manifest 逐张处理。
 */
@Injectable()
export class PhotoAnalysisService {
  private readonly logger = new Logger(PhotoAnalysisService.name);

  constructor(
    private readonly videosService: VideosService,
    private readonly jobsService: AnalysisJobsService,
    private readonly storage: StorageService,
  ) {}

  /**
   * 上传一批照片/ZIP：
   * 1. 校验数量、文件名、扩展名、单文件与总大小；
   * 2. 从 STORAGE_DIR/tmp 移动到 uploads/photo-batches/<batchId>/<index>-<safeName>；
   * 3. 写 manifest.json（数组，每项 fileName/storageKey/mimeType/sizeBytes）；
   * 4. 建资产 + 分析任务，返回 { asset, job }。
   * 任一步失败都会清理已落盘的 batch 目录和尚未移动的 tmp 文件。
   */
  async createBatch(
    ownerId: string,
    files: PhotoBatchUploadFile[] | undefined,
    farmId?: string,
    modelVersion?: string,
  ): Promise<PhotoAnalysisResponse> {
    const uploads = Array.isArray(files) ? files : [];
    const batchId = randomUUID();
    try {
      this.assertBatchNotEmpty(uploads);
      this.assertBatchCount(uploads.length);
      const validated = uploads.map((file) => this.validateUpload(file));
      this.assertBatchTotalSize(validated);
      return await this.persistBatch(ownerId, batchId, validated, farmId, modelVersion);
    } catch (error) {
      await this.cleanupFailedBatch(batchId, uploads);
      throw error;
    }
  }

  private assertBatchNotEmpty(uploads: PhotoBatchUploadFile[]): void {
    if (uploads.length === 0) {
      throw badRequest("PHOTO_BATCH_EMPTY", "请选择要分析的照片或 ZIP 压缩包");
    }
  }

  private assertBatchCount(count: number): void {
    if (count > PHOTO_BATCH_MAX_FILES) {
      throw badRequest("PHOTO_BATCH_TOO_MANY", `单次最多上传 ${PHOTO_BATCH_MAX_FILES} 个文件`);
    }
  }

  /** 单文件校验：文件名安全、扩展名白名单、单文件 25MB 上限。 */
  private validateUpload(file: PhotoBatchUploadFile): ValidatedUpload {
    const fileName = file.originalName;
    assertPhotoBatchFileAllowed({
      fileName,
      sizeBytes: file.sizeBytes,
      mimeType: file.mimeType,
    });
    if (file.mimeType && !isExpectedPhotoBatchMimeType(file.mimeType, fileName)) {
      // 扩展名是权威来源，MIME 仅提示，不因此拒绝（不同浏览器/系统会传错）。
      this.logger.warn(`照片上传 MIME 与扩展名不匹配：${file.mimeType} / ${fileName}`);
    }
    return {
      fileName,
      safeName: toSafeStorageFileName(fileName),
      sizeBytes: file.sizeBytes,
      absolutePath: file.absolutePath,
    };
  }

  private assertBatchTotalSize(uploads: ValidatedUpload[]): void {
    const totalBytes = uploads.reduce((sum, file) => sum + file.sizeBytes, 0);
    if (totalBytes > PHOTO_BATCH_MAX_TOTAL_BYTES) {
      throw badRequest(
        "PHOTO_BATCH_TOO_LARGE",
        `一批照片总大小不能超过 ${PHOTO_BATCH_MAX_TOTAL_BYTES / 1024 / 1024} MB`,
      );
    }
  }

  private async persistBatch(
    ownerId: string,
    batchId: string,
    uploads: ValidatedUpload[],
    farmId?: string,
    modelVersion?: string,
  ): Promise<PhotoAnalysisResponse> {
    const dirKey = photoBatchDirKey(batchId);
    await mkdir(this.storage.resolveKey(dirKey), { recursive: true });

    const entries: PhotoBatchManifestEntry[] = [];
    for (const [index, upload] of uploads.entries()) {
      const storageKey = photoBatchFileKey(batchId, index, upload.safeName);
      const targetPath = this.storage.resolveKey(storageKey);
      await rename(upload.absolutePath, targetPath);
      entries.push({
        fileName: upload.fileName,
        storageKey,
        mimeType: mimeTypeForPhotoBatchFile(upload.fileName),
        // 以落盘后的真实大小为准，和 videos.size_bytes 口径一致。
        sizeBytes: await this.storage.fileSize(targetPath),
      });
    }

    const manifestKey = photoBatchManifestKey(batchId);
    await writeFile(
      this.storage.resolveKey(manifestKey),
      `${JSON.stringify(entries, null, 2)}\n`,
      "utf8",
    );

    const totalBytes = entries.reduce((sum, entry) => sum + entry.sizeBytes, 0);
    const asset = await this.videosService.createPhotoBatchAsset(
      ownerId,
      {
        batchId,
        fileName: this.describeBatchFileName(entries),
        sizeBytes: totalBytes,
        manifestStorageKey: manifestKey,
        fileCount: entries.length,
      },
      farmId,
    );

    const job = await this.jobsService.create(ownerId, {
      videoId: asset.id,
      ...(modelVersion ? { modelVersion } : {}),
      parameters: {
        extra: {
          mediaType: "PHOTO",
          photoCount: entries.length,
        },
      },
    });

    return PhotoAnalysisResponseSchema.parse({ asset, job });
  }

  /** 资产展示名：单文件用原文件名（ZIP 也是），多文件用“N 张照片”。 */
  private describeBatchFileName(entries: PhotoBatchManifestEntry[]): string {
    if (entries.length === 1) return entries[0]?.fileName ?? "照片批次";
    return `${entries.length} 张照片`;
  }

  private async cleanupFailedBatch(
    batchId: string,
    uploads: PhotoBatchUploadFile[],
  ): Promise<void> {
    const removals: Promise<unknown>[] = uploads
      .filter((file) => Boolean(file.absolutePath))
      .map((file) => rm(file.absolutePath, { force: true }).catch(() => undefined));
    removals.push(
      rm(this.storage.resolveKey(photoBatchDirKey(batchId)), {
        recursive: true,
        force: true,
      }).catch((error) => {
        this.logger.warn(`照片批次清理失败 ${batchId}: ${String(error)}`);
        return undefined;
      }),
    );
    await Promise.all(removals);
  }
}
