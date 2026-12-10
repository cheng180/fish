import { describe, expect, it } from "vitest";
import type { Repository } from "typeorm";
import { VideosService } from "./videos.service.js";
import { StorageService } from "./storage.service.js";
import type { VideoEntity } from "./video.entity.js";
import type { FarmEntity } from "../farms/farm.entity.js";

function matches<T extends object>(row: T, where: Partial<T>): boolean {
  return Object.entries(where).every(([key, value]) => (row as never)[key] === value);
}

function createVideoRepository() {
  const rows: VideoEntity[] = [];
  const repository = {
    create: (input: Partial<VideoEntity>) => ({
      createdAt: new Date(),
      updatedAt: new Date(),
      ...input,
    }),
    insert: async (input: VideoEntity) => {
      rows.push({ ...input });
    },
    findOne: async ({ where }: { where: Partial<VideoEntity> }) =>
      rows.find((row) => matches(row, where)) ?? null,
    findAndCount: async ({ where }: { where?: Partial<VideoEntity> } = {}) => {
      const matched = rows.filter((row) => matches(row, where ?? ({} as Partial<VideoEntity>)));
      return [matched, matched.length] as [VideoEntity[], number];
    },
    update: async (where: { id: string }, patch: Partial<VideoEntity>) => {
      const row = rows.find((candidate) => candidate.id === where.id);
      if (row) Object.assign(row, patch);
      return { affected: row ? 1 : 0 };
    },
    softDelete: async () => ({ affected: 1 }),
  };
  return { rows, repository: repository as unknown as Repository<VideoEntity> };
}

function createFarmRepository() {
  const rows: FarmEntity[] = [];
  const repository = {
    findOne: async ({ where }: { where: Partial<FarmEntity> }) =>
      rows.find((row) => matches(row, where)) ?? null,
  };
  const addFarm = (id: string, ownerId: string) => {
    rows.push({ id, ownerId } as FarmEntity);
  };
  return { rows, addFarm, repository: repository as unknown as Repository<FarmEntity> };
}

function createStorage() {
  return {
    resolveKey: (key: string) => key,
    buildVideoKey: (videoId: string, name: string) =>
      `uploads/${videoId}${name.slice(name.lastIndexOf("."))}`,
    ensureDirFor: async () => undefined,
    sha256OfFile: async () => "a".repeat(64),
    exists: async () => true,
    fileSize: async () => 123,
  } as unknown as StorageService;
}

function build() {
  const videos = createVideoRepository();
  const farms = createFarmRepository();
  const service = new VideosService(videos.repository, farms.repository, createStorage());
  return { service, videos, farms };
}

describe("VideosService", () => {
  it("rejects unsupported video extensions", async () => {
    const { service } = build();

    await expect(
      service.createMetadata("user-1", { fileName: "notes.txt", sizeBytes: 100 }),
    ).rejects.toMatchObject({ response: { code: "UNSUPPORTED_VIDEO" } });
  });

  it("stores metadata with the owner", async () => {
    const { service } = build();
    const video = await service.createMetadata("user-1", { fileName: "pond.mp4", sizeBytes: 100 });

    expect(video.ownerId).toBe("user-1");
    expect(video.status).toBe("UPLOADED");
    expect(video.farmId).toBeUndefined();
  });

  it("does not expose another user's video", async () => {
    const { service } = build();
    const video = await service.createMetadata("user-1", { fileName: "pond.mp4", sizeBytes: 100 });

    await expect(
      service.getForUser(video.id, { id: "user-2", username: "bob", role: "USER" }),
    ).rejects.toMatchObject({ response: { code: "FORBIDDEN" } });
  });

  it("lets an admin read any video", async () => {
    const { service } = build();
    const video = await service.createMetadata("user-1", { fileName: "pond.mp4", sizeBytes: 100 });

    const seen = await service.getForUser(video.id, {
      id: "admin-1",
      username: "admin",
      role: "ADMIN",
    });

    expect(seen.id).toBe(video.id);
  });

  it("rejects uploads above the configured size limit", async () => {
    const { service } = build();

    await expect(
      service.createMetadata("user-1", { fileName: "pond.mp4", sizeBytes: 900 * 1024 * 1024 }),
    ).rejects.toMatchObject({ response: { code: "VIDEO_TOO_LARGE" } });
  });

  it("links a video to the owner's farm", async () => {
    const { service, farms } = build();
    farms.addFarm("farm-1", "user-1");

    const video = await service.createMetadata(
      "user-1",
      { fileName: "pond.mp4", sizeBytes: 100 },
      "farm-1",
    );

    expect(video.farmId).toBe("farm-1");
  });

  it("rejects a farm owned by another user", async () => {
    const { service, farms } = build();
    farms.addFarm("farm-1", "user-2");

    await expect(
      service.createMetadata("user-1", { fileName: "pond.mp4", sizeBytes: 100 }, "farm-1"),
    ).rejects.toMatchObject({ response: { code: "FORBIDDEN" } });
  });

  it("rejects an unknown farm", async () => {
    const { service } = build();

    await expect(
      service.createMetadata("user-1", { fileName: "pond.mp4", sizeBytes: 100 }, "farm-x"),
    ).rejects.toMatchObject({ response: { code: "NOT_FOUND" } });
  });

  it("filters the video list by farmId", async () => {
    const { service, farms } = build();
    farms.addFarm("farm-1", "user-1");
    farms.addFarm("farm-2", "user-1");
    await service.createMetadata("user-1", { fileName: "a.mp4", sizeBytes: 100 }, "farm-1");
    await service.createMetadata("user-1", { fileName: "b.mp4", sizeBytes: 100 }, "farm-2");

    const page = await service.listForUser(
      { id: "user-1", username: "alice", role: "USER" },
      { farmId: "farm-1" },
    );

    expect(page.total).toBe(1);
    expect(page.items[0]?.fileName).toBe("a.mp4");
  });
});
