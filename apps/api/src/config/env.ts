/**
 * 环境变量读取与校验。
 * 不提交 .env：仓库只保留 .env.example，真实密码放在本地环境。
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

let dotenvLoaded = false;

/** 极简 .env 读取：从当前目录向上找 .env，只补充 process.env 中不存在的键。 */
export function loadDotEnvFile(startDir = process.cwd()): void {
  if (dotenvLoaded) return;
  dotenvLoaded = true;

  let directory = resolve(startDir);
  let file: string | undefined;
  for (let depth = 0; depth < 5; depth += 1) {
    const candidate = resolve(directory, ".env");
    if (existsSync(candidate)) {
      file = candidate;
      break;
    }
    const parent = resolve(directory, "..");
    if (parent === directory) break;
    directory = parent;
  }
  if (!file) return;

  for (const rawLine of readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    const value = line
      .slice(separator + 1)
      .trim()
      .replace(/^['"]|['"]$/g, "");
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export type AppEnv = {
  nodeEnv: "development" | "test" | "production";
  port: number;
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  workerToken: string;
  storageDir: string;
  maxUploadMb: number;
  db: {
    host: string;
    port: number;
    username: string;
    password: string;
    database: string;
    synchronize: boolean;
    logging: boolean;
  };
  seedAdminUsername: string;
  seedAdminPassword: string;
  defaultModelVersion: string;
  workerLeaseSeconds: number;
  authCaptchaRequired: boolean;
  authEmailDebug: boolean;
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
    from: string;
  };
};

function readInt(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`环境变量 ${name} 必须是正数，当前值：${value}`);
  }
  return Math.trunc(parsed);
}

function readBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === "") return fallback;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  loadDotEnvFile();
  const nodeEnv = (source.NODE_ENV ?? "development") as AppEnv["nodeEnv"];
  if (!["development", "test", "production"].includes(nodeEnv)) {
    throw new Error(`NODE_ENV 非法：${nodeEnv}`);
  }

  const jwtSecret = source.JWT_SECRET ?? "dev-only-change-me";
  if (nodeEnv === "production" && jwtSecret === "dev-only-change-me") {
    throw new Error("生产环境必须设置 JWT_SECRET，不能使用默认开发密钥");
  }

  return {
    nodeEnv,
    port: readInt(source.PORT, 3001, "PORT"),
    jwtSecret,
    jwtExpiresInSeconds: readInt(source.JWT_EXPIRES_IN_SECONDS, 3600, "JWT_EXPIRES_IN_SECONDS"),
    workerToken: source.WORKER_TOKEN ?? "dev-worker-token",
    storageDir: source.STORAGE_DIR ?? "storage",
    maxUploadMb: readInt(source.MAX_UPLOAD_MB, 500, "MAX_UPLOAD_MB"),
    db: {
      host: source.DB_HOST ?? "127.0.0.1",
      port: readInt(source.DB_PORT, 3306, "DB_PORT"),
      username: source.DB_USERNAME ?? "root",
      password: source.DB_PASSWORD ?? "",
      database: source.DB_DATABASE ?? "fish",
      // synchronize 只允许在开发/测试库打开；生产用迁移脚本。
      synchronize: readBool(source.DB_SYNCHRONIZE, false),
      logging: readBool(source.DB_LOGGING, false),
    },
    seedAdminUsername: source.SEED_ADMIN_USERNAME ?? "admin",
    seedAdminPassword: source.SEED_ADMIN_PASSWORD ?? "ChangeMe123!",
    // 部署的运行时模型版本；空任务请求优先用它，避免旧库 det 默认模型回流。
    defaultModelVersion: source.DEFAULT_MODEL_VERSION?.trim() || "seg-002-fish10:v0.1",
    // worker 租约：超过这个时间没有心跳，任务会被回收为 FAILED，允许管理员重试。
    workerLeaseSeconds: readInt(source.WORKER_LEASE_SECONDS, 300, "WORKER_LEASE_SECONDS"),
    // 认证：生产建议开启图形验证码；开发/测试可在 .env 关闭。
    authCaptchaRequired: readBool(source.AUTH_CAPTCHA_REQUIRED, nodeEnv === "production"),
    // 开发/测试允许把验证码返回给前端，生产必须关闭。
    authEmailDebug:
      readBool(source.AUTH_EMAIL_DEBUG, nodeEnv !== "production") && nodeEnv !== "production",
    smtp: {
      host: source.SMTP_HOST ?? "",
      port: readInt(source.SMTP_PORT, 465, "SMTP_PORT"),
      secure: readBool(source.SMTP_SECURE, true),
      user: source.SMTP_USER ?? "",
      pass: source.SMTP_PASS ?? "",
      from: source.SMTP_FROM ?? source.SMTP_USER ?? "no-reply@fish.local",
    },
  };
}
