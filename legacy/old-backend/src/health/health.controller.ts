import { Controller, Get } from "@nestjs/common";
import { DataSource } from "typeorm";
import { Public } from "../auth/public.decorator.js";

@Controller("health")
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  /** 公开健康检查：数据库连通性 + 任务队列概览，不暴露连接串和凭据。 */
  @Public()
  @Get()
  async getHealth() {
    let database: "up" | "down" = "down";
    let queued = 0;
    let running = 0;
    try {
      await this.dataSource.query("SELECT 1");
      database = "up";
      const rows: { status: string; count: string | number }[] = await this.dataSource.query(
        `SELECT status, COUNT(*) AS count FROM analysis_jobs WHERE status IN ('QUEUED','RUNNING') GROUP BY status`,
      );
      for (const row of rows) {
        if (row.status === "QUEUED") queued = Number(row.count);
        if (row.status === "RUNNING") running = Number(row.count);
      }
    } catch {
      database = "down";
    }

    return {
      status: database === "up" ? "ok" : "degraded",
      service: "fish-api",
      database,
      jobs: { queued, running },
      timestamp: new Date().toISOString(),
    };
  }
}
