import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * 初始 schema：users / videos / model_versions / analysis_jobs / job_attempts / reports。
 * 手写 DDL 而不是依赖 synchronize，保证生产环境和测试环境结构一致。
 */
export class InitSchema1750000000000 implements MigrationInterface {
  name = "InitSchema1750000000000";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`users\` (
        \`id\` char(36) NOT NULL,
        \`username\` varchar(64) NOT NULL,
        \`password_hash\` varchar(100) NOT NULL,
        \`role\` enum('USER','ADMIN') NOT NULL DEFAULT 'USER',
        \`status\` enum('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
        \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_users_username\` (\`username\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`videos\` (
        \`id\` char(36) NOT NULL,
        \`owner_id\` char(36) NOT NULL,
        \`file_name\` varchar(255) NOT NULL,
        \`mime_type\` varchar(128) NULL,
        \`size_bytes\` bigint unsigned NOT NULL,
        \`sha256\` char(64) NULL,
        \`storage_key\` varchar(512) NOT NULL,
        \`status\` enum('UPLOADED','PROBING','PROBED','PROCESSING','READY','FAILED') NOT NULL DEFAULT 'UPLOADED',
        \`duration_ms\` int unsigned NULL,
        \`width\` int NULL,
        \`height\` int NULL,
        \`frame_rate\` decimal(8,3) NULL,
        \`frame_count\` int unsigned NULL,
        \`codec\` varchar(32) NULL,
        \`probed_at\` datetime(3) NULL,
        \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` datetime(3) NULL,
        PRIMARY KEY (\`id\`),
        KEY \`ix_videos_owner\` (\`owner_id\`),
        KEY \`ix_videos_owner_created\` (\`owner_id\`, \`created_at\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`model_versions\` (
        \`id\` char(36) NOT NULL,
        \`name\` varchar(64) NOT NULL,
        \`version\` varchar(64) NOT NULL,
        \`task\` enum('detect','segment') NOT NULL,
        \`classes\` json NOT NULL,
        \`input_size\` int NULL,
        \`artifact_uri\` varchar(512) NULL,
        \`sha256\` char(64) NULL,
        \`metrics\` json NULL,
        \`status\` enum('DRAFT','ACTIVE','RETIRED') NOT NULL DEFAULT 'DRAFT',
        \`is_default\` tinyint(1) NOT NULL DEFAULT 0,
        \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_model_versions_name_version\` (\`name\`, \`version\`),
        KEY \`ix_model_versions_is_default\` (\`is_default\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`analysis_jobs\` (
        \`id\` char(36) NOT NULL,
        \`owner_id\` char(36) NOT NULL,
        \`video_id\` char(36) NOT NULL,
        \`model_version\` varchar(96) NOT NULL,
        \`status\` enum('CREATED','QUEUED','RUNNING','SUCCEEDED','FAILED','CANCELLED') NOT NULL DEFAULT 'QUEUED',
        \`progress\` tinyint unsigned NOT NULL DEFAULT 0,
        \`progress_stage\` varchar(64) NULL,
        \`processed_frames\` int unsigned NULL,
        \`total_frames\` int unsigned NULL,
        \`parameters\` json NULL,
        \`attempt_count\` int unsigned NOT NULL DEFAULT 0,
        \`current_attempt_id\` char(36) NULL,
        \`lease_expires_at\` datetime(3) NULL,
        \`started_at\` datetime(3) NULL,
        \`finished_at\` datetime(3) NULL,
        \`failure_code\` varchar(64) NULL,
        \`failure_message\` varchar(2000) NULL,
        \`retry_of_job_id\` char(36) NULL,
        \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        KEY \`ix_jobs_owner\` (\`owner_id\`),
        KEY \`ix_jobs_video\` (\`video_id\`),
        KEY \`ix_jobs_owner_created\` (\`owner_id\`, \`created_at\`),
        KEY \`ix_jobs_status_lease\` (\`status\`, \`lease_expires_at\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`job_attempts\` (
        \`id\` char(36) NOT NULL,
        \`job_id\` char(36) NOT NULL,
        \`attempt_no\` int unsigned NOT NULL,
        \`status\` enum('RUNNING','SUCCEEDED','FAILED','CANCELLED') NOT NULL DEFAULT 'RUNNING',
        \`worker_id\` varchar(128) NULL,
        \`claimed_at\` datetime(3) NULL,
        \`heartbeat_at\` datetime(3) NULL,
        \`lease_expires_at\` datetime(3) NULL,
        \`finished_at\` datetime(3) NULL,
        \`error_code\` varchar(64) NULL,
        \`error_message\` varchar(2000) NULL,
        \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_attempts_job_no\` (\`job_id\`, \`attempt_no\`),
        KEY \`ix_attempts_job\` (\`job_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`reports\` (
        \`id\` char(36) NOT NULL,
        \`job_id\` char(36) NOT NULL,
        \`attempt_id\` char(36) NOT NULL,
        \`video_id\` char(36) NOT NULL,
        \`schema_version\` varchar(16) NOT NULL,
        \`payload\` json NOT NULL,
        \`generated_at\` datetime(3) NOT NULL,
        \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_reports_job\` (\`job_id\`),
        KEY \`ix_reports_video\` (\`video_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query("DROP TABLE IF EXISTS `reports`");
    await queryRunner.query("DROP TABLE IF EXISTS `job_attempts`");
    await queryRunner.query("DROP TABLE IF EXISTS `analysis_jobs`");
    await queryRunner.query("DROP TABLE IF EXISTS `model_versions`");
    await queryRunner.query("DROP TABLE IF EXISTS `videos`");
    await queryRunner.query("DROP TABLE IF EXISTS `users`");
  }
}
