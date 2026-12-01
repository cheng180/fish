import { useNavigate, useParams } from "react-router-dom";
import { TaskDetail } from "../components/TaskDetail.js";

/** 任务详情页（/tasks/:id）：进度、attempt、结果视频、报告。 */
export function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  if (!id) {
    return (
      <section className="panel panel-wide">
        <p className="notice error">缺少任务编号</p>
        <button className="ghost-button" type="button" onClick={() => navigate("/tasks")}>
          返回任务列表
        </button>
      </section>
    );
  }

  return <TaskDetail jobId={id} onBack={() => navigate("/tasks")} />;
}
