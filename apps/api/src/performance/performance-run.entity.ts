import {
  Column,
  Entity,
  Index,
  PrimaryColumn,
} from "typeorm";
import type { PerformanceRunStatus } from "./performance.types.js";

@Entity("performance_runs")
export class PerformanceRunEntity {
  @PrimaryColumn({ type: "char", length: 36 })
  id!: string;

  @Index("ix_performance_runs_status")
  @Column({ type: "enum", enum: ["RUNNING", "FINISHED", "FAILED"], default: "RUNNING" })
  status!: PerformanceRunStatus;

  @Column({ type: "varchar", length: 512 })
  target!: string;

  @Column({ type: "int" })
  concurrency!: number;

  @Column({ name: "duration_seconds", type: "int" })
  durationSeconds!: number;

  @Column({ name: "created_by", type: "char", length: 36 })
  createdBy!: string;

  @Column({ type: "json", nullable: true })
  summary!: Record<string, unknown> | null;

  @Column({ name: "error_message", type: "varchar", length: 512, nullable: true })
  errorMessage!: string | null;

  @Column({ name: "started_at", type: "datetime", precision: 3 })
  startedAt!: Date;

  @Column({ name: "finished_at", type: "datetime", precision: 3, nullable: true })
  finishedAt!: Date | null;
}
