import { describe, expect, it } from "vitest";
import type { ReportListItem } from "@fish/contracts";
import {
  buildProjects,
  deepRewriteMedia,
  formatDate,
  formatSpeciesText,
  isAscii,
  latinFarm,
  latinSpecies,
} from "./projects";
import type { CmsProject } from "./types";

function report(overrides: Partial<ReportListItem> = {}): ReportListItem {
  return {
    jobId: "job-1",
    videoId: "video-1",
    fileName: "fish-2026-06-15.mp4",
    modelVersion: "v1.0.0",
    status: "SUCCEEDED",
    createdAt: "2026-06-15T03:04:05.000Z",
    ...overrides,
  };
}

function makeTemplate(overrides: Partial<CmsProject> = {}): CmsProject {
  return {
    id: "template-1",
    name: "Dream Portal",
    slug: "dream-portal",
    description: "template description",
    clientName: "Second Sky",
    completionDate: "2021-11-01T12:00:00.000Z",
    projectLogo: { url: "/media/logo.jpg" },
    uiColor: "ba7cde",
    tags: "Installation",
    priority: 5,
    video: {
      id: "video-id",
      thumbnail: "/media/cover.jpg",
      prefix: "media",
      filename: "cover.mp4",
      mimeType: "video/mp4",
      url: "/media/cover.mp4",
      sizes: {
        i200px: { url: null },
        thumbnail: { url: "/media/cover-thumb.jpg" },
      },
    },
    ...overrides,
  };
}

describe("latinFarm / latinSpecies", () => {
  it("命中原站展示用的拉丁映射", () => {
    expect(latinFarm("高邮湖网箱区")).toBe("GAOYOUHU");
    expect(latinFarm("阳澄湖示范养殖场")).toBe("YANCHENG");
    expect(latinFarm("Fish Vision")).toBe("FISH VISION");
    expect(latinSpecies("鲫鱼")).toBe("CRUCIAN");
    expect(latinSpecies("鲶鱼")).toBe("CATFISH");
    expect(latinSpecies("草鱼")).toBe("GRASS CARP");
    expect(latinSpecies("鲤鱼")).toBe("CARP");
    expect(latinSpecies("live_fish")).toBe("LIVE FISH");
    expect(latinSpecies("dead_fish")).toBe("DEAD FISH");
  });

  it("未命中时剔除中文 / 用兜底值", () => {
    expect(latinFarm("测试养殖场")).toBe("FARM");
    expect(latinFarm(undefined)).toBe("FARM");
    expect(latinFarm("Test Farm 1")).toBe("Test Farm 1");
    expect(latinFarm("测试 Farm 2")).toBe("Farm 2");
    expect(latinSpecies("Salmon")).toBe("SALMON");
    expect(latinSpecies("未知鱼")).toBe("FISH");
    expect(latinSpecies(undefined)).toBe("FISH");
  });

  it("isAscii 只接受 0x00-0x7F", () => {
    expect(isAscii("Fish Vision")).toBe(true);
    expect(isAscii("")).toBe(true);
    expect(isAscii("鲫鱼")).toBe(false);
    expect(isAscii(null)).toBe(true);
  });
});

describe("formatDate / formatSpeciesText", () => {
  it("格式化成本地时间 YYYY/MM/DD HH:mm", () => {
    expect(formatDate(new Date(2026, 0, 2, 3, 4))).toBe("2026/01/02 03:04");
    expect(formatDate(new Date(2026, 11, 31, 23, 59))).toBe("2026/12/31 23:59");
  });

  it("拼出「拉丁鱼种 + 百分比」，没有统计时为空串", () => {
    expect(formatSpeciesText(undefined)).toBe("");
    expect(formatSpeciesText([])).toBe("");
    expect(
      formatSpeciesText([
        { label: "鲫鱼", count: 60, ratio: 0.6 },
        { label: "草鱼", count: 40, ratio: 0.4 },
      ]),
    ).toBe("CRUCIAN 60% · GRASS CARP 40%");
    expect(formatSpeciesText([{ label: "鲈鱼", count: 3, ratio: 0.625 }])).toBe("FISH 63%");
  });
});

describe("deepRewriteMedia", () => {
  it("把 media/ 地址改写到 /spine/media/", () => {
    expect(deepRewriteMedia("/media/a.jpg")).toBe("/spine/media/a.jpg");
    expect(deepRewriteMedia("media/a.jpg")).toBe("spine/media/a.jpg");
    expect(deepRewriteMedia("https://example.test/media/a.jpg")).toBe("https://example.test/spine/media/a.jpg");
  });

  it("已经是 /spine/ 的地址保持不动", () => {
    expect(deepRewriteMedia("/spine/media/a.jpg")).toBe("/spine/media/a.jpg");
  });

  it("非媒体字符串与标量保持原样", () => {
    expect(deepRewriteMedia("/assets/images/a.jpg")).toBe("/assets/images/a.jpg");
    expect(deepRewriteMedia(42)).toBe(42);
    expect(deepRewriteMedia(null)).toBeNull();
  });

  it("递归处理数组与对象（原地修改）", () => {
    const value = {
      thumbnail: "/media/cover.jpg",
      sizes: { thumbnail: { url: "/media/cover-thumb.jpg" }, i200px: { url: null } },
      tags: ["/media/one.jpg", 3],
    };
    const rewritten = deepRewriteMedia(value);
    expect(rewritten).toBe(value);
    expect(value.thumbnail).toBe("/spine/media/cover.jpg");
    expect(value.sizes.thumbnail.url).toBe("/spine/media/cover-thumb.jpg");
    expect(value.sizes.i200px.url).toBeNull();
    expect(value.tags).toEqual(["/spine/media/one.jpg", 3]);
  });
});

describe("report → CMS project 映射", () => {
  const finishedAt = "2026-06-15T03:04:05.000Z";

  it("字段映射与原站模板字段兼容", () => {
    const template = makeTemplate();
    const [project] = buildProjects(
      [
        report({
          jobId: "job-abc",
          fileName: "pond-01.mp4",
          farmName: "高邮湖网箱区",
          averageFishPerFrame: 12.34,
          finishedAt,
          topSpecies: [
            { label: "鲫鱼", count: 60, ratio: 0.6 },
            { label: "草鱼", count: 40, ratio: 0.4 },
          ],
        }),
      ],
      ["blob:http://localhost/video-1"],
      [template],
    );

    expect(project.id).toBe("job-abc");
    expect(project.slug).toBe("job-abc");
    expect(project.name).toBe("GAOYOUHU 6/15");
    expect(project.clientName).toBe("GAOYOUHU");
    expect(project.priority).toBe(1);
    expect(project.projectLogo).toBeNull();
    expect(project.description).toBe(
      "AVG 12.34 · CRUCIAN 60% · GRASS CARP 40% · " + formatDate(new Date(finishedAt)),
    );
    expect(project.completionDate).toBe(finishedAt);
    // 复用模板的其它字段
    expect(project.uiColor).toBe("ba7cde");
    expect(project.tags).toBe("Installation");
    // 视频地址换成 result-video blob，缩略图用自绘占位封面
    expect(project.video).toMatchObject({
      filename: "pond-01.mp4",
      url: "blob:http://localhost/video-1",
      thumbnail: "/spine/media/fish-record-cover.jpg",
    });
    // 模板里的媒体地址被递归重写
    expect((project.video?.sizes?.thumbnail as { url: string }).url).toBe("/spine/media/cover-thumb.jpg");
    // 模板本身不被修改（深拷贝）
    expect(template.video?.thumbnail).toBe("/media/cover.jpg");
    expect(template.video?.url).toBe("/media/cover.mp4");
    expect(template.projectLogo).toEqual({ url: "/media/logo.jpg" });
  });

  it("同一养殖场 + 同一天自动加 #n 后缀去重，名称保持 ASCII", () => {
    const projects = buildProjects(
      [
        report({ jobId: "a", farmName: "高邮湖网箱区", finishedAt }),
        report({ jobId: "b", farmName: "高邮湖网箱区", finishedAt }),
        report({ jobId: "c", farmName: "阳澄湖示范养殖场", finishedAt }),
      ],
      ["blob:a", "blob:b", "blob:c"],
      [makeTemplate()],
    );

    expect(projects.map((project) => project.name)).toEqual([
      "GAOYOUHU 6/15",
      "GAOYOUHU 6/15 #2",
      "YANCHENG 6/15",
    ]);
    for (const project of projects) {
      expect(isAscii(project.name)).toBe(true);
      expect(isAscii(project.clientName)).toBe(true);
    }
  });

  it("没有可用视频的记录被跳过，priority 按可用顺序连续", () => {
    const projects = buildProjects(
      [report({ jobId: "no-video" }), report({ jobId: "with-video" })],
      ["", "blob:with-video"],
      [makeTemplate()],
    );
    expect(projects).toHaveLength(1);
    expect(projects[0].id).toBe("with-video");
    expect(projects[0].priority).toBe(1);
  });

  it("模板按 index % templates.length 循环复用，且每条记录独立深拷贝", () => {
    const templateA = makeTemplate({ uiColor: "aaaaaa" });
    const templateB = makeTemplate({ uiColor: "bbbbbb" });
    const projects = buildProjects(
      [report({ jobId: "a" }), report({ jobId: "b" }), report({ jobId: "c" })],
      ["blob:a", "blob:b", "blob:c"],
      [templateA, templateB],
    );
    expect(projects.map((project) => project.uiColor)).toEqual(["aaaaaa", "bbbbbb", "aaaaaa"]);
    expect(projects[0].video).not.toBe(projects[2].video);
    expect(projects[0].video?.sizes).not.toBe(projects[2].video?.sizes);

    const firstSizes = projects[0].video?.sizes as Record<string, { url: string | null }>;
    firstSizes.thumbnail.url = "/mutated";
    expect((projects[2].video?.sizes as Record<string, { url: string | null }>).thumbnail.url).toBe(
      "/spine/media/cover-thumb.jpg",
    );
  });

  it("缺少文件名时用 report-<n>.mp4 兜底，农场名缺失时用文件名前缀", () => {
    const [project] = buildProjects([report({ jobId: "x", fileName: "" })], ["blob:x"], [makeTemplate()]);
    expect(project.video?.filename).toBe("report-1.mp4");
    // frameLabel = report-1 -> REPORT -> REPO；farmLabel 兜底 REPO，name = "REPO 6/15"
    expect(project.clientName).toBe("REPO");
    expect(project.name).toBe("REPO 6/15");
    expect(project.description).toContain("AVG 0.00");
  });

  it("没有视频 URL 时返回空列表", () => {
    expect(buildProjects([report()], [""], [makeTemplate()])).toEqual([]);
  });
});
