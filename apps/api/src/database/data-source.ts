import { DataSource, type DataSourceOptions } from "typeorm";
import { loadEnv, type AppEnv } from "../config/env.js";
import { AnalysisJobEntity } from "../analysis-jobs/analysis-job.entity.js";
import { JobAttemptEntity } from "../analysis-jobs/job-attempt.entity.js";
import { FarmPhotoEntity } from "../farms/farm-photo.entity.js";
import { FarmEntity } from "../farms/farm.entity.js";
import { ModelVersionEntity } from "../model-versions/model-version.entity.js";
import { ReportEntity } from "../reports/report.entity.js";
import { PerformanceRunEntity } from "../performance/performance-run.entity.js";
import { UserEntity } from "../users/user.entity.js";
import { VideoEntity } from "../videos/video.entity.js";
import { InitSchema1750000000000 } from "./migrations/1750000000000-init-schema.js";
import { FarmsProfileV2Schema1750000001000 } from "./migrations/1750000001000-farms-profile-v2.js";
import { AuthEmailSchema1750000002000 } from "./migrations/1750000002000-auth-email.js";
import { PerformanceRunsSchema1750000003000 } from "./migrations/1750000003000-performance-runs.js";

export const ENTITIES = [
  UserEntity,
  VideoEntity,
  AnalysisJobEntity,
  JobAttemptEntity,
  ReportEntity,
  ModelVersionEntity,
  FarmEntity,
  FarmPhotoEntity,
  PerformanceRunEntity,
];

export const MIGRATIONS = [
  InitSchema1750000000000,
  FarmsProfileV2Schema1750000001000,
  AuthEmailSchema1750000002000,
  PerformanceRunsSchema1750000003000,
];

export function buildDataSourceOptions(env: AppEnv = loadEnv()): DataSourceOptions {
  return {
    type: "mysql",
    host: env.db.host,
    port: env.db.port,
    username: env.db.username,
    password: env.db.password,
    database: env.db.database,
    charset: "utf8mb4",
    timezone: "Z",
    entities: ENTITIES,
    migrations: MIGRATIONS,
    synchronize: env.db.synchronize,
    logging: env.db.logging,
    // bigint 列按字符串返回，避免精度丢失；服务层统一转换。
    supportBigNumbers: true,
    bigNumberStrings: false,
    // MySQL 8 默认 caching_sha2_password，本地未启用 SSL 时需要允许取公钥。
    extra: {
      allowPublicKeyRetrieval: true,
    },
  };
}

/** 迁移脚本、种子脚本和测试用的独立 DataSource。 */
export function createDataSource(env: AppEnv = loadEnv()): DataSource {
  return new DataSource(buildDataSourceOptions(env));
}
