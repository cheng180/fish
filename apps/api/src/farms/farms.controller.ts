import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { createReadStream } from "node:fs";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { CurrentUser } from "../auth/current-user.decorator.js";
import { decodeOriginalName } from "../common/multipart.js";
import { buildFarmPhotoMulterOptions } from "./farm-photo-upload.js";
import { FarmsService } from "./farms.service.js";

@Controller("farms")
export class FarmsController {
  constructor(private readonly farmsService: FarmsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: unknown) {
    return this.farmsService.listForUser(user, query);
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) {
    return this.farmsService.create(user, body);
  }

  @Get(":id")
  get(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.farmsService.getDetail(id, user);
  }

  @Patch(":id")
  update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: unknown) {
    return this.farmsService.update(id, user, body);
  }

  /** 照片上传：multer 先落 tmp，服务层校验类型/大小后移动到 farm-photos/<farmId>/。 */
  @Post(":id/photos")
  @UseInterceptors(FileInterceptor("file", buildFarmPhotoMulterOptions()))
  uploadPhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: unknown,
  ) {
    return this.farmsService.uploadPhoto(
      id,
      user,
      file
        ? {
            originalName: decodeOriginalName(file.originalname),
            mimeType: file.mimetype,
            sizeBytes: file.size,
            absolutePath: file.path,
          }
        : undefined,
      body,
    );
  }

  @Get(":id/photos")
  listPhotos(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Query() query: unknown,
  ) {
    return this.farmsService.listPhotos(id, user, query);
  }

  /** 同源图片流：前端带 Bearer 取 blob，不暴露服务器绝对路径。 */
  @Get(":id/photos/:photoId/file")
  async downloadPhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Param("photoId") photoId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const file = await this.farmsService.getPhotoFile(id, photoId, user);
    response.setHeader("Content-Type", file.mimeType);
    response.setHeader("Content-Length", String(file.size));
    response.setHeader("Cache-Control", "private, max-age=60");
    return new StreamableFile(createReadStream(file.absolutePath));
  }

  @Delete(":id/photos/:photoId")
  deletePhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Param("photoId") photoId: string,
  ) {
    return this.farmsService.deletePhoto(id, photoId, user);
  }

  @Get(":id/summary")
  summary(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.farmsService.summary(id, user);
  }

  @Get(":id/reports")
  reports(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Query() query: unknown,
  ) {
    return this.farmsService.listReports(id, user, query);
  }

  /** 养殖建议：规则化输出，basis 明确“非模型预测”。 */
  @Get(":id/advice")
  advice(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.farmsService.advice(id, user);
  }
}
