import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from "typeorm";
import type { UserRole, UserStatus } from "@fish/contracts";

@Entity("users")
export class UserEntity {
  @PrimaryColumn({ type: "char", length: 36 })
  id!: string;

  @Index("uq_users_username", { unique: true })
  @Column({ type: "varchar", length: 64 })
  username!: string;

  @Index("uq_users_email", { unique: true })
  @Column({ type: "varchar", length: 255, nullable: true })
  email!: string | null;

  @Column({ name: "password_hash", type: "varchar", length: 100 })
  passwordHash!: string;

  @Column({ type: "enum", enum: ["USER", "ADMIN"], default: "USER" })
  role!: UserRole;

  @Column({ type: "enum", enum: ["ACTIVE", "DISABLED"], default: "ACTIVE" })
  status!: UserStatus;

  /** V2 个人资料：旧用户为空，读取时按可选字段处理。 */
  @Column({ name: "display_name", type: "varchar", length: 64, nullable: true })
  displayName!: string | null;

  @Column({ type: "varchar", length: 32, nullable: true })
  phone!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime", precision: 3 })
  updatedAt!: Date;
}
