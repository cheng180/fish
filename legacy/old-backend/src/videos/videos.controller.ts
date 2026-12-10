import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { z } from "zod";
import { CurrentUser } from "../auth/current-user.decorator.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { parseOrThrow } from "../common/api-error.js";
import { decodeOriginalName } from "../common/multipart.js";
import { streamVideo } from "../common/stream-file.js";
import { StorageService } from "./storage.service.js";
import { VideosService } from "./videos.service.js";

const MetadataOnlyUploadSchema = z.object({
  fileName: z.string().min(1),
  sizeBytes: z.coerce.number().int().positive(),
  durationMs: z.coerce.number().int().nonnegative().optional(),
});

const VideoUploadBodySchema = z.object({
  farmId: z.string().min(1).optional(),
});

@Controller("videos")
export class VideosController {
  constructor(
    private readonly videosService: VideosService,
    private readonly storage: StorageService,
  ) {}

  @Post()
  @UseInterceptors(FileInterceptor("file"))
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: unknown,
  ) {
    const { farmId } = parseOrThrow(VideoUploadBodySchema, body ?? {});
    if (file) {
      return this.videosService.createFromUpload(
        user.id,
        {
          originalName: decodeOriginalName(file.originalname),
          mimeType: file.mimetype,
          sizeBytes: file.size,
          absolutePath: file.path,
        },
        farmId,
      );
    }
    const input = parseOrThrow(MetadataOnlyUploadSchema, body);
    return this.videosService.createMetadata(user.id, input, farmId);
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: unknown) {
    return this.videosService.listForUser(user, query);
  }

  @Get(":id")
  get(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.videosService.getForUser(id, user);
  }

  /** 原始视频下载：带权限校验，支持 Range 以便浏览器播放器拖动进度。 */
  @Get(":id/file")
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Headers("range") range: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const video = await this.videosService.getEntityForUser(id, user);
    const absolutePath = await this.videosService.absolutePathOf(video);
    const size = await this.storage.fileSize(absolutePath);
    return streamVideo(response, {
      absolutePath,
      size,
      mimeType: video.mimeType ?? "video/mp4",
      range,
    });
  }

  @Delete(":id")
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.videosService.softDelete(id, user);
  }
}
