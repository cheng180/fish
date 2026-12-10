import { StreamableFile } from "@nestjs/common";
import type { Response } from "express";
import { createReadStream } from "node:fs";
import { badRequest } from "./api-error.js";

/**
 * 视频下发：支持 Range 请求，浏览器 <video> 才能拖动进度。
 * 返回 206 + Content-Range 或 200 全量。
 */
export async function streamVideo(
  response: Response,
  input: { absolutePath: string; size: number; mimeType?: string; range?: string },
): Promise<StreamableFile> {
  const { absolutePath, size, range } = input;
  response.setHeader("Content-Type", input.mimeType ?? "video/mp4");
  response.setHeader("Accept-Ranges", "bytes");

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    const start = match && match[1] ? Number(match[1]) : 0;
    const end = match && match[2] ? Number(match[2]) : size - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= size) {
      throw badRequest("RANGE_INVALID", "非法的 Range 请求");
    }
    response.status(206);
    response.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
    response.setHeader("Content-Length", String(end - start + 1));
    return new StreamableFile(createReadStream(absolutePath, { start, end }));
  }

  response.setHeader("Content-Length", String(size));
  return new StreamableFile(createReadStream(absolutePath));
}
