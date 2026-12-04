import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * V2：养殖场档案、养殖场照片、用户资料字段、视频归属养殖场。
 *
 * 和 init-schema 一样使用手写 DDL，保证生产/测试/本地三套环境结构一致。
 * 依赖顺序：users/videos 已存在（1750000000000）；farms 不建物理外键，
 * 与现有表保持一致——归属关系由服务层校验，避免删账号/删场时被外键锁死。
 */

const CHARSET = "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci";

async function columnExists(
  queryRunner: QueryRunner,
  table: string,
  column: string,
): Promise<boolean> {
  const rows: { count: string | number }[] = await queryRunner.query(
    `SELECT COUNT(*) AS count FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '${table}' AND COLUMN_NAME = '${column}'`,
  );
  return Number(rows[0]?.count ?? 0) > 0;
}

async function indexExists(
  queryRunner: QueryRunner,
  table: string,
  index: string,
): Promise<boolean> {
  const rows: { count: string | number }[] = await queryRunner.query(
    `SELECT COUNT(*) AS count FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '${table}' AND INDEX_NAME = '${index}'`,
  );
  return Number(rows[0]?.count ?? 0) > 0;
}

export class FarmsProfileV2Schema1750000001000 implements MigrationInterface {
  name = "FarmsProfileV2Schema1750000001000";

  async up(queryRunner: QueryRunner): Promise<void> {
    // ---------------------------------------------------------------- users
    if (!(await columnExists(queryRunner, "users", "display_name"))) {
      await queryRunner.query(
        "ALTER TABLE `users` ADD COLUMN `display_name` varchar(64) NULL AFTER `status`",
      );
    }
    if (!(await columnExists(queryRunner, "users", "phone"))) {
      await queryRunner.query(
        "ALTER TABLE `users` ADD COLUMN `phone` varchar(32) NULL AFTER `display_name`",
      );
    }

    // ---------------------------------------------------------------- farms
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`farms\` (
        \`id\` char(36) NOT NULL,
        \`owner_id\` char(36) NOT NULL,
        \`name\` varchar(64) NOT NULL,
        \`location\` varchar(128) NULL,
        \`area_mu\` decimal(10,2) NULL,
        \`water_type\` varchar(32) NULL,
        \`species\` varchar(128) NULL,
        \`stocking_density\` decimal(10,2) NULL,
        \`description\` text NULL,
        \`cover_storage_key\` varchar(255) NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        KEY \`ix_farms_owner\` (\`owner_id\`),
        KEY \`ix_farms_owner_created\` (\`owner_id\`, \`created_at\`)
      ) ${CHARSET}
    `);

    // ---------------------------------------------------------------- farm_photos
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`farm_photos\` (
        \`id\` char(36) NOT NULL,
        \`farm_id\` char(36) NOT NULL,
        \`file_name\` varchar(255) NOT NULL,
        \`storage_key\` varchar(255) NOT NULL,
        \`caption\` varchar(200) NULL,
        \`size_bytes\` bigint unsigned NOT NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        KEY \`ix_farm_photos_farm\` (\`farm_id\`),
        KEY \`ix_farm_photos_farm_created\` (\`farm_id\`, \`created_at\`)
      ) ${CHARSET}
    `);

    // ---------------------------------------------------------------- videos
    if (!(await columnExists(queryRunner, "videos", "farm_id"))) {
      await queryRunner.query(
        "ALTER TABLE `videos` ADD COLUMN `farm_id` char(36) NULL AFTER `owner_id`",
      );
    }
    if (!(await indexExists(queryRunner, "videos", "ix_videos_farm"))) {
      await queryRunner.query("ALTER TABLE `videos` ADD KEY `ix_videos_farm` (`farm_id`)");
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await indexExists(queryRunner, "videos", "ix_videos_farm")) {
      await queryRunner.query("ALTER TABLE `videos` DROP INDEX `ix_videos_farm`");
    }
    if (await columnExists(queryRunner, "videos", "farm_id")) {
      await queryRunner.query("ALTER TABLE `videos` DROP COLUMN `farm_id`");
    }

    await queryRunner.query("DROP TABLE IF EXISTS `farm_photos`");
    await queryRunner.query("DROP TABLE IF EXISTS `farms`");

    if (await columnExists(queryRunner, "users", "phone")) {
      await queryRunner.query("ALTER TABLE `users` DROP COLUMN `phone`");
    }
    if (await columnExists(queryRunner, "users", "display_name")) {
      await queryRunner.query("ALTER TABLE `users` DROP COLUMN `display_name`");
    }
  }
}
