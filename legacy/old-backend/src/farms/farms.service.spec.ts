import { describe, expect, it } from "vitest";
import type { DataSource, Repository } from "typeorm";
import type { Report } from "@fish/contracts";
import { FarmsService } from "./farms.service.js";
import type { FarmEntity } from "./farm.entity.js";
import type { FarmPhotoEntity } from "./farm-photo.entity.js";
import type { FarmRow } from "./farm.mapper.js";
import type { ReportArchiveService } from "../reports/report-archive.service.js";
import type { StorageService } from "../videos/storage.service.js";

const USER = { id: "user-1", username: "alice", role: "USER" } as const;
const OTHER = { id: "user-2", username: "bob", role: "USER" } as const;
const ADMIN = { id: "admin-1", username: "admin", role: "ADMIN" } as const;

function matches<T extends object>(row: T, where: Partial<T>): boolean {
  return Object.entries(where).every(([key, value]) => (row as never)[key] === value);
}

function makeFarm(overrides: Partial<FarmEntity> = {}): FarmEntity {
  return {
    id: "farm-1",
    ownerId: USER.id,
    name: "一号塘",
    location: null,
    areaMu: null,
    waterType: null,
    species: null,
    stockingDensity: null,
    description: null,
    coverStorageKey: null,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    ...overrides,
  };
}

function makeFarmRow(overrides: Partial<FarmRow> = {}): FarmRow {
  return {
    id: "farm-1",
    ownerId: USER.id,
    name: "一号塘",
    location: "湖南",
    areaMu: "12.50",
    waterType: "池塘",
    species: "草鱼",
    stockingDensity: "800.00",
    description: null,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    updatedAt: new Date("2026-12-02T00:00:00.000Z"),
    photoCount: "2",
    videoCount: "3",
    reportCount: "1",
    latestPhotoId: "photo-1",
    ...overrides,
  };
}

function buildReport(overrides: Partial<Report> = {}): Report {
  return {
    schemaVersion: "report-1.0",
    jobId: "job-1",
    videoId: "video-1",
    generatedAt: "2026-12-01T00:00:00.000Z",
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

function createFarmRepository(rows: FarmEntity[]) {
  const repository = {
    create: (input: Partial<FarmEntity>) => ({
      createdAt: new Date(),
      updatedAt: new Date(),
      ...input,
    }),
    insert: async (input: FarmEntity) => {
      rows.push({ ...input });
    },
    findOne: async ({ where }: { where: Partial<FarmEntity> }) =>
      rows.find((row) => matches(row, where)) ?? null,
    update: async (where: { id: string }, patch: Partial<FarmEntity>) => {
      const row = rows.find((candidate) => candidate.id === where.id);
      if (row) Object.assign(row, patch);
      return { affected: row ? 1 : 0 };
    },
  };
  return repository as unknown as Repository<FarmEntity>;
}

function createPhotoRepository(rows: FarmPhotoEntity[] = []) {
  const repository = {
    create: (input: Partial<FarmPhotoEntity>) => ({
      createdAt: new Date(),
      ...input,
    }),
    insert: async (input: FarmPhotoEntity) => {
      rows.push({ ...input });
    },
    findOne: async ({ where }: { where: Partial<FarmPhotoEntity> }) =>
      rows.find((row) => matches(row, where)) ?? null,
    findAndCount: async () => [rows, rows.length] as [FarmPhotoEntity[], number],
    count: async ({ where }: { where: Partial<FarmPhotoEntity> }) =>
      rows.filter((row) => matches(row, where)).length,
    delete: async (where: Partial<FarmPhotoEntity>) => {
      const index = rows.findIndex((row) => matches(row, where));
      if (index >= 0) rows.splice(index, 1);
      return { affected: index >= 0 ? 1 : 0 };
    },
  };
  return { rows, repository: repository as unknown as Repository<FarmPhotoEntity> };
}

type QueryHandler = (sql: string, params?: unknown[]) => unknown;

function createDataSource(handler: QueryHandler) {
  return {
    query: async (sql: string, params?: unknown[]) => handler(sql, params),
  } as unknown as DataSource;
}

function createStorage() {
  return {
    resolveKey: (key: string) => key,
    buildFarmPhotoKey: (farmId: string, photoId: string, name: string) =>
      `farm-photos/${farmId}/${photoId}${name.slice(name.lastIndexOf("."))}`,
    ensureDirFor: async () => undefined,
    fileSize: async () => 1024,
    exists: async () => true,
    removeFile: async () => undefined,
  } as unknown as StorageService;
}

function summaryHandler(input: {
  videos?: Array<{ count: string }>;
  jobs?: Array<{ status: string; count: string }>;
  report?: Array<{ count: string; latestReportAt?: Date | null }>;
  payload?: Array<{ payload: unknown }>;
}): QueryHandler {
  return (sql) => {
    if (sql.includes("GROUP BY j.status")) return input.jobs ?? [];
    if (sql.includes("MAX(r.generated_at)")) {
      return input.report ?? [{ count: "0", latestReportAt: null }];
    }
    if (sql.includes("SELECT r.payload")) return input.payload ?? [];
    if (sql.includes("FROM videos WHERE farm_id")) return input.videos ?? [{ count: "0" }];
    throw new Error(`unexpected summary sql: ${sql}`);
  };
}

function build(options: {
  farms?: FarmEntity[];
  photos?: FarmPhotoEntity[];
  dataSource?: QueryHandler;
  archiveCalls?: Array<{ farmId: string; user: unknown; query: unknown }>;
} = {}) {
  const farms = options.farms ?? [];
  const farmRepository = createFarmRepository(farms);
  const photoRepository = createPhotoRepository(options.photos ?? []);
  const dataSource = createDataSource(options.dataSource ?? (() => []));
  const archiveCalls = options.archiveCalls ?? [];
  const reportArchive = {
    listForFarm: async (farmId: string, user: unknown, query: unknown) => {
      archiveCalls.push({ farmId, user, query });
      return { items: [], page: 1, pageSize: 20, total: 0 };
    },
  } as unknown as ReportArchiveService;
  const service = new FarmsService(
    farmRepository,
    photoRepository.repository,
    dataSource,
    createStorage(),
    reportArchive,
  );
  return { service, farms, photoRepository, archiveCalls };
}

describe("FarmsService", () => {
  it("creates a farm owned by the logged-in user and ignores a forged ownerId", async () => {
    const { service } = build();

    const farm = await service.create(USER, {
      name: "一号塘",
      location: " 湖南 ",
      areaMu: 12.5,
      ownerId: OTHER.id,
    });

    expect(farm.ownerId).toBe(USER.id);
    expect(farm.name).toBe("一号塘");
    expect(farm.location).toBe("湖南");
    expect(farm.areaMu).toBe(12.5);
  });

  it("scopes the farm list to the current user for non-admins", async () => {
    const captures: unknown[][] = [];
    const { service } = build({
      dataSource: (sql, params) => {
        if (sql.startsWith("SELECT COUNT(*)")) return [{ total: "1" }];
        captures.push(params ?? []);
        return [makeFarmRow()];
      },
    });

    const page = await service.listForUser(USER, { q: "塘" });

    expect(captures[0]).toEqual([USER.id, "%塘%", "%塘%", 20, 0]);
    expect(page.total).toBe(1);
    expect(page.items[0]).toMatchObject({
      id: "farm-1",
      photoCount: 2,
      videoCount: 3,
      reportCount: 1,
      coverUrl: "/api/v1/farms/farm-1/photos/photo-1/file",
    });
  });

  it("lets an admin see all farms without an owner filter", async () => {
    const paramsSeen: unknown[][] = [];
    const { service } = build({
      dataSource: (sql, params) => {
        if (sql.startsWith("SELECT COUNT(*)")) return [{ total: "1" }];
        paramsSeen.push(params ?? []);
        return [makeFarmRow()];
      },
    });

    await service.listForUser(ADMIN, {});

    // 无 owner 条件时只剩分页参数。
    expect(paramsSeen[0]).toEqual([20, 0]);
  });

  it("rejects reading another user's farm but allows admins", async () => {
    const rows = [makeFarmRow({ ownerId: OTHER.id })];
    const { service } = build({
      farms: [makeFarm({ ownerId: OTHER.id })],
      dataSource: () => rows,
    });

    await expect(service.getDetail("farm-1", USER)).rejects.toMatchObject({
      response: { code: "FORBIDDEN" },
    });
    await expect(service.getDetail("farm-1", ADMIN)).resolves.toMatchObject({ id: "farm-1" });
  });

  it("does not let a non-owner update a farm", async () => {
    const { service } = build({ farms: [makeFarm({ ownerId: OTHER.id })] });

    await expect(service.update("farm-1", USER, { name: "改名" })).rejects.toMatchObject({
      response: { code: "FORBIDDEN" },
    });
  });

  it("aggregates video/job/report counters and the latest report metrics", async () => {
    const report = buildReport();
    const { service } = build({
      farms: [makeFarm()],
      dataSource: summaryHandler({
        videos: [{ count: "2" }],
        jobs: [
          { status: "SUCCEEDED", count: "3" },
          { status: "FAILED", count: "1" },
        ],
        report: [{ count: "2", latestReportAt: new Date("2026-12-01T00:00:00.000Z") }],
        payload: [{ payload: report }],
      }),
    });

    const summary = await service.summary("farm-1", USER);

    expect(summary).toMatchObject({
      farmId: "farm-1",
      videoCount: 2,
      jobCount: 4,
      succeededCount: 3,
      failedCount: 1,
      reportCount: 2,
      averageFishPerFrame: 12.5,
      trackCount: 40,
      health: report.health,
      latestReportAt: "2026-12-01T00:00:00.000Z",
    });
    expect(summary.topSpecies).toHaveLength(1);
  });

  it("keeps the summary schema usable when there is no report yet", async () => {
    const { service } = build({
      farms: [makeFarm()],
      dataSource: summaryHandler({ videos: [{ count: "1" }] }),
    });

    const summary = await service.summary("farm-1", USER);

    expect(summary.reportCount).toBe(0);
    expect(summary.averageFishPerFrame).toBeUndefined();
    expect(summary.health).toBeUndefined();
  });

  it("returns rule-based advice with the non-prediction basis when reports are empty", async () => {
    const { service } = build({
      farms: [makeFarm()],
      dataSource: summaryHandler({}),
    });

    const advice = await service.advice("farm-1", USER);
    const titles = advice.items.map((item) => item.title);

    expect(advice.basis).toContain("非模型预测");
    expect(titles).toContain("先完成一次视频分析");
    expect(titles).toContain("补充养殖场照片");
    expect(titles).toContain("完善养殖档案");
  });

  it("raises rule-based warnings for dead fish, low confidence, high density and risks", async () => {
    const report = buildReport({
      counts: { averageFishPerFrame: 55, trackCount: 100 },
      health: { normal: 20, suspectedDead: 3, uncertain: 7 },
      risks: [{ type: "low_confidence", startMs: 1000, endMs: 2000 }],
    });
    const { service } = build({
      farms: [
        makeFarm({
          areaMu: "12.50",
          stockingDensity: "800.00",
          species: "草鱼",
        }),
      ],
      photos: [{ id: "photo-1", farmId: "farm-1" } as FarmPhotoEntity],
      dataSource: summaryHandler({
        videos: [{ count: "1" }],
        jobs: [{ status: "SUCCEEDED", count: "1" }],
        report: [{ count: "1", latestReportAt: new Date() }],
        payload: [{ payload: report }],
      }),
    });

    const advice = await service.advice("farm-1", USER);
    const titles = advice.items.map((item) => item.title);

    expect(titles).toContain("疑似死亡比例偏高");
    expect(titles).toContain("低置信度样本偏多");
    expect(titles).toContain("单帧鱼数偏高");
    expect(titles).toContain("报告存在风险片段");
    expect(advice.items.find((item) => item.title === "疑似死亡比例偏高")?.level).toBe("action");
  });

  it("delegates farm report archives to the reports module after access checks", async () => {
    const archiveCalls: Array<{ farmId: string; user: unknown; query: unknown }> = [];
    const { service } = build({ farms: [makeFarm()], archiveCalls });

    await service.listReports("farm-1", USER, { page: 2, status: "SUCCEEDED" });

    expect(archiveCalls).toHaveLength(1);
    expect(archiveCalls[0]).toMatchObject({
      farmId: "farm-1",
      user: USER,
      query: { page: 2, status: "SUCCEEDED" },
    });
  });

  it("validates photo type and size before upload", () => {
    const { service } = build();

    expect(() => service.assertPhotoUploadAllowed("notes.txt", 100)).toThrow(/仅支持/);
    expect(() => service.assertPhotoUploadAllowed("pond.png", 11 * 1024 * 1024)).toThrow(/照片大小/);
    expect(() =>
      service.assertPhotoUploadAllowed("pond.png", 100, "application/pdf"),
    ).toThrow(/不支持的图片类型/);
    expect(() => service.assertPhotoUploadAllowed("pond.webp", 100, "image/webp")).not.toThrow();
  });
});
