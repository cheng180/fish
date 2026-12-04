/**
 * report → 原站 CMS project 的映射（纯函数）。
 *
 * 迁移自 `public/spine/records-bridge.js` 的「数据构建」段：
 * 字段取值、ASCII 化、模板深拷贝、媒体地址重写、日期格式、name 去重规则
 * 全部保持一致；页面脊柱屏上显示的文字直接来自这些生成物。
 */
import type { SpeciesStat } from "@fish/contracts";
import type { CmsProject, CmsProjectVideo, ReportListItem } from "./types";

/** 养殖场中文名 → 原站屏上可用的 ASCII 名（原站字体不含中文字形）。 */
const FARM_LATIN: Readonly<Record<string, string>> = {
  "高邮湖网箱区": "GAOYOUHU",
  "阳澄湖示范养殖场": "YANCHENG",
  "Fish Vision": "FISH VISION",
};

/** 鱼种中文标签 → 原站屏上可用的 ASCII 标签。 */
const SPECIES_LATIN: Readonly<Record<string, string>> = {
  "鲫鱼": "CRUCIAN",
  "鲶鱼": "CATFISH",
  "草鱼": "GRASS CARP",
  "鲤鱼": "CARP",
  "live_fish": "LIVE FISH",
  "dead_fish": "DEAD FISH",
};

/** 是否纯 ASCII（原站 NBArchitekt 字体没有中文字形）。 */
export function isAscii(value: string | null | undefined): boolean {
  return /^[\x00-\x7F]*$/.test(String(value || ""));
}

/** 养殖场名 ASCII 化：命中映射优先，否则剔除中文后保留，仍为空用 FARM。 */
export function latinFarm(name: string | null | undefined): string {
  const raw = String(name || "");
  const mapped = FARM_LATIN[raw];
  if (mapped) return mapped;
  const stripped = raw.replace(/[^\x00-\x7F]/g, "").trim();
  return stripped || "FARM";
}

/** 鱼种标签 ASCII 化：命中映射优先，ASCII 原文转大写，否则用 FISH。 */
export function latinSpecies(label: string | null | undefined): string {
  const raw = String(label || "");
  const mapped = SPECIES_LATIN[raw];
  if (mapped) return mapped;
  return isAscii(raw) && raw ? raw.toUpperCase() : "FISH";
}

/** 原站描述里用的本地时间格式：YYYY/MM/DD HH:mm。 */
export function formatDate(date: Date): string {
  const pad = (n: number): string => (n < 10 ? "0" + n : String(n));
  return (
    date.getFullYear() +
    "/" +
    pad(date.getMonth() + 1) +
    "/" +
    pad(date.getDate()) +
    " " +
    pad(date.getHours()) +
    ":" +
    pad(date.getMinutes())
  );
}

/** 「CRUCIAN 62% · CARP 38%」形式的鱼种统计文本；没有统计时返回空串。 */
export function formatSpeciesText(topSpecies: readonly SpeciesStat[] | undefined): string {
  return (topSpecies || [])
    .map((species) => latinSpecies(species.label) + " " + Math.round((species.ratio || 0) * 100) + "%")
    .join(" · ");
}

/** 模板深拷贝（只含 JSON 字段，保持迁移前 `JSON.parse(JSON.stringify())` 的语义）。 */
export function cloneCmsProject(template: CmsProject): CmsProject {
  return JSON.parse(JSON.stringify(template)) as CmsProject;
}

/** 递归把 `/media/` 地址改写到 `/spine/media/`（原地修改，返回同一对象）。 */
export function deepRewriteMedia<T>(value: T): T {
  if (typeof value === "string") {
    if (value.indexOf("/spine/") === 0) return value;
    return value.replace(/(^|\/)media\//g, "$1spine/media/") as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((entry: unknown) => deepRewriteMedia(entry)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    Object.keys(record).forEach((key) => {
      record[key] = deepRewriteMedia(record[key]);
    });
    return value;
  }
  return value;
}

/** 一条可用记录 → 一块脊柱屏的输入。 */
export interface BuildProjectInput {
  item: ReportListItem;
  /** 该记录 result-video 的 blob URL。 */
  videoUrl: string;
  /** 原始 CMS 模板（buildProject 内部深拷贝 + 媒体地址重写，不会修改它）。 */
  template: CmsProject;
  /** 可用记录中的序号（0 起）。 */
  index: number;
  /** 同一次构建内同名去重计数（跨记录共享）。 */
  nameCounts: Record<string, number>;
}

/** 一条 report → 原站 CMS project。name 去重计数由调用方传入并原地更新。 */
export function buildProject(input: BuildProjectInput): CmsProject {
  const { item, videoUrl, template: templateSource, index, nameCounts } = input;

  const template = deepRewriteMedia(cloneCmsProject(templateSource));
  template.projectLogo = null;

  const fileName = item.fileName || "report-" + (index + 1) + ".mp4";
  const fileBase = fileName.replace(/\.[^.]+$/, "");
  const frameLabel = fileBase.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase();
  const farmName = item.farmName ? latinFarm(item.farmName) : "";
  const farmLabel = farmName && farmName !== "FARM" ? farmName : frameLabel || "ARCHIVE";
  const speciesText = formatSpeciesText(item.topSpecies);
  const finished = new Date(item.finishedAt || item.createdAt || Date.now());
  const dateText = formatDate(finished);
  // 屏内文字用的是原站 NBArchitekt 字体（不含中文字形），标题/客户名必须用 ASCII。
  const nameBase = farmLabel + " " + (finished.getMonth() + 1) + "/" + finished.getDate();
  nameCounts[nameBase] = (nameCounts[nameBase] || 0) + 1;
  let name = nameCounts[nameBase] > 1 ? nameBase + " #" + nameCounts[nameBase] : nameBase;
  if (name.length < 4) name = fileBase.slice(0, 12).toUpperCase();

  const project: CmsProject = Object.assign({}, template, {
    id: item.jobId,
    name,
    slug: item.jobId,
    clientName: farmLabel,
    description:
      "AVG " +
      Number(item.averageFishPerFrame || 0).toFixed(2) +
      (speciesText ? " · " + speciesText : "") +
      " · " +
      dateText,
    completionDate: item.finishedAt || item.createdAt || new Date().toISOString(),
    priority: index + 1,
    projectLogo: null,
  });
  project.video = Object.assign({}, (template.video || {}) as CmsProjectVideo, {
    filename: fileName,
    url: videoUrl,
    thumbnail: "/spine/media/fish-record-cover.jpg",
  });
  return project;
}

/**
 * 一批 report + 各自 result-video 的 blob URL → 原站 CMS project 列表。
 *
 * 没有可用视频的记录会被跳过；模板按 `index % templates.length` 循环复用。
 */
export function buildProjects(
  items: readonly ReportListItem[],
  videoUrls: readonly string[],
  templates: readonly CmsProject[],
): CmsProject[] {
  const usable: Array<{ item: ReportListItem; videoUrl: string }> = [];
  for (let i = 0; i < items.length; i += 1) {
    if (!videoUrls[i]) continue;
    usable.push({ item: items[i], videoUrl: videoUrls[i] });
  }
  if (!usable.length) return [];

  const nameCounts: Record<string, number> = {};
  return usable.map((entry, i) =>
    buildProject({
      item: entry.item,
      videoUrl: entry.videoUrl,
      template: templates[i % templates.length],
      index: i,
      nameCounts,
    }),
  );
}
