import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import {
  PHOTO_BATCH_MIME,
  ReportListPageSchema,
  ReportListQuerySchema,
  ReportSchema,
  type Report,
  type ReportListItem,
  type ReportListPage,
  type ReportListQuery,
} from "@fish/contracts";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { parseOrThrow } from "../common/api-error.js";

type ReportArchiveRow = {
  jobId: string;
  modelVersion: string;
  status: string;
  createdAt: Date | string;
  finishedAt: Date | string | null;
  videoId: string;
  fileName: string;
  mimeType: string | null;
  farmId: string | null;
  farmName: string | null;
  payload: unknown;
};

/**
 * 报告归档读模型：以 analysis_jobs 为主表（报告可能还没产出），
 * LEFT JOIN reports 取指标，所以 status 过滤对排队/失败任务同样有效。
 * 读多写少、跨表聚合，直接用 SQL 而不用实体关系，避免在实体层引入 N+1。
 */
const REPORT_ARCHIVE_FROM = `
  FROM analysis_jobs j
  INNER JOIN videos v ON v.id = j.video_id
  LEFT JOIN farms f ON f.id = v.farm_id
  LEFT JOIN reports r ON r.job_id = j.id
`;

@Injectable()
export class ReportArchiveService {
  constructor(private readonly dataSource: DataSource) {}

  /** GET /reports：管理员看全部，普通用户只看自己任务下的报告。 */
  async listForUser(user: AuthenticatedUser, query: unknown): Promise<ReportListPage> {
    const parsed: ReportListQuery = parseOrThrow(ReportListQuerySchema, query);
    return this.query(user.role === "ADMIN" ? undefined : user.id, parsed);
  }

  /** GET /farms/:id/reports：由调用方先做养殖场归属校验，这里只按 farmId 收敛。 */
  async listForFarm(farmId: string, user: AuthenticatedUser, query: unknown): Promise<ReportListPage> {
    const parsed: ReportListQuery = parseOrThrow(ReportListQuerySchema, query);
    return this.query(user.role === "ADMIN" ? undefined : user.id, { ...parsed, farmId });
  }

  private async query(
    ownerId: string | undefined,
    query: ReportListQuery,
  ): Promise<ReportListPage> {
    const conditions: string[] = [];
    // TypeORM 的 DataSource.query 走 mysql2 文本协议，只支持 ? 位置参数。
    const parameters: unknown[] = [];
    if (ownerId) {
      conditions.push("j.owner_id = ?");
      parameters.push(ownerId);
    }
    if (query.farmId) {
      conditions.push("v.farm_id = ?");
      parameters.push(query.farmId);
    }
    if (query.status) {
      conditions.push("j.status = ?");
      parameters.push(query.status);
    }
    if (query.q) {
      conditions.push("(v.file_name LIKE ? OR f.name LIKE ?)");
      parameters.push(`%${query.q}%`, `%${query.q}%`);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const totalRows: { total: string | number }[] = await this.dataSource.query(
      `SELECT COUNT(*) AS total ${REPORT_ARCHIVE_FROM} ${where}`,
      parameters,
    );
    const rows: ReportArchiveRow[] = await this.dataSource.query(
      `SELECT
         j.id AS jobId,
         j.model_version AS modelVersion,
         j.status AS status,
         j.created_at AS createdAt,
         j.finished_at AS finishedAt,
         v.id AS videoId,
         v.file_name AS fileName,
         v.mime_type AS mimeType,
         f.id AS farmId,
         f.name AS farmName,
         r.payload AS payload
       ${REPORT_ARCHIVE_FROM} ${where}
       ORDER BY j.created_at DESC, j.id DESC
       LIMIT ? OFFSET ?`,
      [...parameters, query.pageSize, (query.page - 1) * query.pageSize],
    );

    return ReportListPageSchema.parse({
      items: rows.map((row) => this.toListItem(row)),
      page: query.page,
      pageSize: query.pageSize,
      total: Number(totalRows[0]?.total ?? 0),
    });
  }

  private toListItem(row: ReportArchiveRow): ReportListItem {
    const report = this.parsePayload(row.payload);
    // 照片批次资产用 MIME 标记；报告里也带 mediaType（旧报告没有）。两者任一即可识别。
    const mediaType =
      report?.mediaType ?? (row.mimeType === PHOTO_BATCH_MIME ? ("PHOTO" as const) : undefined);
    const item: ReportListItem = {
      jobId: row.jobId,
      videoId: row.videoId,
      fileName: row.fileName,
      modelVersion: row.modelVersion,
      status: row.status as ReportListItem["status"],
      createdAt: this.toIso(row.createdAt),
      ...(mediaType ? { mediaType } : {}),
      ...(report?.photos && report.photos.length > 0 ? { photoCount: report.photos.length } : {}),
      ...(row.farmId ? { farmId: row.farmId } : {}),
      ...(row.farmName ? { farmName: row.farmName } : {}),
      ...(row.finishedAt ? { finishedAt: this.toIso(row.finishedAt) } : {}),
    };
    if (!report) return item;
    return {
      ...item,
      averageFishPerFrame: report.counts.averageFishPerFrame,
      trackCount: report.counts.trackCount,
      ...(report.species.length > 0 ? { topSpecies: report.species } : {}),
      health: report.health,
    };
  }

  /** 历史 payload 解析失败时降级为任务信息，不让一条脏数据打挂整个列表。 */
  private parsePayload(payload: unknown): Report | null {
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

  private toIso(value: Date | string): string {
    return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
  }
}
