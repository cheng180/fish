import { extname } from "node:path";
import { badRequest } from "../common/api-error.js";

/**
 * 照片批量分析的纯常量/纯函数：
 * - 不碰数据库和文件系统，方便 controller/service 共用，也方便单测；
 * - 批次目录约定 uploads/photo-batches/<batchId>/<index>-<safeName>，manifest 固定叫 manifest.json。
 */
export const PHOTO_BATCH_MAX_FILES = 50;
export const PHOTO_BATCH_MAX_FILE_BYTES = 25 * 1024 * 1024;
export const PHOTO_BATCH_MAX_TOTAL_BYTES = 200 * 1024 * 1024;

/** 允许的扩展名：图片逐张检测，ZIP 交给模型服务解压后再逐张检测。 */
export const PHOTO_BATCH_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".zip"]);
export const PHOTO_BATCH_ALLOWED_EXTENSIONS_TEXT = ".jpg / .jpeg / .png / .webp / .zip";

const MIME_BY_EXTENSION: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".zip": "application/zip",
};

const IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const ZIP_MIME_TYPES = new Set([
  "application/zip",
  "application/x-zip-compressed",
  "application/x-zip",
  "application/octet-stream",
]);

export type PhotoBatchUploadFile = {
  /** 已转回 UTF-8 的原始文件名。 */
  originalName: string;
  mimeType?: string;
  sizeBytes: number;
  /** multer 落在 STORAGE_DIR/tmp 下的绝对路径。 */
  absolutePath: string;
};

/** manifest.json 里的一条记录（只保留模型服务需要的字段）。 */
export type PhotoBatchManifestEntry = {
  fileName: string;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
};

export function photoBatchDirKey(batchId: string): string {
  return `uploads/photo-batches/${batchId}`;
}

export function photoBatchFileKey(batchId: string, index: number, safeName: string): string {
  return `${photoBatchDirKey(batchId)}/${index}-${safeName}`;
}

export function photoBatchManifestKey(batchId: string): string {
  return `${photoBatchDirKey(batchId)}/manifest.json`;
}

export function mimeTypeForPhotoBatchFile(fileName: string): string {
  return MIME_BY_EXTENSION[extname(fileName).toLowerCase()] ?? "application/octet-stream";
}

/**
 * 只接受安全 basename：拒绝路径分隔符、`..`、控制字符，避免客户端文件名穿越目录。
 * 中文等 Unicode 字符允许（浏览器上传的中文照片名很常见）。
 */
export function assertSafeUploadName(fileName: string): void {
  if (fileName.length === 0 || fileName.length > 255) {
    throw badRequest("INVALID_FILE_NAME", "文件名长度必须在 1 到 255 个字符之间");
  }
  if (fileName.includes("/") || fileName.includes("\\") || fileName.includes("\0")) {
    throw badRequest("INVALID_FILE_NAME", "文件名不能包含路径分隔符");
  }
  if (fileName === "." || fileName === ".." || fileName.includes("..")) {
    throw badRequest("INVALID_FILE_NAME", "文件名不能包含 ..");
  }
  // 控制字符（含 \0）一律拒绝。
  if (/[\u0000-\u001f\u007f]/u.test(fileName)) {
    throw badRequest("INVALID_FILE_NAME", "文件名不能包含控制字符");
  }
}

/** 落盘文件名：保留可读 stem，非 `[\w.\-]` 字符替换成 `_`，并保留小写扩展名。 */
export function toSafeStorageFileName(fileName: string): string {
  const extension = extname(fileName).toLowerCase();
  const rawStem = fileName.slice(0, fileName.length - extension.length);
  const safeStem =
    rawStem
      .replace(/[^\w.\-\u4e00-\u9fff]+/gu, "_")
      .replace(/^[._]+/u, "")
      .slice(0, 80) || "photo";
  return `${safeStem}${extension}`;
}

/**
 * 上传校验：文件名安全 + 扩展名白名单 + 单文件大小。
 * 总大小校验需要把整批文件加起来，放在 service 的批次校验里做。
 */
export function assertPhotoBatchFileAllowed(input: {
  fileName: string;
  sizeBytes: number;
  mimeType?: string;
}): void {
  assertSafeUploadName(input.fileName);
  const extension = extname(input.fileName).toLowerCase();
  if (!PHOTO_BATCH_EXTENSIONS.has(extension)) {
    throw badRequest(
      "UNSUPPORTED_IMAGE",
      `仅支持 ${PHOTO_BATCH_ALLOWED_EXTENSIONS_TEXT} 格式`,
    );
  }
  if (input.sizeBytes <= 0 || input.sizeBytes > PHOTO_BATCH_MAX_FILE_BYTES) {
    throw badRequest(
      "IMAGE_TOO_LARGE",
      `单个文件大小必须在 1 字节到 ${PHOTO_BATCH_MAX_FILE_BYTES / 1024 / 1024} MB 之间`,
    );
  }
}

/** MIME 只做提示性校验：扩展名是权威来源，客户端偶尔会传 octet-stream 或错误 MIME。 */
export function isExpectedPhotoBatchMimeType(mimeType: string, fileName: string): boolean {
  const extension = extname(fileName).toLowerCase();
  if (extension === ".zip") return ZIP_MIME_TYPES.has(mimeType);
  return IMAGE_MIME_TYPES.has(mimeType);
}
