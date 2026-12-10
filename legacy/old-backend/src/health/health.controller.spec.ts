import { describe, expect, it } from "vitest";
import type { DataSource } from "typeorm";
import { HealthController } from "./health.controller.js";

describe("HealthController", () => {
  it("reports database and queue state", async () => {
    const dataSource = {
      query: async (sql: string) =>
        sql.includes("GROUP BY")
          ? [
              { status: "QUEUED", count: "2" },
              { status: "RUNNING", count: 1 },
            ]
          : [{ ok: 1 }],
    } as unknown as DataSource;

    const payload = await new HealthController(dataSource).getHealth();

    expect(payload).toMatchObject({
      status: "ok",
      service: "fish-api",
      database: "up",
      jobs: { queued: 2, running: 1 },
    });
  });

  it("degrades when the database is unreachable", async () => {
    const dataSource = {
      query: async () => {
        throw new Error("ECONNREFUSED");
      },
    } as unknown as DataSource;

    const payload = await new HealthController(dataSource).getHealth();

    expect(payload.status).toBe("degraded");
    expect(payload.database).toBe("down");
  });
});
