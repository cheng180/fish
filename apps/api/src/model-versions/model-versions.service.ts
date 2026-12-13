import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { Repository } from "typeorm";
import {
  ModelVersionCreateSchema,
  ModelVersionSchema,
  type ModelTask,
  type ModelVersion,
  type ModelVersionCreateRequest,
  type ModelVersionStatus,
} from "@fish/contracts";
import { conflict, notFound, parseOrThrow } from "../common/api-error.js";
import { loadEnv } from "../config/env.js";
import { ModelVersionEntity } from "./model-version.entity.js";

/** 模型版本登记：同一时间只允许一个默认生产模型。 */
@Injectable()
export class ModelVersionsService {
  constructor(
    @InjectRepository(ModelVersionEntity)
    private readonly models: Repository<ModelVersionEntity>,
  ) {}

  /**
   * 任务里保存的 modelVersion 字符串：
   * - 请求显式指定时原样记录（便于锁定实验版本）；
   * - 未指定时取默认生产模型；没有默认模型则用 `default` 占位，由 worker 侧解析本地权重。
   */
  async resolveModelVersion(requested?: string): Promise<string> {
    if (requested && requested !== "default") {
      const row = await this.findActive(requested);
      if (!row) {
        throw conflict("MODEL_VERSION_NOT_FOUND", `模型版本 ${requested} 不存在或未启用`);
      }
      if (row.task !== "segment") {
        throw conflict("MODEL_TASK_MISMATCH", `模型 ${requested} 不是分割任务`);
      }
      return requested;
    }
    // 固定部署模型：旧库的 det 默认模型不能把新任务拉回旧权重。
    const configured = loadEnv().defaultModelVersion;
    if (configured) return configured;
    const fallback = await this.models.findOne({ where: { isDefault: true, status: "ACTIVE" } });
    return fallback ? `${fallback.name}:${fallback.version}` : "default";
  }

  async list(): Promise<ModelVersion[]> {
    const rows = await this.models.find({ order: { createdAt: "DESC" } });
    return rows.map((row) => ModelVersionSchema.parse(this.toModelVersion(row)));
  }

  /** 登录用户可见的模型目录：只返回 ACTIVE，默认模型排最前。 */
  async listAvailable(task?: ModelTask): Promise<ModelVersion[]> {
    const rows = await this.models.find({
      where: { status: "ACTIVE", ...(task ? { task } : {}) },
      order: { isDefault: "DESC", createdAt: "DESC" },
    });
    return rows.map((row) => ModelVersionSchema.parse(this.toModelVersion(row)));
  }

  /** 按任务创建时的 modelVersion（name:version）找 ACTIVE 模型。 */
  async findActive(requested: string): Promise<ModelVersionEntity | null> {
    const separator = requested.lastIndexOf(":");
    const name = separator > 0 ? requested.slice(0, separator) : requested;
    const version = separator > 0 ? requested.slice(separator + 1) : "";
    const row = await this.models.findOne({ where: { name, version } });
    if (!row || row.status !== "ACTIVE") return null;
    return row;
  }

  async create(input: unknown): Promise<ModelVersion> {
    const request: ModelVersionCreateRequest = parseOrThrow(ModelVersionCreateSchema, input);
    const existing = await this.models.findOne({
      where: { name: request.name, version: request.version },
    });
    if (existing) {
      throw conflict("CONFLICT", `模型版本 ${request.name}:${request.version} 已存在`);
    }
    const entity = this.models.create({
      id: randomUUID(),
      name: request.name,
      version: request.version,
      task: request.task,
      classes: request.classes,
      inputSize: request.inputSize ?? null,
      artifactUri: request.artifactUri ?? null,
      sha256: request.sha256 ?? null,
      metrics: request.metrics ?? null,
      status: request.status ?? "DRAFT",
      isDefault: false,
    });
    await this.models.insert(entity);
    return ModelVersionSchema.parse(this.toModelVersion(entity));
  }

  /** 设置默认生产模型：先把其他默认清掉，保证同时只有一个。 */
  async setDefault(id: string): Promise<ModelVersion> {
    const entity = await this.models.findOne({ where: { id } });
    if (!entity) throw notFound("模型版本不存在");
    if (entity.status === "RETIRED") {
      throw conflict("INVALID_MODEL_STATE", "已退役模型不能设为默认生产模型");
    }
    await this.models.manager.transaction(async (manager) => {
      await manager.update(ModelVersionEntity, { isDefault: true }, { isDefault: false });
      await manager.update(ModelVersionEntity, { id }, { isDefault: true, status: "ACTIVE" });
    });
    return ModelVersionSchema.parse(this.toModelVersion(await this.getEntityOrFail(id)));
  }

  async retire(id: string): Promise<ModelVersion> {
    const entity = await this.getEntityOrFail(id);
    if (entity.isDefault) {
      throw conflict("INVALID_MODEL_STATE", "默认生产模型不能直接退役，请先切换默认模型");
    }
    await this.models.update({ id }, { status: "RETIRED" as ModelVersionStatus });
    return ModelVersionSchema.parse(this.toModelVersion(await this.getEntityOrFail(id)));
  }

  async getEntityOrFail(id: string) {
    const entity = await this.models.findOne({ where: { id } });
    if (!entity) throw notFound("模型版本不存在");
    return entity;
  }

  private toModelVersion(entity: ModelVersionEntity): ModelVersion {
    return {
      id: entity.id,
      name: entity.name,
      version: entity.version,
      displayName: `${entity.name} · ${entity.version}`,
      task: entity.task,
      classes: entity.classes,
      status: entity.status,
      isDefault: entity.isDefault,
      createdAt: entity.createdAt.toISOString(),
      ...(entity.inputSize !== null ? { inputSize: entity.inputSize } : {}),
      ...(entity.artifactUri ? { artifactUri: entity.artifactUri } : {}),
      ...(entity.sha256 ? { sha256: entity.sha256 } : {}),
      ...(entity.metrics ? { metrics: entity.metrics } : {}),
    };
  }
}
