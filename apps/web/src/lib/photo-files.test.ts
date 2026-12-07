import { describe, expect, it } from "vitest";
import { appendPhotoFiles } from "./photo-files.js";

function file(name: string, size = 10, lastModified = 1): File {
  return new File(["x".repeat(size)], name, {
    type: "image/jpeg",
    lastModified,
  });
}

describe("appendPhotoFiles", () => {
  it("appends a second selection instead of replacing the batch", () => {
    const first = [file("a.jpg"), file("b.jpg")];
    const result = appendPhotoFiles(first, [file("c.jpg")], 50);
    expect(result.files.map((item) => item.name)).toEqual(["a.jpg", "b.jpg", "c.jpg"]);
    expect(result.added).toBe(1);
  });

  it("deduplicates the same file selected again", () => {
    const first = [file("a.jpg")];
    const result = appendPhotoFiles(first, [file("a.jpg")], 50);
    expect(result.files).toHaveLength(1);
    expect(result.duplicate).toBe(1);
    expect(result.added).toBe(0);
  });

  it("enforces the max file count and reports overflow", () => {
    const first = [file("a.jpg"), file("b.jpg")];
    const result = appendPhotoFiles(first, [file("c.jpg"), file("d.jpg")], 3);
    expect(result.files.map((item) => item.name)).toEqual(["a.jpg", "b.jpg", "c.jpg"]);
    expect(result.added).toBe(1);
    expect(result.overflow).toBe(1);
  });
});
