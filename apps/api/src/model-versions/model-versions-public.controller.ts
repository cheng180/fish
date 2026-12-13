import { Controller, Get, Query } from "@nestjs/common";
import { ModelTaskSchema, type ModelTask } from "@fish/contracts";
import { ModelVersionsService } from "./model-versions.service.js";

/** 登录用户只读模型目录；写操作仍在 /admin/model-versions。 */
@Controller("model-versions")
export class ModelVersionsPublicController {
  constructor(private readonly modelVersions: ModelVersionsService) {}

  @Get()
  list(@Query("task") task?: string) {
    let parsedTask: ModelTask | undefined;
    if (task) {
      const result = ModelTaskSchema.safeParse(task);
      if (result.success) parsedTask = result.data;
    }
    return this.modelVersions.listAvailable(parsedTask);
  }
}
