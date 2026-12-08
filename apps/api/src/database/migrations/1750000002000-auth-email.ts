import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * 认证增强：给 users 增加 email + 唯一索引。
 * 存量用户 email 为 NULL，只能继续用用户名登录；新注册用户必须邮箱验证。
 */
export class AuthEmailSchema1750000002000 implements MigrationInterface {
  name = "AuthEmailSchema1750000002000";

  async up(queryRunner: QueryRunner): Promise<void> {
    const columns = await queryRunner.query(
      "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email'",
    );
    if (!columns.length) {
      await queryRunner.query(
        "ALTER TABLE `users` ADD COLUMN `email` varchar(255) NULL AFTER `username`",
      );
    }
    const indexes = await queryRunner.query(
      "SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'uq_users_email'",
    );
    if (!indexes.length) {
      await queryRunner.query("ALTER TABLE `users` ADD UNIQUE KEY `uq_users_email` (`email`)");
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const indexes = await queryRunner.query(
      "SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'uq_users_email'",
    );
    if (indexes.length) {
      await queryRunner.query("ALTER TABLE `users` DROP INDEX `uq_users_email`");
    }
    const columns = await queryRunner.query(
      "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email'",
    );
    if (columns.length) {
      await queryRunner.query("ALTER TABLE `users` DROP COLUMN `email`");
    }
  }
}
