# 报告与管理台模块详细设计

对应需求：FR-05（报告）、FR-06（管理员）。

## 1. 目标和边界

- **负责**：结构化报告的落库与查询、报告口径约束、管理员对用户/任务/模型版本/系统状态的运维能力。
- **不负责**：报告内容计算（worker 产出）、报告导出为 PDF/压缩包（尚未实现）、前端展示（前端 PR）。

## 2. 报告数据与口径

`reports` 表：`job_id`（唯一）、`attempt_id`、`video_id`、`schema_version`、`payload`（JSON）、`generated_at`。

`payload` 结构由 `packages/contracts` 的 `ReportSchema` 约束（`schemaVersion: "report-1.0"`）：

| 字段 | 口径要求 |
|---|---|
| `counts.averageFishPerFrame` | 单帧检测数均值 |
| `counts.trackCount` | 跟踪轨迹去重后的视频内鱼数；**不能和上一条混用**，需在 `counts.note` 说明 |
| `size.unit` | 只允许 `pixel` / `relative`；无标定不得输出厘米等物理单位 |
| `size.method` | `box`（检测框）或 `mask`（实例掩码）；旧报告缺省按 box |
| `size` 明细 | 可选宽/高、长边、相对长边、相对面积、`perClass[]`；旧报告不要求，新报告尽量完整 |
| `health` | `normal` / `suspectedDead` / `uncertain` 三态，低置信度进 `uncertain`，不直接计入确定死亡 |
| `risks` | 低清晰度、反光、遮挡、低置信度时间段，便于人工复核 |
| `processing` | 模型名、版本、耗时、参数快照、attemptId |
| `limitations` | 必须写明 smoke/演示数据、未标定、样本不足等限制 |

约束：

- 报告 `jobId`/`videoId` 必须与任务一致，否则 409 `REPORT_MISMATCH`。
- 一个任务一份报告；同一 attempt 重复提交幂等，**不同 attempt 不允许覆盖**。
- 重试生成新任务编号，因此历史任务的报告永不被覆盖。

## 3. 管理员接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/v1/admin/users` | 分页 + `status`/`role`/`keyword`，**永不返回密码哈希** |
| PATCH | `/api/v1/admin/users/:id/status` | 禁用/恢复；不能禁用当前登录管理员自己 |
| GET | `/api/v1/admin/jobs` | 全量任务，按 `status`/`videoId` 过滤 |
| POST | `/api/v1/admin/jobs/:id/retry` | 失败/取消任务重试，返回新任务编号 |
| POST | `/api/v1/admin/jobs/:id/cancel` | 取消排队或运行中任务（运行中同时把 attempt 置 CANCELLED） |
| GET | `/api/v1/admin/system/summary` | 用户数、视频数、各状态任务数、租约过期任务数、worker 最近心跳、存储占用 |
| GET | `/api/v1/admin/model-versions` | 模型版本列表 |
| POST | `/api/v1/admin/model-versions` | 登记版本（name+version 唯一） |
| PATCH | `/api/v1/admin/model-versions/:id/default` | 设为默认生产模型，**先把其它默认清掉**并置 `ACTIVE` |
| PATCH | `/api/v1/admin/model-versions/:id/retire` | 退役；默认模型不能直接退役 |

模型版本字段：`name`、`version`、`task`(detect/segment)、`classes`、`inputSize`、`artifactUri`、`sha256`、`metrics`、`status`(DRAFT/ACTIVE/RETIRED)、`isDefault`。

任务创建时若未指定 `modelVersion`，取默认生产模型的 `name:version`；没有默认模型时用 `default` 占位，由 worker 侧解析本地权重。

## 4. 报告查询

`GET /api/v1/analysis-jobs/:id/report`：先按任务归属校验（普通用户看自己的、管理员看全部），再取报告；暂无报告返回 404。

## 5. 验收口径

- 报告 schema 校验失败、job/video 不匹配、跨 attempt 覆盖都返回 409，不写入脏数据。
- 管理员接口在**后端**校验角色，不是靠前端隐藏菜单。
- 默认模型切换后，再查列表只有一个 `isDefault=true`。
- 系统摘要能反映真实队列（`jobsByStatus`）、租约过期数量（`runningWithExpiredLease`）、存储占用字节数。
- 单测覆盖：报告保存/幂等/跨 attempt 冲突/不存在 404。

## 6. 风险与后续

- **报告导出未实现**：`report_export`（JSON/摘要打包/结果视频下载）还在待办，前端目前只能查 JSON。
- **系统摘要的存储占用是遍历目录**：文件多时慢，后续应落库统计或接对象存储 API。
- **没有操作审计**：谁在什么时候禁用哪个用户/删了哪个任务没有单独记账，生产前需要补审计表。
- **管理员能力没有二次确认**：`retire`/`retry` 这类操作当前只靠 PR review，后续可加操作二次校验或审批流。
