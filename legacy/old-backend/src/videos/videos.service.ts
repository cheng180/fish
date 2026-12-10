import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { rename } from "node:fs/promises";
import { extname } from "node:path";
import { Repository } from "typeorm";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import {
  PHOTO_BATCH_MIME,
  VideoAssetSchema,
  VideoListQuerySchema,
  type VideoAsset,
  type VideoAssetStatus,
  type VideoListQuery,
  type VideoMetadata,
} from "@fish/contracts";
import { badRequest, forbidden, notFound, parseOrThrow } from "../common/api-error.js";
import { loadEnv } from "../config/env.js";
import { FarmEntity } from "../farms/farm.entity.js";
import { StorageService } from "./storage.service.js";
import { toVideoAsset } from "./video.mapper.js";
import { VideoEntity } from "./video.entity.js";

const ALLOWED_EXTENSIONS = new Set([".mp4", ".mov", ".avi", ".mkv"]);
const ALLOWED_MIME_TYPES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/x-msvideo",
  "video/x-matroska",
  "application/octet-stream",
]);

export type UploadedFileInfo = {
  originalName: string;
  mimeType?: string;
  sizeBytes: number;
  absolutePath: string;
};

/** 照片批次资产的入库信息：manifest 已由 photo-analysis 服务写好，这里只登记。 */
export type PhotoBatchAssetInput = {
  /** 批次 id，同时复用为 videos.id，storageKey 也在同一目录下。 */
  batchId: string;
  fileName: string;
  sizeBytes: number;
  /** 指向 uploads/photo-batches/<batchId>/manifest.json 的相对存储键。 */
  manifestStorageKey: string;
  /** 本批上传文件数（多选或 1 个 ZIP 都按文件数算）。 */
  fileCount: number;
};

@Injectable()
export class VideosService {
  private readonly logger = new Logger(VideosService.name);

  constructor(
    @InjectRepository(VideoEntity) private readonly videos: Repository<VideoEntity>,
    @InjectRepository(FarmEntity) private readonly farms: Repository<FarmEntity>,
    private readonly storage: StorageService,
  ) {}

  /** 上传校验：扩展名和大小都必须在部署配置范围内。 */
  assertUploadAllowed(fileName: string, sizeBytes: number, mimeType?: string) {
    const extension = extname(fileName).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      throw badRequest("UNSUPPORTED_VIDEO", `仅支持 ${[...ALLOWED_EXTENSIONS].join(" / ")} 格式`);
    }
    const env = loadEnv();
    const maxBytes = env.maxUploadMb * 1024 * 1024;
    if (sizeBytes <= 0 || sizeBytes > maxBytes) {
      throw badRequest("VIDEO_TOO_LARGE", `视频大小必须在 1 字节到 ${env.maxUploadMb} MB 之间`);
    }
    if (mimeType && !ALLOWED_MIME_TYPES.has(mimeType)) {
      this.logger.warn(`上传 MIME 类型不在白名单但扩展名合法：${mimeType} / ${fileName}`);
    }
  }

  /** 只登记元信息（无文件），用于接口联调和历史数据迁移。 */
  async createMetadata(
    ownerId: string,
    input: { fileName: string; sizeBytes: number; durationMs?: number },
    farmId?: string,
  ): Promise<VideoAsset> {
    this.assertUploadAllowed(input.fileName, input.sizeBytes);
    const resolvedFarmId = await this.resolveFarmId(ownerId, farmId);
    const video = this.videos.create({
      id: randomUUID(),
      ownerId,
      farmId: resolvedFarmId,
      fileName: input.fileName,
      mimeType: null,
      sizeBytes: input.sizeBytes,
      sha256: null,
      storageKey: "",
      status: "UPLOADED",
      durationMs: input.durationMs ?? null,
      width: null,
      height: null,
      frameRate: null,
      frameCount: null,
      codec: null,
      probedAt: null,
    });
    await this.videos.insert(video);
    return VideoAssetSchema.parse(toVideoAsset(video));
  }

  /** 上传落盘 + 入库。原始视频独立保存，结果产物写到 results/ 下，互不覆盖。 */
  async createFromUpload(
    ownerId: string,
    file: UploadedFileInfo,
    farmId?: string,
  ): Promise<VideoAsset> {
    this.assertUploadAllowed(file.originalName, file.sizeBytes, file.mimeType);
    const resolvedFarmId = await this.resolveFarmId(ownerId, farmId);

    const id = randomUUID();
    const storageKey = this.storage.buildVideoKey(id, file.originalName);
    const target = this.storage.resolveKey(storageKey);
    await this.storage.ensureDirFor(target);
    await rename(file.absolutePath, target);

    const sha256 = await this.storage.sha256OfFile(target);
    const video = this.videos.create({
      id,
      ownerId,
      farmId: resolvedFarmId,
      fileName: file.originalName,
      mimeType: file.mimeType ?? null,
      sizeBytes: file.sizeBytes,
      sha256,
      storageKey,
      status: "UPLOADED",
      durationMs: null,
      width: null,
      height: null,
      frameRate: null,
      frameCount: null,
      codec: null,
      probedAt: null,
    });
    await this.videos.insert(video);
    return VideoAssetSchema.parse(toVideoAsset(video));
  }

  /**
   * 照片批次入库：文件已由 photo-analysis 模块移动到 batch 目录并写好 manifest，
   * 这里只登记一条 videos 记录（mimeType 用 PHOTO_BATCH_MIME 标记，storageKey 指向 manifest）。
   * 状态直接是 PROBED，不写视频时长/分辨率等参数。
   */
  async createPhotoBatchAsset(
    ownerId: string,
    input: PhotoBatchAssetInput,
    farmId?: string,
  ): Promise<VideoAsset> {
    const resolvedFarmId = await this.resolveFarmId(ownerId, farmId);
    const batch = this.videos.create({
      id: input.batchId,
      ownerId,
      farmId: resolvedFarmId,
      fileName: input.fileName,
      mimeType: PHOTO_BATCH_MIME,
      sizeBytes: input.sizeBytes,
      sha256: null,
      storageKey: input.manifestStorageKey,
      status: "PROBED",
      durationMs: null,
      width: null,
      height: null,
      frameRate: null,
      frameCount: null,
      codec: null,
      probedAt: null,
    });
    await this.videos.insert(batch);
    // fileCount 没有单独列（不建新表）：列表接口不带该可选字段，上传响应里补上便于前端展示。
    return { ...VideoAssetSchema.parse(toVideoAsset(batch)), fileCount: input.fileCount };
  }

  /** 视频归属养殖场校验：不存在 404，非本人 403；未指定时 farmId 为空。 */
  private async resolveFarmId(ownerId: string, farmId?: string): Promise<string | null> {
    if (!farmId) return null;
    const farm = await this.farms.findOne({ where: { id: farmId } });
    if (!farm) throw notFound("养殖场不存在");
    if (farm.ownerId !== ownerId) throw forbidden("无权使用该养殖场");
    return farm.id;
  }

  async listForUser(user: AuthenticatedUser, query: unknown) {
    const parsed: VideoListQuery = parseOrThrow(VideoListQuerySchema, query);
    return this.list({ ownerId: user.role === "ADMIN" ? undefined : user.id, query: parsed });
  }

  async listForAdmin(query: unknown, ownerId?: string) {
    const parsed: VideoListQuery = parseOrThrow(VideoListQuerySchema, query);
    return this.list({ ownerId, query: parsed });
  }

  private async list(input: { ownerId?: string; query: VideoListQuery }) {
    const where = {
      ...(input.ownerId ? { ownerId: input.ownerId } : {}),
      ...(input.query.status ? { status: input.query.status } : {}),
      ...(input.query.farmId ? { farmId: input.query.farmId } : {}),
    };
    const [rows, total] = await this.videos.findAndCount({
      where,
      order: { createdAt: "DESC" },
      skip: (input.query.page - 1) * input.query.pageSize,
      take: input.query.pageSize,
    });
    return {
      items: rows.map((row) => VideoAssetSchema.parse(toVideoAsset(row))),
      page: input.query.page,
      pageSize: input.query.pageSize,
      total,
    };
  }

  async getEntityOrFail(id: string): Promise<VideoEntity> {
    const video = await this.videos.findOne({ where: { id } });
    if (!video) throw notFound("视频不存在");
    return video;
  }

  /** 普通用户只能访问自己的视频；管理员可以访问全部。 */
  async getForUser(id: string, user: AuthenticatedUser): Promise<VideoAsset> {
    const video = await this.getEntityOrFail(id);
    if (user.role !== "ADMIN" && video.ownerId !== user.id) {
      throw forbidden("无权访问该视频");
    }
    return VideoAssetSchema.parse(toVideoAsset(video));
  }

  async getOwnedEntity(id: string, ownerId: string): Promise<VideoEntity> {
    const video = await this.getEntityOrFail(id);
    if (video.ownerId !== ownerId) throw forbidden("无权访问该视频");
    return video;
  }

  /** 下载/播放用：按角色校验后返回实体，避免 DTO 丢失 storageKey。 */
  async getEntityForUser(id: string, user: AuthenticatedUser): Promise<VideoEntity> {
    const video = await this.getEntityOrFail(id);
    if (user.role !== "ADMIN" && video.ownerId !== user.id) {
      throw forbidden("无权访问该视频");
    }
    return video;
  }

  async markStatus(id: string, status: VideoAssetStatus) {
    await this.videos.update({ id }, { status });
  }

  /** worker 用 FFprobe 探测后回填；后端不猜时长和分辨率。 */
  async applyProbe(id: string, metadata: VideoMetadata) {
    await this.videos.update(
      { id },
      {
        status: "PROBED",
        durationMs: metadata.durationMs ?? null,
        width: metadata.width ?? null,
        height: metadata.height ?? null,
        frameRate: metadata.frameRate !== undefined ? String(metadata.frameRate) : null,
        frameCount: metadata.frameCount ?? null,
        codec: metadata.codec ?? null,
        probedAt: new Date(),
      },
    );
  }

  async softDelete(id: string, user: AuthenticatedUser) {
    const video = await this.getEntityOrFail(id);
    if (user.role !== "ADMIN" && video.ownerId !== user.id) {
      throw forbidden("无权删除该视频");
    }
    await this.videos.softDelete({ id });
    return { ok: true };
  }

  async absolutePathOf(video: VideoEntity): Promise<string> {
    const absolute = this.storage.resolveKey(video.storageKey);
    if (!(await this.storage.exists(absolute))) {
      throw notFound("视频文件不存在");
    }
    return absolute;
  }
}
