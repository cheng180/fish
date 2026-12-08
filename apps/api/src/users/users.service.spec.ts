import { describe, expect, it } from "vitest";
import type { Repository } from "typeorm";
import { UsersService } from "./users.service.js";
import type { UserEntity } from "./user.entity.js";
import type { FarmEntity } from "../farms/farm.entity.js";

const USER = { id: "user-1", username: "alice", role: "USER" } as const;

function makeUser(overrides: Partial<UserEntity> = {}): UserEntity {
  return {
    id: USER.id,
    username: "alice",
    email: null,
    passwordHash: "hash",
    role: "USER",
    status: "ACTIVE",
    displayName: null,
    phone: null,
    createdAt: new Date("2026-11-01T00:00:00.000Z"),
    updatedAt: new Date("2026-11-01T00:00:00.000Z"),
    ...overrides,
  };
}

function createUserRepository(rows: UserEntity[]) {
  const updates: Array<{ where: Partial<UserEntity>; patch: Partial<UserEntity> }> = [];
  const repository = {
    findOne: async ({ where }: { where: Partial<UserEntity> }) =>
      rows.find((row) =>
        Object.entries(where).every(([key, value]) => (row as never)[key] === value),
      ) ?? null,
    update: async (where: Partial<UserEntity>, patch: Partial<UserEntity>) => {
      updates.push({ where, patch });
      const row = rows.find((candidate) => candidate.id === where.id);
      if (row) Object.assign(row, patch);
      return { affected: row ? 1 : 0 };
    },
  };
  return { rows, updates, repository: repository as unknown as Repository<UserEntity> };
}

function createFarmRepository(counts: Record<string, number>) {
  return {
    count: async ({ where }: { where: Partial<FarmEntity> }) => counts[where.ownerId ?? ""] ?? 0,
  } as unknown as Repository<FarmEntity>;
}

function build(options: { users?: UserEntity[]; farmCounts?: Record<string, number> } = {}) {
  const users = options.users ?? [makeUser()];
  const userRepository = createUserRepository(users);
  const farms = createFarmRepository(options.farmCounts ?? {});
  return {
    service: new UsersService(userRepository.repository, farms),
    ...userRepository,
  };
}

describe("UsersService", () => {
  it("returns a complete profile for a legacy user without displayName/phone", async () => {
    const { service } = build({ farmCounts: { [USER.id]: 2 } });

    const profile = await service.getProfile(USER);

    expect(profile).toMatchObject({
      id: USER.id,
      username: "alice",
      role: "USER",
      status: "ACTIVE",
      farmCount: 2,
      createdAt: "2026-11-01T00:00:00.000Z",
    });
    expect(profile.displayName).toBeUndefined();
    expect(profile.phone).toBeUndefined();
  });

  it("updates only displayName/phone and ignores privilege fields", async () => {
    const { service, updates } = build();

    const profile = await service.updateProfile(USER, {
      displayName: " 老王 ",
      phone: " 13800000000 ",
      role: "ADMIN",
      id: "hacked",
      farmCount: 99,
    });

    expect(profile.displayName).toBe("老王");
    expect(profile.phone).toBe("13800000000");
    expect(updates).toHaveLength(1);
    expect(updates[0]?.where).toEqual({ id: USER.id });
    expect(Object.keys(updates[0]?.patch ?? {}).sort()).toEqual(["displayName", "phone"]);
  });

  it("clears displayName/phone to NULL when given an empty string", async () => {
    const { service, updates } = build({
      users: [makeUser({ displayName: "老王", phone: "13800000000" })],
    });

    const profile = await service.updateProfile(USER, { displayName: "", phone: "" });

    expect(updates[0]?.patch).toEqual({ displayName: null, phone: null });
    expect(profile.displayName).toBeUndefined();
    expect(profile.phone).toBeUndefined();
  });

  it("returns 404 when the account no longer exists", async () => {
    const { service } = build({ users: [] });

    await expect(service.getProfile(USER)).rejects.toMatchObject({
      response: { code: "NOT_FOUND" },
    });
  });
});
