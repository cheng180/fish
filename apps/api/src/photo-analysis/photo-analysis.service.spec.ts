import { mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  PHOTO_BATCH_MIME,
  type AnalysisJob,
  type AnalysisJobCreateRequest,
  type VideoAsset,
} from "@fish/contracts";
import type { AnalysisJobsService } from "../analysis-jobs/analysis-jobs.service.js";
import { StorageService } from "../videos/storage.service.js";
import type { PhotoBatchAssetInput, VideosService } from "../videos/videos.service.js";
import { PhotoAnalysisService } from "./photo-analysis.service.js";
import type { PhotoBatchManifestEntry, PhotoBatchUploadFile } from "./photo-batch.js";

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "fish-photo-analysis-"));
  tempDirs.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

const MIME_BY_EXTENSION: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".zip": "application/zip",
};

/** 在临时目录里造一个“multer 已落盘”的上传文件。 */
async function writeUpload(root: string, name: string, content = "image-bytes"): Promise<PhotoBatchUploadFile> {
  const absolutePath = join(root, name);
  await writeFile(absolutePath, content);
  const extension = name.slice(name.lastIndexOf(".")).toLowerCase();
  return {
    originalName: name,
    mimeType: MIME_BY_EXTENSION[extension],
    sizeBytes: Buffer.byteLength(content),
    absolutePath,
  };
}

type CreatedAsset = {
  ownerId: string;
  input: PhotoBatchAssetInput;
  farmId?: string;
};

type CreatedJob = {
  ownerId: string;
  request: AnalysisJobCreateRequest;
};

function createFakeServices(options: { failJobs?: boolean } = {}) {
  const createdAssets: CreatedAsset[] = [];
  const createdJobs: CreatedJob[] = [];

  const videosService = {
    createPhotoBatchAsset: async (
      ownerId: string,
      input: PhotoBatchAssetInput,
      farmId?: string,
    ): Promise<VideoAsset> => {
      createdAssets.push({ ownerId, input, ...(farmId ? { farmId } : {}) });
      return {
        id: input.batchId,
        ownerId,
        fileName: input.fileName,
        sizeBytes: input.sizeBytes,
        status: "PROBED",
        createdAt: new Date().toISOString(),
        mimeType: PHOTO_BATCH_MIME,
        mediaType: "PHOTO",
        fileCount: input.fileCount,
        ...(farmId ? { farmId } : {}),
      };
    },
  } as unknown as VideosService;

  const jobsService = {
    create: async (ownerId: string, input: AnalysisJobCreateRequest): Promise<AnalysisJob> => {
      createdJobs.push({ ownerId, request: input });
      if (options.failJobs) throw new Error("job 入库失败");
      return {
        id: "job-1",
        ownerId,
        videoId: input.videoId,
        modelVersion: "default",
        status: "QUEUED",
        progress: 0,
        createdAt: new Date().toISOString(),
      };
    },
  } as unknown as AnalysisJobsService;

  return { videosService, jobsService, createdAssets, createdJobs };
}

async function build(options: { failJobs?: boolean } = {}) {
  const root = await makeTempDir();
  const storage = new StorageService(root);
  const fakes = createFakeServices(options);
  const service = new PhotoAnalysisService(fakes.videosService, fakes.jobsService, storage);
  return { service, storage, root, ...fakes };
}

describe("PhotoAnalysisService", () => {
  it("rejects an empty batch", async () => {
    const { service } = await build();

    await expect(service.createBatch("user-1", [])).rejects.toMatchObject({
      response: { code: "PHOTO_BATCH_EMPTY" },
    });
  });

  it("rejects unsupported file extensions", async () => {
    const { service, root } = await build();

    await expect(
      service.createBatch("user-1", [
        {
          originalName: "notes.txt",
          mimeType: "text/plain",
          sizeBytes: 10,
          absolutePath: join(root, "notes.txt"),
        },
      ]),
    ).rejects.toMatchObject({ response: { code: "UNSUPPORTED_IMAGE" } });
  });

  it("rejects file names with path traversal", async () => {
    const { service, root } = await build();

    await expect(
      service.createBatch("user-1", [
        {
          originalName: "../../etc/photo.jpg",
          sizeBytes: 10,
          absolutePath: join(root, "photo.jpg"),
        },
      ]),
    ).rejects.toMatchObject({ response: { code: "INVALID_FILE_NAME" } });
  });

  it("rejects a single file above 25MB", async () => {
    const { service, root } = await build();

    await expect(
      service.createBatch("user-1", [
        {
          originalName: "big.jpg",
          sizeBytes: 26 * 1024 * 1024,
          absolutePath: join(root, "big.jpg"),
        },
      ]),
    ).rejects.toMatchObject({ response: { code: "IMAGE_TOO_LARGE" } });
  });

  it("rejects a batch whose total size is above 200MB", async () => {
    const { service, root } = await build();
    const files: PhotoBatchUploadFile[] = Array.from({ length: 9 }, (_, index) => ({
      originalName: `${index}.jpg`,
      sizeBytes: 24 * 1024 * 1024,
      absolutePath: join(root, `${index}.jpg`),
    }));

    await expect(service.createBatch("user-1", files)).rejects.toMatchObject({
      response: { code: "PHOTO_BATCH_TOO_LARGE" },
    });
  });

  it("moves files into the batch directory, writes manifest and creates asset + job", async () => {
    const { service, storage, root, createdAssets, createdJobs } = await build();
    const first = await writeUpload(root, "photo-1.jpg", "first-photo");
    const second = await writeUpload(root, "照片 2 (1).png", "second-photo");

    const response = await service.createBatch("user-1", [first, second], "farm-1");

    // 资产：复用 videos，MIME 标记照片批次、状态 PROBED、名字按“多文件 = N 张照片”。
    expect(response.asset.mimeType).toBe(PHOTO_BATCH_MIME);
    expect(response.asset.mediaType).toBe("PHOTO");
    expect(response.asset.status).toBe("PROBED");
    expect(response.asset.fileName).toBe("2 张照片");
    expect(response.asset.sizeBytes).toBe(first.sizeBytes + second.sizeBytes);
    expect(response.asset.fileCount).toBe(2);
    expect(response.asset.farmId).toBe("farm-1");
    expect(createdAssets).toHaveLength(1);
    expect(createdAssets[0]?.ownerId).toBe("user-1");
    expect(createdAssets[0]?.input.manifestStorageKey).toBe(
      `uploads/photo-batches/${response.asset.id}/manifest.json`,
    );

    // 任务：videoId 指向批次资产，参数里带 mediaType/photoCount。
    expect(response.job.videoId).toBe(response.asset.id);
    expect(createdJobs).toHaveLength(1);
    expect(createdJobs[0]?.ownerId).toBe("user-1");
    expect(createdJobs[0]?.request.parameters).toMatchObject({
      extra: { mediaType: "PHOTO", photoCount: 2 },
    });

    // 文件已经离开 tmp，落在 batch 目录。
    const batchKey = `uploads/photo-batches/${response.asset.id}`;
    const manifestPath = storage.resolveKey(`${batchKey}/manifest.json`);
    const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as PhotoBatchManifestEntry[];
    expect(manifest).toHaveLength(2);
    expect(manifest[0]).toMatchObject({
      fileName: "photo-1.jpg",
      storageKey: `${batchKey}/0-photo-1.jpg`,
      mimeType: "image/jpeg",
      sizeBytes: first.sizeBytes,
    });
    expect(manifest[1]?.fileName).toBe("照片 2 (1).png");
    expect(manifest[1]?.storageKey).toMatch(new RegExp(`^${batchKey}/1-.+\\.png$`));
    expect(manifest[1]?.mimeType).toBe("image/png");

    const manifestEntryStats = await Promise.all(
      manifest.map((entry) => stat(storage.resolveKey(entry.storageKey))),
    );
    expect(manifestEntryStats.map((entry) => entry.size)).toEqual([
      first.sizeBytes,
      second.sizeBytes,
    ]);
    await expect(stat(first.absolutePath)).rejects.toThrow();
    await expect(stat(second.absolutePath)).rejects.toThrow();
  });

  it("keeps the ZIP file name as the batch asset name", async () => {
    const { service, root, createdJobs } = await build();
    const upload = await writeUpload(root, "batch.zip", "not-a-real-zip");

    const response = await service.createBatch("user-1", [upload]);

    expect(response.asset.fileName).toBe("batch.zip");
    expect(createdJobs[0]?.request.parameters).toMatchObject({
      extra: { mediaType: "PHOTO", photoCount: 1 },
    });
  });

  it("cleans up the batch directory when job creation fails", async () => {
    const { service, storage, root } = await build({ failJobs: true });
    const upload = await writeUpload(root, "photo-1.jpg");

    await expect(service.createBatch("user-1", [upload])).rejects.toThrow("job 入库失败");

    const batchRoot = storage.resolveKey("uploads/photo-batches");
    expect(await readdir(batchRoot)).toEqual([]);
    await expect(stat(upload.absolutePath)).rejects.toThrow();
  });
});
