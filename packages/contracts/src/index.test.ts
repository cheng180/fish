import { describe, expect, it } from "vitest";
import {
  AnalysisJobStatusSchema,
  AuthRegisterSchema,
  SizeStatSchema,
  VideoAssetSchema,
} from "./index.js";

describe("shared contracts", () => {
  it("accepts a valid registration request", () => {
    expect(
      AuthRegisterSchema.parse({
        username: "alice",
        email: "alice@example.com",
        emailCode: "123456",
        password: "password123",
      }),
    ).toEqual({
      username: "alice",
      email: "alice@example.com",
      emailCode: "123456",
      password: "password123",
    });
  });

  it("rejects a video asset without an owner", () => {
    expect(() => VideoAssetSchema.parse({ id: "v1", fileName: "pond.mp4" })).toThrow();
  });

  it("keeps analysis job states explicit", () => {
    expect(AnalysisJobStatusSchema.parse("QUEUED")).toBe("QUEUED");
    expect(() => AnalysisJobStatusSchema.parse("DONE")).toThrow();
  });

  it("accepts relative size details while keeping old reports valid", () => {
    expect(
      SizeStatSchema.parse({
        unit: "pixel",
        method: "box",
        averagePixels: 21333.3,
        averageRelativeLength: 0.1563,
        averageRelativeArea: 0.0231,
        perClass: [
          {
            label: "鲫鱼",
            count: 2,
            averagePixels: 24000,
            averageRelativeArea: 0.026,
          },
        ],
      }).perClass?.[0]?.label,
    ).toBe("鲫鱼");
    expect(SizeStatSchema.parse({ unit: "pixel" }).method).toBeUndefined();
  });
});
