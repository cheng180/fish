import { describe, expect, it } from "vitest";
import type { Repository } from "typeorm";
import { AnalysisJobsService } from "./analysis-jobs.service.js";
import type { AnalysisJobEntity } from "./analysis-job.entity.js";
import type { JobAttemptEntity } from "./job-attempt.entity.js";
import type { VideosService } from "../videos/videos.service.js";
import type { ModelVersionsService } from "../model-versions/model-versions.service.js";
import type { VideoEntity } from "../videos/video.entity.js";

function createJobRepository() {
  const rows: AnalysisJobEntity[] = [];
  const repository = {
    create: (input: Partial<AnalysisJobEntity>) => ({
      createdAt: new Date(),
      updatedAt: new Date(),
      ...input,
    }),
    insert: async (input: AnalysisJobEntity) => {
      rows.push({ ...input });
    },
    findOne: async ({ where }: { where: Partial<AnalysisJobEntity> }) =>
      rows.find((row) =>
        Object.entries(where).every(([key, value]) => (row as never)[key] === value),
      ) ?? null,
    findAndCount: async () => [rows, rows.length] as [AnalysisJobEntity[], number],
    find: async () => rows,
    update: async (where: { id: string }, patch: Partial<AnalysisJobEntity>) => {
      const row = rows.find((candidate) => candidate.id === where.id);
      if (row) Object.assign(row, patch);
      return { affected: row ? 1 : 0 };
    },
  };
  return { rows, repository: repository as unknown as Repository<AnalysisJobEntity> };
}

function createAttemptRepository() {
  const rows: JobAttemptEntity[] = [];
  const repository = {
    find: async () => rows,
    update: async (where: Partial<JobAttemptEntity>, patch: Partial<JobAttemptEntity>) => {
      for (const row of rows) {
        const matches = Object.entries(where).every(([key, value]) => (row as never)[key] === value);
        if (matches) Object.assign(row, patch);
      }
      return { affected: 1 };
    },
  };
  return { rows, repository: repository as unknown as Repository<JobAttemptEntity> };
}

function createVideosService(ownerId = "user-1") {
  const video = {
    id: "video-1",
    ownerId,
    fileName: "pond.mp4",
    status: "UPLOADED",
  } as VideoEntity;
  return {
    getOwnedEntity: async (id: string, owner: string) => {
      if (id !== video.id) throw Object.assign(new Error("NOT_FOUND"), { response: { code: "NOT_FOUND" } });
      if (owner !== video.ownerId) {
        throw Object.assign(new Error("FORBIDDEN"), { response: { code: "FORBIDDEN" } });
      }
      return video;
    },
    markStatus: async () => undefined,
  } as unknown as VideosService;
}

const modelVersions = {
  resolveModelVersion: async (requested?: string) => requested ?? "default",
} as unknown as ModelVersionsService;

function build() {
  const jobs = createJobRepository();
  const attempts = createAttemptRepository();
  const service = new AnalysisJobsService(
    jobs.repository,
    attempts.repository,
    createVideosService(),
    modelVersions,
  );
  return { service, jobs, attempts };
}

describe("AnalysisJobsService", () => {
  it("creates a queued job with a parameter snapshot", async () => {
    const { service, jobs } = build();

    const job = await service.create("user-1", {
      videoId: "video-1",
      parameters: { sampleFps: 5, overlay: true },
    });

    expect(job.status).toBe("QUEUED");
    expect(job.parameters).toEqual({ sampleFps: 5, overlay: true });
    expect(jobs.rows[0]?.progress).toBe(0);
  });

  it("does not expose another user's job", async () => {
    const { service } = build();
    const job = await service.create("user-1", { videoId: "video-1" });

    await expect(
      service.getForUser(job.id, { id: "user-2", username: "bob", role: "USER" }),
    ).rejects.toMatchObject({ response: { code: "FORBIDDEN" } });
  });

  it("refuses to cancel a running job as the owner", async () => {
    const { service, jobs } = build();
    const job = await service.create("user-1", { videoId: "video-1" });
    jobs.rows[0]!.status = "RUNNING";

    await expect(
      service.cancelByUser(job.id, { id: "user-1", username: "alice", role: "USER" }),
    ).rejects.toMatchObject({ response: { code: "INVALID_JOB_STATE" } });
  });

  it("creates a new job when retrying a failed job", async () => {
    const { service, jobs } = build();
    const job = await service.create("user-1", { videoId: "video-1" });
    jobs.rows[0]!.status = "FAILED";

    const retried = await service.retryByAdmin(job.id);

    expect(retried.id).not.toBe(job.id);
    expect(retried.retryOfJobId).toBe(job.id);
    expect(retried.status).toBe("QUEUED");
    expect(jobs.rows).toHaveLength(2);
  });

  it("rejects illegal state transitions", () => {
    const { service } = build();

    expect(() => service.assertTransition("SUCCEEDED", "RUNNING")).toThrow();
    expect(() => service.assertTransition("QUEUED", "RUNNING")).not.toThrow();
  });

  it("records progress and heartbeat-driven updates", async () => {
    const { service, jobs } = build();
    const job = await service.create("user-1", { videoId: "video-1" });

    await service.updateProgress(job.id, { stage: "DECODE", percent: 42.5, totalFrames: 1000 });

    expect(jobs.rows[0]?.progress).toBe(43);
    expect(jobs.rows[0]?.progressStage).toBe("DECODE");
  });
});
