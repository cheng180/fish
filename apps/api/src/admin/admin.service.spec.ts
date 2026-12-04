import { describe, expect, it } from "vitest";
import type { DataSource, Repository } from "typeorm";
import { AdminService } from "./admin.service.js";
import type { UserEntity } from "../users/user.entity.js";
import type { StorageService } from "../videos/storage.service.js";
import type { AnalysisJobsService } from "../analysis-jobs/analysis-jobs.service.js";

const storageUsage = { totalBytes: 2048, uploadsBytes: 1024, resultsBytes: 1024 };

function createDataSource() {
  const dataSource = {
    query: async (sql: string) => {
      if (sql.includes("GROUP BY status")) {
        return [
          { status: "QUEUED", count: "2" },
          { status: "RUNNING", count: "1" },
          { status: "SUCCEEDED", count: "4" },
          { status: "FAILED", count: "3" },
        ];
      }
      if (sql.includes("SUM(status = 'ACTIVE')")) return [{ total: "6", active: "5" }];
      if (sql.includes("FROM farms")) return [{ count: "3" }];
      if (sql.includes("FROM videos")) return [{ count: "7" }];
      if (sql.includes("FROM reports")) return [{ count: "4" }];
      if (sql.includes("lease_expires_at")) return [{ count: "1" }];
      if (sql.includes("MAX(heartbeat_at)")) {
        return [{ last_heartbeat: new Date("2026-12-01T00:00:00.000Z") }];
      }
      throw new Error(`unexpected sql: ${sql}`);
    },
  } as unknown as DataSource;
  return dataSource;
}

describe("AdminService.systemSummary", () => {
  it("returns the V2 contract shape plus legacy fields", async () => {
    const service = new AdminService(
      {} as Repository<UserEntity>,
      { usage: async () => storageUsage } as unknown as StorageService,
      {} as AnalysisJobsService,
      createDataSource(),
    );

    const summary = await service.systemSummary();

    expect(summary).toMatchObject({
      users: { total: 6, active: 5 },
      farms: 3,
      videos: 7,
      reports: 4,
      jobs: { total: 10, queued: 2, running: 1, succeeded: 4, failed: 3 },
      runningWithExpiredLease: 1,
      lastWorkerHeartbeatAt: "2026-12-01T00:00:00.000Z",
      storage: storageUsage,
    });
    expect(summary.jobsByStatus).toMatchObject({ QUEUED: 2, FAILED: 3 });
  });
});
