import { Global, Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { loadEnv } from "../config/env.js";
import { buildDataSourceOptions } from "./data-source.js";

/**
 * 数据库连接。生产环境必须执行迁移；开发/测试允许 DB_SYNCHRONIZE=true 快速起表。
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => {
        const env = loadEnv();
        return {
          ...buildDataSourceOptions(env),
          autoLoadEntities: false,
        };
      },
    }),
  ],
})
export class DatabaseModule {}
