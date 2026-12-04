/**
 * 记录脊柱的滚动几何与布局探测（纯计算 + 少量 DOM 读取）。
 *
 * 公式逐段迁移自迁移前的 `public/spine/records-bridge.js`，数值常量与
 * 夹取区间保持不变；页面跳转位置、自动滚动与滚动夹取都依赖这些函数。
 */
import type { FXScroll, SpineLayout } from "./types";

/** 数值夹取。 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** 0..1 的平滑阶跃，返回值同样被夹在 0..1。 */
export function smoothStep(x: number): number {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

/** smoothStep 的逆函数：二分 26 次求解 smoothStep(t) = s。 */
export function inverseSmoothStep(s: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 26; i += 1) {
    const mid = (lo + hi) / 2;
    if (smoothStep(mid) < s) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * 用「第 2 块屏正好居中」的进度作为首屏位置（count 小于 2 时退回 0.5）。
 */
export function initialProgressForCount(count: number): number {
  if (!count || count < 2) return 0.5;
  const s = 1 / (count - 1);
  return 0.06 + 0.88 * inverseSmoothStep(s);
}

/** 由 layout + 当前 scrollTop 反算 Work 脊柱段内的滚动进度（夹取 0..1）。 */
export function progressOf(layout: SpineLayout): number {
  return clamp(
    (layout.fx.scrollTop + layout.stageHeight - layout.start) / (layout.workHeight + layout.stageHeight),
    0,
    1,
  );
}

/** 由 layout + 进度计算 FXScroll.scrollTop（progressOf 的逆运算，不夹取）。 */
export function scrollTopFor(layout: SpineLayout, progress: number): number {
  return layout.start - layout.stageHeight + progress * (layout.workHeight + layout.stageHeight);
}

/** 第 index 块屏「居中」时的滚动进度。 */
export function paneProgress(index: number, projectCount: number): number {
  if (!projectCount || projectCount < 2) return 0.5;
  const s = clamp(index / (projectCount - 1), 0, 1);
  return 0.06 + 0.88 * inverseSmoothStep(s);
}

/**
 * 探测原站滚动布局：`.FXScroll` 下至少 3 个 `.scrollElement`，
 * 前两段高度之和作为 Work 段起点，第三段高度作为 Work 段长度。
 */
export function detectLayout(doc: Document = document, viewHeight: number = window.innerHeight): SpineLayout | null {
  const fx = doc.querySelector<FXScroll>(".FXScroll");
  if (!fx) return null;
  const kids = Array.from(fx.children).filter(
    (node) => Boolean(node.classList && node.classList.contains("scrollElement")),
  );
  if (kids.length < 3) return null;
  const stageHeight = viewHeight || 900;
  const start = kids[0].getBoundingClientRect().height + kids[1].getBoundingClientRect().height;
  const workHeight = kids[2].getBoundingClientRect().height;
  if (!start || !workHeight) return null;
  return { fx, stageHeight, start, workHeight };
}
