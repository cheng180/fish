import { describe, expect, it } from "vitest";
import {
  clamp,
  detectLayout,
  initialProgressForCount,
  inverseSmoothStep,
  paneProgress,
  progressOf,
  scrollTopFor,
  smoothStep,
} from "./geometry";
import type { SpineLayout } from "./types";

/** 构造一个布局：start=4500 / stageHeight=900 / workHeight=4200（进度 0 ↔ scrollTop 3600）。 */
function layoutAt(scrollTop: number, overrides: Partial<SpineLayout> = {}): SpineLayout {
  return {
    // 几何函数只读 scrollTop，这里用窄转换构造测试替身。
    fx: { scrollTop } as SpineLayout["fx"],
    stageHeight: 900,
    start: 4500,
    workHeight: 4200,
    ...overrides,
  };
}

function stubRect(element: HTMLElement, height: number): void {
  element.getBoundingClientRect = () =>
    ({ height, width: 1200, top: 0, left: 0, right: 1200, bottom: height, x: 0, y: 0 }) as DOMRect;
}

describe("clamp", () => {
  it("夹取到闭区间", () => {
    expect(clamp(0.5, 0, 1)).toBe(0.5);
    expect(clamp(-3, 0, 1)).toBe(0);
    expect(clamp(7, 0, 1)).toBe(1);
    expect(clamp(5, 10, 20)).toBe(10);
    expect(clamp(25, 10, 20)).toBe(20);
    expect(clamp(10, 10, 20)).toBe(10);
  });
});

describe("smoothStep / inverseSmoothStep", () => {
  it("平滑阶跃的端点与中点", () => {
    expect(smoothStep(0)).toBe(0);
    expect(smoothStep(1)).toBe(1);
    expect(smoothStep(0.5)).toBeCloseTo(0.5, 12);
    // 越界输入先夹取
    expect(smoothStep(-0.5)).toBe(0);
    expect(smoothStep(1.5)).toBe(1);
  });

  it("逆函数是正函数在 0..1 上的数值反解", () => {
    for (const value of [0, 0.02, 0.1, 0.2881, 0.5, 0.75, 0.9, 1]) {
      expect(smoothStep(inverseSmoothStep(value))).toBeCloseTo(value, 5);
    }
    expect(inverseSmoothStep(0)).toBeCloseTo(0, 6);
    expect(inverseSmoothStep(1)).toBeCloseTo(1, 6);
  });

  it("单调递增", () => {
    const samples = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map((value) => inverseSmoothStep(value));
    for (let i = 1; i < samples.length; i += 1) {
      expect(samples[i]).toBeGreaterThan(samples[i - 1]);
    }
  });
});

describe("progressOf / scrollTopFor", () => {
  it("scrollTopFor 与 progressOf 互为逆运算", () => {
    for (const progress of [0, 0.185, 0.2881, 0.5, 0.972, 1]) {
      const scrollTop = scrollTopFor(layoutAt(0), progress);
      expect(progressOf(layoutAt(scrollTop))).toBeCloseTo(progress, 10);
    }
  });

  it("首屏进度 0 对应 work 段起点（start - stageHeight）", () => {
    expect(scrollTopFor(layoutAt(0), 0)).toBe(3600);
    expect(progressOf(layoutAt(3600))).toBe(0);
  });

  it("progressOf 夹取在 0..1（原站 scrollTop 越界时）", () => {
    expect(progressOf(layoutAt(-99999))).toBe(0);
    expect(progressOf(layoutAt(999999))).toBe(1);
  });
});

describe("initialProgressForCount / paneProgress", () => {
  it("7 条记录首屏进度≈0.2881（与迁移前验收值一致）", () => {
    expect(Math.round(initialProgressForCount(7) * 10000) / 10000).toBe(0.2881);
  });

  it("缺少记录时退回 0.5", () => {
    expect(initialProgressForCount(0)).toBe(0.5);
    expect(initialProgressForCount(1)).toBe(0.5);
    expect(paneProgress(0, 1)).toBe(0.5);
  });

  it("初始进度等价于第 2 块屏居中，首末屏为 0.06 / 0.94", () => {
    expect(initialProgressForCount(7)).toBe(paneProgress(1, 7));
    expect(paneProgress(0, 7)).toBeCloseTo(0.06, 6);
    expect(paneProgress(6, 7)).toBeCloseTo(0.94, 6);
  });

  it("index 越界时夹取", () => {
    expect(paneProgress(-3, 7)).toBe(paneProgress(0, 7));
    expect(paneProgress(99, 7)).toBe(paneProgress(6, 7));
  });
});

describe("detectLayout", () => {
  it("没有 .FXScroll 时返回 null", () => {
    expect(detectLayout(document, 900)).toBeNull();
  });

  it("从三个 .scrollElement 高度算出 Work 段起点/长度", () => {
    const fx = document.createElement("div");
    fx.className = "FXScroll";
    for (const height of [1200, 800, 4200]) {
      const child = document.createElement("div");
      child.className = "scrollElement";
      stubRect(child, height);
      fx.appendChild(child);
    }
    document.body.appendChild(fx);
    try {
      const layout = detectLayout(document, 900);
      expect(layout).not.toBeNull();
      expect(layout?.fx).toBe(fx);
      expect(layout?.stageHeight).toBe(900);
      expect(layout?.start).toBe(2000);
      expect(layout?.workHeight).toBe(4200);
    } finally {
      fx.remove();
    }
  });

  it("scrollElement 少于 3 个或高度为 0 时返回 null", () => {
    const fx = document.createElement("div");
    fx.className = "FXScroll";
    for (const height of [0, 0, 0]) {
      const child = document.createElement("div");
      child.className = "scrollElement";
      stubRect(child, height);
      fx.appendChild(child);
    }
    document.body.appendChild(fx);
    try {
      expect(detectLayout(document, 900)).toBeNull();
    } finally {
      fx.remove();
    }
  });
});
