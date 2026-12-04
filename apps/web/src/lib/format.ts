import type { AnalysisJobStatus, ReportListItem } from "@fish/contracts";

export function formatDateTime(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

export function formatDate(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

export const JOB_STATUS_LABEL: Record<AnalysisJobStatus, string> = {
  CREATED: "已创建",
  QUEUED: "排队中",
  RUNNING: "分析中",
  SUCCEEDED: "已完成",
  FAILED: "失败",
  CANCELLED: "已取消",
};

export function statusLabel(status: AnalysisJobStatus): string {
  return JOB_STATUS_LABEL[status] ?? status;
}

export function speciesSummary(item: ReportListItem): string {
  if (!item.topSpecies || item.topSpecies.length === 0) return "—";
  return item.topSpecies
    .slice(0, 3)
    .map((species) => `${species.label} ${(species.ratio * 100).toFixed(0)}%`)
    .join(" · ");
}
