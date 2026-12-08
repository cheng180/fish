# Phase 2（2026-12-03 — 2026-12-08）项目周报

> 阶段：Phase 2（2026-12-03 ~ 2026-12-08）
> 仓库：[cheng180/fish](https://github.com/cheng180/fish)
> 团队：程鹏炜、刘浩洋、姜瀚镇、潘禹恒
> 关键词：3D 首页 · 养殖场 V2 · seg 实例分割 · det 跨源泛化 · 水下退化增强 · 认证

---

## 0. 总结

本周完成 Phase 2 的主要闭环：应用侧从“能跑”推进到“可演示”，模型侧完成 **det 选型、seg 十类基线、水下退化增强** 三条线，并补上认证、报告和模型优化规范。

| 指标 | 本周数值 |
|---|---|
| 提交 | 110 commits（程鹏炜 79 / 刘浩洋 20 / 姜瀚镇 10 / 潘禹恒 1） |
| 合并 PR | 43 |
| 工作报告 | 28 份 `docs/reports` + `seg_pan` 水下增强报告 |
| 模型结论 | det-008 定选；SEG-002 基线；SEG-003/004 负结果；潘宇恒 E1 水下增强正结果 |
| 应用交付 | 3D 首页、养殖场 V2、照片工作台、分析/记录页、报告中心 |
| 认证 | 图形验证码 + 邮箱验证码 + 邮箱登录（真实 SMTP 待实测） |

模型训练证据按你的要求全部保留；前端每个任务只选代表图。图片统一压缩到 1280px 内，正文宽度 560~720px，完整原始截图仍在 `docs/reports/`。

<img src="images/weekly/frontend/front-01-3d-exhibit.jpg" alt="3D 首页鱼形展品" width="720" loading="lazy">

---

## 1. 本周目标与完成度

| 目标 | 结果 | 状态 |
|---|---|---|
| 3D 首页：鱼形体积展品、登录/上传页 3D 背景 | 三件鱼形展品、点击 3 次进入登录、雪山背景 | 完成 |
| 业务页面 V2：养殖场、照片、报告、个人/管理后台 | 养殖场 V2 + 照片工作台 + 分析等待页 + 报告中心 | 完成 |
| seg 实例分割模块与基线 | 12 类收敛为 10 类，SEG-002 权重/ONNX/模型卡入库 | 完成 |
| seg 真实场景可用性 | 3.MP4 跑通，但类别塌缩、漏检明显 | 暴露域偏移 |
| det 跨源泛化 | det-005/008 采纳，最终选型 det-008 | 完成 |
| cls 可复现性 | EXP-006 三种子，方差已量化 | 完成，无可部署权重 |
| 认证增强 | 图形验证码、邮箱注册/登录，开发环境 HTTP 跑通 | 完成开发验收，SMTP 待配置 |
| 潘宇恒 seg 代码/权重交接 | `seg_pan/` 已合入 main，含 3 个模型卡与权重 | 完成 |

---

## 2. 分工与协作

| 成员 | 本周主责 | 主要交付 |
|---|---|---|
| 程鹏炜 | 前端、业务后端、模型服务运行时、文档规范 | 3D 首页、V2 页面、照片工作台、报告/记录、seg 运行时、认证、Playbook |
| 刘浩洋 | `det` 十类检测 + `seg` 实例分割 | det-003~009 跨源实验、seg 模块/基线/裁剪与全增强对照 |
| 姜瀚镇 | `cls` 活鱼死鱼二分类 | EXP-006 三种子方差、类别重映射、阈值/健康映射、ONNX/模型卡 |
| 潘禹恒 | `underwater` + `seg` 协作 | seg 水下退化增强、去重分组数据、E0/E1 对照、`seg_pan/` 代码与权重 |

协作规则不变：一人一模块、主责可换、共享文件单独 PR、每项工作必须有报告和证据。阶段汇总放 `docs/summaries/`，原始工作报告放 `docs/reports/`。

---

## 3. 本周工作汇报

### 3.1 程鹏炜：应用侧从演示到完整工作台

**（1）3D 首页与登录/上传页**

- 完成三件鱼形体积展品（草鱼/鲫鱼/鳜鱼），点击 3 次进入登录；
- 登录、上传页改为与首页一致的 3D 雪山背景；
- 修复粒子转场不可见、返回首页小屏、石头引导保留、资源 404 等问题；
- 增加资源加载兜底和网络面板排查。

<img src="images/weekly/frontend/front-02-login-bg.jpg" alt="登录页 3D 背景" width="680" loading="lazy">

**（2）养殖场 V2、照片工作台、报告中心**

- 新增养殖场列表/详情/建议/照片/报告页，接入后端和 worker；
- 照片工作台支持多选、追加、去重、批量分析、标注 ZIP、报告查看；
- 修复“第二次选择照片覆盖第一次”的前端 bug；
- 分析等待页 + 记录脊柱 + worker 自动启动，任务状态、进度、结果视频可追踪。

<img src="images/weekly/frontend/front-03-farms.jpg" alt="养殖场 V2 列表" width="680" loading="lazy">
<img src="images/weekly/frontend/front-04-farm-detail.jpg" alt="养殖场详情" width="680" loading="lazy">
<img src="images/weekly/frontend/front-06-photo-workbench.jpg" alt="照片工作台" width="680" loading="lazy">
<img src="images/weekly/frontend/front-07-photo-report.jpg" alt="照片分析报告" width="680" loading="lazy">
<img src="images/weekly/frontend/front-08-analysis.jpg" alt="分析等待页" width="680" loading="lazy">
<img src="images/weekly/frontend/front-09-records-spine.jpg" alt="记录脊柱" width="680" loading="lazy">
<img src="images/weekly/frontend/front-05-report-center.jpg" alt="报告中心" width="680" loading="lazy">
<img src="images/weekly/frontend/front-10-admin.jpg" alt="管理后台概览" width="680" loading="lazy">

**（3）模型服务与报告**

- model-service 切换到 `seg-002-fish10`，支持 YOLO-seg 双输出、mask polygon 解码；
- 结果视频叠加 mask + 鱼种标签，框只作 fallback；
- 报告增加相对长边/面积、按类别尺寸明细，明确“无相机标定不能输出厘米/体重”；
- 用 3.MP4 完成真实视频端到端测试，记录处理 UI、结果帧和记录页证据。

<img src="images/weekly/frontend/front-11-debug-404.jpg" alt="3D 资源 404 调试现场" width="640" loading="lazy">

**（4）认证与规范**

- 新增图形验证码、邮箱验证码注册、邮箱/密码登录、邮箱验证码登录；
- SMTP 通过环境变量配置，开发环境支持 debug code；真实 SMTP 尚未验收；
- 整理模型控制变量 Playbook，明确“一次只改一个主变量、3 seed、回退线”；
- 将阶段汇总规范落到 `docs/summaries/`，区分原始报告与对外周报。

### 3.2 刘浩洋：det 跨源选型

| 实验 | 唯一变量 | 同源 mAP50-95 | 跨源 mAP50-95 | 结论 |
|---|---|---|---|---|
| det-003 | 基线 | 0.7804 | 0.5654 | 基线 |
| det-005 | FishDet-M 预训练初始化 | 0.7795 | **0.5845（+0.019）** | 采纳 |
| det-006 | 640→960 | 0.7809 | 0.5858（+0.001） | 不采纳，推理慢 55% |
| det-007 | mosaic 0→0.5 | 0.7846 | 0.5941（+0.010） | 噪声边缘，保留 |
| det-008 | yolo26n→m | 0.8012 | **0.6236（+0.030）** | **最终选型** |
| det-009 | yolo26m→l | 0.8063 | 0.6231（−0.0005） | 不采纳，容量到 m 见顶 |

最终 det-008 相对基线跨源 **+0.052 mAP50 / +0.058 mAP50-95**；代价是权重 44MB、单张推理约 3.1×。草鱼/鲢鱼/鲶鱼三个弱类没有改善，下一步应补真实场景数据，而不是继续换模型。

**det 训练证据（全部保留）**

<img src="images/weekly/model/model-det-01-curves-det008.jpg" alt="det-008 训练曲线" width="560" loading="lazy">
<img src="images/weekly/model/model-det-02-pr.jpg" alt="det-008 跨源 PR 曲线" width="560" loading="lazy">
<img src="images/weekly/model/model-det-03-confusion.jpg" alt="det-008 跨源混淆矩阵" width="560" loading="lazy">
<img src="images/weekly/model/model-det-04-curves-det007.jpg" alt="det-007 训练曲线" width="560" loading="lazy">
<img src="images/weekly/model/model-det-05-curves-det005.jpg" alt="det-005 训练曲线" width="560" loading="lazy">
<img src="images/weekly/model/model-det-06-curves-det009.jpg" alt="det-009 训练曲线" width="560" loading="lazy">
<img src="images/weekly/model/model-det-07-pr-det009.jpg" alt="det-009 跨源 PR 曲线" width="560" loading="lazy">
<img src="images/weekly/model/model-det-08-map50.jpg" alt="跨实验 mAP50 对比" width="560" loading="lazy">
<img src="images/weekly/model/model-det-09-map50-95.jpg" alt="跨实验 mAP50-95 对比" width="560" loading="lazy">
<img src="images/weekly/model/model-det-10-training-time.jpg" alt="跨实验训练时长" width="560" loading="lazy">
<img src="images/weekly/model/model-det-11-per-class-heatmap.jpg" alt="分类别跨源 mAP50-95 热力图" width="560" loading="lazy">

### 3.3 刘浩洋：seg 十类基线 + 两组负结果

- 先完成十二类 seg 模块骨架、数据切分和样例验证，随后按稀有类覆盖不足收敛为十类；
- 完成 Fish1 十类 SEG-002：test **box mAP50 0.929 / mask mAP50 0.933 / mask mAP50-95 0.871**；
- SEG-003 把训练数据换成裁剪块：mask mAP50 降到 0.840/0.866，**不成立**；
- SEG-004 全增强：mask mAP50 0.931/0.949，与基线差异落在种子噪声内，**不成立**；
- 量化了 seg 噪声水平：mask mAP50 约 ±0.02；YOLO26 的 TTA 开关实际无效。

真实 3.MP4 上，同一条 seg 权重仍能分鱼但类别严重塌缩：448 帧、约 8 分 46 秒、607 个实例、81 段低置信/空帧风险。结论是**域偏移**，不是分割头失效；下一步先补真实水下数据、混合尺度，再做分类 ROI。

<img src="images/weekly/model/model-seg-00-fish12-samples.jpg" alt="十二类 seg 数据样例" width="560" loading="lazy">

**seg 训练证据（全部保留；其中裁剪样例和 mask 样例与 SEG-003 报告完全重复，按精确重复合并）**

<img src="images/weekly/model/model-seg-01-metrics.jpg" alt="SEG-002 test 指标" width="560" loading="lazy">
<img src="images/weekly/model/model-seg-02-crop-compare.jpg" alt="裁剪前后对比" width="560" loading="lazy">
<img src="images/weekly/model/model-seg-03-mask-sample.jpg" alt="seg mask 预测样例" width="560" loading="lazy">
<img src="images/weekly/model/model-seg-04-confusion.jpg" alt="SEG-002 归一化混淆矩阵" width="560" loading="lazy">
<img src="images/weekly/model/model-segneg-01-comparison.jpg" alt="SEG-003/004 对比表" width="560" loading="lazy">

### 3.4 潘禹恒：seg 水下退化增强

`training/modules/segmentation/seg_pan/` 已合入 main（新增目录，不改动现有模块文件），包含去重分组数据、训练/评估脚本、E0/E1 两个对照模型和权重索引。

来源：[潘禹恒 seg_pan 工作报告](../../training/modules/segmentation/seg_pan/seg_pan/docs/工作报告.md)、[权重索引](../../training/modules/segmentation/seg_pan/seg_pan/weights/INDEX.md)。

**数据审计**

- Fish1 v1 约 6.0% 重复图：154 组 / 326 张 / 172 张多余副本；
- 上游“按源图分组”实际接近随机切分，test 中有 10.6% 与训练集同源；
- 重建 `split-grouped`：train 2277 / val 283 / test 286，跨划分重复组为 0；
- 原始数据鱼体占画幅中位数 59%，训练集缺少小目标，这是 SEG-003 裁剪实验失败的原因。

**实验**

| 模型 | 训练数据 | T1 原图 mask50 / R | T2 退化 0.6（训练见过） | T3 退化 1.0（训练未见） | T3 mask50-95 |
|---|---|---|---|---|---|
| E0 | 原图 2277 | 0.9699 / 0.9132 | 0.9427 / 0.8915 | 0.8874 / 0.7637 | 0.7747 |
| E1 | 原图 + 退化副本 4554 | **0.9699 / 0.9564** | **0.9640 / 0.9251** | **0.9539 / 0.9164** | **0.8851** |
| E1 − E0 | — | 0.00pp / +4.32pp | +2.13pp / +3.36pp | **+6.65pp / +15.27pp** | **+11.04pp** |

- 同源 T1 不掉点，T3 强退化下 mask50 **+6.65pp**、召回 **+15.27pp**；
- T1→T3 掉点从 mask50 **−8.25pp** 压到 **−1.60pp**，召回从 **−14.95pp** 压到 **−4.00pp**；
- 增益集中在鳙鱼、鲢鱼等弱类；真实 60 张 test、conf≥0.25 复核召回 **0.492→0.683**；
- 局限：E1b（原图×2）对照中止，样本量翻倍因素未完全排除；合成退化不是真实浑水；单 seed；**不能宣称解决真实水下**。

三个权重均在 `seg_pan/seg_pan/weights/`，有 `model.card.json`；`E1-grouped-uw06` 是浑水场景首选，但只有 `best.pt`，接入后端前需先导出 ONNX。

<img src="images/weekly/model/model-pan-01-e0-vs-e1.jpg" alt="E0/E1 原图与浑水效果对比" width="520" loading="lazy">
<img src="images/weekly/model/model-pan-02-stats.jpg" alt="E0/E1 实机 P/R 复核" width="560" loading="lazy">
<img src="images/weekly/model/model-pan-03-data-quality.jpg" alt="Fish1 数据质量审计" width="560" loading="lazy">
<img src="images/weekly/model/model-pan-04-uw-levels.jpg" alt="三档水体退化强度" width="520" loading="lazy">
<img src="images/weekly/model/model-pan-05-uw-aug-effect.jpg" alt="水下退化增强效果" width="560" loading="lazy">

### 3.5 姜瀚镇：cls 可复现与交接

- EXP-006 三种子 40 epoch：val mAP50-95 **0.7079 ± 0.0008**，test **0.6552 ± 0.0037**；
- val dead fish mAP50-95 **0.7609 ± 0.0021**，工作点 dead precision/recall **0.9556 / 0.9212**；
- 修复 RAS-MortDB 类别重映射（源 0=Dead/1=Live → 团队 0=live_fish/1=dead_fish）；
- 补充分类别阈值与健康状态映射、固定样例预测、ONNX + 模型卡登记；
- 当前仍**没有可部署 cls 权重**，交接产物是流程和评估口径。

<img src="images/weekly/model/model-cls-01-val-curves.jpg" alt="EXP-006 val 曲线" width="560" loading="lazy">
<img src="images/weekly/model/model-cls-02-test-curves.jpg" alt="EXP-006 test 曲线" width="560" loading="lazy">

### 3.6 模型资产与后端模型选择

当前仓库已经具备模型选择的基础：每个 `weights/<modelId>/model.card.json` 都有 `modelId/module/task/dataset/metrics/classes`，`seg_pan/weights/INDEX.md` 也规定了三模型用途与不可比边界。

| 模型 | 类型 | 可用文件 | 说明 |
|---|---|---|---|
| `seg-002-fish10` | seg 十类 | ONNX + pt + 模型卡 | 当前线上默认；随机切分 test 0.933，不能与 seg_pan 的 286 张 test 直接比较 |
| `exp22-fish1-E0-grouped` | seg 十类 | pt + 模型卡 | 去重分组基线，对比用 |
| `exp22-fish1-E1-grouped-uw06` | seg 十类 | pt + 模型卡 | 水下退化增强候选；需导出 ONNX 才能进 model-service |
| `exp22-fish1-L0-lhy-random` | seg 十类 | pt + 模型卡 | 仅复现上游随机切分，**不是候选** |
| `det-008-yolo26m` | det 十类 | pt + README | 跨源最终选型；需导出 ONNX |
| `det-002-ten-class` | det 十类 | ONNX + pt | 旧 det 基线，仅兼容用 |

后端模型选择计划：扫描 `training/modules/**/weights/*/model.card.json` → 生成模型清单 API（名称、类型、指标、数据口径、是否可部署）→ 创建任务时接收 `modelVersionId` → 前端下拉展示模型简介与适用场景；seg/det 共用同一套模型目录规范。

---

## 4. 技术成果与数据一览

| 层 | 成果 |
|---|---|
| 前端 | 3D 首页、登录/上传 3D 背景、养殖场 V2、照片工作台、分析等待页、记录脊柱、报告中心 |
| 后端 | 模型 worker 联调、seg 运行时、mask overlay、相对尺寸报告、照片追加修复、验证码/邮箱认证 |
| 模型 | det-008 选型；SEG-002 基线；SEG-003/004 负结果；潘宇恒 E1 水下增强正结果 |
| 数据与评估 | 3.MP4 真实视频测试；跨源 det test；去重分组 seg test；三档水体条件 |
| 规范 | `docs/reports/` 原始报告 + `docs/summaries/` 阶段汇总；模型优化 Playbook；seg_pan 权重索引 |

---

## 5. 踩坑与修正

| 坑 | 表现 | 修正 |
|---|---|---|
| 同源指标与真实场景脱节 | seg 白底 test 0.871，3.MP4 类别塌缩 | 建真实水下 test，先补数据再做模型结构 |
| 单 seed 结论过强 | det 小波动当提升，seg 全增强看似有效 | 多 seed、量化噪声；SEG-004 回退 |
| 增强开关误解 | `erasing`/`auto_augment` 对分割无效，TTA 对 YOLO26 无效 | 只保留真正生效的 11 个增强；TTA 换方案或推理层实现 |
| 3D 资源 404 | 首页 `shattered_ring` 贴图缺失，场景断裂 | 补兜底/检查资源清单，网络面板定位 |
| 认证只做“开发可用” | 无真实 SMTP，验证码存内存 | 生产配置 SMTP；多实例换 Redis/DB |
| 周报写成证据堆 | 照片重复、内容空、没有计划 | 模型训练图全保留，前端每任务 1 张；正文按“目标—工作—数据—问题—下周计划”组织 |

---

## 6. 下周计划

### 6.1 前端

- 首页加入**水下珊瑚、水下环境渲染**，与现有 3D 鱼形展品形成完整水下场景；
- 补资源加载、性能与移动端适配，避免 3D 场景阻塞首屏；
- 接入模型选择/模型介绍 UI。

### 6.2 模型

- **联合优化分割和识别准确率**：从真实水下数据、多鱼/遮挡和分类 ROI 入手，不单独盲调分割头；
- 收集**更清晰的水下视频**做固定测试集，建立逐类 recall/macro-F1 与混淆矩阵；
- 潘宇恒 E1 权重导出 ONNX，补 `model.card.json` 的 ONNX 字节/哈希，接入后端与测试端；
- det-008 补 ONNX，弱类补真实数据；
- 按 Playbook 继续控制变量实验，多 seed 验收。

### 6.3 后端

- 修一轮已知 bug，完善异常/边界处理；
- **模型选择功能**：扫描模型卡，创建任务时可选择 seg/det 模型版本，展示模型名称、类型、指标、数据口径和适用场景；
- 模型选择页增加“介绍/限制”提示，避免拿不同 test 集的数字直接比较；
- 部署到服务器；
- 完成真实 SMTP 邮箱功能验收（注册验证码、邮箱登录）。

### 6.4 协作与验收

- 潘宇恒/Liu 对齐 seg 权重导出、模型卡和后端切换；
- 模型切换后在固定清晰视频集上回归，确认报告/结果视频不异常；
- 周报按新规范输出：本周内容 + 数据 + 问题 + 下周计划 + 发布记录。

---

## 发布记录

| 平台 | 位置 | 日期 | 状态 |
|---|---|---|---|
| CSDN | https://blog.csdn.net/cpw123_ | 2026-12-08 | 待发布 |
