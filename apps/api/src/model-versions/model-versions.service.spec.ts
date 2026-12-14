import { describe, expect, it } from "vitest";
import type { Repository } from "typeorm";
import { ModelVersionsService } from "./model-versions.service.js";
import type { ModelVersionEntity } from "./model-version.entity.js";

function serviceWithDetDefault(): ModelVersionsService {
  const repository = {
    findOne: async (options: { where?: Record<string, unknown> } = {}) => {
      if (options.where?.name === "custom") {
        return { name: "custom", version: "v9", task: "segment", status: "ACTIVE", isDefault: false };
      }
      return {
        name: "fish-yolo26-detect",
        version: "v0.1-smoke",
        task: "detect",
        isDefault: true,
        status: "ACTIVE",
      };
    },
  } as unknown as Repository<ModelVersionEntity>;
  return new ModelVersionsService(repository);
}

describe("ModelVersionsService default", () => {
  it("uses configured default model even when old DB default is det", async () => {
    const previous = process.env.DEFAULT_MODEL_VERSION;
    process.env.DEFAULT_MODEL_VERSION = "seg-002-fish10:v0.1";
    try {
      await expect(serviceWithDetDefault().resolveModelVersion()).resolves.toBe(
        "seg-002-fish10:v0.1",
      );
    } finally {
      if (previous === undefined) delete process.env.DEFAULT_MODEL_VERSION;
      else process.env.DEFAULT_MODEL_VERSION = previous;
    }
  });

  it("keeps an explicit requested model version", async () => {
    const previous = process.env.DEFAULT_MODEL_VERSION;
    process.env.DEFAULT_MODEL_VERSION = "seg-002-fish10:v0.1";
    try {
      await expect(serviceWithDetDefault().resolveModelVersion("custom:v9")).resolves.toBe("custom:v9");
    } finally {
      if (previous === undefined) delete process.env.DEFAULT_MODEL_VERSION;
      else process.env.DEFAULT_MODEL_VERSION = previous;
    }
  });
});
