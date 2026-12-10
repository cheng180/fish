import { describe, expect, it } from "vitest";
import type { DataSource } from "typeorm";
import type { Report } from "@fish/contracts";
import { ReportArchiveService } from "./report-archive.service.js";

const USER = { id: "user-1", username: "alice", role: "USER" } as const;
const ADMIN = { id: "admin-1", username: "admin", role: "ADMIN" } as const;

function buildReport(overrides: Partial<Report> = {}): Report {
  return {
    schemaVersion: "report-1.0",
    jobId: "job-1",
    videoId: "video-1",
    generatedAt: "2026-12-01T00:00:00.000Z",
    video: { fileName: "pond.mp4" },
    processing: { modelName: "fish-yolo26", modelVersion: "default" },
    counts: { averageFishPerFrame: 12.5, trackCount: 40 },
    species: [{ label: "live_fish", count: 38, ratio: 0.95 }],
    size: { unit: "pixel" },
    health: { normal: 38, suspectedDead: 2, uncertain: 1 },
    risks: [],
    ...overrides,
  };
}

type QueryCall = { sql: string; params?: unknown[] };

function build(rows: unknown[], total: string | number = "2") {
  const calls: QueryCall[] = [];
  const dataSource = {
    query: async (sql: string, params?: unknown[]) => {
      calls.push({ sql, params });
      return sql.includes("COUNT(*) AS total") ? [{ total }] : rows;
    },
  } as unknown as DataSource;
  return { service: new ReportArchiveService(dataSource), calls };
}

function buildRow(overrides: Record<string, unknown> = {}) {
  return {
    jobId: "job-1",
    modelVersion: "default",
    status: "SUCCEEDED",
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    finishedAt: new Date("2026-12-01T00:05:00.000Z"),
    videoId: "video-1",
    fileName: "pond.mp4",
    farmId: "farm-1",
    farmName: "一号塘",
    payload: buildReport(),
    ...overrides,
  };
}

describe("ReportArchiveService", () => {
  it("lists a user's reports with report metrics from the payload", async () => {
    const { service, calls } = build([buildRow()], "2");

    const page = await service.listForUser(USER, { page: 1, pageSize: 20 });

    expect(page.total).toBe(2);
    expect(page.items[0]).toMatchObject({
      jobId: "job-1",
      farmId: "farm-1",
      farmName: "一号塘",
      fileName: "pond.mp4",
      status: "SUCCEEDED",
      averageFishPerFrame: 12.5,
      trackCount: 40,
      createdAt: "2026-12-01T00:00:00.000Z",
      finishedAt: "2026-12-01T00:05:00.000Z",
    });
    expect(page.items[0]?.topSpecies).toHaveLength(1);
    expect(calls[0]?.params).toEqual([USER.id]);
    expect(calls[1]?.params).toEqual([USER.id, 20, 0]);
  });

  it("does not impose an owner filter for admins", async () => {
    const { service, calls } = build([buildRow()]);

    await service.listForUser(ADMIN, {});

    expect(calls[0]?.params).toEqual([]);
  });

  it("passes farm/status/keyword filters into the query", async () => {
    const { service, calls } = build([buildRow()]);

    await service.listForUser(USER, {
      farmId: "farm-1",
      status: "FAILED",
      q: "塘",
      page: 2,
      pageSize: 5,
    });

    const sql = calls[0]?.sql ?? "";
    expect(sql).toContain("v.farm_id = ?");
    expect(sql).toContain("j.status = ?");
    expect(sql).toContain("v.file_name LIKE ?");
    expect(calls[0]?.params).toEqual([USER.id, "farm-1", "FAILED", "%塘%", "%塘%"]);
    expect(calls[1]?.params).toEqual([USER.id, "farm-1", "FAILED", "%塘%", "%塘%", 5, 5]);
  });

  it("forces the path farmId when listing a farm's archive", async () => {
    const { service, calls } = build([buildRow()]);

    await service.listForFarm("farm-path", USER, { farmId: "farm-body" });

    expect(calls[0]?.params).toEqual([USER.id, "farm-path"]);
  });

  it("keeps list items without metrics when the report is missing or invalid", async () => {
    const { service } = build([
      buildRow({ payload: null }),
      buildRow({ jobId: "job-2", status: "FAILED", payload: "{not-json" }),
    ]);

    const page = await service.listForUser(USER, {});

    expect(page.items).toHaveLength(2);
    expect(page.items[0]?.averageFishPerFrame).toBeUndefined();
    expect(page.items[1]?.averageFishPerFrame).toBeUndefined();
    expect(page.items[1]?.status).toBe("FAILED");
  });
});
