import { describe, expect, it } from "vitest";
import type { Repository } from "typeorm";
import type { Report } from "@fish/contracts";
import { ReportsService } from "./reports.service.js";
import type { ReportEntity } from "./report.entity.js";

function buildReport(overrides: Partial<Report> = {}): Report {
  return {
    schemaVersion: "report-1.0",
    jobId: "job-1",
    videoId: "video-1",
    generatedAt: new Date("2026-12-01T00:00:00.000Z").toISOString(),
    video: { fileName: "pond.mp4", durationMs: 60000 },
    processing: { modelName: "fish-yolo26", modelVersion: "default" },
    counts: { averageFishPerFrame: 12.5, trackCount: 40 },
    species: [{ label: "live_fish", count: 38, ratio: 0.95 }],
    size: { unit: "pixel", averagePixels: 12000 },
    health: { normal: 38, suspectedDead: 2, uncertain: 1 },
    risks: [],
    ...overrides,
  };
}

function createReportRepository() {
  const rows: ReportEntity[] = [];
  const repository = {
    findOne: async ({ where }: { where: Partial<ReportEntity> }) =>
      rows.find((row) =>
        Object.entries(where).every(([key, value]) => (row as never)[key] === value),
      ) ?? null,
    insert: async (input: ReportEntity) => {
      rows.push({ ...input });
    },
    update: async (where: { id: string }, patch: Partial<ReportEntity>) => {
      const row = rows.find((candidate) => candidate.id === where.id);
      if (row) Object.assign(row, patch);
      return { affected: row ? 1 : 0 };
    },
    count: async ({ where }: { where: Partial<ReportEntity> }) =>
      rows.filter((row) =>
        Object.entries(where).every(([key, value]) => (row as never)[key] === value),
      ).length,
  };
  return { rows, repository: repository as unknown as Repository<ReportEntity> };
}

describe("ReportsService", () => {
  it("saves a report for a job", async () => {
    const { repository, rows } = createReportRepository();
    const service = new ReportsService(repository);
    const report = buildReport();

    await service.save({ jobId: "job-1", attemptId: "attempt-1", videoId: "video-1", report });

    expect(rows).toHaveLength(1);
    await expect(service.getByJobId("job-1")).resolves.toMatchObject({ jobId: "job-1" });
  });

  it("is idempotent for the same attempt", async () => {
    const { repository, rows } = createReportRepository();
    const service = new ReportsService(repository);
    const input = {
      jobId: "job-1",
      attemptId: "attempt-1",
      videoId: "video-1",
      report: buildReport(),
    };

    await service.save(input);
    await service.save(input);

    expect(rows).toHaveLength(1);
  });

  it("refuses to overwrite another attempt's report", async () => {
    const { repository } = createReportRepository();
    const service = new ReportsService(repository);
    await service.save({
      jobId: "job-1",
      attemptId: "attempt-1",
      videoId: "video-1",
      report: buildReport(),
    });

    await expect(
      service.save({
        jobId: "job-1",
        attemptId: "attempt-2",
        videoId: "video-1",
        report: buildReport(),
      }),
    ).rejects.toMatchObject({ response: { code: "REPORT_MISMATCH" } });
  });

  it("rejects reports whose job or video does not match", async () => {
    const { repository } = createReportRepository();
    const service = new ReportsService(repository);

    await expect(
      service.save({
        jobId: "job-1",
        attemptId: "attempt-1",
        videoId: "video-1",
        report: buildReport({ videoId: "video-2" }),
      }),
    ).rejects.toMatchObject({ response: { code: "REPORT_MISMATCH" } });
  });

  it("returns 404 when a job has no report yet", async () => {
    const { repository } = createReportRepository();
    const service = new ReportsService(repository);

    await expect(service.getByJobId("job-x")).rejects.toMatchObject({
      response: { code: "NOT_FOUND" },
    });
  });
});
