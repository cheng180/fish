# Fish 项目团队维护规范

## 1. 团队分工与模型模块协作

程鹏炜继续负责业务应用侧的前端、后端、测试、部署和接口协调。模型组三人的具体职责不永久绑定到个人，以下是当前可参与范围和已知状态：

| 成员 | 当前可参与范围 | 已知状态/初始建议 | 必须交付 |
|---|---|---|---|
| 程鹏炜 | 前端、后端、部署、测试、模型接口协调 | 负责模块接口契约、控制程序与任务状态约束，不单方面决定模型指标 | 页面/API、任务状态机、接口契约文档、联调和发布验收 |
| 姜瀚镇 | `cls`：活鱼/死鱼二分类接口实现（配置、数据转换与校验、类别级指标、误报漏报、分层评估） | 二分类基线代码由刘浩洋提交；初始建议主责 `cls` | `cls` 模块 `api.py`、配置与评估、实验记录和工作报告 |
| 刘浩洋 | `det` 十类鱼种检测 + `seg` 十二类鱼种实例分割 | 已提交 YOLO26 框架与二分类基线（EXP-001）；初始主责 `det`/`seg`，维护 `modules/detection/fish_train/` 与 `modules/segmentation/fish_train/` | `det`/`seg` 模块 `api.py`、框架与配置、评估、实验记录和工作报告 |
| 潘禹恒 | `underwater` 水下数据 + `seg` 协作 | 初始主责 `underwater`；协作 `seg` 的数据/训练规范 | 数据版本、manifest、对照实验、seg 协作记录和工作报告 |

模型组三人各主责/协作模块，主责可变（以 Issue/PR 为准）。人工标注不作为单独岗位分工；团队只要求记录数据来源、已有标签格式、版本、划分和质量检查。

### 1.1 模型训练/图像识别总模块

所有模型工作都归入“模型训练/图像识别总模块”，统一遵循同一套环境、配置、数据版本、实验记录、评估口径和截图证据规范。

**核心原则：一个功能模块 = 一个主文件夹 = 一套接口；模块之间不互相 import，跨模块调度由独立控制程序完成。**

```text
模型训练/图像识别总模块
├─ cls        活鱼死鱼二分类    training/modules/classification/   （主责：姜瀚镇）
├─ det        十类鱼种目标检测  training/modules/detection/        （主责：刘浩洋）
├─ seg        十二类鱼种实例分割 training/modules/segmentation/     （主责：刘浩洋，协作：潘禹恒）
├─ underwater 水下数据          training/modules/underwater/       （主责：潘禹恒）
│  (框架)     fish_train         各模块自带：cls/det/seg 各一份
└─ control/   控制程序          training/control/run.py
```

隔离规则：

1. 每个模块只通过 `modules/<module>/api.py` 暴露 `describe`/`load_config`/`train`/`evaluate`/`export`；内部实现与目录自行决定。
2. 模块之间**不互相 import**；跨模块动作由 `training/control/run.py` 调用接口完成，新增模块只改控制程序的 `MODULES` 注册表。
3. 每个训练模块自带 `fish_train/`（`config.py`、`labels.py`、`seed.py`、`envinfo.py`、`engine/`、`datasets/`），分别维护；`cls`、`det`、`seg` 的**类别体系解耦**（活死二分类 / 十类鱼种 / 十二类鱼种），互不引用、不要求一致。
4. 模块之间只通过数据契约协作：`underwater` 产出数据集版本 + manifest，`cls`/`det`/`seg` 在配置里引用路径，不复制对方代码。

### 1.2 模块认领和变更

1. 每项模型工作在 Issue 中填写 `业务模块`（`cls`/`det`/`seg`/`underwater`）、`初始主责`、`协作人` 和 `交付物`。
2. 主责只是当前迭代的协调人，不代表永久负责人；任务推进中可以在 Issue 评论或新 PR 中变更。
3. 代码、配置、实验报告和结果证据必须说明属于哪个模块；跨模块改动要同时邀请相关模块成员 Review。
4. 框架与配置只改自己模块的；需要另一份同步时在 Issue 里说，由对方提交，不跨模块改代码。
5. 防覆盖：配置一实验一文件（`modules/<module>/configs/<cls|det|seg|underwater>-NNN-*.yaml`）、结果目录按模块前缀（`runs/<cls|det|seg|underwater>/<exp-id>/`）、实验记录一实验一文件，禁止改写别人的配置和 run 目录。
6. 分支 `train/<cls|det|seg|underwater>-<短名>` 直接从 `main` 开、PR 直对 `main`；`model/framework` 已归档只读。

## 2. 仓库结构约定

```text
fish/
├─ docs/                         # 需求、设计（含 modules/ 模块详细设计）、协作和实验记录
├─ skills/
│  ├─ required/                  # 所有人必加载：团队规范、文档规范
│  ├─ deep-learning/             # 模型成员加载
│  └─ owner-only/                # 程鹏炜负责的前端、后端、测试部署
├─ .github/                      # Issue / PR 模板
├─ frontend/                     # 后续创建：TypeScript 前端
├─ backend/                      # 后续创建：TypeScript API
├─ model-service/                # 后续创建：Python 推理服务
└─ agent-service/                # 可选：Java Spring AI Agent
```

业务代码尚未创建前，只提交文档、模板和规范；新增代码目录必须在对应实现 PR 中一起说明启动命令和测试命令。

业务应用层统一 TypeScript；训练和 GPU 推理保留 Python。只有明确需要自然语言报告解读或 Agent 工作流时，才增加独立 Java Spring AI 服务。

### 2.1 模块详细设计要求

每个业务模块或横向能力都必须有对应的详细设计文件，位置是 `docs/design/modules/`，一个模块一个文件。缺设计文件时先补设计，再写实现；设计和实现可以在同一个 PR，但 PR 必须同时包含两者。

每份模块详细设计至少写清：

- 负责人、协作人和当前主责（主责可变，以 Issue/PR 为准）；
- 工作目标和不包含的内容；
- 模块边界、输入输出和依赖模块；
- 数据结构、类别字典、模型参数或接口契约；
- 测试、验收标准、固定样例和需要的证据；
- 风险、回滚方式和下一步。

模块归属、初始主责、协作人和对应详细设计路径必须同时出现在 Issue/PR、`docs/reports/` 工作报告和实验记录中；修改模块边界或契约时，同一 PR 内同步更新设计文件。

## 3.1 Skill 加载规则

- 所有人：`skills/required/fish-project-governance` + `skills/required/fish-documentation`。
- 潘禹恒、姜瀚镇、刘浩洋：再加载 `skills/deep-learning/fish-deep-learning`；负责/协作 `seg` 的成员再加载 `skills/deep-learning/fish-segmentation`。
- 程鹏炜：按任务加载 `skills/owner-only/fish-frontend`、`fish-backend` 或 `fish-testing-deployment`。
- 不要求模型成员加载前端、后端、测试或部署 skill。

## 3. 分支规范

- `main`：可交付分支，禁止直接推送。
- `model/framework`：**已归档只读**。历史提交可查，但新工作不再从它开分支、也不向它推送。
- `train/<module>-<short-name>`：模型组工作，直接从最新 `main` 开，PR 直接对 `main`。`module` 只允许 `cls`（活鱼死鱼二分类）、`det`（十类鱼种目标检测）、`seg`（十二类鱼种实例分割）、`underwater`（水下数据），例如 `train/cls-ras-mortdb-baseline`、`train/det-species-baseline`、`train/seg-fish12-baseline`、`train/underwater-color-jitter`。
- `develop`：集成分支；如果团队暂时不维护长期集成分支，则所有 PR 直接合并到 `main`，但必须保留 PR 审查。
- `feat/<scope>-<short-name>`：新功能，例如 `feat/video-analysis-page`。
- `fix/<scope>-<short-name>`：缺陷修复。
- `docs/<scope>-<short-name>`：需求、设计、规范和 skill。
- `release/<version>`：发布准备，只允许版本相关修改。

分支从最新目标分支创建；合并前先同步目标分支，解决冲突后再运行对应测试。禁止使用 `force push` 覆盖他人分支；确需重写自己的实验分支时，必须在 PR 评论说明原因。

### Fork/clone 使用规则

- 有写权限的成员可以 clone 官方仓库，但仍然必须从最新 `main` 创建个人分支后推送；禁止把工作直接推到 `main`。
- 没有写权限的成员必须 fork `cheng180/fish`，从 fork 的 `main` 创建个人分支，再向官方仓库发起 PR；禁止把工作直接推到 fork 的 `main`。
- 分支名必须包含模块和工作目标，例如 `docs/2026-11-30-chengpengwei-dataset-report`、`model/exp-001-baseline`。
- 你作为仓库维护者负责最终合并到官方 `main`；合并前必须有 Issue、PR 和验证证据。

## 4. Commit 规范

使用 Conventional Commits：

```text
feat(frontend): add analysis task page
fix(backend): make inference callback idempotent
model(baseline): record fish-detector baseline
docs(governance): define branch and review rules
test(integration): cover upload-to-report flow
chore(repo): update issue templates
```

一个 commit 只表达一个可回退的意图。模型权重、数据集压缩包、视频和密码文件不得提交到 Git；大文件只记录下载地址、版本号、哈希和权限说明。

## 5. Issue 规范

每个 Issue 必须说明：

- 背景和当前问题。
- 期望结果和不包含的内容。
- 影响模块：前端、后端、模型、数据、部署或文档。
- 验收条件。
- 依赖、风险和样例文件位置。

推荐标签：`area:frontend`、`area:backend`、`area:model`、`area:data`、`area:deploy`、`type:bug`、`type:feature`、`type:experiment`、`priority:p0` 到 `priority:p2`。

模型实验必须使用实验 Issue 或在 PR 中填写实验编号，不能只在聊天中报告“效果变好了”。

### Issue 处理流程

1. 发现问题先创建 Issue，补充复现步骤、环境、期望结果、实际结果、影响范围和验收条件。
2. 能处理的人在 Issue 中留言认领，并创建独立分支；不能复现时也要在 Issue 中记录尝试过的环境和输入。
3. 修复通过 PR 提交，PR 描述中关联 Issue，并附测试或样例视频证据。
4. 合并后由修复人或仓库维护者验证验收条件，再关闭 Issue；未解决的问题不能只因为 PR 合并就关闭。
5. 安全问题不要在公开 Issue 中粘贴密码、Token、私有视频或完整用户数据。

## 6. Pull Request 规范

### 必填内容

- 关联 Issue。
- 改动目的和范围。
- 接口、数据库、模型 schema 或页面变化。
- 验证命令和结果；模型 PR 还要附数据集版本、参数、指标和样例视频。
- 风险、回滚方式和未完成事项。
- 前端改动附桌面/移动端截图或录屏；视频分析改动附原始/结果视频对比。

### 审查规则

- 前后端和部署 PR：程鹏炜审查，至少再邀请一位成员关注接口或测试。
- 模型训练 PR：至少由另外两位模型成员中的一位审查；涉及接口 schema 时再由程鹏炜审查。
- 权限、密钥、生产配置和模型切换：必须在 PR 中写出影响和回滚步骤。
- 未通过固定样例视频验收的模型，不得标记为默认生产模型。

### 合并前检查

1. CI 或本地验证通过。
2. Issue 验收条件全部有证据。
3. 文档和接口 schema 与实现一致。
4. 未提交密码、Token、私钥、AutoDL 登录信息或超大媒体文件。
5. 目标分支已同步，冲突已解决。

## 7. 成员迁入与迁出

### 新成员迁入

1. 仓库管理员授予最小必要权限，默认从 Issue 和文档开始。
2. 新成员阅读 README、需求、详细设计和本规范。
3. 使用个人分支完成一个文档或测试类 Issue，验证本地 Git、环境和 PR 流程。
4. 由对应模块负责人确认其模块权限和评审人设置。

### 成员迁出

1. 交接未完成分支、Issue、模型实验、权重地址和部署配置。
2. 移除仓库、AutoDL、对象存储、数据库和部署平台权限。
3. 轮换其接触过的 Token、SSH key、Webhook 或部署凭证。
4. 确认个人机器和仓库中没有密码文件、私钥、用户数据和原始视频。
5. 在交接 Issue 中记录最后可用 commit、模型版本和待办事项。

## 8. 数据与安全

- 视频可能包含人员、场地和生产信息，默认按私有业务数据处理。
- 原始视频、结果视频和报告下载都必须经过后端权限校验。
- 日志不得打印 Token、密码、完整对象存储签名 URL 或用户隐私信息。
- 密钥放在本地环境变量或部署平台 Secret 中；仓库只提交 `.env.example` 的字段名。
- 删除视频时同时处理结果视频、结构化结果和报告索引；是否立即物理删除由保留策略决定。

## 9. 发布和回滚

- 发布顺序：数据库兼容变更 → 后端 → 模型服务 → 前端 → 固定样例验收。
- 模型升级不覆盖旧权重；通过模型版本状态切换默认模型。
- 任何发布都保留版本号、commit、镜像/权重哈希、配置摘要和验收结果。
- 发现结果错误时先停用模型版本，再回切上一版本；历史报告不重写。

## 10. 工作报告

每项需要持续迭代的工作都在 `docs/reports/YYYY-MM-DD-姓名-工作内容/` 下建立目录，并提交 `工作报告.md`。报告至少包含目标、来源、完成内容、版本/参数/接口变化、验证证据、风险和下一步。

验证证据必须附截图文件，PNG 优先；截图和 Markdown 报告放在同级目录：

```text
docs/reports/YYYY-MM-DD-姓名-工作内容/
├─ 工作报告.md
├─ evidence-01-页面.png
└─ evidence-02-测试日志.png
```

截图可以是页面效果、终端命令、API 响应、CI 结果、训练曲线、混淆矩阵或结果视频关键帧。维护者没有合适工具时，可以让 Agent 协助截图，但提交前必须人工确认截图与验收条件一致，并确认没有密码、Token、私钥、用户隐私、签名 URL、内部地址或未授权数据。Agent 不能替代维护者对敏感信息的检查。

报告与代码、数据清单和实验记录一起走独立分支和 PR，历史报告不覆盖。
