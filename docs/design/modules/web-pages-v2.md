# Web 业务页面（V2）· 模块详细设计

- 模块：Web 前端（`apps/web`）
- 对应需求：不再把主要功能集中在 `/upload`；按「养殖场 → 视频/任务 → 报告归档 → 汇总与建议」拆分页面，并补齐返回首页、个人中心、管理后台。
- 初始主责：程鹏炜（前端）
- 协作者：AI Agent（DSH）
- 对应后端设计：[`backend-farms-v2.md`](backend-farms-v2.md)；模型服务：[`model-service-runtime.md`](model-service-runtime.md)

## 页面结构

```text
/                 BMF 海洋首页（the-sea-we-breathe/index.html；手动 Let's Begin；滚到底 DIVE IN 进三条路线页）
/the-sea-we-breathe/journeys/  三条路线：养殖场档案 / 视频工作台 / 报告记录（BMF 原生 journey 转场）
/login /register  认证页（BMF journey 动态背景 + 返回首页；支持 ?next= 回跳模块）
/farms            我的养殖场（卡片、创建、空状态）
/farms/:id        养殖场详情（档案编辑、照片、汇总、建议、报告归档）
/upload           视频工作台（选择养殖场 → 上传 → 创建任务 → 跳转等待页）
/analysis/:id     分析等待页（暗色全屏 + 3D 鱼群 + 真实进度条/阶段，完成后给报告入口）
/tasks            任务列表（排队/运行中点击进入等待页）
/tasks/:id        任务详情（attempt、进度、overlay 视频、完整报告）
/records          记录脊柱（滚动查看所有已分析 overlay 视频，点击进报告）
/reports          报告中心（关键词/养殖场/状态查询、分页）
/profile          个人中心（显示名/电话、我的养殖场、最近报告）
/admin            管理后台（仅 ADMIN：总览/用户/任务）
```

- 全局布局：`layouts/AppLayout.tsx`（顶部导航 + 返回首页 + 退出）；`auth/RequireRole.tsx` 负责 ADMIN 门禁。
- 全局背景：`components/SceneBackground.tsx` 用同源 iframe 加载 BMF journey 页 `?section=1`（养殖场=BCH、工作台/任务/记录=SF、报告/登录=MPA），隐藏原站 header/HUD/loader；首次用户点击把手势转给背景 iframe 启动 WebGL；不再滚动背景 iframe。
- 模块切换：`AppLayout` 拦截站内链接，app-shell 淡出露出背景，`postMessage` 让 BMF 页播放原站 `journeyToJourney` 转场，约 2.4s 后切 React 路由。
- 认证回跳：`/login?next=/upload` 这类链接在登录/注册成功后进入 `next`；登录 ↔ 注册互相携带 `next`。
- 认证页：`layouts/AuthLayout.tsx` 增加「返回首页」。

## 数据契约

全部来自 `packages/contracts`：

- 养殖场：`FarmSchema` / `FarmCreateSchema` / `FarmUpdateSchema` / `FarmPageSchema`
- 照片：`FarmPhotoSchema` / `FarmPhotoPageSchema`（后端返回同源 `url`，前端带 Bearer 取 blob 再展示）
- 汇总与建议：`FarmSummarySchema` / `FarmAdviceSchema`（规则化，`basis` 说明非模型预测）
- 报告归档：`ReportListItemSchema` / `ReportListQuerySchema` / `ReportListPageSchema`
- 个人资料：`UserProfileSchema` / `UserProfileUpdateSchema`
- 管理总览：`AdminSystemSummarySchema`

## 交互与状态

- 所有列表页：loading / empty / error 三态；错误显示 `ApiError.code + message`。
- 养殖场详情：并行加载 farm/summary/advice/photos/reports；照片 blob URL 在卸载时 revoke。
- 上传工作台：`useSearchParams` 读取 `farmId` 预选养殖场；上传成功后创建任务并每 2s 轮询任务状态。
- 报告查询：关键词 + 养殖场 + 状态 + 分页；点击行进入任务详情。
- 管理后台：tab（总览/用户/任务）；用户启停、失败任务重试、排队/运行任务取消。

## 边界与不做项

- 不新增业务数据表（由后端 V2 负责）；前端只调用 TypeScript API。
- 不在前端做真实推理或读取数据库/私有存储路径。
- 3D 页面样式与素材来自 igloo.inc 参照，仅本地学习使用。

## 验收标准

1. 登录后导航可在养殖场/工作台/任务/报告/个人中心/管理后台之间切换，且都能「返回首页」。
2. `/farms` 可创建养殖场并进入详情；详情能上传/删除照片、看到汇总指标与规则化建议、按条件查询报告归档。
3. `/upload?farmId=` 上传的视频挂到对应养殖场，任务完成后 `/tasks/:id` 能看到报告与结果视频。
4. `/reports` 可按关键词/养殖场/状态过滤并分页。
5. `/admin` 仅 ADMIN 可访问，能看系统总览、启停用户、重试/取消任务。
6. 所有业务页背景为对应的 BMF journey `?section=1` 动态场景，控制台无应用错误；首次点击后背景能启动并持续渲染。
7. `pnpm typecheck:web`、`pnpm test:web` 通过。


## 登录页背景与转场（2026-12-10）

- 登录/注册页背景：`SceneBackground` 加载 BMF journey iframe；在 iframe 出画前显示一层 canvas 海浪占位（自绘，仅用于遮住 BMF 启动空档），卡片直接浮在海浪上。
- 海浪淡出时机：优先监听 iframe 的 `fish-bg-ready` 消息，收到即淡出；10s 兜底淡出。不再固定 20s。
- 从三条路线带 `?next=` 进登录时，即使浏览器已有登录态也强制显示登录卡片；普通 `/login` 仍按已登录回跳。
- 登录成功复用 `App` 暴露的 `runWarp`：app-shell 淡出 → 背景 BMF `journeyToJourney` → 2.4s 后切模块 → 260ms 后卡片淡入。
- 已知限制：BMF 通道跨整页导航无法延续；canvas 海浪是占位，不是 BMF 原站转场。要完全连续需要把 React 业务页常驻在 BMF 页面 iframe 内。
