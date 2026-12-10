import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { Repository } from "typeorm";
import { ReportSchema, type Report } from "@fish/contracts";
import { conflict, notFound } from "../common/api-error.js";
import { ReportEntity } from "./report.entity.js";

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(ReportEntity) private readonly reports: Repository<ReportEntity>,
  ) {}

  /**
   * 写入报告。同一任务只保留一份（uq_reports_job）：
   * 重试会生成新任务编号，因此不会覆盖历史任务的报告。
   */
  async save(input: {
    jobId: string;
    attemptId: string;
    videoId: string;
    report: Report;
  }): Promise<Report> {
    const report = ReportSchema.parse(input.report);
    if (report.jobId !== input.jobId || report.videoId !== input.videoId) {
      throw conflict("REPORT_MISMATCH", "报告中的 jobId/videoId 与任务不一致");
    }

    const existing = await this.reports.findOne({ where: { jobId: input.jobId } });
    if (existing) {
      // 同一 attempt 重发视为幂等；不同 attempt 不允许覆盖。
      if (existing.attemptId !== input.attemptId) {
        throw conflict("REPORT_MISMATCH", "该任务已有其他 attempt 的报告，不能覆盖");
      }
      await this.reports.update(
        { id: existing.id },
        { payload: report, generatedAt: new Date(report.generatedAt) },
      );
      return report;
    }

    await this.reports.insert({
      id: randomUUID(),
      jobId: input.jobId,
      attemptId: input.attemptId,
      videoId: input.videoId,
      schemaVersion: report.schemaVersion,
      payload: report,
      generatedAt: new Date(report.generatedAt),
    });
    return report;
  }

  async getByJobId(jobId: string): Promise<Report> {
    const row = await this.reports.findOne({ where: { jobId } });
    if (!row) throw notFound("该任务还没有生成报告");
    return ReportSchema.parse(row.payload);
  }

  async existsForJob(jobId: string): Promise<boolean> {
    return (await this.reports.count({ where: { jobId } })) > 0;
  }
}
