# Phase 3（2026-12-09 — 2026-12-15）项目周报

> 阶段：Phase 3（2026-12-09 ~ 2026-12-15）
> 仓库：[cheng180/fish](https://github.com/cheng180/fish)
> 团队：程鹏炜、刘海洋、姜瀚镇、潘禹恒
> 关键词：BMF 海洋首页 · 阿里云上线 · 桌面客户端 · JMeter 性能测试 · 调用轨迹 · seg 调优 · EXP-25 交叉评测

---

## 0. 总结

本周完成从“可演示”到“可上线、可测试、可观察”的关键推进：Fish Farm 上线阿里云并接入三项目控制台；BMF 海洋首页、三条路线与登录转场完成；Qt 桌面客户端发布 v0.2.2；新增 JMeter 分层测试模块、站内性能快照 `/performance` 和调用轨迹 `/trace`；完成只读阶梯压测、seg mosaic 三种子确认与 EXP-25 上游模型交叉评测。

| 指标 | 本周数值 |
|---|---|
| 提交 | 178 commits（程鹏炜 116 / 刘海洋 39 / 姜瀚镇 16 / 潘禹恒 7） |
| 合并提交 | 36 个 merge 提交（含分支合并） |
| 工作报告 | `docs/reports` 新增 16 个目录；另有 Fish Farm 只读压测记录、实验六拓展报告 |
| 应用交付 | BMF 海洋首页与入口、阿里云上线、桌面客户端 v0.2.2、`/performance`、`/trace` |
| 测试 | JMeter 7 个计划；站内 2×8 s 快照 1027 请求 / 0 错误；只读阶梯测到 250/300 并发 |
| 模型 | seg-jiang 十类基线 test mask mAP50 0.9339 / mAP50-95 0.8669；mosaic 三种子 val +0.0222 并交付候选；EXP-25 复现 cls、发现 det 选型不能直接迁移 |
| 文档规范 | JMeter 测试规范、性能测试模块设计、调用轨迹/脱敏规范、部署与压测记录 |

本周新增提交按 Git 作者统计为：cheng180（程鹏炜）116、lhy（刘海洋）39、lain20010（姜瀚镇）16、PUUJ-hue（潘禹恒）7。上周 `seg_pan` 交付保持可用，本周潘禹恒补做 EXP-25 上游模型交叉评测。

> 2026-12-16 补充：纳入潘禹恒重写的 EXP-25 报告（含 seg 彩色掩码可视化）、桌面客户端更多截图与前端页面截图。

<img src="images/weekly/frontend/fish-bmf-home-01.jpg" alt="BMF 海洋首页：三条路线的统一入口" width="720" loading="lazy">

---

## 1. 本周目标与完成度

| 目标 | 结果 | 状态 |
|---|---|---|
| BMF 海洋首页、三条路线、登录/注册背景与返回首页 | 海洋首页替换旧 igloo 首页；三条路线接入 `?next=`；登录/注册复用 BMF 背景；修复返回首页粒度 | 完成 |
| 阿里云部署与桌面远程化 | ECS 上线，Nginx/TLS、MySQL、MinIO、worker 正常；三项目控制台；远程客户端默认 HTTPS | 完成 |
| JMeter 分层测试模块 | 新增 `testing/`、7 个 JMX、Bat/PowerShell 运行器、token/验证码辅助、测试规范 | 完成 |
| 站内性能与运行时透明化 | `/performance` 管理员只读快照 + 三图；`/trace` 实际调用轨迹 + 脱敏 | 完成 |
| 只读阶梯压测 | 1~300 并发分档测试；识别 100 并发延迟拐点、250+ TLS/连接失败 | 完成，受本机客户端限制 |
| Qt 桌面客户端 v0.2.2 | 远程 API、验证码、自动登录、拖放、统一 UI、MSI 打包 | 完成 |
| seg-jiang 基线与训练策略 | 十类基线复现；mosaic/copy_paste/AdamW 单变量对照；mosaic 三种子确认并交付候选 | 完成，mosaic test 未提升 |
| 上游模型独立复测（EXP-25） | cls-exp006-seed0 复现；det-005~009 RAS 跨任务与 7 段视频画廊评测 | 完成，det 选型不能直接迁移 |
| 模型目录接入 | 新增模型目录 API 与默认模型 seed | 完成，前端选择器待做 |
| 文档、规范与报告 | 设计文档、测试报告、周报、实验六拓展章节 | 完成 |

---

## 2. 分工与协作

| 成员 | 本周主责 | 主要交付 |
|---|---|---|
| 程鹏炜 | Web/API、阿里云部署、CI/CD、测试与可观察性、文档规范 | BMF 首页与转场、阿里云上线、JMeter 模块、`/performance`、`/trace`、压测、README/实验报告 |
| 刘海洋 | Qt6 桌面客户端 | 远程化、验证码、自动登录、凭据保护、UI 体系、v0.2.2 安装包与发布 |
| 姜瀚镇 | `seg` 十类实例分割 | seg-jiang 基线复现、弱类分析、mosaic/copy_paste/AdamW 调优、三种子确认与候选模型 |
| 潘禹恒 | `det`/`cls` 上游模型交叉评测 | EXP-25：cls-exp006-seed0 复现、det-005~009 RAS 压力测试、视频画廊与速度评测 |

协作规则不变：一人一模块、共享文件单独 PR、工作必须有报告与证据；原始报告放 `docs/reports/`，阶段汇总放 `docs/summaries/`。AI Agent（DSH）参与前端、部署、测试与文档整理，但结论仍以仓库报告、PR 和 Git 记录为准。

---

## 3. 本周工作汇报

### 3.1 程鹏炜：上线、测试与可观察性

#### （1）BMF 海洋首页与入口收敛

- `/` 返回 BMF「The Sea We Breathe」海洋首页，保留 WebGL/转场/音频；入口收敛为养殖场档案、处理分析系统、报告记录三条路线；
- 路线卡片保留 BMF 原生 `journeysToJourney`，转场后按 `?next=` 进入登录/注册，登录成功再进入目标模块；
- 登录/注册背景复用 BMF journey iframe，BMF 引擎启动期间用 canvas 海浪占位；业务页按 BCH/SF/MPA 分配背景；
- 修复顶栏白底、报告页低对比度、返回首页落到旧前端、`/system` 聚合页等问题；`/performance`、`/trace` 也加入统一的海洋背景映射。

细节见 [前端海洋化汇总报告](../reports/2026-12-10-程鹏炜-前端海洋化与登录转场汇总/工作报告.md)。

<img src="images/weekly/frontend/fish-bmf-routes-01.jpg" alt="BMF 三条路线：养殖场档案 / 处理分析系统 / 报告记录" width="720" loading="lazy">
<img src="images/weekly/frontend/fish-login-wave-01.jpg" alt="登录/注册页：BMF 背景与海浪占位" width="720" loading="lazy">
<img src="images/weekly/frontend/fish-module-transition-01.jpg" alt="模块切换时的 BMF 水流转场" width="720" loading="lazy">
<img src="images/weekly/frontend/fish-report-contrast-01.jpg" alt="报告页对比度与可读性修复" width="680" loading="lazy">
<img src="images/weekly/frontend/fish-portal-01.jpg" alt="三项目控制台与 Fish Vision 入口" width="720" loading="lazy">
<img src="images/weekly/frontend/fish-farms-01.jpg" alt="Fish Farm 养殖场列表页" width="720" loading="lazy">

#### （2）阿里云部署与三项目控制台

- ECS：Ubuntu 22.04、2 vCPU、1.6 GiB、40 GB；Nginx + Let's Encrypt、host 网络 Docker、MySQL 8、MinIO、Python worker；
- Fish Farm 地址：`https://fish.pengweicheng.cn/`，API 健康检查：`https://fish.pengweicheng.cn/api/v1/health`；
- 三项目控制台：`http://47.99.72.89/`，Fish 卡片直接进入海洋首页；
- 客户端远程化：默认服务地址改为 `https://fish.pengweicheng.cn`，发布 `v0.2.0-remote`；
- 验证：控制台/首页/登录/API 200，管理员登录、视频分析重试、worker 启动、SMTP 邮箱验证码均已跑通；证书到期 2027-03-13。

细节见 [阿里云部署与客户端方案](../reports/2026-12-13-程鹏炜-阿里云部署与客户端方案/工作报告.md)。

#### （3）JMeter 分层测试模块

新建 `testing/`：

- `jmeter/plans/`：`00-health`、`01-auth`、`02-farm-read`、`03-farm-write`、`04-video-flow`、`05-mixed-load`、`06-security-negative` 共 7 个计划；
- `jmeter/scripts/`：Windows Bat/PowerShell 运行器、验证码/token 辅助；JMX 不写死 host、账号、密码或 token；
- `jmeter/config/`：运行参数示例；`docs/`：测试策略、JMeter 约定、用例矩阵、环境说明；
- 生产只运行只读计划和负向鉴权检查；写流程、视频流程和负载计划在 staging/批准窗口运行；
- 已完成验证：健康 1/1、登录 3/3、只读 6/6、负向 3/3、视频 mock 6/6、混合读小规模试跑 0 错误；`03` 只做 XML 加载验证，未在生产执行；
- 报告与运行约定见 [testing/README](../../testing/README.md)。

#### （4）站内性能测试 `/performance`

- API 新增 `PerformanceModule`、`performance_runs` 表，固定五个只读接口，并发 1~3、时长 5~15 s；
- 管理员可发起，所有登录用户可看历史；结果包含总请求、错误率、平均/P95/P99/Max、吞吐量、成功吞吐、时间线和接口明细；
- 前端三张图：**Response Times Over Time**、**Throughput**、**Response Times by Endpoint**；
- 实测 2 线程 / 8 s：**1027 请求、0 错误、平均 15.57 ms、P95 26 ms、P99 73 ms、吞吐 128.4 req/s**；
- 边界：这是 API 进程内的低并发只读快照，不是 JMeter 外网压力测试；目标由 `PERFORMANCE_TARGET_URL` 控制。

<img src="images/weekly/performance/fish-perf-01.jpg" alt="站内性能测试页：三张 JMeter 风格图表与接口明细" width="720" loading="lazy">

设计说明见 [`docs/design/performance-testing.md`](../design/performance-testing.md)。

#### （5）调用轨迹 `/trace`

- 在 `apiClient` 的统一 HTTP 边界记录当前浏览器会话的 fetch 调用：方法、路径、状态、耗时、协议、Resource Timing 分段耗时、请求/响应头、脱敏后的请求/响应预览；
- 使用时间线 + 详情面板的轨迹式布局，支持筛选、清空、导出 JSON；协议来自 `nextHopProtocol`，实测显示 HTTP/2；
- 脱敏规则：不记录 Authorization、Cookie、密码、token、验证码、邮箱/手机号；图片/视频只记录大小与耗时，不记录内容；
- 轨迹只保存在浏览器内存与 sessionStorage（最多 200 条），不回传服务器；
- 实测打开 `/trace` 时 12 条调用、0 错误；选中 `/api/v1/performance-tests` 显示 HTTP/2、TTFB 449 ms、下载 95 ms、`server: nginx/1.18.0 (Ubuntu)`。

<img src="images/weekly/performance/fish-trace-01.jpg" alt="调用轨迹页：HTTP/2、耗时瀑布、请求/响应头和脱敏预览" width="720" loading="lazy">

设计、脱敏规则、边界与验收见 [`docs/design/request-tracing.md`](../design/request-tracing.md)。

#### （6）只读阶梯压测与并发拐点

2026-12-15 使用本机 JMeter 5.6.3 对生产地址执行 `05-mixed-load.jmx`：七个只读接口、思考时间 300 ms、5 s 爬坡（另补 300 线程 20 s 爬坡），每档后检查健康接口。关键结果：

| 并发 | 样本 | 错误 | 错误率 | 成功平均(ms) | P95(ms) |
|---:|---:|---:|---:|---:|---:|
| 50 | 1569 | 0 | 0% | 68.8 | 109 |
| 100 | 1327 | 0 | 0% | 159.5 | 640 |
| 200 | 1311 | 0 | 0% | 635.4 | 4434 |
| 250 | 1323 | 9 | 0.68% | 935.1 | 3215 |
| 300（5 s 爬坡） | 1147 | 23 | 2.01% | 750.3 | 2769 |
| 300（20 s 爬坡） | 1566 | 2 | 0.13% | 778.7 | 3816 |

结论：

- **100 并发是延迟拐点**；200 并发虽无错误，但 P95 已超过 4 s；
- 250 并发开始出现连接级错误，全部是每个线程首个 `/health` 的 TLS 握手/连接超时，没有业务接口 5xx；
- 放慢爬坡后 300 并发错误率明显下降，说明连接建立突发是关键变量；
- 本机 JMeter 吞吐在约 130 样本/s 饱和，压测后服务器 load 约 0.04、Nginx 无对应握手错误，**不能把 250~300 当作服务器极限**；需要远端压力机 + 压测期间资源监控才能定论；
- 完整方法与错误分析见 [只读阶梯测试记录](../reports/2026-12-15-fish-read-load/README.md)。

#### （7）部署、安全与仓库维护

- 自动部署从整包 141MB 前端 tar 改为 `rsync` 增量同步到 `web-staging`，再由服务器脚本同步到 `/var/www/fish`；
- `docs/**`、`testing/**`、README 等纯文档变更不触发部署，避免无意义构建；最新自动化部署 `3ab2a0e` 已成功；
- 修复部署兼容问题：服务器旧版 `@fish/contracts` 缺少新运行时导出时，API 启动失败；性能模块改为本地 schema，`bc1daf7` 已修复；
- 移除公开仓库中硬编码 MinIO 凭据并轮换服务器 root 密码，部署改用 SSH key；两个私有仓库已按要求公开；
- 新增模型目录 API 与默认模型 seed（`/model-versions`），前端选择器与 worker 动态路由列入下周计划。

### 3.2 刘海洋：Qt6 桌面客户端 v0.2.2

- 远程化：默认 API 改为 `https://fish.pengweicheng.cn`，登录支持图形验证码；修复自动登录失效、回车不能提交、详情页返回键、启动闪退等缺陷；
- 远程联调：图形验证码、登录成功进入启动器、云端养殖场数据在客户端实测通过（AI Agent 协助验证）；
- 凭据保护：支持记住用户名/密码与自动登录，密码使用 Windows DPAPI 加密，不落明文；取消勾选立即清除；
- UI 体系：新增 `AppButton`、`AppTextField`、`PageHeader`、`StatTile`、`MetricRow`、`GlassCard`、`ModuleCard`、`Bubbles` 等组件，覆盖登录/注册、启动器、养殖场、任务、报告、个人中心、工作台和弹窗；
- 工作台：视频/照片支持拖入；任务进度 2 s 轮询；页面结构对齐 Web 端；
- 工程与发布：修复打包脚本、WiX MSI 安装向导、同版本重装、自动更新检查；发布 `fish-desktop-win64-v0.2.2.zip` 与 `fish-desktop-0.2.2.msi`；
- 验证：`cmake --build` 通过、`qmllint` 0 个语法问题、重复函数名扫描 0、MSI 安装/卸载实测通过；遗留视频控件样式、列表 ScrollBar 与自动更新版本比较缺陷。

<img src="images/weekly/desktop/desktop-01-launcher.jpg" alt="桌面客户端 v0.2.2 启动器：统一海洋视觉与三入口" width="720" loading="lazy">
<img src="images/weekly/desktop/desktop-02-login.jpg" alt="桌面客户端 v0.2.2 登录页：品牌区与登录卡片" width="720" loading="lazy">
<img src="images/weekly/desktop/desktop-03-splash.jpg" alt="桌面客户端启动 Splash：透明背景与气泡资源加载" width="720" loading="lazy">
<img src="images/weekly/desktop/desktop-04-captcha.jpg" alt="桌面客户端远程登录：图形验证码" width="720" loading="lazy">
<img src="images/weekly/desktop/desktop-05-cloud-farms.jpg" alt="桌面客户端远程联调：云端养殖场数据" width="720" loading="lazy">

细节见 [桌面客户端 v0.2.2 工作报告](../reports/2026-12-13-刘海洋-桌面客户端v0.2.2UI改版/工作报告.md) 与 [桌面客户端远程化验证报告](../reports/2026-12-13-AI-Agent-桌面客户端远程化与验证码/工作报告.md)。

### 3.3 姜瀚镇：seg-jiang 基线与训练策略调优

- 十类基线：YOLO26n-seg，640，50 epoch，batch 16，SGD+cos_lr，AMP，seed 0；数据 2846 张 / 3143 实例（train 2278、val 284、test 284）；训练 36 分钟；
- 基线指标：val box mAP50 0.8611 / mask mAP50 0.8583 / mask mAP50-95 0.7931；test box mAP50 0.9331 / mask mAP50 0.9339 / mask mAP50-95 0.8669；
- 弱类：`heiyu` val mask 0.5307，`luofeiyu` val mask 0.3729（recall 0.351）；test 仅 284 张且分布更均衡，test 高于 val 不能当作泛化更好；
- 单变量调优：mosaic+close_mosaic val mask 0.8139（+0.0228），test 0.8656（−0.0013）；copy_paste val 0.7828（−0.0083）、AdamW val 0.7761（−0.0150），均记为负结果；YOLO26 的 TTA 自动回退，记为不可用；
- 三种子确认：补跑 seed 1/2 后，baseline val mask 0.7894±0.0070，mosaic **0.8117±0.0030**，差值 **+0.0222**；三个种子分别为 +0.0228 / +0.0264 / +0.0175，均高于对应基线；
- 交付：导出 mosaic seed0 ONNX（640、opset 17）并入库 `seg-jiang-mosaic-20261215`；弱类 `heiyu` 稳定提升（约 0.53→0.61），`luofeiyu` 提升但波动（0.37→0.40~0.45）；
- 限制：mosaic 的 test 未提升（seed0 0.8656 vs 0.8669），权重是 seed0 而非三种子平均；未做跨域/水下验证，MinIO/artifactUri 未填。

<img src="images/weekly/model/model-segjiang-05-training-curves.png" alt="seg-jiang 基线训练曲线" width="560" loading="lazy">
<img src="images/weekly/model/model-segjiang-01-per-class.png" alt="seg-jiang 基线分类别 mask mAP50-95" width="560" loading="lazy">
<img src="images/weekly/model/model-segjiang-02-mask-comparison.png" alt="mosaic / copy_paste / AdamW 调优对照" width="560" loading="lazy">
<img src="images/weekly/model/model-segjiang-03-weak-classes.png" alt="seg-jiang 弱类 mask mAP50-95" width="560" loading="lazy">
<img src="images/weekly/model/model-segjiang-04-mosaic-seeds.png" alt="seg-jiang mosaic 三种子 val mask 对比" width="560" loading="lazy">

细节见 [seg-jiang 基线报告](../reports/2026-12-13-姜瀚镇-分割基线复现与弱类分析/工作报告.md)、[调优报告](../reports/2026-12-14-姜瀚镇-分割调优-训练策略/工作报告.md) 与 [mosaic 多种子确认报告](../reports/2026-12-15-姜瀚镇-分割mosaic多种子确认/工作报告.md)。

### 3.4 潘禹恒：EXP-25 上游模型交叉评测

- 范围：对上游 2026-12-13 新入库的 `cls-exp006-seed0` 与 `det-005~009` 做独立复现和外部压力测试；不改代码/权重；
- cls 复现：val mAP50-95 **0.7092**（上游 0.7093）、test **0.6525**（上游 0.6525），ONNX 与 PT 输出最高类分数差 7e-5，基本完全复现；
- det 跨任务：`det-005~009` 在 RAS-MortDB grouped test（508 图 / 1819 框）上按类无关评测，AP50 仅 0.0129~0.0214、召回约 2%，在这批 live/dead 数据上“等于看不见鱼”；上游选型 `det-008` 不能直接照搬；
- 视频画廊：7 段 358 帧、conf 0.25 下，`det-005` 总框数 844、平均 2.36 框/帧，`det-008` 总框数 260、平均 0.73 框/帧；det-005 更敏感、det-008 更保守，阈值扫描也确认差距不是阈值造成；
- 速度：RTX 4060 Laptop 端到端（含前处理 + NMS）84 帧 1280×720，det-005 65.6 FPS、det-008 57.4 FPS、det-009 42.0 FPS；
- 分割彩色掩码补充（2026-12-16 重写）：`seg-002-fish10` 与 `seg-jiang-baseline-20261213` 在 6 张 RAS 图 + 7 帧画廊上按“鱼体分离”样式输出——用 mask 多边形抠出鱼身，白底按类别半透明着色、加轮廓和标签，每实例按 bbox 裁剪成一格；两权重分别得到 15 / 26 个实例，单张 13~42 ms；但 RAS/水下素材上掩码常过大、类别错标（锦鲤→heiyu/qingdaofu），仅证明能力，不能直接用于 RAS/水下；
- 同域对照（SylFishBD）：从 SylFishBD 选 8 张单鱼、干净背景图，两权重均 1 图 1 实例、轮廓贴合、置信度 0.80~0.97；`telapia` 正确映射到 `luofeiyu`（0.93/0.95），其余因 SylFishBD 类别体系与 Fish1 十类不重合被映射到 `ziyu`/`jiyu`，说明分割失败主要来自域差异而非模型失效；但仅 8 张、无 GT mask，只能作能力对照，不能算分割精度；
- 发现：上游 EXP-006 正文与权重 README 的 seed0 数字不一致（实测支持 README），已建议对齐；画廊无真值框，只能做行为差异与定性对比。
- 2026-12-16 后续提交：分割样例改为鱼体分离样式（#149）、补 SylFishBD 同域对照（#150）、精简报告措辞（#151）、删除风险与下一步章节（#152/#153）；本周报已按最新报告同步。

<img src="images/weekly/model/model-exp25-01-ras-ap.png" alt="EXP-25：det-005~009 在 RAS-MortDB 上的类无关 AP" width="560" loading="lazy">
<img src="images/weekly/model/model-exp25-02-gallery.png" alt="EXP-25：7 段视频画廊逐模型总框数" width="560" loading="lazy">
<img src="images/weekly/model/model-exp25-03-conf-sweep.png" alt="EXP-25：置信阈值扫描" width="560" loading="lazy">
<img src="images/weekly/model/model-exp25-04-compare04.jpg" alt="EXP-25：04 锦鲤水面同帧 det-005 与 det-008 对比" width="560" loading="lazy">
<img src="images/weekly/model/model-exp25-05-compare06.jpg" alt="EXP-25：06 暗水密群同帧 det-005 与 det-008 对比" width="560" loading="lazy">
<img src="images/weekly/model/model-exp25-06-seg002-masks.jpg" alt="EXP-25：seg-002-fish10 鱼体分离彩色掩码拼图" width="560" loading="lazy">
<img src="images/weekly/model/model-exp25-07-segjiang-masks.jpg" alt="EXP-25：seg-jiang-baseline 鱼体分离彩色掩码拼图" width="560" loading="lazy">
<img src="images/weekly/model/model-exp25-08-sylfish-seg.jpg" alt="EXP-25：SylFishBD 8 张单鱼干净背景图的同域分割对照" width="560" loading="lazy">

细节见 [EXP-25 上游新模型测试报告](../reports/2026-12-15-潘禹恒-上游新模型测试/工作报告.md)。

---

## 4. 关键数据与技术成果

| 层 | 本周成果 |
|---|---|
| 前端 | BMF 海洋首页与三条路线、登录/注册背景、`/performance`、`/trace`、桌面客户端 v0.2.2 |
| 后端 | 性能测试 API、`performance_runs` 表、模型目录 API、性能模块 schema 兼容修复 |
| 部署 | 阿里云 ECS、Nginx/TLS、MySQL/MinIO/worker、三项目控制台、GHCR 镜像、增量 rsync 自动部署 |
| 测试 | 7 个 JMeter 计划、站内性能快照、只读 1~300 并发阶梯、错误类型与瓶颈定位 |
| 可观察性 | 三图性能页、调用轨迹、Resource Timing 瀑布、脱敏与导出规范 |
| 模型 | seg-jiang 基线/弱类、mosaic 三种子确认与候选、copy_paste/AdamW 负结果；EXP-25 cls 复现、det 跨任务测试、分割彩色掩码可视化与 SylFishBD 同域对照 |
| 规范 | JMeter 测试规范、性能模块设计、调用轨迹规范、压测记录、README/实验报告更新 |

### 4.1 性能与部署可访问地址

```text
三项目控制台：http://47.99.72.89/
Fish Farm：https://fish.pengweicheng.cn/
性能测试：https://fish.pengweicheng.cn/performance
调用轨迹：https://fish.pengweicheng.cn/trace
健康检查：https://fish.pengweicheng.cn/api/v1/health
桌面客户端：GitHub Releases v0.2.0-remote / v0.2.2
```

### 4.2 测试结论边界

- 站内 `/performance` 是低并发只读快照，平均 15.57 ms / 0 错误，不代表外网容量；
- 外部 JMeter 受本机 Windows 客户端、临时端口和 TLS 握手影响，吞吐约在 130 样本/s 饱和；
- 当前能确认的“观测边界”是：**100 并发延迟拐点、200 并发无错误但尾延迟很高、250 并发开始出现连接/TLS 错误**；
- 进一步容量结论需要远端独立压力机、压测期间服务端监控和 staging 的写入/视频/稳定性测试。

---

## 5. 踩坑与修正

| 坑 | 表现 | 处理 |
|---|---|---|
| 自动部署大包上传慢 | 前端 141MB tar 上传十余分钟，曾因取消自动部署出现红叉 | 改为 rsync 增量同步；纯文档/测试变更不触发部署；最新部署 `3ab2a0e` 成功 |
| API 依赖旧契约 | 服务器旧 `@fish/contracts` 缺少性能模块运行时导出，容器重启循环 | 性能模块改用本地 schema；`bc1daf7` 修复并验证健康 |
| 高并发错误定位 | 250/300 并发出现错误，易误判为接口故障 | JTL 证明失败均为 `/health` 的 TLS 握手/连接超时、无业务 5xx；结合 Nginx/服务器状态判断为本机与连接建立瓶颈 |
| 站内快照被误当压测 | `/performance` 的 128 req/s 是进程内低并发快照 | 在设计文档、实验报告和周报中明确三种测试的口径差异 |
| 密钥安全 | 公开仓库存在 MinIO 默认凭据风险 | 移除硬编码、轮换密码、改用 SSH key；公开前检查仓库内容 |
| seg 种子方差与 test 泛化 | mosaic 三种子 val 确认 +0.0222，但 test 未提升；copy_paste/AdamW 为负 | 保留负结果；候选 ONNX 已入库，继续弱类 `luofeiyu` 与 test 分布验证 |
| 上游 det 选型跨任务失效 | det-005~009 在 RAS-MortDB 上 AP50 0.01~0.02、召回约 2%；视频画廊行为差异大 | 结论同步 det 负责人；det-005/det-008 都保留候选，补真值帧后再定；不得直接照搬上游选型 |
| 上游文档不一致 | EXP-006 正文 seed0 数字与权重 README 不一致 | 以本次独立复现为准，反馈给姜瀚镇对齐文档 |
| BMF 转场跨 document 限制 | 登录/业务页只能模拟连续背景，低配机多 WebGL 可能卡 | 保留海浪占位与超时兜底；后续评估常驻 iframe 或降级方案 |
| 桌面客户端启动/打包问题 | QML 重复函数导致闪退、MSI 向导按钮无响应 | 修复重复信号处理器、打包脚本和 WiX 向导；加入提交前扫描 |

---

## 6. 下周计划

### 6.1 测试与性能

- 使用远端独立压力机或分布式 JMeter 重跑 50/100/150/200/250/300 阶梯；
- 压测期间同步采集 CPU、内存、Nginx active connections、MySQL 连接数/慢查询，确认 TLS 握手瓶颈；
- 在 staging 增加写入、照片/视频上传、分析任务并发、队列积压与 10~30 分钟稳定性测试；
- 生产只保留低并发冒烟与 `/performance` 快照，不在 2C/1.6G 共享 ECS 上继续冲 500/1000；
- 把外部压测结果同步到实验六报告与 `testing/` 记录，明确“观测边界 ≠ 服务器极限”。

### 6.2 应用与模型

- 完成模型选择前端下拉/模型介绍 UI 与 worker 动态路由；
- 清理并修复 3D/BFM 转场在低配机的性能问题，补 `/performance`、`/trace` 的移动端验收；
- 修复桌面客户端遗留：视频控件、列表 ScrollBar、自动更新版本比较；
- mosaic 三种子确认完成后，与负责人确认 `seg-jiang-mosaic-20261215` 接入 `model-service`；补 seed1/2 test 指标；继续弱类 `luofeiyu` 数据侧专项；
- 将 EXP-25 结论同步给 det/cls 负责人：对齐 EXP-006 文档，补 fish-ten-class 数据复测 det 官方指标，`cls-exp006-seed0` 接固定样例视频验收。

### 6.3 工程与规范

- 保持自动部署完整跑通，不中途取消；新增功能走 Issue/分支/PR，报告与截图同步补交；
- 维护 JMeter、性能测试、调用轨迹三份规范；把测试结果纳入版本记录；
- 核对公开仓库的敏感信息与凭据；保持 2FA、SSH key 和部署密钥分离。

---

## 发布记录

| 平台 | 位置 | 日期 | 状态 |
|---|---|---|---|
| CSDN | https://blog.csdn.net/cpw123_ | 2026-12-15 | 待发布 |
| 掘金 | 待填写 | 2026-12-15 | 待发布 |
| 公众号 | 待填写 | 2026-12-15 | 待发布 |
