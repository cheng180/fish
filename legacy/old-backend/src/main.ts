import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { AppExceptionFilter } from "./common/app-exception.filter.js";
import { loadEnv } from "./config/env.js";

async function bootstrap() {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule, { bufferLogs: false });
  app.setGlobalPrefix("api/v1");
  app.enableCors({
    origin: true,
    credentials: true,
    exposedHeaders: ["Content-Range", "Accept-Ranges"],
  });
  app.useGlobalFilters(new AppExceptionFilter());
  app.enableShutdownHooks();

  await app.listen(env.port, "0.0.0.0");
  new Logger("Bootstrap").log(
    `fish-api 已启动：http://127.0.0.1:${env.port}/api/v1/health（数据库 ${env.db.host}:${env.db.port}/${env.db.database}）`,
  );
}

void bootstrap();
