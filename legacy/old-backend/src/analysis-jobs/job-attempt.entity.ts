import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  Unique,
  UpdateDateColumn,
} from "typeorm";
import type { JobAttemptStatus } from "@fish/contracts";

@Entity("job_attempts")
@Unique("uq_attempts_job_no", ["jobId", "attemptNo"])
export class JobAttemptEntity {
  @PrimaryColumn({ type: "char", length: 36 })
  id!: string;

  @Index("ix_attempts_job")
  @Column({ name: "job_id", type: "char", length: 36 })
  jobId!: string;

  @Column({ name: "attempt_no", type: "int", unsigned: true })
  attemptNo!: number;

  @Column({
    type: "enum",
    enum: ["RUNNING", "SUCCEEDED", "FAILED", "CANCELLED"],
    default: "RUNNING",
  })
  status!: JobAttemptStatus;

  @Column({ name: "worker_id", type: "varchar", length: 128, nullable: true })
  workerId!: string | null;

  @Column({ name: "claimed_at", type: "datetime", precision: 3, nullable: true })
  claimedAt!: Date | null;

  @Column({ name: "heartbeat_at", type: "datetime", precision: 3, nullable: true })
  heartbeatAt!: Date | null;

  @Column({ name: "lease_expires_at", type: "datetime", precision: 3, nullable: true })
  leaseExpiresAt!: Date | null;

  @Column({ name: "finished_at", type: "datetime", precision: 3, nullable: true })
  finishedAt!: Date | null;

  @Column({ name: "error_code", type: "varchar", length: 64, nullable: true })
  errorCode!: string | null;

  @Column({ name: "error_message", type: "varchar", length: 2000, nullable: true })
  errorMessage!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime", precision: 3 })
  updatedAt!: Date;
}
