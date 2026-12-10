/**
 * 幂等种子：创建一个管理员账号。
 * 默认账号来自 SEED_ADMIN_USERNAME / SEED_ADMIN_PASSWORD，已存在时不覆盖密码。
 */
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { createDataSource } from "./data-source.js";
import { loadEnv } from "../config/env.js";
import { UserEntity } from "../users/user.entity.js";

async function main() {
  const env = loadEnv();
  const dataSource = createDataSource(env);
  await dataSource.initialize();
  try {
    const repository = dataSource.getRepository(UserEntity);
    const existing = await repository.findOne({ where: { username: env.seedAdminUsername } });
    if (existing) {
      console.log(`管理员账号 ${env.seedAdminUsername} 已存在，跳过`);
      return;
    }

    await repository.insert({
      id: randomUUID(),
      username: env.seedAdminUsername,
      passwordHash: await bcrypt.hash(env.seedAdminPassword, 10),
      role: "ADMIN",
      status: "ACTIVE",
    });
    console.log(`已创建管理员账号 ${env.seedAdminUsername}（请登录后立即修改密码）`);
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
