# 鱼类与死鱼标注规范 v0.1（草案）

- 版本：v0.1（草案，待模型三人组确认后转正式）
- 负责人：潘禹恒
- 更新日期：2026-11-30
- 关联文档：`docs/requirements/product-requirements.md`（FR-04、FR-05、§9）、`docs/design/technical-design.md`（§3.3、§4.2、§6.1）、`docs/datasets/dead-fish-dataset-selection.md`

## 1. 目的与范围

本规范定义三项内容：类别字典、标注字段与坐标/时间口径、数据划分与质检规则。目标是让**训练标签 → 结构化结果 → 报告统计**三者能逐字段对上，避免出现"报告里的死鱼数无法从上一次标注复现"的情况。

本期不做：

- 不做鱼种细分（首批鱼种类别见 PRD §9 待确认，确认后另立 v0.2）。
- 不做厘米级真实尺寸；无标定时只输出像素或相对大小。
- 不做兽医级病理分类；`SUSPECTED_DEAD` 只表示视频表现，不是诊断结论。

## 2. 类别字典

| 代码 | 中文名 | 定义 | 典型表现 | 是否计入 `deadFishCount` |
|---|---|---|---|---|
| `LIVE` | 活鱼 | 姿态与运动符合正常活动 | 主动游动、鳍部摆动、对刺激有反应 | 否 |
| `SUSPECTED_DEAD` | 疑似死亡 | 满足持续时间与姿态两条规则，且人工可见姿态 | 持续静止、侧翻或腹部朝上、漂浮、随水流被动移动 | 是（报告文案必须写"疑似"） |
| `UNCERTAIN` | 不确定 | 遮挡、模糊、轨迹过短，标注人无法判断 | 遮挡面积过半、水下浑浊、出画入画 | 否（用于低置信度告警和人工复核集） |

判定优先级：**可见性 → 持续性 → 姿态**。三条规则结论冲突时一律取 `UNCERTAIN`，不猜。

允许的阈值（`annotation-spec-v0.1` 常量，待确认）：

```text
SUSPECTED_DEAD_MIN_DURATION_MS = 3000   # 持续静止的最小时长
MIN_TRACK_LEN_FRAMES           = 10     # 轨迹短于此长度不给健康判断
OCCLUSION_MAX_RATIO            = 0.5    # 遮挡比例超过此值判 UNCERTAIN
```

禁止事项：

- 静止不等于死亡；被遮挡不等于死亡；跟踪丢失不等于死亡。
- 不得用模型预测结果反推标注（循环论证），死鱼标签必须写清人工确认方式。
- `UNCERTAIN` 不得被强行并入 `LIVE` 或 `SUSPECTED_DEAD`。

## 3. 标注字段

导出为 JSON Lines，一行一个对象，字段名与 `technical-design.md` 的结果契约保持一致：

```json
{"videoId":"v_001","frameIndex":1250,"timestampMs":50000,"trackId":"t_007",
 "className":"fish","bbox":[412.5,208.0,486.5,332.5],"visibility":"partial",
 "occlusion":0.18,"healthStatus":"SUSPECTED_DEAD","annotator":"panyuheng",
 "reviewStatus":"PENDING","note":"侧翻静止，待第二人复核"}
```

| 字段 | 类型 | 说明 |
|---|---|---|
| `videoId` | string | 与 `video_asset.id` 对齐 |
| `frameIndex` | int | 仅供调试；**不作为时间依据** |
| `timestampMs` | int | 媒体真实时间戳（PTS），可变帧率必须取容器时间戳，禁止用 `frameIndex / fps` 推算 |
| `trackId` | string | 视频内唯一，跨帧一致；轨迹断开后不得复用旧 ID |
| `className` | string | v0.1 固定为 `fish`，鱼种细分留待 v0.2 |
| `bbox` | float[4] | 图像像素坐标，左上原点、x 向右、y 向下，保留 1 位小数；不写归一化，由导出脚本统一转换 |
| `visibility` | enum | `full` / `partial` / `occluded` |
| `occlusion` | float | 遮挡面积比例 0~1 |
| `healthStatus` | enum | `LIVE` / `SUSPECTED_DEAD` / `UNCERTAIN` |
| `annotator` | string | 标注人 |
| `reviewStatus` | enum | `PENDING` / `CONFIRMED` / `REJECTED`，只有 `CONFIRMED` 才可作为确认死亡样本 |
| `note` | string | 判定依据，写"什么条件让它被判成这个状态" |

**检测类别与健康状态分列**：`className` 描述"这是不是鱼"，`healthStatus` 描述"这条鱼什么状态"。本规范建议导出到 `model_version.classes` 时记为 `["fish"]`，健康状态由 `health` 模块单独输出——这与 `technical-design.md` §5.2 示例中的 `["species-a","species-b","suspected-dead"]` 混列写法不一致，列入 §9 待确认。

## 4. 死鱼判定流程

1. 标注人先框选并给轨迹编号，不在只有一个静止帧的情况下判定状态。
2. 计算该轨迹的持续静止时长与姿态特征，与 §2 阈值比较。
3. 满足阈值且姿态可见 → 置 `SUSPECTED_DEAD`，`reviewStatus=PENDING`，并在 `note` 写判定依据。
4. 由第二人复核后改为 `CONFIRMED`；未复核的样本不进入确认死亡统计。
5. 报告首版只显示"疑似/待复核"文案，与本流程一致；不把 `PENDING` 样本直接称作死亡。
6. 任一条不满足 → `UNCERTAIN`，进入人工复核集与低置信度告警统计。

## 5. 数据划分

- 分组键：自采数据用 `videoId`；RAS-MortDB 用 `shootDate + batch`（同一 RAS、90 天采集，按日/批次分组）。
- 比例：按组切分 train : val : test ≈ 7 : 1.5 : 1.5，**不按帧切分**。
- 防泄漏：同一视频的相邻帧、同一池塘同一天的画面不得跨集合。
- 测试集冻结：只在实验结束后评估一次；调阈值、选模型只用验证集。
- 划分结果登记在 `docs/datasets/manifests/dataset-v0.1.yaml` 的 `split` 段，文件清单与帧哈希由导出脚本生成后补入。

## 6. 质检清单

| 检查项 | 方法 | 通过标准 |
|---|---|---|
| 近重复与相邻帧泄漏 | 感知哈希 + `videoId` 分组交叉校验 | 跨集合重复 0 例 |
| 标签越界 | 坐标须落在 `[0,W]×[0,H]` | 越界 0 例 |
| 空标注 | 逐帧扫描 | 空帧单独归档，不静默丢弃 |
| 类别拼写 | 枚举校验 | 非法值 0 例 |
| 死鱼/活鱼冲突 | 同一 `trackId` 状态跳变统计 | 逐条记录并复核 |
| 轨迹 ID 冲突 | 同帧同 ID 出现多框 | 0 例 |
| 分布均衡 | 按场景、光照、浑浊度统计 | 死鱼样本不集中于单一场景或角度 |

以上检查生成统计后写入数据集版本清单，不覆盖上一版。

## 7. 版本与登记

- 任一规则的实质修改（阈值、类别、字段）升 minor 版本，并在清单的 `changelog` 写明变更原因。
- 原始数据、视频、权重不入 Git；只登记来源、许可证、下载日期、文件哈希、样本数与划分规则。
- 标注工具与导出脚本的版本一并记录，保证"同一份原始数据能导出同一份标签"。

## 8. 与需求/设计的一致性映射

| 报告字段（PRD FR-05） | 结构化结果字段（design §4.2） | 标注侧来源 |
|---|---|---|
| 平均当前帧鱼数 | `report.currentCountMean` | 逐帧 `bbox` 计数求均值 |
| 检测到的轨迹数 | `report.uniqueTrackCount` | `trackId` 去重 |
| 死鱼数量 | `report.deadFishCount` | `healthStatus=SUSPECTED_DEAD` 且达阈值的轨迹数 |
| 大小分布 | `summary.size{unit,mean,p50,p90}` | `bbox` 像素面积/长度；无标定 `unit=pixel` 或 `relative` |
| 健康统计 | `summary.health[{status,count,confidenceMean}]` | `healthStatus` 聚合 |
| 风险与复核时段 | `warnings[]`、`events[{type,startMs,endMs,reviewStatus}]` | `UNCERTAIN` 比例、低置信度连续区间 |

## 9. 待确认事项

1. 首批识别的鱼种类别清单（PRD §9）——确认后升 v0.2。
2. `SUSPECTED_DEAD_MIN_DURATION_MS = 3000` 是否适配实际养殖场水流速度，需姜瀚镇结合增强实验给结论。
3. `model_version.classes` 是否应包含健康状态（设计示例包含，本规范建议分开），需与刘浩洋、程鹏炜对齐后统一。
4. 是否存在相机标定参数；没有则 `sizeUnit` 固定为 `pixel` 或 `relative`。
