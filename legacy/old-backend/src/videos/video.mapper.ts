import { PHOTO_BATCH_MIME, type VideoAsset, type VideoMetadata } from "@fish/contracts";
import type { VideoEntity } from "./video.entity.js";

export function toVideoAsset(entity: VideoEntity): VideoAsset {
  const metadata: VideoMetadata = {};
  if (entity.durationMs !== null) metadata.durationMs = entity.durationMs;
  if (entity.width !== null) metadata.width = entity.width;
  if (entity.height !== null) metadata.height = entity.height;
  if (entity.frameRate !== null) metadata.frameRate = Number(entity.frameRate);
  if (entity.frameCount !== null) metadata.frameCount = entity.frameCount;
  if (entity.codec !== null) metadata.codec = entity.codec;
  if (entity.probedAt !== null) metadata.probedAt = entity.probedAt.toISOString();

  // 照片批次复用 videos 表，用 MIME 区分媒体类型；旧视频数据没有该字段，按 VIDEO 处理。
  const mediaType: VideoAsset["mediaType"] =
    entity.mimeType === PHOTO_BATCH_MIME ? "PHOTO" : "VIDEO";

  return {
    id: entity.id,
    ownerId: entity.ownerId,
    fileName: entity.fileName,
    sizeBytes: Number(entity.sizeBytes),
    status: entity.status,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
    mediaType,
    ...(entity.mimeType ? { mimeType: entity.mimeType } : {}),
    ...(entity.sha256 ? { sha256: entity.sha256 } : {}),
    ...(entity.farmId ? { farmId: entity.farmId } : {}),
    ...(entity.durationMs !== null ? { durationMs: entity.durationMs } : {}),
    ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
  };
}
