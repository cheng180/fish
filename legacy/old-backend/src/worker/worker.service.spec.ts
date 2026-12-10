import { describe, expect, it } from "vitest";
import type { DataSource } from "typeorm";
import { WorkerService } from "./worker.service.js";
import type { AnalysisJobsService } from "../analysis-jobs/analysis-jobs.service.js";
import type { AnalysisJobEntity } from "../analysis-jobs/analysis-job.entity.js";
import type { ReportsService } from "../reports/reports.service.js";
import type { VideosService } from "../videos/videos.service.js";

function createJob(overrides: Partial<AnalysisJobEntity> = {}): AnalysisJobEntity {
  return {
    id: "job-1",
    ownerId: "user-1",
    videoId: "video-1",
    modelVersion: "default",
    status: "RUNNING",
    progress: 0,
    progressStage: "STARTING",
    processedFrames: null,
    totalFrames: null,
    parameters: null,
    attemptCount: 1,
    currentAttemptId: "attempt-1",
    leaseExpiresAt: new Date(Date.now() + 60000),
    startedAt: new Date(),
    finishedAt: null,
    failureCode: null,
    failureMessage: null,
    retryOfJobId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as AnalysisJobEntity;
}

function build(overrides: { job?: AnalysisJobEntity } = {}) {
  const job = overrides.job ?? createJob();
  const finished: unknown[] = [];
  const savedReports: unknown[] = [];

  const jobsService = {
    getEntityOrFail: async () => job,
    updateProgress: async () => undefined,
    finish: async (...args: unknown[]) => {
      finished.push(args);
    },
  } as unknown as AnalysisJobsService;

  const videosService = {
    markStatus: async () => undefined,
    applyProbe: async () => undefined,
  } as unknown as VideosService;

  const reportsService = {
    save: async (input: unknown) => {
      savedReports.push(input);
    },
  } as unknown as ReportsService;

  const dataSource = {
    query: async () => [{ affectedRows: 1 }],
    transaction: async <T>(work: (manager: unknown) => Promise<T>) =>
      work({ query: async () => [] }),
  } as unknown as DataSource;

  const service = new WorkerService(dataSource, jobsService, videosService, reportsService);
  return { service, job, finished, savedReports };
}

describe("WorkerService", () => {
  it("rejects progress from a stale attempt", async () => {
    const { service } = build();

    await expect(
      service.progress("job-1", {
        attemptId: "attempt-2",
        stage: "DECODE",
        percent: 10,
      }),
    ).rejects.toMatchObject({ response: { code: "ATTEMPT_CONFLICT" } });
  });

  it("rejects results from a stale attempt", async () => {
    const { service } = build();

    await expect(
      service.result("job-1", { attemptId: "attempt-2", status: "FAILED" }),
    ).rejects.toMatchObject({ response: { code: "ATTEMPT_CONFLICT" } });
  });

  it("treats repeated results for a finished job as idempotent", async () => {
    const { service } = build({ job: createJob({ status: "SUCCEEDED" }) });

    await expect(
      service.result("job-1", { attemptId: "attempt-1", status: "FAILED" }),
    ).resolves.toMatchObject({ idempotent: true });
  });

  it("requires a report when a job succeeds", async () => {
    const { service } = build();

    await expect(
      service.result("job-1", { attemptId: "attempt-1", status: "SUCCEEDED" }),
    ).rejects.toMatchObject({ response: { code: "REPORT_REQUIRED" } });
  });

  it("finishes a failed job without writing a report", async () => {
    const { service, finished, savedReports } = build();

    await service.result("job-1", {
      attemptId: "attempt-1",
      status: "FAILED",
      errorCode: "DECODE_FAILED",
      errorMessage: "坏帧过多",
    });

    expect(savedReports).toHaveLength(0);
    expect(finished).toHaveLength(1);
  });
});
