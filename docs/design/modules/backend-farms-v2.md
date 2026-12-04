# 养殖场与个人资料 V2 后端模块详细设计

对应需求：V2「农场主饲养档案」——养殖场档案、照片、视频归属、汇总、规则化建议、报告归档、个人资料、管理员总览。
依赖共享契约：`packages/contracts/src/index.ts` 中 `Farm*` / `ReportList*` / `UserProfile*` / `AdminSystemSummarySchema`（已由 lead 定义，**本模块不修改契约**）。

## 1. 目标与边界

- **负责**：养殖场 CRUD、照片上传/下发/删除、养殖场汇总与规则化建议、报告归档查询（全局与按场）、视频关联养殖场、用户个人资料、管理员总览计数。
- **不负责**：视频解码/推理（worker 模块）、报告内容计算（模型服务）、前端页面（`apps/web` 另行接入）、把建议当模型预测使用。
- **口径原则**：汇总指标只从 `reports.payload` 的最新报告读取；建议是**规则**而不是模型输出，`basis` 固定写明“基于已归档报告与养殖场档案的规则建议，非模型预测”。

## 2. 数据模型（迁移 `1750000001000-farms-profile-v2.ts`）

迁移在 `apps/api/src/database/migrations/1750000001000-farms-profile-v2.ts`，已在 `data-source.ts` 的 `MIGRATIONS` 注册；手写 DDL，`up` 可重复执行（先查 `information_schema` 再 ALTER），`down` 可回滚。

### 2.1 users 扩展

| 列 | 类型 | 说明 |
|---|---|---|
| `display_name` | varchar(64) NULL | 显示名；旧用户为 NULL，读取时按可选字段返回 |
| `phone` | varchar(32) NULL | 联系电话 |

### 2.2 farms

| 列 | 类型 | 说明 |
|---|---|---|
| `id` | char(36) PK | uuid |
| `owner_id` | char(36) NOT NULL | 归属用户，服务层校验，`KEY ix_farms_owner` |
| `name` | varchar(64) NOT NULL | 养殖场名称 |
| `location` | varchar(128) NULL | 位置 |
| `area_mu` | decimal(10,2) NULL | 面积（亩），接口层转 `number` |
| `water_type` | varchar(32) NULL | 水域类型 |
| `species` | varchar(128) NULL | 主养品种 |
| `stocking_density` | decimal(10,2) NULL | 放养密度（尾/亩） |
| `description` | text NULL | 备注 |
| `cover_storage_key` | varchar(255) NULL | 封面键，保留字段；当前 `coverUrl` 自动取最新照片 |
| `created_at` / `updated_at` | datetime(6) | `updated_at ON UPDATE CURRENT_TIMESTAMP(6)` |

索引：`ix_farms_owner(owner_id)`、`ix_farms_owner_created(owner_id, created_at)`。

### 2.3 farm_photos

| 列 | 类型 | 说明 |
|---|---|---|
| `id` | char(36) PK | uuid，同时作为文件名 |
| `farm_id` | char(36) NOT NULL | 所属养殖场，`KEY ix_farm_photos_farm` |
| `file_name` | varchar(255) NOT NULL | 原始文件名（已做 latin1→UTF-8 纠正） |
| `storage_key` | varchar(255) NOT NULL | 相对 `STORAGE_DIR`，如 `farm-photos/<farmId>/<photoId>.png` |
| `caption` | varchar(200) NULL | 说明 |
| `size_bytes` | bigint unsigned NOT NULL | 落盘后 stat 的真实大小 |
| `created_at` | datetime(6) | 创建时间 |

索引：`ix_farm_photos_farm(farm_id)`、`ix_farm_photos_farm_created(farm_id, created_at)`。

### 2.4 videos 扩展

`farm_id` char(36) NULL（`AFTER owner_id`），`KEY ix_videos_farm(farm_id)`；旧视频为空表示未归档到养殖场。**不建物理外键**：与现有 6 张表一致，归属关系统一由服务层校验，避免删账号/删场时被外键锁死；数据一致性由 API 入口 + 唯一业务路径保证。

## 3. 模块与文件

```text
apps/api/src/
├─ farms/
│  ├─ farm.entity.ts / farm-photo.entity.ts
│  ├─ farm.mapper.ts           # 实体/聚合行 → Farm、FarmPhoto 契约
│  ├─ farm-photo-upload.ts     # 10MB multer 选项（单独文件避免 ESM 循环依赖）
│  ├─ farms.service.ts         # CRUD、照片、汇总、建议、权限
│  ├─ farms.controller.ts
│  ├─ farms.module.ts
│  └─ farms.service.spec.ts
├─ users/                      # 原只有 entity，补齐 profile 三个文件
│  ├─ users.service.ts / users.controller.ts / users.module.ts / users.service.spec.ts
├─ reports/
│  ├─ report-archive.service.ts     # GET /reports 读模型（SQL 联表）
│  ├─ report-archive.controller.ts
│  └─ report-archive.service.spec.ts
├─ common/multipart.ts         # 文件名 latin1→UTF-8（视频/照片共用）
└─ videos/                     # farmId 列、上传可选 farmId、列表过滤
```

## 4. 接口清单

所有接口都在 `api/v1` 前缀下，默认需要登录（全局 `JwtAuthGuard`）；错误体统一 `{ code, message }`。

| 方法 | 路径 | 权限 | 说明 / 契约 |
|---|---|---|---|
| GET | `/farms` | 登录 | 分页 + `q`；ADMIN 全部、普通用户只看自己。返回 `FarmPageSchema`（含 `photoCount/videoCount/reportCount/coverUrl`） |
| POST | `/farms` | 登录 | 创建，`FarmCreateSchema` 校验；**ownerId 只取登录态**，请求体里的 ownerId 被忽略 |
| GET | `/farms/:id` | owner/ADMIN | 详情，404 不存在、403 越权 |
| PATCH | `/farms/:id` | owner/ADMIN | `FarmUpdateSchema` 局部更新；空串归一为 NULL |
| POST | `/farms/:id/photos` | owner/ADMIN | multipart 字段 `file`（png/jpg/jpeg/webp，≤10MB）+ 可选 `caption`；落盘 `farm-photos/<farmId>/<uuid>.<ext>`；返回 `FarmPhotoSchema` |
| GET | `/farms/:id/photos` | owner/ADMIN | 分页（默认 pageSize=24）；返回 `FarmPhotoPageSchema` |
| GET | `/farms/:id/photos/:photoId/file` | owner/ADMIN | 同源图片流，`Content-Type` 按扩展名；URL 由 `FarmPhoto.url` 下发 |
| DELETE | `/farms/:id/photos/:photoId` | owner/ADMIN | 删除记录 + 文件（文件删除失败只记日志，不阻塞记录删除） |
| GET | `/farms/:id/summary` | owner/ADMIN | `FarmSummarySchema` |
| GET | `/farms/:id/reports` | owner/ADMIN | 分页/status/q；路径 `:id` 强制覆盖 query.farmId；`ReportListPageSchema` |
| GET | `/farms/:id/advice` | owner/ADMIN | `FarmAdviceSchema`，规则化建议 |
| GET | `/users/me` | 登录 | `UserProfileSchema`（displayName/phone 可为空，含 `farmCount/createdAt/status`） |
| PATCH | `/users/me` | 登录 | `UserProfileUpdateSchema`，只允许 displayName/phone；空串清空为 NULL |
| GET | `/reports` | 登录 | 报告中心：`page/pageSize/q/farmId/status`；ADMIN 全部、普通用户只看自己任务 |
| GET | `/videos?farmId=` | 登录 | 视频列表按养殖场过滤（沿用 `VideoListQuerySchema.farmId`） |
| POST | `/videos` | 登录 | multipart/JSON 可选 `farmId`；校验养殖场归属当前用户（不存在 404、非本人 403） |
| GET | `/admin/system/summary` | ADMIN | V2 `AdminSystemSummarySchema` + 旧字段（见 8） |

示例：

```jsonc
// POST /api/v1/farms
{ "name": "一号塘", "location": "湖南长沙", "areaMu": 12.5, "waterType": "池塘",
  "species": "草鱼", "stockingDensity": 800, "description": "增氧机 2 台" }

// GET /api/v1/farms/:id/summary
{ "farmId": "…", "videoCount": 2, "jobCount": 4, "succeededCount": 3, "failedCount": 1,
  "reportCount": 2, "latestReportAt": "2026-12-01T10:50:07.000Z",
  "averageFishPerFrame": 11.4, "trackCount": 36,
  "topSpecies": [{ "label": "live_fish", "count": 36, "ratio": 0.92 }],
  "health": { "normal": 33, "suspectedDead": 3, "uncertain": 2 } }
```

## 5. 权限模型

- 全局默认登录保护；养殖场相关接口在 **service 层**做二次校验（不是靠前端隐藏菜单）：
  - `ownerId === 当前用户 id` 或 `role === "ADMIN"` 才可读写；否则 403 `FORBIDDEN`。
  - 资源不存在统一 404 `NOT_FOUND`；不作为的“存在但无权”不额外泄露信息。
- 创建养殖场、上传视频绑定养殖场、照片上传/删除都只认登录态，不信任请求体里的 ownerId/farmId 归属声明。
- `/reports` 通过 `analysis_jobs.owner_id` 收敛普通用户可见范围；`/farms/:id/reports` 先做场归属校验，再按 `videos.farm_id` 过滤。

## 6. 汇总口径

`GET /farms/:id/summary` 读 `videos / analysis_jobs / reports` 聚合，**不重复计算 worker 未产出的数据**：

| 字段 | 口径 |
|---|---|
| `videoCount` | `videos.farm_id = 场` 且 `deleted_at IS NULL` 的数量 |
| `jobCount` | 该场所有视频下的 `analysis_jobs` 总数（含历史/失败任务） |
| `succeededCount` / `failedCount` | 上述任务按 `status` 分组计数（`CANCELLED` 不计入这两项） |
| `reportCount` | 该场视频在 `reports` 表已落库的报告数 |
| `latestReportAt` | `MAX(reports.generated_at)` |
| `averageFishPerFrame` / `trackCount` | 取**最新一份**报告 `payload.counts`，两者口径不能混用 |
| `topSpecies` / `health` | 取最新报告的 `species` / `health`；报告缺失时整组字段省略 |

`GET /farms` 列表里的 `photoCount/videoCount/reportCount` 由同一条聚合 SQL 的关联子查询带出；`coverUrl` 取该场最新一张照片的 `photo file` 接口地址（同源，前端带 Bearer 取 blob）。列表页 `/farms` 在 `videos.deleted_at` 上排除软删除视频；报告计数不排除历史视频的报告（归档保留）。

## 7. 规则化建议口径（`GET /farms/:id/advice`）

固定 `basis = "基于已归档报告与养殖场档案的规则建议，非模型预测"`；`generatedAt` 为请求时刻。规则按顺序产出 `info / warning / action`：

| 条件 | 级别 | 建议 |
|---|---|---|
| `reportCount = 0` | action | 先上传视频并完成一次分析 |
| 距 `latestReportAt` ≥ 30 天 | warning | 长期未新增报告，建议安排新一轮采样 |
| `failedCount > 0` | warning | 存在失败任务，先查失败原因再重试 |
| 最新报告 `suspectedDead / (normal+suspectedDead+uncertain) > 5%` | action | 疑似死亡比例偏高，现场巡塘确认 |
| 最新报告 `uncertain / total > 20%` | warning | 低置信度样本偏多，补光/稳定拍摄/人工复核 |
| `averageFishPerFrame > 40` | warning | 单帧鱼数偏高，注意密度/聚集与增氧 |
| `averageFishPerFrame < 3` | info | 单帧鱼数偏低，检查角度/浑浊/放养量 |
| 最新报告 `risks.length > 0` | info | 存在低置信度/反光/遮挡片段，人工回看 |
| `photoCount = 0` | info | 补充养殖场照片（池塘/增氧机/投喂点） |
| 面积或放养密度未填 | info | 完善档案，便于按“尾/亩”核对密度 |
| `species` 未填 | info | 补充主养品种 |
| 以上均无 | info | 指标平稳，保持定期复测 |

阈值是 V2 的经验值（集中写在 `farms.service.ts` 顶部常量），后续做“区域/品种差异化阈值”时需要连同文档一起改。

## 8. 报告归档与管理员总览

- `GET /reports` 与 `GET /farms/:id/reports` 共用 `ReportArchiveService`：以 `analysis_jobs` 为主表 `INNER JOIN videos`、`LEFT JOIN farms`、`LEFT JOIN reports`。
  - 因此 `status` 过滤对 QUEUED/RUNNING/FAILED 任务同样有效；没有报告的任务只返回任务字段，`averageFishPerFrame/trackCount/topSpecies/health` 省略（payload 解析失败也降级为任务信息，不让一条脏数据打挂列表）。
  - 列表项 `createdAt` = `analysis_jobs.created_at`（前端“创建时间”），`finishedAt` = 任务完成时间；按 `created_at DESC` 排序。
  - `q` 同时模糊匹配视频文件名与养殖场名；`farmId` 按 `videos.farm_id` 过滤。
- `GET /admin/system/summary` 返回 `AdminSystemSummarySchema`：`users{total,active}`、`farms`、`videos`、`reports`、`jobs{total,queued,running,succeeded,failed}`；同时**保留旧字段** `jobsByStatus`、`runningWithExpiredLease`、`lastWorkerHeartbeatAt`、`storage` 兼容旧脚本。注意 `users` 字段从数字升级为对象是契约 V2 的破坏性变更，前端需同步。

## 9. 与共享契约的对应关系

| 契约 schema | 后端产出 |
|---|---|
| `FarmSchema` / `FarmPageSchema` | `farms` 表 + 聚合计数 + `coverUrl`；camelCase 与 DB snake_case 在 `farm.mapper.ts` 映射 |
| `FarmCreate/Update/ListQuery` | controller 收 `unknown`，service 用 `parseOrThrow` 校验；列表 `page/pageSize/q` |
| `FarmPhotoSchema/PageSchema` | `farm_photos` + `url = /api/v1/farms/:farmId/photos/:photoId/file` |
| `FarmSummarySchema` | `videos/analysis_jobs/reports` 聚合 + 最新 `reports.payload` |
| `FarmAdviceSchema` | 规则引擎输出，`basis` 固定文案 |
| `ReportListItemSchema/ListPage` | `analysis_jobs ⋈ videos ⋈ farms ⋈ reports` 读模型；`createdAt=job.created_at` |
| `UserProfileSchema/Update` | `users` + `farms COUNT(owner_id)`；displayName/phone 为 NULL 时字段省略 |
| `VideoAsset.farmId` / `VideoListQuery.farmId` | `videos.farm_id` + 上传归属校验 + 列表过滤 |
| `AdminSystemSummarySchema` | 8 中描述的计数，旧字段额外透出 |

## 10. 迁移与验收证据

- `pnpm --filter @fish/api db:migrate`：本地 MySQL 实际建表成功（`farms`、`farm_photos`、`videos.farm_id`、`users.display_name/phone`）；再执行一次输出“没有待执行的迁移”。
- `db:migrate:revert` → 再 `db:migrate` 验证 `down` 可回滚且可重放。
- `pnpm --filter @fish/api test`：10 个测试文件、52 条用例全部通过（新增 farms 11 条、reports 归档 5 条、users 4 条、admin 1 条，videos 扩到 9 条）。
- `pnpm --filter @fish/api build`：通过。
- 端到端冒烟（另起 3002 实例，不影响 3001）：25 项检查通过——farms CRUD/分页/照片上传与下载/删除、summary（含最新报告 JSON）、advice、按场报告、`/reports` 过滤、`/videos?farmId`、`/users/me`、`/admin/system/summary`、跨用户 403。

## 11. 风险与后续

- **规则阈值是经验值**：单帧鱼数/死亡比例阈值未按品种、季节、水域做差异化，后续要用真实现场数据校准，并在建议里标注“需人工复核”。
- **建议不是模型预测**：不替代巡塘、水质检测和兽医判断；前端已固定展示 `basis`。
- **照片无缩略图/无内容嗅探**：当前按扩展名 + MIME 白名单校验，生产需补 magic number 校验与缩略图，避免大图直接下发。
- **无养殖场删除/封面设置接口**：`cover_storage_key` 保留但未开放，`coverUrl` 自动取最新照片；后续加删除时需级联处理视频/照片/报告保留策略。
- **列表聚合用关联子查询**：单用户养殖场数量小（分页 ≤100）时够用；数据量大后应改为一次 `GROUP BY` 或落宽表。
- **报告归档是 SQL 读模型**：依赖 `reports.payload` 的 `report-1.0` schema；schema 升级时要同步 `ReportSchema` 并保留旧 payload 的降级解析。
- **3001 进程**：本机 3001 的后端是本次改动前启动的旧 `dist/main.js`（非 watch），要使用 V2 接口需要重启该进程；本次验证已在 3002 用新构建完成，未终止 3001。
