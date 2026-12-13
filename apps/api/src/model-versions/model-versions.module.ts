import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ModelVersionEntity } from "./model-version.entity.js";
import { ModelVersionsController } from "./model-versions.controller.js";
import { ModelVersionsPublicController } from "./model-versions-public.controller.js";
import { ModelVersionsService } from "./model-versions.service.js";

@Module({
  imports: [TypeOrmModule.forFeature([ModelVersionEntity])],
  controllers: [ModelVersionsController, ModelVersionsPublicController],
  providers: [ModelVersionsService],
  exports: [ModelVersionsService],
})
export class ModelVersionsModule {}
