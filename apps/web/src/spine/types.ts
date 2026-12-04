/**
 * 记录脊柱 bridge 的公共类型。
 *
 * bridge 以经典脚本（IIFE）注入到 activetheory.net 的本地镜像里，因此这里只
 * 描述我们实际读写到的 vendor 全局、CMS 模板字段与 postMessage 协议，
 * 不复制镜像内部结构；镜像自带的第三方压缩产物保持原样。
 */
import type { ReportListItem } from "@fish/contracts";

export type { ReportListItem, ReportListPage } from "@fish/contracts";

// ---------------------------------------------------------------- vendor 全局

/** 原站 AppState 全局单例：bridge 只用 get/set 兜底 Router/state。 */
export interface VendorAppState {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
}

/** 挂载了原站全局对象的 window（只声明 bridge 需要的成员，避免 any）。 */
export interface VendorWindow extends Window {
  AppState?: VendorAppState;
}

/** 原站 FXScroll 容器：滚动脊柱由它驱动，bridge 直接读写 scrollTop。 */
export type FXScroll = HTMLElement;

/** 脊柱滚动布局：Work 段前面两段的高度、Work 段高度与当前视口高度。 */
export interface SpineLayout {
  fx: FXScroll;
  stageHeight: number;
  start: number;
  workHeight: number;
}

// ---------------------------------------------------------------- CMS 模板

/** 原站 CMS 媒体对象（URL/缩略图会被 deepRewriteMedia 改成 /spine/ 下的地址）。 */
export interface CmsMediaAsset {
  id?: string;
  prefix?: string;
  filename?: string;
  mimeType?: string;
  filesize?: number;
  thumbnail?: string | null;
  sizes?: Record<string, unknown>;
  url?: string | null;
  [key: string]: unknown;
}

/** CMS project 的 video 字段；生成物只覆盖 filename/url/thumbnail。 */
export type CmsProjectVideo = CmsMediaAsset;

/** 原站 CMS project（模板 + 生成物）。未声明的字段原样透传。 */
export interface CmsProject {
  id?: string | number;
  name?: string;
  slug?: string;
  description?: string;
  clientName?: string;
  completionDate?: string;
  projectLogo?: unknown;
  priority?: number;
  uiColor?: string;
  tags?: string;
  video?: CmsProjectVideo;
  [key: string]: unknown;
}

/** /spine/cms/metadata-dev.json 中 bridge 会改写的字段。 */
export interface CmsMetadata {
  title?: string;
  description?: string;
  [key: string]: unknown;
}

/** GET /api/v1/reports 的响应（校验后只取 items；字段以 @fish/contracts 为准）。 */
export interface ReportsResponse {
  items: ReportListItem[];
  page?: number;
  pageSize?: number;
  total?: number;
}

// ---------------------------------------------------------------- 调试 API

/** 一条 <video> 的验收快照，字段与迁移前 `__FISH_SPINE__.videoStats()` 完全一致。 */
export interface FishSpineVideoStat {
  src: string;
  readyState: number;
  paused: boolean;
  currentTime: number;
  videoWidth: number;
  videoHeight: number;
  pool: boolean;
}

/**
 * `window.__FISH_SPINE__`：给 /records 页面与验收脚本读取的调试 API。
 * 字段与迁移前保持一致；可选字段在对应阶段才挂上。
 */
export interface FishSpineDebug {
  ready: boolean;
  error: string | null;
  count: number;
  scrollTop: number;
  progress: number;
  bridgeVersion: string;
  projects?: CmsProject[];
  initialProgress?: number;
  videoStats?: () => FishSpineVideoStat[];
  scrollToPane?: (index: number) => number | null;
  paneProgress?: (index: number) => number;
  ensureWorkState?: () => boolean;
}

declare global {
  interface Window {
    __FISH_SPINE__: FishSpineDebug;
  }
}

// ---------------------------------------------------------------- postMessage

/** bridge → 父窗口（RecordsPage）：脊柱已就绪。 */
export interface SpineReadyMessage {
  type: "fish-spine-ready";
  count: number;
  scrollTop: number;
  progress: number;
}

/** bridge → 父窗口（RecordsPage）：加载失败。 */
export interface SpineErrorMessage {
  type: "fish-spine-error";
  message: string;
}

/** 镜像 app.js → 父窗口：点击屏幕打开任务详情（bridge 只声明协议，不发送）。 */
export interface SpineOpenTaskMessage {
  type: "fish-spine-open-task";
  jobId: string;
}

/** bridge 实际发出的消息。 */
export type SpineOutboundMessage = SpineReadyMessage | SpineErrorMessage;

/** 记录脊柱 iframe 与父窗口之间的完整消息协议（含镜像 app.js 发出的部分）。 */
export type SpineMessage = SpineOutboundMessage | SpineOpenTaskMessage;

// ---------------------------------------------------------------- 运行时校验

/** JSON 对象判定：unknown → 可索引对象（字段级再用窄断言，不引入 schema 依赖）。 */
export function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
