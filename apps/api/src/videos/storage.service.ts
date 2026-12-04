import { Injectable, Optional } from "@nestjs/common";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readdir, rm, stat } from "node:fs/promises";
import { dirname, isAbsolute, join, normalize, resolve, sep } from "node:path";
import { loadEnv } from "../config/env.js";
import { badRequest } from "../common/api-error.js";

/**
 * 本地文件存储。首版用磁盘目录 + 后端鉴权下发，后续可以替换为对象存储适配器。
 * 数据库只存相对 storageKey，绝不存绝对路径，换机器不用改数据。
 */
@Injectable()
export class StorageService {
  private readonly root: string;

  /** rootDir 只给测试注入用；正常运行时读 STORAGE_DIR 环境变量。 */
  constructor(@Optional() rootDir?: string) {
    const env = loadEnv();
    this.root = resolve(rootDir ?? env.storageDir);
  }

  get rootDir() {
    return this.root;
  }

  async ensureReady() {
    await mkdir(join(this.root, "uploads"), { recursive: true });
    await mkdir(join(this.root, "results"), { recursive: true });
  }

  /** 把 storageKey 解析为绝对路径，并禁止越出存储根目录。 */
  resolveKey(storageKey: string): string {
    const normalizedKey = normalize(storageKey).replace(/^([/\\])+/, "");
    if (isAbsolute(storageKey) || normalizedKey.startsWith("..")) {
      throw badRequest("STORAGE_KEY_INVALID", "非法的存储键");
    }
    const absolute = resolve(this.root, normalizedKey);
    if (absolute !== this.root && !absolute.startsWith(this.root + sep)) {
      throw badRequest("STORAGE_KEY_INVALID", "存储键越界");
    }
    return absolute;
  }

  buildVideoKey(videoId: string, originalName: string): string {
    const extension = originalName.includes(".")
      ? originalName.slice(originalName.lastIndexOf(".")).toLowerCase()
      : "";
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, "0");
    return join("uploads", String(year), month, `${videoId}${extension}`).split(sep).join("/");
  }

  buildResultPrefix(jobId: string, attemptId: string): string {
    return ["results", jobId, attemptId].join("/");
  }

  /** 养殖场照片：farm-photos/<farmId>/<photoId>.<ext>，按养殖场分目录便于清理/迁移。 */
  buildFarmPhotoKey(farmId: string, photoId: string, originalName: string): string {
    const extension = originalName.includes(".")
      ? originalName.slice(originalName.lastIndexOf(".")).toLowerCase()
      : "";
    return ["farm-photos", farmId, `${photoId}${extension}`].join("/");
  }

  async sha256OfFile(absolutePath: string): Promise<string> {
    const hash = createHash("sha256");
    await new Promise<void>((resolvePromise, reject) => {
      const stream = createReadStream(absolutePath);
      stream.on("data", (chunk) => hash.update(chunk));
      stream.on("end", () => resolvePromise());
      stream.on("error", reject);
    });
    return hash.digest("hex");
  }

  async fileSize(absolutePath: string): Promise<number> {
    const info = await stat(absolutePath);
    return info.size;
  }

  exists(absolutePath: string): Promise<boolean> {
    return stat(absolutePath).then(
      () => true,
      () => false,
    );
  }

  async ensureDirFor(absolutePath: string) {
    await mkdir(dirname(absolutePath), { recursive: true });
  }

  async removeFile(absolutePath: string) {
    await rm(absolutePath, { force: true });
  }

  /** 存储占用摘要，供管理员系统状态接口使用（字节）。 */
  async usage(): Promise<{ totalBytes: number; uploadsBytes: number; resultsBytes: number }> {
    const [uploadsBytes, resultsBytes] = await Promise.all([
      this.directorySize(join(this.root, "uploads")),
      this.directorySize(join(this.root, "results")),
    ]);
    return { totalBytes: uploadsBytes + resultsBytes, uploadsBytes, resultsBytes };
  }

  private async directorySize(directory: string): Promise<number> {
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch {
      return 0;
    }
    let total = 0;
    for (const entry of entries) {
      const target = join(directory, entry.name);
      if (entry.isDirectory()) {
        total += await this.directorySize(target);
      } else if (entry.isFile()) {
        total += await this.fileSize(target).catch(() => 0);
      }
    }
    return total;
  }
}
