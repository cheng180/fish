import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, Repository } from "typeorm";
import { z } from "zod";
import { UserPageSchema, type AdminSystemSummary, type UserPage } from "@fish/contracts";
import { conflict, notFound, parseOrThrow } from "../common/api-error.js";
import { UserEntity } from "../users/user.entity.js";
import { StorageService } from "../videos/storage.service.js";
import { AnalysisJobsService } from "../analysis-jobs/analysis-jobs.service.js";

const UserListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["ACTIVE", "DISABLED"]).optional(),
  role: z.enum(["USER", "ADMIN"]).optional(),
  keyword: z.string().max(64).optional(),
});

const UserStatusUpdateSchema = z.object({
  status: z.enum(["ACTIVE", "DISABLED"]),
});

/** 管理员能力（FR-06）：用户、任务、模型和系统状态。 */
@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    private readonly storage: StorageService,
    private readonly jobsService: AnalysisJobsService,
    private readonly dataSource: DataSource,
  ) {}

  async listUsers(query: unknown): Promise<UserPage> {
    const parsed = parseOrThrow(UserListQuerySchema, query);
    const builder = this.users.createQueryBuilder("user").orderBy("user.createdAt", "DESC");
    if (parsed.status) builder.andWhere("user.status = :status", { status: parsed.status });
    if (parsed.role) builder.andWhere("user.role = :role", { role: parsed.role });
    if (parsed.keyword) {
      builder.andWhere("user.username LIKE :keyword", { keyword: `%${parsed.keyword}%` });
    }
    const [rows, total] = await builder
      .skip((parsed.page - 1) * parsed.pageSize)
      .take(parsed.pageSize)
      .getManyAndCount();

    // 永远不返回 passwordHash。
    return UserPageSchema.parse({
      items: rows.map((row) => ({
        id: row.id,
        username: row.username,
        role: row.role,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
      })),
      page: parsed.page,
      pageSize: parsed.pageSize,
      total,
    });
  }

  async setUserStatus(id: string, input: unknown, actingAdminId: string) {
    const parsed = parseOrThrow(UserStatusUpdateSchema, input);
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw notFound("用户不存在");
    if (user.id === actingAdminId && parsed.status === "DISABLED") {
      throw conflict("CONFLICT", "不能禁用当前登录的管理员账号");
    }
    await this.users.update({ id }, { status: parsed.status });
    return { ok: true, user: { id: user.id, username: user.username, status: parsed.status } };
  }

  listJobs(query: unknown, ownerId?: string) {
    return this.jobsService.listForAdmin(query, ownerId);
  }

  retryJob(id: string) {
    return this.jobsService.retryByAdmin(id);
  }

  cancelJob(id: string) {
    return this.jobsService.cancelByAdmin(id);
  }

  /**
   * 系统状态摘要：V2 契约形状（users/farms/reports/jobs 分状态计数），
   * 同时保留旧字段（jobsByStatus、租约、worker 心跳、存储占用）兼容旧前端/脚本。
   */
  async systemSummary(): Promise<AdminSystemSummary & LegacySummaryFields> {
    const rows: { status: string; count: string | number }[] = await this.dataSource.query(
      `SELECT status, COUNT(*) AS count FROM analysis_jobs GROUP BY status`,
    );
    const jobsByStatus = Object.fromEntries(rows.map((row) => [row.status, Number(row.count)]));
    const jobsTotal = Object.values(jobsByStatus).reduce((total, count) => total + count, 0);

    const userRows: { total: string | number; active: string | number | null }[] =
      await this.dataSource.query(
        `SELECT COUNT(*) AS total, SUM(status = 'ACTIVE') AS active FROM users`,
      );
    const farmRows: { count: string | number }[] = await this.dataSource.query(
      `SELECT COUNT(*) AS count FROM farms`,
    );
    const videoRows: { count: string | number }[] = await this.dataSource.query(
      `SELECT COUNT(*) AS count FROM videos WHERE deleted_at IS NULL`,
    );
    const reportRows: { count: string | number }[] = await this.dataSource.query(
      `SELECT COUNT(*) AS count FROM reports`,
    );
    const staleRows: { count: string | number }[] = await this.dataSource.query(
      `SELECT COUNT(*) AS count FROM analysis_jobs WHERE status = 'RUNNING' AND lease_expires_at < NOW(3)`,
    );
    const heartbeatRows: { last_heartbeat: Date | null }[] = await this.dataSource.query(
      `SELECT MAX(heartbeat_at) AS last_heartbeat FROM job_attempts`,
    );

    const storage = await this.storage.usage();

    return {
      users: {
        total: Number(userRows[0]?.total ?? 0),
        active: Number(userRows[0]?.active ?? 0),
      },
      farms: Number(farmRows[0]?.count ?? 0),
      videos: Number(videoRows[0]?.count ?? 0),
      reports: Number(reportRows[0]?.count ?? 0),
      jobs: {
        total: jobsTotal,
        queued: jobsByStatus.QUEUED ?? 0,
        running: jobsByStatus.RUNNING ?? 0,
        succeeded: jobsByStatus.SUCCEEDED ?? 0,
        failed: jobsByStatus.FAILED ?? 0,
      },
      // 旧字段：兼容现有管理台脚本，暂不删除。
      jobsByStatus,
      runningWithExpiredLease: Number(staleRows[0]?.count ?? 0),
      lastWorkerHeartbeatAt: heartbeatRows[0]?.last_heartbeat
        ? new Date(heartbeatRows[0].last_heartbeat).toISOString()
        : null,
      storage,
    };
  }
}

type LegacySummaryFields = {
  jobsByStatus: Record<string, number>;
  runningWithExpiredLease: number;
  lastWorkerHeartbeatAt: string | null;
  storage: { totalBytes: number; uploadsBytes: number; resultsBytes: number };
};
