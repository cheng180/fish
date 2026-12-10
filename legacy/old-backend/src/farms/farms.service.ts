import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { rename } from "node:fs/promises";
import { extname } from "node:path";
import { DataSource, Repository, type QueryDeepPartialEntity } from "typeorm";
import {
  FarmAdviceSchema,
  FarmCreateSchema,
  FarmListQuerySchema,
  FarmPageSchema,
  FarmPhotoPageSchema,
  FarmPhotoSchema,
  FarmSchema,
  FarmSummarySchema,
  FarmUpdateSchema,
  ReportSchema,
  type Farm,
  type FarmAdvice,
  type FarmAdviceLevel,
  type FarmListQuery,
  type FarmPage,
  type FarmPhoto,
  type FarmPhotoPage,
  type FarmSummary,
  type Report,
  type ReportListPage,
} from "@fish/contracts";
import { z } from "zod";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { badRequest, forbidden, notFound, parseOrThrow } from "../common/api-error.js";
import { ReportArchiveService } from "../reports/report-archive.service.js";
import { StorageService } from "../videos/storage.service.js";
import { FarmPhotoEntity } from "./farm-photo.entity.js";
import { FarmEntity } from "./farm.entity.js";
import { toFarmFromEntity, toFarmFromRow, toFarmPhoto, type FarmRow } from "./farm.mapper.js";

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const ALLOWED_PHOTO_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const ALLOWED_PHOTO_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp"]);
const PHOTO_MIME_BY_EXTENSION: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

/** 规则化建议的口径说明，前端必须原样展示。 */
const ADVICE_BASIS = "基于已归档报告与养殖场档案的规则建议，非模型预测";
const HIGH_AVERAGE_FISH_PER_FRAME = 40;
const LOW_AVERAGE_FISH_PER_FRAME = 3;
const HIGH_DEAD_RATIO = 0.05;
const HIGH_UNCERTAIN_RATIO = 0.2;
const STALE_REPORT_DAYS = 30;

const FarmPhotoListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(24),
});

const FarmPhotoUploadBodySchema = z.object({
  caption: z.string().trim().max(200).optional(),
});

/** 列表/详情用同一条聚合 SQL：养殖场 + 照片/视频/报告计数 + 最新照片封面。 */
const FARM_SELECT = `
  SELECT
    f.id AS id,
    f.owner_id AS ownerId,
    f.name AS name,
    f.location AS location,
    f.area_mu AS areaMu,
    f.water_type AS waterType,
    f.species AS species,
    f.stocking_density AS stockingDensity,
    f.description AS description,
    f.created_at AS createdAt,
    f.updated_at AS updatedAt,
    (SELECT COUNT(*) FROM farm_photos ph WHERE ph.farm_id = f.id) AS photoCount,
    (SELECT COUNT(*) FROM videos v WHERE v.farm_id = f.id AND v.deleted_at IS NULL) AS videoCount,
    (SELECT COUNT(*) FROM reports r INNER JOIN videos rv ON rv.id = r.video_id WHERE rv.farm_id = f.id)
      AS reportCount,
    (SELECT ph2.id FROM farm_photos ph2 WHERE ph2.farm_id = f.id
      ORDER BY ph2.created_at DESC, ph2.id DESC LIMIT 1) AS latestPhotoId
  FROM farms f
`;

export type UploadedPhotoInfo = {
  originalName: string;
  mimeType?: string;
  sizeBytes: number;
  absolutePath: string;
};

type JobStatusRow = { status: string; count: string | number };
type CountRow = { count: string | number; latestReportAt?: Date | string | null };
type PayloadRow = { payload: unknown };

type SummaryData = {
  summary: FarmSummary;
  report: Report | null;
};

function hasKey(value: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

/** 可选字符串统一归一：空白视为未填写（存 NULL），避免库里出现空串和 NULL 两种“空”。 */
function normalizeOptionalText(value: string | undefined): string | null {
  if (value === undefined) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

@Injectable()
export class FarmsService {
  private readonly logger = new Logger(FarmsService.name);

  constructor(
    @InjectRepository(FarmEntity) private readonly farms: Repository<FarmEntity>,
    @InjectRepository(FarmPhotoEntity) private readonly photos: Repository<FarmPhotoEntity>,
    private readonly dataSource: DataSource,
    private readonly storage: StorageService,
    private readonly reportArchive: ReportArchiveService,
  ) {}

  // ---------------------------------------------------------------- 养殖场 CRUD

  /** 当前用户可见的养殖场：管理员看全部，普通用户只看自己的；支持名称/位置模糊搜索。 */
  async listForUser(user: AuthenticatedUser, query: unknown): Promise<FarmPage> {
    const parsed: FarmListQuery = parseOrThrow(FarmListQuerySchema, query);
    const conditions: string[] = [];
    // TypeORM 的 DataSource.query 走 mysql2 文本协议，只支持 ? 位置参数。
    const parameters: unknown[] = [];
    if (user.role !== "ADMIN") {
      conditions.push("f.owner_id = ?");
      parameters.push(user.id);
    }
    if (parsed.q) {
      conditions.push("(f.name LIKE ? OR f.location LIKE ?)");
      parameters.push(`%${parsed.q}%`, `%${parsed.q}%`);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const totalRows: { total: string | number }[] = await this.dataSource.query(
      `SELECT COUNT(*) AS total FROM farms f ${where}`,
      parameters,
    );
    const rows: FarmRow[] = await this.dataSource.query(
      `${FARM_SELECT} ${where}
       ORDER BY f.created_at DESC, f.id DESC
       LIMIT ? OFFSET ?`,
      [...parameters, parsed.pageSize, (parsed.page - 1) * parsed.pageSize],
    );

    return FarmPageSchema.parse({
      items: rows.map(toFarmFromRow),
      page: parsed.page,
      pageSize: parsed.pageSize,
      total: Number(totalRows[0]?.total ?? 0),
    });
  }

  async create(user: AuthenticatedUser, input: unknown): Promise<Farm> {
    const request = parseOrThrow(FarmCreateSchema, input);
    const entity = this.farms.create({
      id: randomUUID(),
      // 永不信任请求体里的 ownerId：归属只由登录态决定。
      ownerId: user.id,
      name: request.name,
      location: normalizeOptionalText(request.location),
      areaMu: request.areaMu !== undefined ? String(request.areaMu) : null,
      waterType: normalizeOptionalText(request.waterType),
      species: normalizeOptionalText(request.species),
      stockingDensity:
        request.stockingDensity !== undefined ? String(request.stockingDensity) : null,
      description: normalizeOptionalText(request.description),
      coverStorageKey: null,
    });
    await this.farms.insert(entity);
    return FarmSchema.parse(toFarmFromEntity(entity));
  }

  async getDetail(id: string, user: AuthenticatedUser): Promise<Farm> {
    const row = await this.loadFarmRow(id);
    if (!row) throw notFound("养殖场不存在");
    this.assertCanAccess(row.ownerId, user, "无权访问该养殖场");
    return FarmSchema.parse(toFarmFromRow(row));
  }

  async update(id: string, user: AuthenticatedUser, input: unknown): Promise<Farm> {
    const entity = await this.getEntityForUser(id, user, "无权修改该养殖场");
    const request = parseOrThrow(FarmUpdateSchema, input);
    const patch: QueryDeepPartialEntity<FarmEntity> = {};
    if (hasKey(request, "name")) patch.name = request.name;
    if (hasKey(request, "location")) patch.location = normalizeOptionalText(request.location);
    if (hasKey(request, "areaMu")) {
      patch.areaMu = request.areaMu !== undefined ? String(request.areaMu) : null;
    }
    if (hasKey(request, "waterType")) patch.waterType = normalizeOptionalText(request.waterType);
    if (hasKey(request, "species")) patch.species = normalizeOptionalText(request.species);
    if (hasKey(request, "stockingDensity")) {
      patch.stockingDensity =
        request.stockingDensity !== undefined ? String(request.stockingDensity) : null;
    }
    if (hasKey(request, "description")) {
      patch.description = normalizeOptionalText(request.description);
    }

    if (Object.keys(patch).length > 0) {
      await this.farms.update({ id: entity.id }, patch);
    }
    return this.getDetail(entity.id, user);
  }

  // ---------------------------------------------------------------- 照片

  /** 上传前校验：仅 png/jpg/jpeg/webp，单张不超过 10MB。 */
  assertPhotoUploadAllowed(fileName: string, sizeBytes: number, mimeType?: string) {
    const extension = extname(fileName).toLowerCase();
    if (!ALLOWED_PHOTO_EXTENSIONS.has(extension)) {
      throw badRequest("UNSUPPORTED_IMAGE", `仅支持 ${[...ALLOWED_PHOTO_EXTENSIONS].join(" / ")} 格式`);
    }
    if (sizeBytes <= 0 || sizeBytes > MAX_PHOTO_BYTES) {
      throw badRequest(
        "IMAGE_TOO_LARGE",
        `照片大小必须在 1 字节到 ${MAX_PHOTO_BYTES / 1024 / 1024} MB 之间`,
      );
    }
    if (mimeType && !ALLOWED_PHOTO_MIME_TYPES.has(mimeType)) {
      throw badRequest("UNSUPPORTED_IMAGE", `不支持的图片类型：${mimeType}`);
    }
  }

  async uploadPhoto(
    id: string,
    user: AuthenticatedUser,
    file: UploadedPhotoInfo | undefined,
    body: unknown,
  ): Promise<FarmPhoto> {
    if (!file) throw badRequest("FILE_REQUIRED", "请选择要上传的照片文件");
    this.assertPhotoUploadAllowed(file.originalName, file.sizeBytes, file.mimeType);
    const farm = await this.getEntityForUser(id, user, "无权为该养殖场上传照片");
    const { caption } = parseOrThrow(FarmPhotoUploadBodySchema, body ?? {});

    const photoId = randomUUID();
    const storageKey = this.storage.buildFarmPhotoKey(farm.id, photoId, file.originalName);
    const absolutePath = this.storage.resolveKey(storageKey);
    await this.storage.ensureDirFor(absolutePath);
    await rename(file.absolutePath, absolutePath);
    const sizeBytes = await this.storage.fileSize(absolutePath);

    const entity = this.photos.create({
      id: photoId,
      farmId: farm.id,
      fileName: file.originalName,
      storageKey,
      caption: normalizeOptionalText(caption),
      sizeBytes,
    });
    try {
      await this.photos.insert(entity);
    } catch (error) {
      // 入库失败不能留下孤儿文件。
      await this.storage.removeFile(absolutePath).catch(() => undefined);
      throw error;
    }
    return FarmPhotoSchema.parse(toFarmPhoto(entity));
  }

  async listPhotos(id: string, user: AuthenticatedUser, query: unknown): Promise<FarmPhotoPage> {
    await this.getEntityForUser(id, user, "无权查看该养殖场照片");
    const parsed = parseOrThrow(FarmPhotoListQuerySchema, query);
    const [rows, total] = await this.photos.findAndCount({
      where: { farmId: id },
      order: { createdAt: "DESC" },
      skip: (parsed.page - 1) * parsed.pageSize,
      take: parsed.pageSize,
    });
    return FarmPhotoPageSchema.parse({
      items: rows.map(toFarmPhoto),
      page: parsed.page,
      pageSize: parsed.pageSize,
      total,
    });
  }

  /** 照片流：鉴权后返回绝对路径和 Content-Type，由 controller 下发。 */
  async getPhotoFile(id: string, photoId: string, user: AuthenticatedUser) {
    await this.getEntityForUser(id, user, "无权查看该养殖场照片");
    const photo = await this.photos.findOne({ where: { id: photoId, farmId: id } });
    if (!photo) throw notFound("照片不存在");
    const absolutePath = this.storage.resolveKey(photo.storageKey);
    if (!(await this.storage.exists(absolutePath))) {
      throw notFound("照片文件不存在");
    }
    const extension = extname(photo.fileName).toLowerCase();
    return {
      absolutePath,
      size: await this.storage.fileSize(absolutePath),
      mimeType: PHOTO_MIME_BY_EXTENSION[extension] ?? "application/octet-stream",
    };
  }

  async deletePhoto(id: string, photoId: string, user: AuthenticatedUser) {
    await this.getEntityForUser(id, user, "无权删除该养殖场照片");
    const photo = await this.photos.findOne({ where: { id: photoId, farmId: id } });
    if (!photo) throw notFound("照片不存在");
    await this.photos.delete({ id: photo.id });
    // 文件删除失败不回滚记录：数据库是事实来源，稍后可以按 storageKey 清理。
    await this.storage
      .removeFile(this.storage.resolveKey(photo.storageKey))
      .catch((error) => this.logger.warn(`照片文件删除失败 ${photo.storageKey}: ${String(error)}`));
    return { ok: true };
  }

  // ---------------------------------------------------------------- 汇总 / 建议 / 报告

  async summary(id: string, user: AuthenticatedUser): Promise<FarmSummary> {
    const farm = await this.getEntityForUser(id, user, "无权查看该养殖场汇总");
    const { summary } = await this.loadSummaryData(farm.id);
    return FarmSummarySchema.parse(summary);
  }

  async advice(id: string, user: AuthenticatedUser): Promise<FarmAdvice> {
    const farm = await this.getEntityForUser(id, user, "无权查看该养殖场建议");
    const { summary, report } = await this.loadSummaryData(farm.id);
    const photoCount = await this.photos.count({ where: { farmId: farm.id } });
    return FarmAdviceSchema.parse({
      farmId: farm.id,
      generatedAt: new Date().toISOString(),
      basis: ADVICE_BASIS,
      items: this.buildAdviceItems(farm, summary, report, photoCount),
    });
  }

  async listReports(id: string, user: AuthenticatedUser, query: unknown): Promise<ReportListPage> {
    await this.getEntityForUser(id, user, "无权查看该养殖场报告");
    return this.reportArchive.listForFarm(id, user, query);
  }

  /** 聚合口径：视频数 = 未删除视频；任务/报告 = 这些视频下的全部历史任务与已归档报告。 */
  private async loadSummaryData(farmId: string): Promise<SummaryData> {
    const [videoRows, jobRows, reportRows, latestRows] = await Promise.all([
      this.dataSource.query(
        `SELECT COUNT(*) AS count FROM videos WHERE farm_id = ? AND deleted_at IS NULL`,
        [farmId],
      ) as Promise<CountRow[]>,
      this.dataSource.query(
        `SELECT j.status AS status, COUNT(*) AS count
         FROM analysis_jobs j INNER JOIN videos v ON v.id = j.video_id
         WHERE v.farm_id = ?
         GROUP BY j.status`,
        [farmId],
      ) as Promise<JobStatusRow[]>,
      this.dataSource.query(
        `SELECT COUNT(*) AS count, MAX(r.generated_at) AS latestReportAt
         FROM reports r INNER JOIN videos v ON v.id = r.video_id
         WHERE v.farm_id = ?`,
        [farmId],
      ) as Promise<CountRow[]>,
      this.dataSource.query(
        `SELECT r.payload AS payload
         FROM reports r INNER JOIN videos v ON v.id = r.video_id
         WHERE v.farm_id = ?
         ORDER BY r.generated_at DESC, r.created_at DESC
         LIMIT 1`,
        [farmId],
      ) as Promise<PayloadRow[]>,
    ]);

    const jobsByStatus: Record<string, number> = {};
    for (const row of jobRows) {
      jobsByStatus[row.status] = Number(row.count);
    }
    const jobCount = Object.values(jobsByStatus).reduce((total, count) => total + count, 0);
    const reportCount = Number(reportRows[0]?.count ?? 0);
    const latestReportAt = reportRows[0]?.latestReportAt
      ? toIso(reportRows[0].latestReportAt)
      : undefined;
    const report = this.parseReportPayload(latestRows[0]?.payload);

    const summary: FarmSummary = {
      farmId,
      videoCount: Number(videoRows[0]?.count ?? 0),
      jobCount,
      succeededCount: jobsByStatus.SUCCEEDED ?? 0,
      failedCount: jobsByStatus.FAILED ?? 0,
      reportCount,
      ...(latestReportAt ? { latestReportAt } : {}),
      ...(report
        ? {
            averageFishPerFrame: report.counts.averageFishPerFrame,
            trackCount: report.counts.trackCount,
            ...(report.species.length > 0 ? { topSpecies: report.species } : {}),
            health: report.health,
          }
        : {}),
    };
    return { summary, report };
  }

  private buildAdviceItems(
    farm: FarmEntity,
    summary: FarmSummary,
    report: Report | null,
    photoCount: number,
  ): Array<{ title: string; detail: string; level: FarmAdviceLevel }> {
    const items: Array<{ title: string; detail: string; level: FarmAdviceLevel }> = [];
    const push = (level: FarmAdviceLevel, title: string, detail: string) =>
      items.push({ level, title, detail });

    if (summary.reportCount === 0) {
      push(
        "action",
        "先完成一次视频分析",
        "该养殖场还没有归档报告。建议先上传池塘视频并创建分析任务，拿到第一份报告后再做养殖决策。",
      );
    } else if (summary.latestReportAt) {
      const staleDays = Math.floor(
        (Date.now() - new Date(summary.latestReportAt).getTime()) / (24 * 60 * 60 * 1000),
      );
      if (staleDays >= STALE_REPORT_DAYS) {
        push(
          "warning",
          "较长时间没有新增报告",
          `距离最近一次报告已 ${staleDays} 天，建议安排新一轮采样，跟踪鱼群数量和健康变化。`,
        );
      }
    }

    if (summary.failedCount > 0) {
      push(
        "warning",
        "存在失败的分析任务",
        `该养殖场有 ${summary.failedCount} 个任务失败。请先查看失败原因（视频损坏、模型服务不可用等），再决定是否重试。`,
      );
    }

    const health = report?.health;
    if (health) {
      const total = health.normal + health.suspectedDead + health.uncertain;
      if (total > 0 && health.suspectedDead / total > HIGH_DEAD_RATIO) {
        push(
          "action",
          "疑似死亡比例偏高",
          `最近报告里疑似死亡 ${health.suspectedDead} / ${total}（${((health.suspectedDead / total) * 100).toFixed(1)}%）。建议尽快现场巡塘确认，并及时处理死鱼、检查水质。`,
        );
      }
      if (total > 0 && health.uncertain / total > HIGH_UNCERTAIN_RATIO) {
        push(
          "warning",
          "低置信度样本偏多",
          `最近报告里不确定样本占 ${((health.uncertain / total) * 100).toFixed(1)}%。建议补光、稳定拍摄角度后重拍，并人工复核不确定时间段。`,
        );
      }
    }

    if (summary.averageFishPerFrame !== undefined) {
      if (summary.averageFishPerFrame > HIGH_AVERAGE_FISH_PER_FRAME) {
        push(
          "warning",
          "单帧鱼数偏高",
          `最近报告平均每帧 ${summary.averageFishPerFrame.toFixed(1)} 尾，可能密度较高或鱼群聚集在投喂点。注意增氧和投喂节奏，并人工核查聚集原因。`,
        );
      } else if (summary.averageFishPerFrame < LOW_AVERAGE_FISH_PER_FRAME) {
        push(
          "info",
          "单帧检测鱼数偏低",
          `最近报告平均每帧只有 ${summary.averageFishPerFrame.toFixed(1)} 尾。可能是拍摄角度、水质浑浊或放养密度偏低，建议补拍近水面清晰视频并核对放养量。`,
        );
      }
    }

    if (report && report.risks.length > 0) {
      push(
        "info",
        "报告存在风险片段",
        `最近报告标记了 ${report.risks.length} 段低置信度/反光/遮挡片段，建议人工回看对应时间段，确认是否影响结论。`,
      );
    }

    if (photoCount === 0) {
      push(
        "info",
        "补充养殖场照片",
        "档案里还没有照片。上传池塘、增氧机、投喂点照片，方便巡塘时对照现场与历史状态。",
      );
    }
    if (farm.areaMu === null || farm.stockingDensity === null) {
      push(
        "info",
        "完善养殖档案",
        "面积或放养密度未填写。补齐后可核对“尾/亩”实际密度，让后续建议更贴合养殖场规模。",
      );
    }
    if (!farm.species) {
      push("info", "补充主养品种", "主养品种未填写，建议补全档案，方便结合鱼种习性解读报告。");
    }

    if (items.length === 0) {
      push(
        "info",
        "指标平稳，保持定期复测",
        "最近报告未发现明显异常，档案信息也较完整。建议保持当前管理节奏，并定期上传新视频复测。",
      );
    }
    return items;
  }

  private parseReportPayload(payload: unknown): Report | null {
    if (!payload) return null;
    let value = payload;
    if (typeof payload === "string") {
      try {
        value = JSON.parse(payload);
      } catch {
        return null;
      }
    }
    const parsed = ReportSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
  }

  // ---------------------------------------------------------------- 内部查询/权限

  private async loadFarmRow(id: string): Promise<FarmRow | null> {
    const rows: FarmRow[] = await this.dataSource.query(
      `${FARM_SELECT} WHERE f.id = ? LIMIT 1`,
      [id],
    );
    return rows[0] ?? null;
  }

  async getEntityOrFail(id: string): Promise<FarmEntity> {
    const farm = await this.farms.findOne({ where: { id } });
    if (!farm) throw notFound("养殖场不存在");
    return farm;
  }

  /** 养殖场读写权限：所有者或管理员；越权统一 403，不泄露资源是否存在。 */
  async getEntityForUser(
    id: string,
    user: AuthenticatedUser,
    forbiddenMessage = "无权访问该养殖场",
  ): Promise<FarmEntity> {
    const farm = await this.getEntityOrFail(id);
    this.assertCanAccess(farm.ownerId, user, forbiddenMessage);
    return farm;
  }

  private assertCanAccess(ownerId: string, user: AuthenticatedUser, message: string) {
    if (user.role !== "ADMIN" && ownerId !== user.id) {
      throw forbidden(message);
    }
  }

  /** 视频上传时校验 farmId 归属：不存在 404，存在但不属于当前用户 403。 */
  async assertOwnedFarmForVideo(farmId: string, ownerId: string) {
    const farm = await this.farms.findOne({ where: { id: farmId } });
    if (!farm) throw notFound("养殖场不存在");
    if (farm.ownerId !== ownerId) throw forbidden("无权使用该养殖场");
    return farm;
  }
}
