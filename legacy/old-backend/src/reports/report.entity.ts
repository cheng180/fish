import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
} from "typeorm";

@Entity("reports")
export class ReportEntity {
  @PrimaryColumn({ type: "char", length: 36 })
  id!: string;

  @Index("uq_reports_job", { unique: true })
  @Column({ name: "job_id", type: "char", length: 36 })
  jobId!: string;

  @Column({ name: "attempt_id", type: "char", length: 36 })
  attemptId!: string;

  @Index("ix_reports_video")
  @Column({ name: "video_id", type: "char", length: 36 })
  videoId!: string;

  @Column({ name: "schema_version", type: "varchar", length: 16 })
  schemaVersion!: string;

  @Column({ type: "json" })
  payload!: Record<string, unknown>;

  @Column({ name: "generated_at", type: "datetime", precision: 3 })
  generatedAt!: Date;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 3 })
  createdAt!: Date;
}
