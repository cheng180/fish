/**
 * 幂等种子：创建管理员，并登记默认分割模型。
 * 已存在时不覆盖密码/模型；适合 API 容器每次启动执行。
 */
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { createDataSource } from "./data-source.js";
import { loadEnv } from "../config/env.js";
import { UserEntity } from "../users/user.entity.js";
import { ModelVersionEntity } from "../model-versions/model-version.entity.js";

const SEG_CLASSES = [
  "heiyu",
  "jiyu",
  "lianyu",
  "luofeiyu",
  "luyu",
  "nianyu",
  "qingdaofu",
  "xiahuyu",
  "yongyu",
  "ziyu",
];

async function main() {
  const env = loadEnv();
  const dataSource = createDataSource(env);
  await dataSource.initialize();
  try {
    const users = dataSource.getRepository(UserEntity);
    const existingUser = await users.findOne({ where: { username: env.seedAdminUsername } });
    if (existingUser) {
      console.log(`管理员账号 ${env.seedAdminUsername} 已存在，跳过`);
    } else {
      await users.insert({
        id: randomUUID(),
        username: env.seedAdminUsername,
        passwordHash: await bcrypt.hash(env.seedAdminPassword, 10),
        role: "ADMIN",
        status: "ACTIVE",
      });
      console.log(`已创建管理员账号 ${env.seedAdminUsername}（请登录后立即修改密码）`);
    }

    // 默认分割模型：只在不存在时插入，绝不覆盖管理员手工改过的默认模型。
    const models = dataSource.getRepository(ModelVersionEntity);
    const configured = env.defaultModelVersion || "seg-002-fish10:v0.1";
    const separator = configured.lastIndexOf(":");
    const name = separator > 0 ? configured.slice(0, separator) : configured;
    const version = separator > 0 ? configured.slice(separator + 1) : "v0.1";
    const existingModel = await models.findOne({ where: { name, version } });
    if (!existingModel) {
      await models.insert({
        id: randomUUID(),
        name,
        version,
        task: "segment",
        classes: SEG_CLASSES,
        inputSize: 640,
        artifactUri: "minio://fish-models/models/seg/seg-002-fish10/best.onnx",
        sha256: "3bbff7dee9235fcfa7b799548e8b49a05ffde282bd80b47c4a0842ab2f0fe030",
        metrics: { maskMap50: 0.933, boxMap50: 0.929 },
        status: "ACTIVE",
        isDefault: true,
      });
      console.log(`已登记默认分割模型 ${name}:${version}`);
    } else {
      console.log(`模型 ${name}:${version} 已存在，跳过`);
    }
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
