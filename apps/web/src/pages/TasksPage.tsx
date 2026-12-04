import { useCallback, useEffect, useState } from "react";
import type { AnalysisJob } from "@fish/contracts";
import { useNavigate } from "react-router-dom";
import { ApiError, apiClient } from "../api/client.js";
import { TaskList } from "../components/TaskList.js";

/** 任务列表页（/tasks）。 */
export function TasksPage() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<AnalysisJob[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const page = await apiClient.listAnalysisJobs(1, 20);
      setJobs(page.items);
      setTotal(page.total);
    } catch (caught) {
      setError(caught instanceof ApiError ? `${caught.code}: ${caught.message}` : "加载任务失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <section className="hero compact" aria-labelledby="tasks-title">
        <p className="eyebrow">Analysis tasks</p>
        <h1 id="tasks-title">任务列表</h1>
        <p className="hero-copy">按创建时间倒序显示最近 20 条；点「详情」查看进度、attempt 记录、结果视频和报告。</p>
      </section>

      {error && <p className="notice error">{error}</p>}

      <TaskList
        jobs={jobs}
        total={total}
        loading={loading}
        onSelect={(job) => navigate(job.status === "QUEUED" || job.status === "RUNNING" ? `/analysis/${job.id}` : `/tasks/${job.id}`)}
        onRefresh={() => void load()}
      />
    </>
  );
}
