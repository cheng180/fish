# Phase 2（2026-12-03 — 2026-12-08）项目周报

> 阶段：Phase 2（2026-12-03 ~ 2026-12-08）
> 定位：阶段汇总/对外复盘稿（原始证据见 `docs/reports/`）
> 周期：上周三（2026-12-03）至今天（2026-12-08）
> 统计口径：`main` 分支本周期内的提交、合并 PR、`docs/reports/` 下的证据图片。
> 图片去重：本周期 `docs/reports/` 自动扫描到 **102 条证据图片路径**，按字节 SHA256 去重后 **96 张唯一图片**，全部使用；完全重复的 6 条已合并。
另：用户于 2026-12-08 手动补充 **4 张最新截图**（处理中界面、PR 记录、调试页面、报错），已复制到本报告 `images/` 并全部纳入，总计 **100 张唯一图片**。

## 一、本周概览

本周期共 **99 个提交**、**38 个合并 PR**，三条主线同时推进：

1. **前端/产品交付**：3D 首页、登录/上传背景、分析等待页、记录脊柱、照片工作台、养殖场 V2、报告中心；
2. **模型训练**：det 跨源泛化收尾、seg 十类分割从建模块到基线/增强对照、cls 三种子方差和导出交接；
3. **后端与运行时**：模型 worker 联调、seg 推理与 mask 叠加、相对尺寸报告、照片补选修复、图形验证码/邮箱注册登录、模型优化 Playbook。

| 成员 | 本周期提交 | 合并 PR（主要） | 报告证据图片 |
|---|---|---:|---:|
| 程鹏炜 | 69 | #54~#58、#60~#89、#92~#98、#100~#117 | 77 |
| 刘浩洋 | 20 | #92、#100、#102、#106、#108、#110、#111、#112、#114、#116、#117 等模型相关 | 17 |
| 姜瀚镇 | 10 | #91、#93、#94、#95、#97 | 2 |
| 潘禹恒 | 无独立提交 | 以 seg/underwater 协作和评审为主 | 0（本周期无独立证据图） |
| 手动补充 | — | 2026-12-08 最新 4 张截图 | 4 |

## 二、关键结果

### 2.1 det：跨源泛化完成选型

- 基线 det-003：同源 mAP50-95 **0.7804**，跨源 **0.5654**；
- det-005 FishDet-M 预训练初始化：跨源 mAP50-95 **0.5845（+0.019）**，同源不降，**采纳**；
- det-007 mosaic 0.5：跨源 **0.5941（+0.010）**，处于噪声边缘，保留；
- det-008 yolo26m：跨源 **0.6236（+0.030）**，最终选型；
- det-006 960、det-009 yolo26l：无有效提升，**不采纳**。

最终选型 det-008 相对基线跨源 **+0.052 mAP50 / +0.058 mAP50-95**，代价是权重 44MB、单张推理约 3.1×。

### 2.2 seg：同源指标高，真实视频暴露域偏移

- SEG-002 十类基线：test box mAP50 **0.929** / mask mAP50 **0.933**，mask mAP50-95 **0.871**；
- 3.MP4 真实视频：448 帧、约 8 分 46 秒，607 个实例；空帧 15%、类别严重塌缩（鳙鱼约 60%），81 段低置信度/空帧风险；
- SEG-003 裁剪数据：mAP 明显下降，**不成立**；
- SEG-004 全增强：与基线差异落在种子噪声内（mask mAP50 ±0.02），**不成立**；
- YOLO26 的 TTA 开关实际无效；真正可用的分割增强只有 11 个。

结论：当前 seg 的主要问题不是“分割头失效”，而是**真实水下域偏移 + 多鱼/遮挡 + 类别先验塌缩**。下一步先补真实域数据、做混合尺度和分类 ROI，不要先盲调模型/加 TTA。

### 2.3 cls：三种子方差与交接

- EXP-006 三种子 40 epoch：val mAP50-95 **0.7079 ± 0.0008**，test **0.6552 ± 0.0037**；
- val dead fish mAP50-95 **0.7609 ± 0.0021**，工作点 dead precision/recall **0.9556 / 0.9212**；
- 修复 RAS-MortDB 类别重映射；补充分类别阈值与健康映射交接、固定样例预测、ONNX/模型卡；
- 本周期仍**没有可部署的 cls 权重**，交接产物是流程与评估口径，不是生产模型。

### 2.4 后端 / 运行时 / 认证

- 模型 worker 与业务后端联调：视频、照片、报告、结果视频链路可用；
- seg-002 接入 model-service：真实 ONNX 分割推理 → mask polygon → overlay；3.MP4 端到端跑通；
- 报告 `size.method=mask`，相对长边/面积、按类别尺寸明细；
- 新任务默认模型固定 `seg-002-fish10:v0.1`，旧库 det 默认模型不再回流；
- 认证增强：图形验证码、邮箱验证码注册、邮箱/密码登录、邮箱验证码登录、SMTP 配置；本机完成开发环境 HTTP 实测，真实 SMTP 待配置；
- 照片工作台修复“第二次选择不追加”的前端覆盖 bug；
- 模型优化 Playbook 入库，明确控制变量顺序、回退线和负结果。

## 三、按成员与工作流

### 3.1 程鹏炜：前端、产品、后端与文档

本周期主要交付：

- **前端体验**：3D 首页鱼形体积展品、登录/上传页 3D 雪山背景、分析等待页、记录脊柱、养殖场 V2、照片工作台、报告中心、石头引导/粒子转场；
- **模型服务与报告**：mask overlay、相对尺寸报告、seg 运行时、3.MP4 证据；
- **认证与修复**：图形验证码/邮箱注册登录、照片追加 bug、默认 seg 模型；
- **规范化**：control 四模块、模型优化 Playbook、PR 模板、报告证据。

### 3.2 刘浩洋：det 与 seg

- det-003~det-009 跨源实验，完成选型 det-008；
- seg 模块从零建立，Fish1 12 类收敛到 10 类，SEG-002 权重/ONNX/模型卡入库；
- SEG-003 裁剪集、SEG-004 全增强两组受控实验，均未超过基线，如实保留负结果；
- 3.MP4 真实视频测试推动运行时切换到 seg-002。

### 3.3 姜瀚镇：cls

- EXP-006 种子方差（0/1/2），确认 +5pp 不是种子波动；
- 修复类别重映射、补分类别阈值/健康映射、固定样例预测、ONNX+模型卡登记；
- 当前无部署权重，下一阶段继续数据与工作点验证。

### 3.4 潘禹恒

- 本周期无独立代码提交和独立证据图片；主要参与 seg/underwater 协作、实验口径和评审。为避免虚报，本文不替其生成“照片”。

## 四、完整证据图片

> 以下按报告分组，覆盖本周期 `docs/reports/` 自动扫描的 96 张唯一证据图片。点击图片可查看原图；原始报告链接在每组标题下。完全重复的 6 条路径已合并，不重复展示。文末另有 4 张手动补充截图。

### 程鹏炜 的证据

#### 工作报告 · 3D 首页鱼形体积散点展品

来源：[2026-12-04-程鹏炜-3D首页鱼形散点展品](<../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/工作报告.md>) · 8 张

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/01-exhibit-grass-carp.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/01-exhibit-grass-carp.png" alt="01 exhibit grass carp" width="320" loading="lazy"></a>

<p><small>01 exhibit grass carp</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/02-exhibit-crucian-carp.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/02-exhibit-crucian-carp.png" alt="02 exhibit crucian carp" width="320" loading="lazy"></a>

<p><small>02 exhibit crucian carp</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/03-exhibit-mandarin-fish.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/03-exhibit-mandarin-fish.png" alt="03 exhibit mandarin fish" width="320" loading="lazy"></a>

<p><small>03 exhibit mandarin fish</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/04-login-after-3-clicks.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/04-login-after-3-clicks.png" alt="04 login after 3 clicks" width="320" loading="lazy"></a>

<p><small>04 login after 3 clicks</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/05-clean-home-load.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/05-clean-home-load.png" alt="05 clean home load" width="320" loading="lazy"></a>

<p><small>05 clean home load</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/06-nav-font-and-fish.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/06-nav-font-and-fish.png" alt="06 nav font and fish" width="320" loading="lazy"></a>

<p><small>06 nav font and fish</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/07-login-3d-snow-bg.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/07-login-3d-snow-bg.png" alt="07 login 3d snow bg" width="320" loading="lazy"></a>

<p><small>07 login 3d snow bg</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/08-upload-3d-snow-bg.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-3D%E9%A6%96%E9%A1%B5%E9%B1%BC%E5%BD%A2%E6%95%A3%E7%82%B9%E5%B1%95%E5%93%81/08-upload-3d-snow-bg.png" alt="08 upload 3d snow bg" width="320" loading="lazy"></a>

<p><small>08 upload 3d snow bg</small></p>

#### 工作报告 · 养殖场 V2 页面 + Python 模型服务联调

来源：[2026-12-04-程鹏炜-养殖场V2页面与模型服务联调](<../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/工作报告.md>) · 11 张

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/01-farms.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/01-farms.png" alt="01 farms" width="320" loading="lazy"></a>

<p><small>01 farms</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/02-farm-detail-summary.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/02-farm-detail-summary.png" alt="02 farm detail summary" width="320" loading="lazy"></a>

<p><small>02 farm detail summary</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/03-farm-advice.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/03-farm-advice.png" alt="03 farm advice" width="320" loading="lazy"></a>

<p><small>03 farm advice</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/04-farm-photos-reports.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/04-farm-photos-reports.png" alt="04 farm photos reports" width="320" loading="lazy"></a>

<p><small>04 farm photos reports</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/05-upload-workspace.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/05-upload-workspace.png" alt="05 upload workspace" width="320" loading="lazy"></a>

<p><small>05 upload workspace</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/06-report-center.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/06-report-center.png" alt="06 report center" width="320" loading="lazy"></a>

<p><small>06 report center</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/07-task-detail-report.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/07-task-detail-report.png" alt="07 task detail report" width="320" loading="lazy"></a>

<p><small>07 task detail report</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/08-profile.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/08-profile.png" alt="08 profile" width="320" loading="lazy"></a>

<p><small>08 profile</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/09-admin-overview.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/09-admin-overview.png" alt="09 admin overview" width="320" loading="lazy"></a>

<p><small>09 admin overview</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/10-home-team-intro.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/10-home-team-intro.png" alt="10 home team intro" width="320" loading="lazy"></a>

<p><small>10 home team intro</small></p>

<a href="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/12-worker-overlay-frame.png"><img src="../reports/2026-12-04-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%85%BB%E6%AE%96%E5%9C%BAV2%E9%A1%B5%E9%9D%A2%E4%B8%8E%E6%A8%A1%E5%9E%8B%E6%9C%8D%E5%8A%A1%E8%81%94%E8%B0%83/12-worker-overlay-frame.png" alt="12 worker overlay frame" width="320" loading="lazy"></a>

<p><small>12 worker overlay frame</small></p>

#### 工作报告 · 分析等待页 + 记录脊柱 + 模型 worker 自动启动

来源：[2026-12-05-程鹏炜-分析等待页与记录脊柱](<../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/工作报告.md>) · 7 张

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/01-upload-page.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/01-upload-page.png" alt="01 upload page" width="320" loading="lazy"></a>

<p><small>01 upload page</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/02-analysis-queued.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/02-analysis-queued.png" alt="02 analysis queued" width="320" loading="lazy"></a>

<p><small>02 analysis queued</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/03-analysis-running.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/03-analysis-running.png" alt="03 analysis running" width="320" loading="lazy"></a>

<p><small>03 analysis running</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/04-analysis-success.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/04-analysis-success.png" alt="04 analysis success" width="320" loading="lazy"></a>

<p><small>04 analysis success</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/05-records-hero.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/05-records-hero.png" alt="05 records hero" width="320" loading="lazy"></a>

<p><small>05 records hero</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/06-records-spine-focus.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/06-records-spine-focus.png" alt="06 records spine focus" width="320" loading="lazy"></a>

<p><small>06 records spine focus</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/07-records-spine-mid.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E5%88%86%E6%9E%90%E7%AD%89%E5%BE%85%E9%A1%B5%E4%B8%8E%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1/07-records-spine-mid.png" alt="07 records spine mid" width="320" loading="lazy"></a>

<p><small>07 records spine mid</small></p>

#### 工作报告：照片批量分析模块（单图/多图/ZIP）

来源：[2026-12-05-程鹏炜-照片批量分析](<../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/工作报告.md>) · 8 张

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-01-photo-workbench.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-01-photo-workbench.png" alt="evidence 01 photo workbench" width="320" loading="lazy"></a>

<p><small>evidence 01 photo workbench</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-02-analysis-waiting.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-02-analysis-waiting.png" alt="evidence 02 analysis waiting" width="320" loading="lazy"></a>

<p><small>evidence 02 analysis waiting</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-03-analysis-success.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-03-analysis-success.png" alt="evidence 03 analysis success" width="320" loading="lazy"></a>

<p><small>evidence 03 analysis success</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-04-task-detail.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-04-task-detail.png" alt="evidence 04 task detail" width="320" loading="lazy"></a>

<p><small>evidence 04 task detail</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-05-photo-gallery.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-05-photo-gallery.png" alt="evidence 05 photo gallery" width="320" loading="lazy"></a>

<p><small>evidence 05 photo gallery</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-06-report.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-06-report.png" alt="evidence 06 report" width="320" loading="lazy"></a>

<p><small>evidence 06 report</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-07-annotated-zip-first.jpg"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-07-annotated-zip-first.jpg" alt="evidence 07 annotated zip first" width="320" loading="lazy"></a>

<p><small>evidence 07 annotated zip first</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-08-no-detection-note.jpg"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%85%A7%E7%89%87%E6%89%B9%E9%87%8F%E5%88%86%E6%9E%90/evidence-08-no-detection-note.jpg" alt="evidence 08 no detection note" width="320" loading="lazy"></a>

<p><small>evidence 08 no detection note</small></p>

#### 工作报告 · 登录/上传页卡片延迟入场与持续微浮动

来源：[2026-12-05-程鹏炜-登录上传卡片动效](<../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%99%BB%E5%BD%95%E4%B8%8A%E4%BC%A0%E5%8D%A1%E7%89%87%E5%8A%A8%E6%95%88/工作报告.md>) · 3 张

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%99%BB%E5%BD%95%E4%B8%8A%E4%BC%A0%E5%8D%A1%E7%89%87%E5%8A%A8%E6%95%88/01-login-bg-card.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%99%BB%E5%BD%95%E4%B8%8A%E4%BC%A0%E5%8D%A1%E7%89%87%E5%8A%A8%E6%95%88/01-login-bg-card.png" alt="01 login bg card" width="320" loading="lazy"></a>

<p><small>01 login bg card</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%99%BB%E5%BD%95%E4%B8%8A%E4%BC%A0%E5%8D%A1%E7%89%87%E5%8A%A8%E6%95%88/02-login-floating.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%99%BB%E5%BD%95%E4%B8%8A%E4%BC%A0%E5%8D%A1%E7%89%87%E5%8A%A8%E6%95%88/02-login-floating.png" alt="02 login floating" width="320" loading="lazy"></a>

<p><small>02 login floating</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%99%BB%E5%BD%95%E4%B8%8A%E4%BC%A0%E5%8D%A1%E7%89%87%E5%8A%A8%E6%95%88/03-upload-bg-cards.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%99%BB%E5%BD%95%E4%B8%8A%E4%BC%A0%E5%8D%A1%E7%89%87%E5%8A%A8%E6%95%88/03-upload-bg-cards.png" alt="03 upload bg cards" width="320" loading="lazy"></a>

<p><small>03 upload bg cards</small></p>

#### 工作报告：石头引导 CLICK HERE 卡通字体与钻石/棒棒糖拆分

来源：[2026-12-05-程鹏炜-石头引导字体与贴纸分类](<../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E5%AD%97%E4%BD%93%E4%B8%8E%E8%B4%B4%E7%BA%B8%E5%88%86%E7%B1%BB/工作报告.md>) · 3 张

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E5%AD%97%E4%BD%93%E4%B8%8E%E8%B4%B4%E7%BA%B8%E5%88%86%E7%B1%BB/evidence-01-before-font-split.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E5%AD%97%E4%BD%93%E4%B8%8E%E8%B4%B4%E7%BA%B8%E5%88%86%E7%B1%BB/evidence-01-before-font-split.png" alt="evidence 01 before font split" width="320" loading="lazy"></a>

<p><small>evidence 01 before font split</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E5%AD%97%E4%BD%93%E4%B8%8E%E8%B4%B4%E7%BA%B8%E5%88%86%E7%B1%BB/evidence-02-first-stone-diamond.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E5%AD%97%E4%BD%93%E4%B8%8E%E8%B4%B4%E7%BA%B8%E5%88%86%E7%B1%BB/evidence-02-first-stone-diamond.png" alt="evidence 02 first stone diamond" width="320" loading="lazy"></a>

<p><small>evidence 02 first stone diamond</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E5%AD%97%E4%BD%93%E4%B8%8E%E8%B4%B4%E7%BA%B8%E5%88%86%E7%B1%BB/evidence-03-second-stone-candy.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E5%AD%97%E4%BD%93%E4%B8%8E%E8%B4%B4%E7%BA%B8%E5%88%86%E7%B1%BB/evidence-03-second-stone-candy.png" alt="evidence 03 second stone candy" width="320" loading="lazy"></a>

<p><small>evidence 03 second stone candy</small></p>

#### 工作报告：石头引导箭头改用下载的 Comic Arrow 素材

来源：[2026-12-05-程鹏炜-石头引导箭头素材替换](<../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E7%AE%AD%E5%A4%B4%E7%B4%A0%E6%9D%90%E6%9B%BF%E6%8D%A2/工作报告.md>) · 2 张

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E7%AE%AD%E5%A4%B4%E7%B4%A0%E6%9D%90%E6%9B%BF%E6%8D%A2/evidence-01-before-self-drawn-arrow.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E7%AE%AD%E5%A4%B4%E7%B4%A0%E6%9D%90%E6%9B%BF%E6%8D%A2/evidence-01-before-self-drawn-arrow.png" alt="evidence 01 before self drawn arrow" width="320" loading="lazy"></a>

<p><small>evidence 01 before self drawn arrow</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E7%AE%AD%E5%A4%B4%E7%B4%A0%E6%9D%90%E6%9B%BF%E6%8D%A2/evidence-03-comic-arrow-asset.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E7%AE%AD%E5%A4%B4%E7%B4%A0%E6%9D%90%E6%9B%BF%E6%8D%A2/evidence-03-comic-arrow-asset.png" alt="evidence 03 comic arrow asset" width="320" loading="lazy"></a>

<p><small>evidence 03 comic arrow asset</small></p>

#### 工作报告：首页石头引导层卡通贴纸与灰白箭头

来源：[2026-12-05-程鹏炜-石头引导贴纸](<../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E8%B4%B4%E7%BA%B8/工作报告.md>) · 1 张

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E8%B4%B4%E7%BA%B8/evidence-01-before-simple-arrow.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E8%B4%B4%E7%BA%B8/evidence-01-before-simple-arrow.png" alt="evidence 01 before simple arrow" width="320" loading="lazy"></a>

<p><small>evidence 01 before simple arrow</small></p>

#### 工作报告：石头点击关闭引导/露出 Close + 三击鱼粒子转场

来源：[2026-12-05-程鹏炜-石头点击关闭与粒子转场](<../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E7%82%B9%E5%87%BB%E5%85%B3%E9%97%AD%E4%B8%8E%E7%B2%92%E5%AD%90%E8%BD%AC%E5%9C%BA/工作报告.md>) · 3 张

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E7%82%B9%E5%87%BB%E5%85%B3%E9%97%AD%E4%B8%8E%E7%B2%92%E5%AD%90%E8%BD%AC%E5%9C%BA/evidence-01-close-visible.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E7%82%B9%E5%87%BB%E5%85%B3%E9%97%AD%E4%B8%8E%E7%B2%92%E5%AD%90%E8%BD%AC%E5%9C%BA/evidence-01-close-visible.png" alt="evidence 01 close visible" width="320" loading="lazy"></a>

<p><small>evidence 01 close visible</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E7%82%B9%E5%87%BB%E5%85%B3%E9%97%AD%E4%B8%8E%E7%B2%92%E5%AD%90%E8%BD%AC%E5%9C%BA/evidence-02-fish-particles.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E7%82%B9%E5%87%BB%E5%85%B3%E9%97%AD%E4%B8%8E%E7%B2%92%E5%AD%90%E8%BD%AC%E5%9C%BA/evidence-02-fish-particles.png" alt="evidence 02 fish particles" width="320" loading="lazy"></a>

<p><small>evidence 02 fish particles</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E7%82%B9%E5%87%BB%E5%85%B3%E9%97%AD%E4%B8%8E%E7%B2%92%E5%AD%90%E8%BD%AC%E5%9C%BA/evidence-03-dissolving-up-right.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E7%82%B9%E5%87%BB%E5%85%B3%E9%97%AD%E4%B8%8E%E7%B2%92%E5%AD%90%E8%BD%AC%E5%9C%BA/evidence-03-dissolving-up-right.png" alt="evidence 03 dissolving up right" width="320" loading="lazy"></a>

<p><small>evidence 03 dissolving up right</small></p>

#### 工作报告 · 记录脊柱 bridge 迁移 TypeScript

来源：[2026-12-05-程鹏炜-记录脊柱Bridge-TS迁移](<../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1Bridge-TS%E8%BF%81%E7%A7%BB/工作报告.md>) · 4 张

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1Bridge-TS%E8%BF%81%E7%A7%BB/01-spine-overview.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1Bridge-TS%E8%BF%81%E7%A7%BB/01-spine-overview.png" alt="01 spine overview" width="320" loading="lazy"></a>

<p><small>01 spine overview</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1Bridge-TS%E8%BF%81%E7%A7%BB/02-spine-video-playing.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1Bridge-TS%E8%BF%81%E7%A7%BB/02-spine-video-playing.png" alt="02 spine video playing" width="320" loading="lazy"></a>

<p><small>02 spine video playing</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1Bridge-TS%E8%BF%81%E7%A7%BB/03-spine-mobile.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1Bridge-TS%E8%BF%81%E7%A7%BB/03-spine-mobile.png" alt="03 spine mobile" width="320" loading="lazy"></a>

<p><small>03 spine mobile</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1Bridge-TS%E8%BF%81%E7%A7%BB/04-no-token-error.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1Bridge-TS%E8%BF%81%E7%A7%BB/04-no-token-error.png" alt="04 no token error" width="320" loading="lazy"></a>

<p><small>04 no token error</small></p>

#### 工作报告 · 记录脊柱移除自定义右上角胶囊

来源：[2026-12-05-程鹏炜-记录脊柱移除自定义右上角](<../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1%E7%A7%BB%E9%99%A4%E8%87%AA%E5%AE%9A%E4%B9%89%E5%8F%B3%E4%B8%8A%E8%A7%92/工作报告.md>) · 1 张

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1%E7%A7%BB%E9%99%A4%E8%87%AA%E5%AE%9A%E4%B9%89%E5%8F%B3%E4%B8%8A%E8%A7%92/01-records-original-nav-scrollbar.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1%E7%A7%BB%E9%99%A4%E8%87%AA%E5%AE%9A%E4%B9%89%E5%8F%B3%E4%B8%8A%E8%A7%92/01-records-original-nav-scrollbar.png" alt="01 records original nav scrollbar" width="320" loading="lazy"></a>

<p><small>01 records original nav scrollbar</small></p>

#### 工作报告 · 记录脊柱改为 activetheory 镜像改造版

来源：[2026-12-05-程鹏炜-记录脊柱镜像改造](<../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1%E9%95%9C%E5%83%8F%E6%94%B9%E9%80%A0/工作报告.md>) · 4 张

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1%E9%95%9C%E5%83%8F%E6%94%B9%E9%80%A0/01-spine-overview.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1%E9%95%9C%E5%83%8F%E6%94%B9%E9%80%A0/01-spine-overview.png" alt="01 spine overview" width="320" loading="lazy"></a>

<p><small>01 spine overview</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1%E9%95%9C%E5%83%8F%E6%94%B9%E9%80%A0/02-spine-scrolled.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1%E9%95%9C%E5%83%8F%E6%94%B9%E9%80%A0/02-spine-scrolled.png" alt="02 spine scrolled" width="320" loading="lazy"></a>

<p><small>02 spine scrolled</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1%E9%95%9C%E5%83%8F%E6%94%B9%E9%80%A0/03-spine-video-playing.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1%E9%95%9C%E5%83%8F%E6%94%B9%E9%80%A0/03-spine-video-playing.png" alt="03 spine video playing" width="320" loading="lazy"></a>

<p><small>03 spine video playing</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1%E9%95%9C%E5%83%8F%E6%94%B9%E9%80%A0/04-mobile.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%AE%B0%E5%BD%95%E8%84%8A%E6%9F%B1%E9%95%9C%E5%83%8F%E6%94%B9%E9%80%A0/04-mobile.png" alt="04 mobile" width="320" loading="lazy"></a>

<p><small>04 mobile</small></p>

#### 工作报告 · 首页三鱼展品、点击鱼群转场、3D 点击箭头

来源：[2026-12-05-程鹏炜-首页三鱼与点击转场](<../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E4%B8%89%E9%B1%BC%E4%B8%8E%E7%82%B9%E5%87%BB%E8%BD%AC%E5%9C%BA/工作报告.md>) · 4 张

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E4%B8%89%E9%B1%BC%E4%B8%8E%E7%82%B9%E5%87%BB%E8%BD%AC%E5%9C%BA/01-shark.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E4%B8%89%E9%B1%BC%E4%B8%8E%E7%82%B9%E5%87%BB%E8%BD%AC%E5%9C%BA/01-shark.png" alt="01 shark" width="320" loading="lazy"></a>

<p><small>01 shark</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E4%B8%89%E9%B1%BC%E4%B8%8E%E7%82%B9%E5%87%BB%E8%BD%AC%E5%9C%BA/02-crucian.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E4%B8%89%E9%B1%BC%E4%B8%8E%E7%82%B9%E5%87%BB%E8%BD%AC%E5%9C%BA/02-crucian.png" alt="02 crucian" width="320" loading="lazy"></a>

<p><small>02 crucian</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E4%B8%89%E9%B1%BC%E4%B8%8E%E7%82%B9%E5%87%BB%E8%BD%AC%E5%9C%BA/03-catfish.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E4%B8%89%E9%B1%BC%E4%B8%8E%E7%82%B9%E5%87%BB%E8%BD%AC%E5%9C%BA/03-catfish.png" alt="03 catfish" width="320" loading="lazy"></a>

<p><small>03 catfish</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E4%B8%89%E9%B1%BC%E4%B8%8E%E7%82%B9%E5%87%BB%E8%BD%AC%E5%9C%BA/04-fish-swarm.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E4%B8%89%E9%B1%BC%E4%B8%8E%E7%82%B9%E5%87%BB%E8%BD%AC%E5%9C%BA/04-fish-swarm.png" alt="04 fish swarm" width="320" loading="lazy"></a>

<p><small>04 fish swarm</small></p>

#### 工作报告 · 首页动态文案下移/放大/加深

来源：[2026-12-05-程鹏炜-首页动态文案调位](<../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E5%8A%A8%E6%80%81%E6%96%87%E6%A1%88%E8%B0%83%E4%BD%8D/工作报告.md>) · 1 张

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E5%8A%A8%E6%80%81%E6%96%87%E6%A1%88%E8%B0%83%E4%BD%8D/01-home-dynamic-text.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E5%8A%A8%E6%80%81%E6%96%87%E6%A1%88%E8%B0%83%E4%BD%8D/01-home-dynamic-text.png" alt="01 home dynamic text" width="320" loading="lazy"></a>

<p><small>01 home dynamic text</small></p>

#### 工作报告：首页最后一屏灰白颗粒鱼群

来源：[2026-12-05-程鹏炜-首页粒子鱼群](<../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E7%B2%92%E5%AD%90%E9%B1%BC%E7%BE%A4/工作报告.md>) · 3 张

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E7%B2%92%E5%AD%90%E9%B1%BC%E7%BE%A4/evidence-01-before-solid-fish.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E7%B2%92%E5%AD%90%E9%B1%BC%E7%BE%A4/evidence-01-before-solid-fish.png" alt="evidence 01 before solid fish" width="320" loading="lazy"></a>

<p><small>evidence 01 before solid fish</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E7%B2%92%E5%AD%90%E9%B1%BC%E7%BE%A4/evidence-02-after-particle-school.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E7%B2%92%E5%AD%90%E9%B1%BC%E7%BE%A4/evidence-02-after-particle-school.png" alt="evidence 02 after particle school" width="320" loading="lazy"></a>

<p><small>evidence 02 after particle school</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E7%B2%92%E5%AD%90%E9%B1%BC%E7%BE%A4/evidence-03-after-particle-school-2.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%A6%96%E9%A1%B5%E7%B2%92%E5%AD%90%E9%B1%BC%E7%BE%A4/evidence-03-after-particle-school-2.png" alt="evidence 03 after particle school 2" width="320" loading="lazy"></a>

<p><small>evidence 03 after particle school 2</small></p>

#### 工作报告：三击鱼粒子转场可见性修复

来源：[2026-12-05-程鹏炜-鱼粒子转场可见性修复](<../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%B1%BC%E7%B2%92%E5%AD%90%E8%BD%AC%E5%9C%BA%E5%8F%AF%E8%A7%81%E6%80%A7%E4%BF%AE%E5%A4%8D/工作报告.md>) · 2 张

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%B1%BC%E7%B2%92%E5%AD%90%E8%BD%AC%E5%9C%BA%E5%8F%AF%E8%A7%81%E6%80%A7%E4%BF%AE%E5%A4%8D/evidence-01-particle-fish.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%B1%BC%E7%B2%92%E5%AD%90%E8%BD%AC%E5%9C%BA%E5%8F%AF%E8%A7%81%E6%80%A7%E4%BF%AE%E5%A4%8D/evidence-01-particle-fish.png" alt="evidence 01 particle fish" width="320" loading="lazy"></a>

<p><small>evidence 01 particle fish</small></p>

<a href="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%B1%BC%E7%B2%92%E5%AD%90%E8%BD%AC%E5%9C%BA%E5%8F%AF%E8%A7%81%E6%80%A7%E4%BF%AE%E5%A4%8D/evidence-02-drift-up-right.png"><img src="../reports/2026-12-05-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%B1%BC%E7%B2%92%E5%AD%90%E8%BD%AC%E5%9C%BA%E5%8F%AF%E8%A7%81%E6%80%A7%E4%BF%AE%E5%A4%8D/evidence-02-drift-up-right.png" alt="evidence 02 drift up right" width="320" loading="lazy"></a>

<p><small>evidence 02 drift up right</small></p>

#### 工作报告：工作台返回首页全屏修复 + 石头引导按块保留

来源：[2026-12-06-程鹏炜-返回首页全屏与石头引导保留](<../reports/2026-12-06-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%BF%94%E5%9B%9E%E9%A6%96%E9%A1%B5%E5%85%A8%E5%B1%8F%E4%B8%8E%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E4%BF%9D%E7%95%99/工作报告.md>) · 2 张

<a href="../reports/2026-12-06-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%BF%94%E5%9B%9E%E9%A6%96%E9%A1%B5%E5%85%A8%E5%B1%8F%E4%B8%8E%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E4%BF%9D%E7%95%99/evidence-01-home-fullscreen.png"><img src="../reports/2026-12-06-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%BF%94%E5%9B%9E%E9%A6%96%E9%A1%B5%E5%85%A8%E5%B1%8F%E4%B8%8E%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E4%BF%9D%E7%95%99/evidence-01-home-fullscreen.png" alt="evidence 01 home fullscreen" width="320" loading="lazy"></a>

<p><small>evidence 01 home fullscreen</small></p>

<a href="../reports/2026-12-06-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%BF%94%E5%9B%9E%E9%A6%96%E9%A1%B5%E5%85%A8%E5%B1%8F%E4%B8%8E%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E4%BF%9D%E7%95%99/evidence-02-second-stone-hints-kept.png"><img src="../reports/2026-12-06-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E8%BF%94%E5%9B%9E%E9%A6%96%E9%A1%B5%E5%85%A8%E5%B1%8F%E4%B8%8E%E7%9F%B3%E5%A4%B4%E5%BC%95%E5%AF%BC%E4%BF%9D%E7%95%99/evidence-02-second-stone-hints-kept.png" alt="evidence 02 second stone hints kept" width="320" loading="lazy"></a>

<p><small>evidence 02 second stone hints kept</small></p>

#### 工作报告：三击鱼粒子对比度与右上漂移加强

来源：[2026-12-06-程鹏炜-鱼粒子对比度与右上漂移加强](<../reports/2026-12-06-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%B1%BC%E7%B2%92%E5%AD%90%E5%AF%B9%E6%AF%94%E5%BA%A6%E4%B8%8E%E5%8F%B3%E4%B8%8A%E6%BC%82%E7%A7%BB%E5%8A%A0%E5%BC%BA/工作报告.md>) · 3 张

<a href="../reports/2026-12-06-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%B1%BC%E7%B2%92%E5%AD%90%E5%AF%B9%E6%AF%94%E5%BA%A6%E4%B8%8E%E5%8F%B3%E4%B8%8A%E6%BC%82%E7%A7%BB%E5%8A%A0%E5%BC%BA/evidence-01-fish-particle-hold.png"><img src="../reports/2026-12-06-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%B1%BC%E7%B2%92%E5%AD%90%E5%AF%B9%E6%AF%94%E5%BA%A6%E4%B8%8E%E5%8F%B3%E4%B8%8A%E6%BC%82%E7%A7%BB%E5%8A%A0%E5%BC%BA/evidence-01-fish-particle-hold.png" alt="evidence 01 fish particle hold" width="320" loading="lazy"></a>

<p><small>evidence 01 fish particle hold</small></p>

<a href="../reports/2026-12-06-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%B1%BC%E7%B2%92%E5%AD%90%E5%AF%B9%E6%AF%94%E5%BA%A6%E4%B8%8E%E5%8F%B3%E4%B8%8A%E6%BC%82%E7%A7%BB%E5%8A%A0%E5%BC%BA/evidence-02-drift-up-right.png"><img src="../reports/2026-12-06-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%B1%BC%E7%B2%92%E5%AD%90%E5%AF%B9%E6%AF%94%E5%BA%A6%E4%B8%8E%E5%8F%B3%E4%B8%8A%E6%BC%82%E7%A7%BB%E5%8A%A0%E5%BC%BA/evidence-02-drift-up-right.png" alt="evidence 02 drift up right" width="320" loading="lazy"></a>

<p><small>evidence 02 drift up right</small></p>

<a href="../reports/2026-12-06-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%B1%BC%E7%B2%92%E5%AD%90%E5%AF%B9%E6%AF%94%E5%BA%A6%E4%B8%8E%E5%8F%B3%E4%B8%8A%E6%BC%82%E7%A7%BB%E5%8A%A0%E5%BC%BA/evidence-03-drift-late.png"><img src="../reports/2026-12-06-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E9%B1%BC%E7%B2%92%E5%AD%90%E5%AF%B9%E6%AF%94%E5%BA%A6%E4%B8%8E%E5%8F%B3%E4%B8%8A%E6%BC%82%E7%A7%BB%E5%8A%A0%E5%BC%BA/evidence-03-drift-late.png" alt="evidence 03 drift late" width="320" loading="lazy"></a>

<p><small>evidence 03 drift late</small></p>

#### 工作报告：control 模块与 seg 能力同步

来源：[2026-12-07-程鹏炜-control模块seg同步](<../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-control%E6%A8%A1%E5%9D%97seg%E5%90%8C%E6%AD%A5/工作报告.md>) · 1 张

<a href="../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-control%E6%A8%A1%E5%9D%97seg%E5%90%8C%E6%AD%A5/evidence-01-control-modules.png"><img src="../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-control%E6%A8%A1%E5%9D%97seg%E5%90%8C%E6%AD%A5/evidence-01-control-modules.png" alt="evidence 01 control modules" width="320" loading="lazy"></a>

<p><small>evidence 01 control modules</small></p>

#### 工作报告：seg 权重接入后端，上传视频改为实例分割

来源：[2026-12-07-程鹏炜-seg后端接入与上传视频测试](<../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-seg%E5%90%8E%E7%AB%AF%E6%8E%A5%E5%85%A5%E4%B8%8E%E4%B8%8A%E4%BC%A0%E8%A7%86%E9%A2%91%E6%B5%8B%E8%AF%95/工作报告.md>) · 3 张

<a href="../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-seg%E5%90%8E%E7%AB%AF%E6%8E%A5%E5%85%A5%E4%B8%8E%E4%B8%8A%E4%BC%A0%E8%A7%86%E9%A2%91%E6%B5%8B%E8%AF%95/evidence-01-processing-3mp4.png"><img src="../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-seg%E5%90%8E%E7%AB%AF%E6%8E%A5%E5%85%A5%E4%B8%8E%E4%B8%8A%E4%BC%A0%E8%A7%86%E9%A2%91%E6%B5%8B%E8%AF%95/evidence-01-processing-3mp4.png" alt="evidence 01 processing 3mp4" width="320" loading="lazy"></a>

<p><small>evidence 01 processing 3mp4</small></p>

<a href="../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-seg%E5%90%8E%E7%AB%AF%E6%8E%A5%E5%85%A5%E4%B8%8E%E4%B8%8A%E4%BC%A0%E8%A7%86%E9%A2%91%E6%B5%8B%E8%AF%95/evidence-02-result-frame-3mp4.png"><img src="../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-seg%E5%90%8E%E7%AB%AF%E6%8E%A5%E5%85%A5%E4%B8%8E%E4%B8%8A%E4%BC%A0%E8%A7%86%E9%A2%91%E6%B5%8B%E8%AF%95/evidence-02-result-frame-3mp4.png" alt="evidence 02 result frame 3mp4" width="320" loading="lazy"></a>

<p><small>evidence 02 result frame 3mp4</small></p>

<a href="../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-seg%E5%90%8E%E7%AB%AF%E6%8E%A5%E5%85%A5%E4%B8%8E%E4%B8%8A%E4%BC%A0%E8%A7%86%E9%A2%91%E6%B5%8B%E8%AF%95/evidence-03-records-result-3mp4.png"><img src="../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-seg%E5%90%8E%E7%AB%AF%E6%8E%A5%E5%85%A5%E4%B8%8E%E4%B8%8A%E4%BC%A0%E8%A7%86%E9%A2%91%E6%B5%8B%E8%AF%95/evidence-03-records-result-3mp4.png" alt="evidence 03 records result 3mp4" width="320" loading="lazy"></a>

<p><small>evidence 03 records result 3mp4</small></p>

#### 工作报告：报告相对尺寸/分类尺寸明细 + 分割能力说明更新

来源：[2026-12-07-程鹏炜-报告相对尺寸与分割能力更新](<../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E6%8A%A5%E5%91%8A%E7%9B%B8%E5%AF%B9%E5%B0%BA%E5%AF%B8%E4%B8%8E%E5%88%86%E5%89%B2%E8%83%BD%E5%8A%9B%E6%9B%B4%E6%96%B0/工作报告.md>) · 1 张

<a href="../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E6%8A%A5%E5%91%8A%E7%9B%B8%E5%AF%B9%E5%B0%BA%E5%AF%B8%E4%B8%8E%E5%88%86%E5%89%B2%E8%83%BD%E5%8A%9B%E6%9B%B4%E6%96%B0/evidence-01-report-size-detail.png"><img src="../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E6%8A%A5%E5%91%8A%E7%9B%B8%E5%AF%B9%E5%B0%BA%E5%AF%B8%E4%B8%8E%E5%88%86%E5%89%B2%E8%83%BD%E5%8A%9B%E6%9B%B4%E6%96%B0/evidence-01-report-size-detail.png" alt="evidence 01 report size detail" width="320" loading="lazy"></a>

<p><small>evidence 01 report size detail</small></p>

#### 工作报告：石头项目页 website 外链被 iframe 拦截修复

来源：[2026-12-07-程鹏炜-石头项目Website外链修复](<../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E9%A1%B9%E7%9B%AEWebsite%E5%A4%96%E9%93%BE%E4%BF%AE%E5%A4%8D/工作报告.md>) · 1 张

<a href="../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E9%A1%B9%E7%9B%AEWebsite%E5%A4%96%E9%93%BE%E4%BF%AE%E5%A4%8D/evidence-01-project-website-link.png"><img src="../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%9F%B3%E5%A4%B4%E9%A1%B9%E7%9B%AEWebsite%E5%A4%96%E9%93%BE%E4%BF%AE%E5%A4%8D/evidence-01-project-website-link.png" alt="evidence 01 project website link" width="320" loading="lazy"></a>

<p><small>evidence 01 project website link</small></p>

#### 工作报告：结果视频改为分割掩码 + 鱼种标签

来源：[2026-12-07-程鹏炜-结果视频分割掩码展示](<../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%BB%93%E6%9E%9C%E8%A7%86%E9%A2%91%E5%88%86%E5%89%B2%E6%8E%A9%E7%A0%81%E5%B1%95%E7%A4%BA/工作报告.md>) · 1 张

<a href="../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%BB%93%E6%9E%9C%E8%A7%86%E9%A2%91%E5%88%86%E5%89%B2%E6%8E%A9%E7%A0%81%E5%B1%95%E7%A4%BA/evidence-01-mask-overlay-sample.png"><img src="../reports/2026-12-07-%E7%A8%8B%E9%B9%8F%E7%82%9C-%E7%BB%93%E6%9E%9C%E8%A7%86%E9%A2%91%E5%88%86%E5%89%B2%E6%8E%A9%E7%A0%81%E5%B1%95%E7%A4%BA/evidence-01-mask-overlay-sample.png" alt="evidence 01 mask overlay sample" width="320" loading="lazy"></a>

<p><small>evidence 01 mask overlay sample</small></p>

### 刘浩洋 的证据

#### 检测跨源泛化：预训练初始化与模型容量（DET-004 ~ DET-009）工作报告

来源：[2026-12-05-刘浩洋-检测跨源泛化-预训练与容量](<../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/工作报告.md>) · 11 张

<a href="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-01-det-008-training-curves.png"><img src="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-01-det-008-training-curves.png" alt="evidence 01 det 008 training curves" width="320" loading="lazy"></a>

<p><small>evidence 01 det 008 training curves</small></p>

<a href="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-02-cross-source-pr-curve.png"><img src="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-02-cross-source-pr-curve.png" alt="evidence 02 cross source pr curve" width="320" loading="lazy"></a>

<p><small>evidence 02 cross source pr curve</small></p>

<a href="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-03-cross-source-confusion.png"><img src="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-03-cross-source-confusion.png" alt="evidence 03 cross source confusion" width="320" loading="lazy"></a>

<p><small>evidence 03 cross source confusion</small></p>

<a href="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-04-det-007-training-curves.png"><img src="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-04-det-007-training-curves.png" alt="evidence 04 det 007 training curves" width="320" loading="lazy"></a>

<p><small>evidence 04 det 007 training curves</small></p>

<a href="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-05-det-005-training-curves.png"><img src="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-05-det-005-training-curves.png" alt="evidence 05 det 005 training curves" width="320" loading="lazy"></a>

<p><small>evidence 05 det 005 training curves</small></p>

<a href="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-06-det-009-training-curves.png"><img src="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-06-det-009-training-curves.png" alt="evidence 06 det 009 training curves" width="320" loading="lazy"></a>

<p><small>evidence 06 det 009 training curves</small></p>

<a href="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-07-det-009-cross-source-pr.png"><img src="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-07-det-009-cross-source-pr.png" alt="evidence 07 det 009 cross source pr" width="320" loading="lazy"></a>

<p><small>evidence 07 det 009 cross source pr</small></p>

<a href="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-08-cross-source-map50.png"><img src="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-08-cross-source-map50.png" alt="evidence 08 cross source map50" width="320" loading="lazy"></a>

<p><small>evidence 08 cross source map50</small></p>

<a href="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-09-cross-source-map50-95.png"><img src="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-09-cross-source-map50-95.png" alt="evidence 09 cross source map50 95" width="320" loading="lazy"></a>

<p><small>evidence 09 cross source map50 95</small></p>

<a href="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-10-training-time.png"><img src="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-10-training-time.png" alt="evidence 10 training time" width="320" loading="lazy"></a>

<p><small>evidence 10 training time</small></p>

<a href="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-11-per-class-heatmap.png"><img src="../reports/2026-12-05-%E5%88%98%E6%B5%A9%E6%B4%8B-%E6%A3%80%E6%B5%8B%E8%B7%A8%E6%BA%90%E6%B3%9B%E5%8C%96-%E9%A2%84%E8%AE%AD%E7%BB%83%E4%B8%8E%E5%AE%B9%E9%87%8F/evidence-11-per-class-heatmap.png" alt="evidence 11 per class heatmap" width="320" loading="lazy"></a>

<p><small>evidence 11 per class heatmap</small></p>

#### 工作报告：新增十二类鱼种实例分割模块 seg

来源：[2026-12-07-刘浩洋-十二类鱼种实例分割seg模块](<../reports/2026-12-07-%E5%88%98%E6%B5%A9%E6%B4%8B-%E5%8D%81%E4%BA%8C%E7%B1%BB%E9%B1%BC%E7%A7%8D%E5%AE%9E%E4%BE%8B%E5%88%86%E5%89%B2seg%E6%A8%A1%E5%9D%97/工作报告.md>) · 1 张

<a href="../reports/2026-12-07-%E5%88%98%E6%B5%A9%E6%B4%8B-%E5%8D%81%E4%BA%8C%E7%B1%BB%E9%B1%BC%E7%A7%8D%E5%AE%9E%E4%BE%8B%E5%88%86%E5%89%B2seg%E6%A8%A1%E5%9D%97/evidence-01-fish12-seg-samples.png"><img src="../reports/2026-12-07-%E5%88%98%E6%B5%A9%E6%B4%8B-%E5%8D%81%E4%BA%8C%E7%B1%BB%E9%B1%BC%E7%A7%8D%E5%AE%9E%E4%BE%8B%E5%88%86%E5%89%B2seg%E6%A8%A1%E5%9D%97/evidence-01-fish12-seg-samples.png" alt="evidence 01 fish12 seg samples" width="320" loading="lazy"></a>

<p><small>evidence 01 fish12 seg samples</small></p>

#### 工作报告：十类分割基线 + 裁剪数据集与增强开关准备

来源：[2026-12-08-刘浩洋-分割基线与增强准备](<../reports/2026-12-08-%E5%88%98%E6%B5%A9%E6%B4%8B-%E5%88%86%E5%89%B2%E5%9F%BA%E7%BA%BF%E4%B8%8E%E5%A2%9E%E5%BC%BA%E5%87%86%E5%A4%87/工作报告.md>) · 4 张

<a href="../reports/2026-12-08-%E5%88%98%E6%B5%A9%E6%B4%8B-%E5%88%86%E5%89%B2%E5%9F%BA%E7%BA%BF%E4%B8%8E%E5%A2%9E%E5%BC%BA%E5%87%86%E5%A4%87/evidence-01-%E6%8C%87%E6%A0%87%E8%A1%A8.png"><img src="../reports/2026-12-08-%E5%88%98%E6%B5%A9%E6%B4%8B-%E5%88%86%E5%89%B2%E5%9F%BA%E7%BA%BF%E4%B8%8E%E5%A2%9E%E5%BC%BA%E5%87%86%E5%A4%87/evidence-01-%E6%8C%87%E6%A0%87%E8%A1%A8.png" alt="evidence 01 指标表" width="320" loading="lazy"></a>

<p><small>evidence 01 指标表</small></p>

<a href="../reports/2026-12-08-%E5%88%98%E6%B5%A9%E6%B4%8B-%E5%88%86%E5%89%B2%E5%9F%BA%E7%BA%BF%E4%B8%8E%E5%A2%9E%E5%BC%BA%E5%87%86%E5%A4%87/evidence-02-%E8%A3%81%E5%89%AA%E5%AF%B9%E6%AF%94.png"><img src="../reports/2026-12-08-%E5%88%98%E6%B5%A9%E6%B4%8B-%E5%88%86%E5%89%B2%E5%9F%BA%E7%BA%BF%E4%B8%8E%E5%A2%9E%E5%BC%BA%E5%87%86%E5%A4%87/evidence-02-%E8%A3%81%E5%89%AA%E5%AF%B9%E6%AF%94.png" alt="evidence 02 裁剪对比" width="320" loading="lazy"></a>

<p><small>evidence 02 裁剪对比</small></p>

<a href="../reports/2026-12-08-%E5%88%98%E6%B5%A9%E6%B4%8B-%E5%88%86%E5%89%B2%E5%9F%BA%E7%BA%BF%E4%B8%8E%E5%A2%9E%E5%BC%BA%E5%87%86%E5%A4%87/evidence-03-mask%E9%A2%84%E6%B5%8B%E6%A0%B7%E4%BE%8B.jpg"><img src="../reports/2026-12-08-%E5%88%98%E6%B5%A9%E6%B4%8B-%E5%88%86%E5%89%B2%E5%9F%BA%E7%BA%BF%E4%B8%8E%E5%A2%9E%E5%BC%BA%E5%87%86%E5%A4%87/evidence-03-mask%E9%A2%84%E6%B5%8B%E6%A0%B7%E4%BE%8B.jpg" alt="evidence 03 mask预测样例" width="320" loading="lazy"></a>

<p><small>evidence 03 mask预测样例</small></p>

<a href="../reports/2026-12-08-%E5%88%98%E6%B5%A9%E6%B4%8B-%E5%88%86%E5%89%B2%E5%9F%BA%E7%BA%BF%E4%B8%8E%E5%A2%9E%E5%BC%BA%E5%87%86%E5%A4%87/evidence-04-%E6%B7%B7%E6%B7%86%E7%9F%A9%E9%98%B5.png"><img src="../reports/2026-12-08-%E5%88%98%E6%B5%A9%E6%B4%8B-%E5%88%86%E5%89%B2%E5%9F%BA%E7%BA%BF%E4%B8%8E%E5%A2%9E%E5%BC%BA%E5%87%86%E5%A4%87/evidence-04-%E6%B7%B7%E6%B7%86%E7%9F%A9%E9%98%B5.png" alt="evidence 04 混淆矩阵" width="320" loading="lazy"></a>

<p><small>evidence 04 混淆矩阵</small></p>

#### 工作报告：裁剪数据集与全增强两组对照实验

来源：[2026-12-08-刘浩洋-裁剪与全增强实验](<../reports/2026-12-08-%E5%88%98%E6%B5%A9%E6%B4%8B-%E8%A3%81%E5%89%AA%E4%B8%8E%E5%85%A8%E5%A2%9E%E5%BC%BA%E5%AE%9E%E9%AA%8C/工作报告.md>) · 1 张

<a href="../reports/2026-12-08-%E5%88%98%E6%B5%A9%E6%B4%8B-%E8%A3%81%E5%89%AA%E4%B8%8E%E5%85%A8%E5%A2%9E%E5%BC%BA%E5%AE%9E%E9%AA%8C/evidence-01-%E5%AF%B9%E6%AF%94%E8%A1%A8.png"><img src="../reports/2026-12-08-%E5%88%98%E6%B5%A9%E6%B4%8B-%E8%A3%81%E5%89%AA%E4%B8%8E%E5%85%A8%E5%A2%9E%E5%BC%BA%E5%AE%9E%E9%AA%8C/evidence-01-%E5%AF%B9%E6%AF%94%E8%A1%A8.png" alt="evidence 01 对比表" width="320" loading="lazy"></a>

<p><small>evidence 01 对比表</small></p>

### 姜瀚镇 的证据

#### 工作报告：EXP-006 种子方差（同划分、40 epoch、种子 0/1/2）

来源：[2026-12-06-姜瀚镇-EXP-006种子方差](<../reports/2026-12-06-%E5%A7%9C%E7%80%9A%E9%95%87-EXP-006%E7%A7%8D%E5%AD%90%E6%96%B9%E5%B7%AE/工作报告.md>) · 2 张

<a href="../reports/2026-12-06-%E5%A7%9C%E7%80%9A%E9%95%87-EXP-006%E7%A7%8D%E5%AD%90%E6%96%B9%E5%B7%AE/evidence-01-exp006-curves-val.png"><img src="../reports/2026-12-06-%E5%A7%9C%E7%80%9A%E9%95%87-EXP-006%E7%A7%8D%E5%AD%90%E6%96%B9%E5%B7%AE/evidence-01-exp006-curves-val.png" alt="evidence 01 exp006 curves val" width="320" loading="lazy"></a>

<p><small>evidence 01 exp006 curves val</small></p>

<a href="../reports/2026-12-06-%E5%A7%9C%E7%80%9A%E9%95%87-EXP-006%E7%A7%8D%E5%AD%90%E6%96%B9%E5%B7%AE/evidence-02-exp006-curves-test.png"><img src="../reports/2026-12-06-%E5%A7%9C%E7%80%9A%E9%95%87-EXP-006%E7%A7%8D%E5%AD%90%E6%96%B9%E5%B7%AE/evidence-02-exp006-curves-test.png" alt="evidence 02 exp006 curves test" width="320" loading="lazy"></a>

<p><small>evidence 02 exp006 curves test</small></p>

### 手动补充截图（2026-12-08，4 张）

> 这 4 张是用户今天手动放进 `docs/images-blog` 的最新截图，已复制到本报告 `images/`。
> 截图内容反映的是 12-04/12-07 前后的开发与调试现场，作为周报补充证据，不重复计入上面的 96 张自动扫描图。

<a href="images/%E8%A1%A5%E5%85%85-%E5%A4%84%E7%90%86%E7%AD%89%E5%BE%85%E7%AA%97%E5%8F%A3.png"><img src="images/%E8%A1%A5%E5%85%85-%E5%A4%84%E7%90%86%E7%AD%89%E5%BE%85%E7%AA%97%E5%8F%A3.png" alt="处理等待窗口" width="420" loading="lazy"></a>

<p><small>处理等待窗口：3.MP4 分析中，15%、39/448 帧、已用时 58 秒，模型 seg-002-fish10:v0.1</small></p>

<a href="images/%E8%A1%A5%E5%85%85-18%E4%B8%87%E8%A1%8C%E6%8F%90%E4%BA%A4.png"><img src="images/%E8%A1%A5%E5%85%85-18%E4%B8%87%E8%A1%8C%E6%8F%90%E4%BA%A4.png" alt="18万行提交/PR记录" width="420" loading="lazy"></a>

<p><small>PR 记录：3D 首页鱼形体积展品，+172,809 / -156 行，151 个文件</small></p>

<a href="images/%E8%A1%A5%E5%85%85-%E8%B0%83%E8%AF%95%E9%A1%B5%E9%9D%A2%E4%BB%A3%E7%A0%81.png"><img src="images/%E8%A1%A5%E5%85%85-%E8%B0%83%E8%AF%95%E9%A1%B5%E9%9D%A2%E4%BB%A3%E7%A0%81.png" alt="调试页面代码" width="420" loading="lazy"></a>

<p><small>调试页面：首页 3D igloo/粒子资源加载与 DevTools 网络面板</small></p>

<a href="images/%E8%A1%A5%E5%85%85-%E6%8A%A5%E9%94%99.png"><img src="images/%E8%A1%A5%E5%85%85-%E6%8A%A5%E9%94%99.png" alt="报错" width="420" loading="lazy"></a>

<p><small>报错：首页 3D 资源 404（shattered_ring 贴图缺失）排查现场</small></p>

---

## 五、风险与待办

- **seg 真实域**：3.MP4 类别塌缩/漏检明显，SEG-003/004 均未证明有效；需补真实水下数据、混合尺度、copy_paste 和分类 ROI，不能把同源 test 0.871 当生产质量。
- **det 弱类**：草鱼/鲢鱼/鲶鱼跨源指标低，需补真实场数据，单靠模型结构/超参边际收益低。
- **cls 部署**：本周期无可部署 cls 权重；分类别阈值/健康映射已交接，但仍需固定样例和跨池验证。
- **认证**：图形验证码/邮箱流程已实现并本地跑通；真实 SMTP 未验收，验证码存储为单实例内存，多实例部署需 Redis/DB。
- **前端**：3D 首页/脊柱/贴纸等大量交互改动已完成；后续注意首页性能和移动端。
- **评估统计**：det 多数实验为单 seed；seg 已量化噪声（mask mAP50 ±0.02）；后续实验必须多 seed，不以单次小波动为结论。

## 六、下周建议

1. 按优化 Playbook 执行：真实水下 domain test → 真实数据微调 → 多鱼增强 → seg/分类 ROI；
2. 先做平躺鱼方向分层混淆矩阵，再决定方向归一化/TTA 和是否补平躺训练样本；
3. det 弱类补数据，不先换更大模型；
4. 配置真实 SMTP，完成邮箱注册/登录生产验收；
5. 把 3.MP4 的错误分析反馈到数据集构建和分类器，不只看总体 mAP。
