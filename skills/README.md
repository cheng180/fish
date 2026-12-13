# Fish 团队共享 Skills

这些 skills 是仓库内的团队工作说明。按角色分层加载，不要把所有 skill 一次性加载。

## 加载规则

### 所有人必加载

- `required/fish-project-governance`：Issue、分支、Commit、PR、Review、报告和仓库安全。
- `required/fish-documentation`：需求、设计、接口、实验记录和工作报告的写法与目录。

### 模型成员加载

- `deep-learning/fish-deep-learning`：数据集、死鱼标签、AutoDL、训练、增强、评估、推理契约和结果视频。
- `deep-learning/fish-segmentation`：`seg` 十类实例分割模块的专属规范（负责人刘浩洋、协作潘禹恒加载）。
- `deep-learning/fish-model-management`：模型命名、模型卡、MinIO/GitHub 入库、选择/转正/退役规范。

模型组成员至少加载“所有人必加载”加 `fish-deep-learning`；负责或协作 `seg` 的成员再加载 `fish-segmentation`。不需要加载前端、后端、测试或部署 skill。模型成员之间的模块主责可变，以 Issue/PR 为准。

### 程鹏炜加载

- `owner-only/fish-frontend`：TypeScript 页面、上传、播放器和报告展示。
- `owner-only/fish-backend`：TypeScript API、权限、任务、报告和模型服务集成。
- `owner-only/fish-testing-deployment`：联调、固定样例、部署、监控、回滚和发布验收。

业务应用层统一 TypeScript；训练和 GPU 推理保留 Python。只有需要 Agent 时，才单独创建 Java Spring AI 服务。

## 安装建议

将所需 skill 目录复制到宿主的 skills 目录，并保持目录名与 `SKILL.md` 的 `name` 一致。完整的 Fork/clone、个人分支、Issue、报告和 PR 流程见仓库根目录 [README.md](../README.md)。

## 共同约束

- 需求、设计、接口 schema 或实验记录发生变化时，先更新文档再写实现。
- 每个业务模块或横向能力都在 `docs/design/modules/` 有对应详细设计，缺文件时先补设计；模块归属、初始主责和协作人写进 Issue/PR 和工作报告。
- 所有人先加载两个 required skill；模型成员再加载 `fish-deep-learning`，负责/协作 `seg` 的成员再加 `fish-segmentation`；程鹏炜才加载 owner-only skill。
- **模型组三人的分支直接从 `main` 开、PR 直接对 `main`**，分支名带模块代号 `train/cls-*`（二分类）、`train/det-*`（十类鱼种目标检测）、`train/seg-*`（十类鱼种实例分割）、`train/underwater-*`（水下数据）；`model/framework` 已归档只读。
- 每项持续工作都在 `docs/reports/YYYY-MM-DD-姓名-工作内容/` 建立工作报告目录。
- 每份工作报告必须附至少一张 PNG 验证截图，和 `工作报告.md` 放在同级目录；没有截图工具时可让 Agent 协助，但维护者必须检查敏感信息。
- fork 或 clone 后都从个人分支提交，Issue 负责记录问题，PR 负责审查和合并，不能直接推送主分支。
- 任何外部写操作（推送、发布、切换默认模型、删除数据）必须在任务范围内，并在 PR 或 Issue 中留下证据。
- 不提交密码、SSH 私钥、Token、用户视频、数据集压缩包和未授权权重。
