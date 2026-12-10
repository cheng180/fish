/**
 * 迁移执行入口：
 *   pnpm --filter @fish/api db:migrate          执行未应用的迁移
 *   pnpm --filter @fish/api db:migrate:revert   回滚最后一个迁移
 */
import { createDataSource } from "./data-source.js";

async function main() {
  const command = process.argv[2] ?? "run";
  const dataSource = createDataSource();
  await dataSource.initialize();
  try {
    if (command === "revert") {
      await dataSource.undoLastMigration({ transaction: "each" });
      console.log("已回滚最后一个迁移");
    } else {
      const applied = await dataSource.runMigrations({ transaction: "each" });
      console.log(applied.length === 0 ? "没有待执行的迁移" : `已执行 ${applied.length} 个迁移`);
    }
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
