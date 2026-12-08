import { describe, expect, it } from "vitest";
import type { Repository } from "typeorm";
import { AuthService } from "./auth.service.js";
import type { UserEntity } from "../users/user.entity.js";

/** 轻量假仓库：只实现 spec 用到的行为，避免测试依赖真实 MySQL。 */
function createUsersRepository() {
  const rows: UserEntity[] = [];
  const repository = {
    create: (input: Partial<UserEntity>) => ({
      createdAt: new Date(),
      updatedAt: new Date(),
      ...input,
    }),
    findOne: async ({ where }: { where: Partial<UserEntity> }) =>
      rows.find((row) =>
        Object.entries(where).every(([key, value]) => (row as never)[key] === value),
      ) ?? null,
    insert: async (input: Partial<UserEntity>) => {
      rows.push({ createdAt: new Date(), updatedAt: new Date(), ...input } as UserEntity);
    },
    update: async (where: { id: string }, patch: Partial<UserEntity>) => {
      const row = rows.find((candidate) => candidate.id === where.id);
      if (row) Object.assign(row, patch);
      return { affected: row ? 1 : 0 };
    },
  };
  return { rows, repository: repository as unknown as Repository<UserEntity> };
}

describe("AuthService", () => {
  it("registers and logs in a user", async () => {
    const { repository } = createUsersRepository();
    const service = new AuthService(repository);
    const registered = await service.register({
      username: "alice",
      email: "alice@example.com",
      emailCode: "123456",
      password: "password123",
    });
    const login = await service.login({ username: "alice", password: "password123" });

    expect(registered.user.username).toBe("alice");
    expect(registered.user.email).toBe("alice@example.com");
    expect(registered.user.role).toBe("USER");
    expect(login.accessToken).toEqual(expect.any(String));
    expect(login.expiresIn).toBeGreaterThan(0);
  });

  it("rejects duplicate usernames with a typed error", async () => {
    const { repository } = createUsersRepository();
    const service = new AuthService(repository);
    await service.register({
      username: "alice",
      email: "alice@example.com",
      emailCode: "123456",
      password: "password123",
    });

    await expect(
      service.register({
      username: "alice",
      email: "alice@example.com",
      emailCode: "123456",
      password: "password123",
    }),
    ).rejects.toMatchObject({ response: { code: "USERNAME_TAKEN" } });
  });

  it("rejects disabled accounts at login", async () => {
    const { repository, rows } = createUsersRepository();
    const service = new AuthService(repository);
    await service.register({
      username: "bob",
      email: "bob@example.com",
      emailCode: "123456",
      password: "password123",
    });
    rows[0]!.status = "DISABLED";

    await expect(
      service.login({ username: "bob", password: "password123" }),
    ).rejects.toMatchObject({ response: { code: "UNAUTHORIZED" } });
  });

  it("logs in with email as the identifier", async () => {
    const { repository } = createUsersRepository();
    const service = new AuthService(repository);
    await service.register({
      username: "dave",
      email: "dave@example.com",
      emailCode: "123456",
      password: "password123",
    });

    const login = await service.login({ username: "dave@example.com", password: "password123" });
    expect(login.user.username).toBe("dave");
    expect(login.user.email).toBe("dave@example.com");
  });

  it("does not return users that are disabled", async () => {
    const { repository, rows } = createUsersRepository();
    const service = new AuthService(repository);
    await service.register({
      username: "carol",
      email: "carol@example.com",
      emailCode: "123456",
      password: "password123",
    });
    rows[0]!.status = "DISABLED";

    await expect(service.findActiveUser(rows[0]!.id)).resolves.toBeUndefined();
  });
});
