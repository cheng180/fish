import type { Farm, FarmPhoto } from "@fish/contracts";
import type { FarmPhotoEntity } from "./farm-photo.entity.js";
import type { FarmEntity } from "./farm.entity.js";

/** 养殖场统计：列表页/详情页一次带出，避免前端逐个接口查。 */
export type FarmCounts = {
  photoCount: number;
  videoCount: number;
  reportCount: number;
};

/** 列表/详情用 SQL 聚合读模型（snake_case 已别名成 camelCase）。 */
export type FarmRow = {
  id: string;
  ownerId: string;
  name: string;
  location: string | null;
  areaMu: string | number | null;
  waterType: string | null;
  species: string | null;
  stockingDensity: string | number | null;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  photoCount: string | number;
  videoCount: string | number;
  reportCount: string | number;
  latestPhotoId: string | null;
};

/** 契约里的封面/照片 URL 统一指向后端同源接口，前端带 Bearer 取二进制。 */
export function farmPhotoUrl(farmId: string, photoId: string): string {
  return `/api/v1/farms/${farmId}/photos/${photoId}/file`;
}

function optionalNumber(value: string | number | null): number | undefined {
  if (value === null) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function optionalText(value: string | null): string | undefined {
  return value === null || value === "" ? undefined : value;
}

function mapFarm(
  record: Pick<
    FarmEntity,
    | "id"
    | "ownerId"
    | "name"
    | "location"
    | "areaMu"
    | "waterType"
    | "species"
    | "stockingDensity"
    | "description"
    | "createdAt"
    | "updatedAt"
  >,
  counts?: FarmCounts,
  latestPhotoId?: string | null,
): Farm {
  const areaMu = optionalNumber(record.areaMu);
  const stockingDensity = optionalNumber(record.stockingDensity);
  return {
    id: record.id,
    ownerId: record.ownerId,
    name: record.name,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    ...(optionalText(record.location) !== undefined ? { location: record.location! } : {}),
    ...(areaMu !== undefined ? { areaMu } : {}),
    ...(optionalText(record.waterType) !== undefined ? { waterType: record.waterType! } : {}),
    ...(optionalText(record.species) !== undefined ? { species: record.species! } : {}),
    ...(stockingDensity !== undefined ? { stockingDensity } : {}),
    ...(optionalText(record.description) !== undefined
      ? { description: record.description! }
      : {}),
    ...(latestPhotoId ? { coverUrl: farmPhotoUrl(record.id, latestPhotoId) } : {}),
    ...(counts
      ? {
          photoCount: counts.photoCount,
          videoCount: counts.videoCount,
          reportCount: counts.reportCount,
        }
      : {}),
  };
}

export function toFarmFromEntity(entity: FarmEntity, counts?: FarmCounts): Farm {
  return mapFarm(entity, counts);
}

export function toFarmFromRow(row: FarmRow): Farm {
  return mapFarm(
    {
      id: row.id,
      ownerId: row.ownerId,
      name: row.name,
      location: row.location,
      areaMu: row.areaMu,
      waterType: row.waterType,
      species: row.species,
      stockingDensity: row.stockingDensity,
      description: row.description,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    },
    {
      photoCount: Number(row.photoCount),
      videoCount: Number(row.videoCount),
      reportCount: Number(row.reportCount),
    },
    row.latestPhotoId,
  );
}

export function toFarmPhoto(entity: FarmPhotoEntity): FarmPhoto {
  return {
    id: entity.id,
    farmId: entity.farmId,
    fileName: entity.fileName,
    url: farmPhotoUrl(entity.farmId, entity.id),
    sizeBytes: Number(entity.sizeBytes),
    createdAt: entity.createdAt.toISOString(),
    ...(entity.caption ? { caption: entity.caption } : {}),
  };
}
