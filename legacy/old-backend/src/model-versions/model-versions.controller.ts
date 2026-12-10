import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { Roles } from "../auth/roles.decorator.js";
import { ModelVersionsService } from "./model-versions.service.js";

/** 模型版本登记仅管理员可用（FR-06：同一时间只允许一个默认生产模型）。 */
@Controller("admin/model-versions")
@Roles("ADMIN")
export class ModelVersionsController {
  constructor(private readonly modelVersions: ModelVersionsService) {}

  @Get()
  list() {
    return this.modelVersions.list();
  }

  @Post()
  create(@Body() body: unknown) {
    return this.modelVersions.create(body);
  }

  @Patch(":id/default")
  setDefault(@Param("id") id: string) {
    return this.modelVersions.setDefault(id);
  }

  @Patch(":id/retire")
  retire(@Param("id") id: string) {
    return this.modelVersions.retire(id);
  }
}
