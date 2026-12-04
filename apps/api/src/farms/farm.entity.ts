import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from "typeorm";

/** 养殖场（V2）：视频、分析任务和报告都通过视频上的 farm_id 归属到场。 */
@Entity("farms")
@Index("ix_farms_owner", ["ownerId"])
@Index("ix_farms_owner_created", ["ownerId", "createdAt"])
export class FarmEntity {
  @PrimaryColumn({ type: "char", length: 36 })
  id!: string;

  @Column({ name: "owner_id", type: "char", length: 36 })
  ownerId!: string;

  @Column({ type: "varchar", length: 64 })
  name!: string;

  @Column({ type: "varchar", length: 128, nullable: true })
  location!: string | null;

  /** decimal 列由 MySQL 以字符串返回，服务层统一转 number。 */
  @Column({ name: "area_mu", type: "decimal", precision: 10, scale: 2, nullable: true })
  areaMu!: string | number | null;

  @Column({ name: "water_type", type: "varchar", length: 32, nullable: true })
  waterType!: string | null;

  @Column({ type: "varchar", length: 128, nullable: true })
  species!: string | null;

  @Column({ name: "stocking_density", type: "decimal", precision: 10, scale: 2, nullable: true })
  stockingDensity!: string | number | null;

  @Column({ type: "text", nullable: true })
  description!: string | null;

  /** 相对 STORAGE_DIR 的封面键；当前版本不单独设置封面，保留给后续扩展。 */
  @Column({ name: "cover_storage_key", type: "varchar", length: 255, nullable: true })
  coverStorageKey!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 6 })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime", precision: 6 })
  updatedAt!: Date;
}
