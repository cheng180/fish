import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from "typeorm";

/** 养殖场照片：只存相对 storage_key，不存服务器绝对路径。 */
@Entity("farm_photos")
@Index("ix_farm_photos_farm", ["farmId"])
@Index("ix_farm_photos_farm_created", ["farmId", "createdAt"])
export class FarmPhotoEntity {
  @PrimaryColumn({ type: "char", length: 36 })
  id!: string;

  @Column({ name: "farm_id", type: "char", length: 36 })
  farmId!: string;

  @Column({ name: "file_name", type: "varchar", length: 255 })
  fileName!: string;

  @Column({ name: "storage_key", type: "varchar", length: 255 })
  storageKey!: string;

  @Column({ type: "varchar", length: 200, nullable: true })
  caption!: string | null;

  @Column({ name: "size_bytes", type: "bigint", unsigned: true })
  sizeBytes!: string | number;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 6 })
  createdAt!: Date;
}
