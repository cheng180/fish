import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from "typeorm";
import type { VideoAssetStatus } from "@fish/contracts";

@Entity("videos")
@Index("ix_videos_owner_created", ["ownerId", "createdAt"])
export class VideoEntity {
  @PrimaryColumn({ type: "char", length: 36 })
  id!: string;

  @Index("ix_videos_owner")
  @Column({ name: "owner_id", type: "char", length: 36 })
  ownerId!: string;

  /** V2：所属养殖场；旧数据为空，允许不指定。 */
  @Index("ix_videos_farm")
  @Column({ name: "farm_id", type: "char", length: 36, nullable: true })
  farmId!: string | null;

  @Column({ name: "file_name", type: "varchar", length: 255 })
  fileName!: string;

  @Column({ name: "mime_type", type: "varchar", length: 128, nullable: true })
  mimeType!: string | null;

  @Column({ name: "size_bytes", type: "bigint", unsigned: true })
  sizeBytes!: string | number;

  @Column({ type: "char", length: 64, nullable: true })
  sha256!: string | null;

  /** 相对 STORAGE_DIR 的存储键，绝不入库绝对路径。 */
  @Column({ name: "storage_key", type: "varchar", length: 512 })
  storageKey!: string;

  @Column({ type: "enum", enum: ["UPLOADED", "PROBING", "PROBED", "PROCESSING", "READY", "FAILED"], default: "UPLOADED" })
  status!: VideoAssetStatus;

  @Column({ name: "duration_ms", type: "int", unsigned: true, nullable: true })
  durationMs!: number | null;

  @Column({ type: "int", nullable: true })
  width!: number | null;

  @Column({ type: "int", nullable: true })
  height!: number | null;

  @Column({ name: "frame_rate", type: "decimal", precision: 8, scale: 3, nullable: true })
  frameRate!: string | null;

  @Column({ name: "frame_count", type: "int", unsigned: true, nullable: true })
  frameCount!: number | null;

  @Column({ type: "varchar", length: 32, nullable: true })
  codec!: string | null;

  @Column({ name: "probed_at", type: "datetime", precision: 3, nullable: true })
  probedAt!: Date | null;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime", precision: 3 })
  updatedAt!: Date;

  @DeleteDateColumn({ name: "deleted_at", type: "datetime", precision: 3, nullable: true })
  deletedAt!: Date | null;
}
