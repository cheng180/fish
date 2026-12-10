import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from "typeorm";
import type { AnalysisJobStatus } from "@fish/contracts";

@Entity("analysis_jobs")
@Index("ix_jobs_owner_created", ["ownerId", "createdAt"])
@Index("ix_jobs_status_lease", ["status", "leaseExpiresAt"])
export class AnalysisJobEntity {
  @PrimaryColumn({ type: "char", length: 36 })
  id!: string;

  @Index("ix_jobs_owner")
  @Column({ name: "owner_id", type: "char", length: 36 })
  ownerId!: string;

  @Index("ix_jobs_video")
  @Column({ name: "video_id", type: "char", length: 36 })
  videoId!: string;

  @Column({ name: "model_version", type: "varchar", length: 96 })
  modelVersion!: string;

  @Column({
    type: "enum",
    enum: ["CREATED", "QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "CANCELLED"],
    default: "QUEUED",
  })
  status!: AnalysisJobStatus;

  @Column({ type: "tinyint", unsigned: true, default: 0 })
  progress!: number;

  @Column({ name: "progress_stage", type: "varchar", length: 64, nullable: true })
  progressStage!: string | null;

  @Column({ name: "processed_frames", type: "int", unsigned: true, nullable: true })
  processedFrames!: number | null;

  @Column({ name: "total_frames", type: "int", unsigned: true, nullable: true })
  totalFrames!: number | null;

  /**
   * 任务参数快照。类型用宽松的 json 记录：具体结构由 contracts 的
   * AnalysisJobParametersSchema 在入口校验，TypeORM 的 QueryDeepPartialEntity
   * 对嵌套 Record<string, unknown> 不兼容，这里避免在实体层重复声明。
   */
  @Column({ type: "json", nullable: true })
  parameters!: Record<string, any> | null;

  @Column({ name: "attempt_count", type: "int", unsigned: true, default: 0 })
  attemptCount!: number;

  @Column({ name: "current_attempt_id", type: "char", length: 36, nullable: true })
  currentAttemptId!: string | null;

  @Column({ name: "lease_expires_at", type: "datetime", precision: 3, nullable: true })
  leaseExpiresAt!: Date | null;

  @Column({ name: "started_at", type: "datetime", precision: 3, nullable: true })
  startedAt!: Date | null;

  @Column({ name: "finished_at", type: "datetime", precision: 3, nullable: true })
  finishedAt!: Date | null;

  @Column({ name: "failure_code", type: "varchar", length: 64, nullable: true })
  failureCode!: string | null;

  @Column({ name: "failure_message", type: "varchar", length: 2000, nullable: true })
  failureMessage!: string | null;

  @Column({ name: "retry_of_job_id", type: "char", length: 36, nullable: true })
  retryOfJobId!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime", precision: 3 })
  updatedAt!: Date;
}
