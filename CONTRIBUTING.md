# Contributing to Fish Farm

Fish Farm 是文档与 skill 驱动的新版软件工程协作架构。代码只是交付的一部分：需求、设计、数据版本、模型卡、实验记录、工作报告和技能说明同样要进仓库、可追溯。

## 1. 开始之前

1. 先读 [`README.md`](README.md) 和 [`skills/README.md`](skills/README.md)；
2. 所有人加载：
   - `skills/required/fish-project-governance`
   - `skills/required/fish-documentation`
3. 模型成员再加载：
   - `skills/deep-learning/fish-deep-learning`
   - `skills/deep-learning/fish-segmentation`（seg）
   - `skills/deep-learning/fish-model-management`（模型资产）
4. 确认改动属于哪个模块，先建 Issue，写清背景、目标/非目标、影响模块、验收条件、依赖和风险。

## 2. 分支与提交

- 从最新 `main` 创建个人分支，不直接推 `main`；
- 分支命名：
  - `feat/<issue>-<short>`、`fix/<issue>-<short>`、`docs/<issue>-<short>`；
  - 模型：`train/seg-*`、`train/det-*`、`train/cls-*`、`train/underwater-*`；
- 一个 PR 只做一件事；不要把格式化、重命名和功能混在一起；
- Commit 用清晰的 scope，例如：
  - `feat(seg-jiang): add uw augmentation experiment`
  - `docs(datasets): add source registry`
  - `fix(api): reject retired model version`

## 3. 文档与证据

- 需求/设计/接口变更：先更新 `docs/requirements/`、`docs/design/`；
- 每个持续工作建报告目录：
  ```text
  docs/reports/YYYY-MM-DD-姓名-工作内容/
  ├─ 工作报告.md
  ├─ evidence-01-*.png
  └─ evidence-02-*.png
  ```
- 报告至少写：目标、输入、命令、结果、截图、风险、回滚、下一步、关联 Issue/PR；
- 模型实验写 `docs/model/EXP-NNN-*.md`，并追加 `docs/model/model-registry.md`；
- 数据集写 `docs/datasets/dataset-registry.md` / `sources.md`，不提交原始数据。

## 4. 模型与数据集

- 命名、模型卡、MinIO/GitHub 入库按 `skills/deep-learning/fish-model-management`；
- 小体积 ONNX（≤20 MB）可随仓库提交；超过走 Release/LFS；
- 生产模型必须能在 MinIO `fish-models` 找到 `artifactUri` 和 sha256；
- 数据集只在文档登记来源/许可/版本，原始数据和切分产物不入 Git；
- 没有来源、许可、版本和 manifest 的数据不能进正式训练。

## 5. PR 检查单

- [ ] 关联 Issue
- [ ] 只改本任务范围
- [ ] 文档/设计/接口 schema 已同步
- [ ] 有验证命令、截图或指标
- [ ] 没有提交密码、token、SSH 私钥、原始视频/数据/大权重
- [ ] 模型变更有模型卡、sha256、MinIO 路径
- [ ] 数据集变更有来源/许可/版本记录
- [ ] `pnpm test` / `pnpm typecheck` / 相关训练 smoke 通过（按模块）
- [ ] 需要回滚时说明回滚点

## 6. 代码风格

- TypeScript：沿用现有 ESLint/tsc 配置，不引入第二套包管理器；
- Python：训练/推理脚本保持可复现，固定 seed/数据版本/输入尺寸；
- 不重写第三方 vendor 压缩代码；补丁点写进报告；
- 不删 legacy；归档到 `legacy/` 并保留可回滚 tag。

## 7. 许可

提交即表示你同意以仓库 [`LICENSE`](LICENSE)（MIT）授权你的贡献。  
第三方数据/模型/素材必须保留原许可证和署名，不能把无授权内容提交进仓库。
