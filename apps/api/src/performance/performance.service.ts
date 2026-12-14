import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { Repository } from "typeorm";
import { z } from "zod";
import type {
  PerformanceEndpointStat,
  PerformanceRun,
  PerformanceStartRequest,
  PerformanceSummary,
  PerformanceTimelinePoint,
} from "@fish/contracts";
import { conflict, notFound, parseOrThrow } from "../common/api-error.js";
import { PerformanceRunEntity } from "./performance-run.entity.js";

// 运行期只依赖本地 schema：旧服务器上的 @fish/contracts 可能是上一版构建，
// 不能因为新增契约导出就让 API 启动失败。
const LocalStartSchema = z.object({
  concurrency: z.coerce.number().int().min(1).max(3).default(2),
  durationSeconds: z.coerce.number().int().min(5).max(15).default(8),
});

type Sample = {
  timestampMs: number;
  endpoint: string;
  elapsedMs: number;
  status: number;
  ok: boolean;
};

type EndpointSpec = { key: string; path: string; authentication: boolean };

const DEFAULT_TARGET = "http://127.0.0.1:3001/api/v1";

/** 只读性能快照：固定 GET 接口、低并发、短时间；不写业务数据。 */
@Injectable()
export class PerformanceService {
  private readonly logger = new Logger(PerformanceService.name);

  constructor(
    @InjectRepository(PerformanceRunEntity)
    private readonly runs: Repository<PerformanceRunEntity>,
  ) {}

  async start(
    userId: string,
    authorization: string | undefined,
    input: unknown,
  ): Promise<PerformanceRun> {
    const request: PerformanceStartRequest = parseOrThrow(LocalStartSchema, input ?? {});
    // 进程重启或容器重启后可能留下 RUNNING 记录；超过 2 分钟视为失败，避免永久阻塞。
    await this.runs
      .createQueryBuilder()
      .update(PerformanceRunEntity)
      .set({ status: "FAILED", finishedAt: new Date(), errorMessage: "进程重启或执行超时，自动关闭" })
      .where("status = :status AND started_at < :cutoff", {
        status: "RUNNING",
        cutoff: new Date(Date.now() - 120_000),
      })
      .execute();
    const active = await this.runs.count({ where: { status: "RUNNING" } });
    if (active > 0) {
      throw conflict("PERFORMANCE_RUN_ACTIVE", "已有性能测试正在运行，请等待完成后再试");
    }

    const target = (process.env.PERFORMANCE_TARGET_URL?.trim() || DEFAULT_TARGET).replace(/\/+$/, "");
    const token = authorization?.trim();
    if (!token && request.concurrency > 0) {
      // 仍然允许只测公开健康接口，但管理员按钮会带 Bearer；这里只做说明。
      this.logger.warn("性能测试没有 Authorization，认证接口会被计为错误");
    }

    const entity = this.runs.create({
      id: randomUUID(),
      status: "RUNNING",
      target,
      concurrency: request.concurrency,
      durationSeconds: request.durationSeconds,
      createdBy: userId,
      summary: null,
      errorMessage: null,
      startedAt: new Date(),
      finishedAt: null,
    });
    await this.runs.save(entity);
    void this.execute(entity.id, target, request, token).catch((error: unknown) => {
      this.logger.error(`性能测试后台执行失败：${String(error)}`);
    });
    return this.toRun(entity);
  }

  async list(): Promise<PerformanceRun[]> {
    const rows = await this.runs.find({ order: { startedAt: "DESC" }, take: 20 });
    return rows.map((row) => this.toRun(row));
  }

  async get(id: string): Promise<PerformanceRun> {
    const row = await this.runs.findOne({ where: { id } });
    if (!row) throw notFound("性能测试记录不存在");
    return this.toRun(row);
  }

  private async execute(
    id: string,
    target: string,
    request: PerformanceStartRequest,
    authorization: string | undefined,
  ): Promise<void> {
    const started = Date.now();
    try {
      const endpoints: EndpointSpec[] = [
        { key: "健康检查 /health", path: "/health", authentication: false },
        { key: "当前用户 /auth/me", path: "/auth/me", authentication: true },
        { key: "养殖场列表 /farms", path: "/farms?page=1&pageSize=20", authentication: true },
        { key: "报告列表 /reports", path: "/reports?page=1&pageSize=20", authentication: true },
        { key: "模型目录 /model-versions", path: "/model-versions?task=segment", authentication: true },
      ];
      const available = authorization
        ? endpoints
        : endpoints.filter((endpoint) => !endpoint.authentication);
      if (available.length === 0) throw new Error("没有可测试的接口");

      const samples: Sample[] = [];
      const deadline = started + request.durationSeconds * 1000;
      const workers = Array.from({ length: request.concurrency }, async (_, workerIndex) => {
        let index = workerIndex % available.length;
        while (Date.now() < deadline) {
          const endpoint = available[index % available.length];
          const requestStarted = Date.now();
          let status = 0;
          let ok = false;
          try {
            const headers: Record<string, string> = {};
            if (endpoint.authentication && authorization) headers.Authorization = authorization;
            const response = await fetch(`${target}${endpoint.path}`, {
              method: "GET",
              headers,
              signal: AbortSignal.timeout(5000),
            });
            status = response.status;
            ok = response.ok;
            await response.arrayBuffer();
          } catch {
            status = 0;
          }
          samples.push({
            timestampMs: requestStarted - started,
            endpoint: endpoint.key,
            elapsedMs: Math.max(0, Date.now() - requestStarted),
            status,
            ok,
          });
          index += 1;
        }
      });
      await Promise.all(workers);

      const summary = this.summarize(samples, request.durationSeconds);
      await this.runs.update(
        { id },
        {
          status: "FINISHED",
          summary: summary as never,
          finishedAt: new Date(),
          errorMessage: samples.length === 0 ? "没有采集到样本" : null,
        },
      );
    } catch (error) {
      await this.runs.update(
        { id },
        {
          status: "FAILED",
          finishedAt: new Date(),
          errorMessage: error instanceof Error ? error.message.slice(0, 512) : "执行失败",
        },
      );
    }
  }

  private summarize(samples: Sample[], durationSeconds: number): PerformanceSummary {
    const elapsedSeconds = Math.max(1, durationSeconds);
    const durations = samples.map((sample) => sample.elapsedMs);
    const errors = samples.filter((sample) => !sample.ok).length;
    const sorted = [...samples].sort((a, b) => a.timestampMs - b.timestampMs);
    const endpoints = new Map<string, Sample[]>();
    for (const sample of sorted) {
      const bucket = endpoints.get(sample.endpoint) ?? [];
      bucket.push(sample);
      endpoints.set(sample.endpoint, bucket);
    }
    const endpointStats: PerformanceEndpointStat[] = [...endpoints.entries()]
      .map(([endpoint, values]) => {
        const endpointErrors = values.filter((value) => !value.ok).length;
        const endpointDurations = values.map((value) => value.elapsedMs);
        return {
          endpoint,
          requests: values.length,
          errors: endpointErrors,
          errorRate: this.rate(endpointErrors, values.length),
          avgMs: this.average(endpointDurations),
          p95Ms: this.percentile(endpointDurations, 0.95),
          maxMs: endpointDurations.length ? Math.max(...endpointDurations) : 0,
        };
      })
      .sort((a, b) => b.requests - a.requests);

    const timeline: PerformanceTimelinePoint[] = Array.from({ length: durationSeconds }, (_, second) => {
      const values = sorted.filter((sample) => Math.floor(sample.timestampMs / 1000) === second);
      const timelineDurations = values.map((value) => value.elapsedMs);
      const timelineErrors = values.filter((value) => !value.ok).length;
      return {
        second,
        requests: values.length,
        errors: timelineErrors,
        avgMs: this.average(timelineDurations),
        p95Ms: this.percentile(timelineDurations, 0.95),
        throughput: values.length,
        successThroughput: values.length - timelineErrors,
      };
    });

    return {
      totalRequests: samples.length,
      errorCount: errors,
      errorRate: this.rate(errors, samples.length),
      avgMs: this.average(durations),
      p50Ms: this.percentile(durations, 0.5),
      p95Ms: this.percentile(durations, 0.95),
      p99Ms: this.percentile(durations, 0.99),
      maxMs: durations.length ? Math.max(...durations) : 0,
      throughput: this.round(samples.length / elapsedSeconds),
      successThroughput: this.round((samples.length - errors) / elapsedSeconds),
      endpoints: endpointStats,
      timeline,
    };
  }

  private toRun(entity: PerformanceRunEntity): PerformanceRun {
    return {
      id: entity.id,
      status: entity.status,
      target: entity.target,
      concurrency: entity.concurrency,
      durationSeconds: entity.durationSeconds,
      startedAt: entity.startedAt.toISOString(),
      finishedAt: entity.finishedAt?.toISOString() ?? null,
      errorMessage: entity.errorMessage,
      summary: entity.summary as PerformanceSummary | null,
    };
  }

  private rate(part: number, total: number): number {
    return total > 0 ? this.round(part / total, 4) : 0;
  }

  private average(values: number[]): number {
    return values.length ? this.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
  }

  private percentile(values: number[], percentile: number): number {
    if (!values.length) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(percentile * sorted.length) - 1));
    return this.round(sorted[index]);
  }

  private round(value: number, digits = 2): number {
    return Math.round(value * 10 ** digits) / 10 ** digits;
  }
}
