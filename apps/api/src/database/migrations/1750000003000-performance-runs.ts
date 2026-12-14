import { MigrationInterface, QueryRunner } from "typeorm";

/** 站点性能快照运行记录：保存一次只读性能探测的汇总结果。 */
export class PerformanceRunsSchema1750000003000 implements MigrationInterface {
  name = "PerformanceRunsSchema1750000003000";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`performance_runs\` (
        \`id\` char(36) NOT NULL,
        \`status\` enum('RUNNING','FINISHED','FAILED') NOT NULL DEFAULT 'RUNNING',
        \`target\` varchar(512) NOT NULL,
        \`concurrency\` int NOT NULL,
        \`duration_seconds\` int NOT NULL,
        \`created_by\` char(36) NOT NULL,
        \`summary\` json NULL,
        \`error_message\` varchar(512) NULL,
        \`started_at\` datetime(3) NOT NULL,
        \`finished_at\` datetime(3) NULL,
        PRIMARY KEY (\`id\`),
        KEY \`ix_performance_runs_status\` (\`status\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query("DROP TABLE IF EXISTS `performance_runs`");
  }
}
