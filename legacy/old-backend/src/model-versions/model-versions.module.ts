import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ModelVersionEntity } from "./model-version.entity.js";
import { ModelVersionsController } from "./model-versions.controller.js";
import { ModelVersionsService } from "./model-versions.service.js";

@Module({
  imports: [TypeOrmModule.forFeature([ModelVersionEntity])],
  controllers: [ModelVersionsController],
  providers: [ModelVersionsService],
  exports: [ModelVersionsService],
})
export class ModelVersionsModule {}
