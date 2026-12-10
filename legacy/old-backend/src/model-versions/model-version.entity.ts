import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  Unique,
  UpdateDateColumn,
} from "typeorm";
import type { ModelTask, ModelVersionStatus } from "@fish/contracts";

@Entity("model_versions")
@Unique("uq_model_versions_name_version", ["name", "version"])
export class ModelVersionEntity {
  @PrimaryColumn({ type: "char", length: 36 })
  id!: string;

  @Column({ type: "varchar", length: 64 })
  name!: string;

  @Column({ type: "varchar", length: 64 })
  version!: string;

  @Column({ type: "enum", enum: ["detect", "segment"] })
  task!: ModelTask;

  @Column({ type: "json" })
  classes!: string[];

  @Column({ name: "input_size", type: "int", nullable: true })
  inputSize!: number | null;

  @Column({ name: "artifact_uri", type: "varchar", length: 512, nullable: true })
  artifactUri!: string | null;

  @Column({ type: "char", length: 64, nullable: true })
  sha256!: string | null;

  @Column({ type: "json", nullable: true })
  metrics!: Record<string, number> | null;

  @Column({
    type: "enum",
    enum: ["DRAFT", "ACTIVE", "RETIRED"],
    default: "DRAFT",
  })
  status!: ModelVersionStatus;

  /** 同一时间只允许一个默认生产模型，由服务层保证。 */
  @Index("ix_model_versions_is_default")
  @Column({ name: "is_default", type: "boolean", default: false })
  isDefault!: boolean;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime", precision: 3 })
  updatedAt!: Date;
}
