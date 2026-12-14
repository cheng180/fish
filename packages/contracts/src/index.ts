import { z } from "zod";

/**
 * 共享契约：前端、TypeScript 业务后端和模型服务（worker）都用这套 schema。
 * 新增字段一律 optional，避免破坏已有调用方。
 */

// ---------------------------------------------------------------- 账号与权限

export const UserRoleSchema = z.enum(["USER", "ADMIN"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const UserStatusSchema = z.enum(["ACTIVE", "DISABLED"]);
export type UserStatus = z.infer<typeof UserStatusSchema>;

export const AuthRegisterSchema = z.object({
  username: z.string().trim().min(3).max(64),
  email: z.string().trim().email().max(255),
  // 邮箱验证码：6 位数字，服务端 5 分钟有效、一次性。
  emailCode: z.string().regex(/^\d{6}$/, "邮箱验证码必须是 6 位数字"),
  password: z.string().min(8).max(128),
});
export type AuthRegisterRequest = z.infer<typeof AuthRegisterSchema>;

export const AuthLoginSchema = z.object({
  /** 用户名或邮箱。 */
  username: z.string().trim().min(1).max(255),
  password: z.string().min(8).max(128),
  /** 图形验证码；服务端未启用/旧客户端可不传。 */
  captchaId: z.string().min(1).max(64).optional(),
  captchaCode: z.string().min(1).max(16).optional(),
});
export type AuthLoginRequest = z.infer<typeof AuthLoginSchema>;

export const AuthCaptchaSchema = z.object({
  captchaId: z.string().min(1),
  /** data:image/svg+xml;base64,... */
  image: z.string().min(1),
  expiresIn: z.number().int().positive(),
});
export type AuthCaptcha = z.infer<typeof AuthCaptchaSchema>;

export const EmailCodeRequestSchema = z.object({
  email: z.string().trim().email().max(255),
});
export type EmailCodeRequest = z.infer<typeof EmailCodeRequestSchema>;

export const EmailCodeVerifySchema = z.object({
  email: z.string().trim().email().max(255),
  code: z.string().regex(/^\d{6}$/, "邮箱验证码必须是 6 位数字"),
});
export type EmailCodeVerifyRequest = z.infer<typeof EmailCodeVerifySchema>;

export const EmailCodeSentSchema = z.object({
  ok: z.boolean(),
  cooldownSeconds: z.number().int().nonnegative(),
  /** 仅开发/测试环境且 AUTH_EMAIL_DEBUG=true 时返回，生产不返回。 */
  debugCode: z.string().optional(),
});
export type EmailCodeSent = z.infer<typeof EmailCodeSentSchema>;

export const PublicUserSchema = z.object({
  id: z.string().min(1),
  username: z.string().min(1),
  email: z.string().email().nullable().optional(),
  role: UserRoleSchema,
});
export type PublicUser = z.infer<typeof PublicUserSchema>;

export const UserSchema = PublicUserSchema.extend({
  status: UserStatusSchema,
  createdAt: z.string().datetime(),
});
export type User = z.infer<typeof UserSchema>;

export const AuthResponseSchema = z.object({
  accessToken: z.string().min(1),
  expiresIn: z.number().int().positive(),
  user: PublicUserSchema,
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

// ---------------------------------------------------------------- 视频资产

export const VideoAssetStatusSchema = z.enum([
  "UPLOADED",
  "PROBING",
  "PROBED",
  "PROCESSING",
  "READY",
  "FAILED",
]);
export type VideoAssetStatus = z.infer<typeof VideoAssetStatusSchema>;

/** 分析资产媒体类型：视频沿用原链路，照片是本次新增的批量图片分析。 */
export const MediaTypeSchema = z.enum(["VIDEO", "PHOTO"]);
export type MediaType = z.infer<typeof MediaTypeSchema>;

/** 照片批次资产在 videos 表里用这个 MIME 标记，不新增表即可复用任务/报告链路。 */
export const PHOTO_BATCH_MIME = "application/x-fish-photo-batch";

/** 由 worker 用 FFprobe 探测后回填，后端不猜测视频参数。 */
export const VideoMetadataSchema = z.object({
  durationMs: z.number().int().nonnegative().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  frameRate: z.number().positive().optional(),
  frameCount: z.number().int().nonnegative().optional(),
  codec: z.string().optional(),
  probedAt: z.string().datetime().optional(),
});
export type VideoMetadata = z.infer<typeof VideoMetadataSchema>;

export const VideoAssetSchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  fileName: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  durationMs: z.number().int().nonnegative().optional(),
  status: VideoAssetStatusSchema,
  createdAt: z.string().datetime(),
  mimeType: z.string().optional(),
  sha256: z.string().optional(),
  metadata: VideoMetadataSchema.optional(),
  /** 所属养殖场（V2，旧数据可为空） */
  farmId: z.string().optional(),
  /** 媒体类型；旧视频数据没有该字段，按 VIDEO 处理。 */
  mediaType: MediaTypeSchema.optional(),
  /** 照片批次的照片数量（仅 PHOTO 资产）。 */
  fileCount: z.number().int().nonnegative().optional(),
  updatedAt: z.string().datetime().optional(),
});
export type VideoAsset = z.infer<typeof VideoAssetSchema>;

export const VideoListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: VideoAssetStatusSchema.optional(),
  farmId: z.string().min(1).optional(),
});
export type VideoListQuery = z.infer<typeof VideoListQuerySchema>;

// ---------------------------------------------------------------- 分析任务

export const AnalysisJobStatusSchema = z.enum([
  "CREATED",
  "QUEUED",
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
]);
export type AnalysisJobStatus = z.infer<typeof AnalysisJobStatusSchema>;

export const JobAttemptStatusSchema = z.enum(["RUNNING", "SUCCEEDED", "FAILED", "CANCELLED"]);
export type JobAttemptStatus = z.infer<typeof JobAttemptStatusSchema>;

export const AnalysisJobProgressSchema = z.object({
  stage: z.string().min(1),
  percent: z.number().min(0).max(100),
  processedFrames: z.number().int().nonnegative().optional(),
  totalFrames: z.number().int().nonnegative().optional(),
  updatedAt: z.string().datetime(),
});
export type AnalysisJobProgress = z.infer<typeof AnalysisJobProgressSchema>;

export const AnalysisJobParametersSchema = z.object({
  sampleFps: z.number().positive().max(120).optional(),
  overlay: z.boolean().optional(),
  confidenceThreshold: z.number().min(0).max(1).optional(),
  extra: z.record(z.string(), z.unknown()).optional(),
});
export type AnalysisJobParameters = z.infer<typeof AnalysisJobParametersSchema>;

export const AnalysisJobSchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  videoId: z.string().min(1),
  modelVersion: z.string().min(1),
  status: AnalysisJobStatusSchema,
  progress: z.number().min(0).max(100),
  createdAt: z.string().datetime(),
  parameters: AnalysisJobParametersSchema.optional(),
  /** 由 parameters.extra.mediaType 派生，方便前端按媒体类型切换文案。 */
  mediaType: MediaTypeSchema.optional(),
  progressDetail: AnalysisJobProgressSchema.optional(),
  currentAttemptId: z.string().optional(),
  attemptCount: z.number().int().nonnegative().optional(),
  startedAt: z.string().datetime().optional(),
  finishedAt: z.string().datetime().optional(),
  failureCode: z.string().optional(),
  failureMessage: z.string().optional(),
  retryOfJobId: z.string().optional(),
  updatedAt: z.string().datetime().optional(),
});
export type AnalysisJob = z.infer<typeof AnalysisJobSchema>;

export const AnalysisJobCreateSchema = z.object({
  videoId: z.string().min(1),
  modelVersion: z.string().min(1).optional(),
  parameters: AnalysisJobParametersSchema.optional(),
});
export type AnalysisJobCreateRequest = z.infer<typeof AnalysisJobCreateSchema>;

export const AnalysisJobListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: AnalysisJobStatusSchema.optional(),
  videoId: z.string().min(1).optional(),
});
export type AnalysisJobListQuery = z.infer<typeof AnalysisJobListQuerySchema>;

/** 照片上传 + 建任务接口的返回：前端只需要任务 id，asset 用于预览/追溯。 */
export const PhotoAnalysisResponseSchema = z.object({
  asset: VideoAssetSchema,
  job: AnalysisJobSchema,
});
export type PhotoAnalysisResponse = z.infer<typeof PhotoAnalysisResponseSchema>;

export const JobAttemptSchema = z.object({
  id: z.string().min(1),
  jobId: z.string().min(1),
  attemptNo: z.number().int().positive(),
  status: JobAttemptStatusSchema,
  workerId: z.string().optional(),
  claimedAt: z.string().datetime().optional(),
  heartbeatAt: z.string().datetime().optional(),
  finishedAt: z.string().datetime().optional(),
  errorCode: z.string().optional(),
  errorMessage: z.string().optional(),
});
export type JobAttempt = z.infer<typeof JobAttemptSchema>;

// ---------------------------------------------------------------- 报告

export const SpeciesStatSchema = z.object({
  label: z.string().min(1),
  count: z.number().int().nonnegative(),
  ratio: z.number().min(0).max(1),
  averageConfidence: z.number().min(0).max(1).optional(),
});
export type SpeciesStat = z.infer<typeof SpeciesStatSchema>;

/**
 * 单个类别的尺寸统计（可选）。
 * 相对长度 = 检测框长边 / 画面长边；相对面积 = 检测框面积 / 画面面积。
 * 没有相机标定时只能作为画面内相对大小，不是厘米。
 */
export const SizeClassStatSchema = z.object({
  label: z.string().min(1),
  count: z.number().int().nonnegative(),
  averagePixels: z.number().nonnegative().optional(),
  averageWidthPixels: z.number().nonnegative().optional(),
  averageHeightPixels: z.number().nonnegative().optional(),
  averageLengthPixels: z.number().nonnegative().optional(),
  averageRelativeLength: z.number().min(0).max(1).optional(),
  averageRelativeArea: z.number().min(0).max(1).optional(),
});
export type SizeClassStat = z.infer<typeof SizeClassStatSchema>;

export const SizeStatSchema = z.object({
  unit: z.enum(["pixel", "relative"]),
  /** box=检测框；mask=实例掩码（分割推理接入后使用）。旧报告没有该字段。 */
  method: z.enum(["box", "mask"]).optional(),
  averagePixels: z.number().nonnegative().optional(),
  averageWidthPixels: z.number().nonnegative().optional(),
  averageHeightPixels: z.number().nonnegative().optional(),
  averageLengthPixels: z.number().nonnegative().optional(),
  /** 平均相对长边：长边 / 画面长边，[0,1]。 */
  averageRelativeLength: z.number().min(0).max(1).optional(),
  /** 平均相对面积：框面积 / 画面面积，[0,1]。 */
  averageRelativeArea: z.number().min(0).max(1).optional(),
  perClass: z.array(SizeClassStatSchema).optional(),
  distribution: z
    .array(z.object({ bucket: z.string(), count: z.number().int().nonnegative() }))
    .optional(),
  note: z.string().optional(),
});
export type SizeStat = z.infer<typeof SizeStatSchema>;

export const HealthStatSchema = z.object({
  normal: z.number().int().nonnegative(),
  suspectedDead: z.number().int().nonnegative(),
  uncertain: z.number().int().nonnegative(),
  deadAverageConfidence: z.number().min(0).max(1).optional(),
});
export type HealthStat = z.infer<typeof HealthStatSchema>;

/** 单张照片的检测结果；报告照片批次时逐张返回。 */
export const PhotoFindingSchema = z.object({
  index: z.number().int().nonnegative(),
  fileName: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  fishCount: z.number().int().nonnegative(),
  averageConfidence: z.number().min(0).max(1).optional(),
  species: z.array(SpeciesStatSchema),
  annotatedImageKey: z.string().optional(),
  note: z.string().optional(),
});
export type PhotoFinding = z.infer<typeof PhotoFindingSchema>;

export const RiskSegmentSchema = z.object({
  type: z.string().min(1),
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative().optional(),
  note: z.string().optional(),
  confidence: z.number().min(0).max(1).optional(),
});
export type RiskSegment = z.infer<typeof RiskSegmentSchema>;

/**
 * 报告口径：
 * - `averageFishPerFrame` 是单帧检测数均值；
 * - `trackCount` 是跟踪轨迹去重后的视频内鱼数；
 * 两个指标不能混用。
 */
export const ReportSchema = z.object({
  schemaVersion: z.literal("report-1.0"),
  jobId: z.string().min(1),
  videoId: z.string().min(1),
  generatedAt: z.string().datetime(),
  /** 旧报告没有该字段，按 VIDEO 处理。 */
  mediaType: MediaTypeSchema.optional(),
  video: z.object({
    fileName: z.string().min(1),
    durationMs: z.number().int().nonnegative().optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
  }),
  processing: z.object({
    modelName: z.string().min(1),
    modelVersion: z.string().min(1),
    durationMs: z.number().int().nonnegative().optional(),
    parameters: AnalysisJobParametersSchema.optional(),
    attemptId: z.string().optional(),
  }),
  counts: z.object({
    averageFishPerFrame: z.number().nonnegative(),
    trackCount: z.number().int().nonnegative(),
    note: z.string().optional(),
  }),
  species: z.array(SpeciesStatSchema),
  /** 照片批次逐张结果；视频报告没有该字段。 */
  photos: z.array(PhotoFindingSchema).optional(),
  size: SizeStatSchema,
  health: HealthStatSchema,
  risks: z.array(RiskSegmentSchema),
  artifacts: z
    .object({
      overlayVideoKey: z.string().optional(),
      framesKey: z.string().optional(),
      resultJsonKey: z.string().optional(),
      /** 照片批次的标注图目录（相对 results/<jobId>/<attemptId>/）。 */
      annotatedPhotosKey: z.string().optional(),
    })
    .optional(),
  limitations: z.array(z.string()).optional(),
});
export type Report = z.infer<typeof ReportSchema>;

// ---------------------------------------------------------------- 模型版本

export const ModelTaskSchema = z.enum(["detect", "segment"]);
export type ModelTask = z.infer<typeof ModelTaskSchema>;

export const ModelVersionStatusSchema = z.enum(["DRAFT", "ACTIVE", "RETIRED"]);
export type ModelVersionStatus = z.infer<typeof ModelVersionStatusSchema>;

export const ModelVersionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  version: z.string().min(1),
  displayName: z.string().optional(),
  task: ModelTaskSchema,
  classes: z.array(z.string().min(1)).min(1),
  inputSize: z.number().int().positive().optional(),
  artifactUri: z.string().optional(),
  sha256: z.string().optional(),
  metrics: z.record(z.string(), z.number()).optional(),
  status: ModelVersionStatusSchema,
  isDefault: z.boolean(),
  createdAt: z.string().datetime(),
});
export type ModelVersion = z.infer<typeof ModelVersionSchema>;

export const ModelVersionCreateSchema = z.object({
  name: z.string().min(1).max(64),
  version: z.string().min(1).max(64),
  task: ModelTaskSchema,
  classes: z.array(z.string().min(1)).min(1),
  inputSize: z.number().int().positive().optional(),
  artifactUri: z.string().optional(),
  sha256: z.string().optional(),
  metrics: z.record(z.string(), z.number()).optional(),
  status: ModelVersionStatusSchema.optional(),
});
export type ModelVersionCreateRequest = z.infer<typeof ModelVersionCreateSchema>;

// ---------------------------------------------------------------- 模型服务（worker）任务协议

export const WorkerClaimRequestSchema = z.object({
  workerId: z.string().min(1).max(128),
  limit: z.number().int().min(1).max(10).default(1),
});
export type WorkerClaimRequest = z.infer<typeof WorkerClaimRequestSchema>;

/** 照片批次里的一张待处理图片（ZIP 压缩包也先以文件形式交给 worker 解压）。 */
export const WorkerPhotoFileSchema = z.object({
  fileName: z.string().min(1),
  storageKey: z.string().min(1),
  mimeType: z.string().optional(),
  sizeBytes: z.number().int().nonnegative().optional(),
});
export type WorkerPhotoFile = z.infer<typeof WorkerPhotoFileSchema>;

export const WorkerJobPayloadSchema = z.object({
  jobId: z.string().min(1),
  attemptId: z.string().min(1),
  attemptNo: z.number().int().positive(),
  modelVersion: z.string().min(1),
  mediaType: MediaTypeSchema.optional(),
  parameters: AnalysisJobParametersSchema.optional(),
  /** 照片任务专用：待处理图片 / ZIP 列表；视频任务没有该字段。 */
  photos: z.array(WorkerPhotoFileSchema).optional(),
  video: z.object({
    videoId: z.string().min(1),
    fileName: z.string().min(1),
    sizeBytes: z.number().int().nonnegative(),
    storageKey: z.string().min(1),
  }),
  leaseExpiresAt: z.string().datetime(),
});
export type WorkerJobPayload = z.infer<typeof WorkerJobPayloadSchema>;

export const WorkerClaimResponseSchema = z.object({
  jobs: z.array(WorkerJobPayloadSchema),
});
export type WorkerClaimResponse = z.infer<typeof WorkerClaimResponseSchema>;

export const WorkerProbeRequestSchema = z.object({
  attemptId: z.string().min(1),
  metadata: VideoMetadataSchema,
});
export type WorkerProbeRequest = z.infer<typeof WorkerProbeRequestSchema>;

export const WorkerProgressRequestSchema = z.object({
  attemptId: z.string().min(1),
  stage: z.string().min(1).max(64),
  percent: z.number().min(0).max(100),
  processedFrames: z.number().int().nonnegative().optional(),
  totalFrames: z.number().int().nonnegative().optional(),
  heartbeatOnly: z.boolean().optional(),
});
export type WorkerProgressRequest = z.infer<typeof WorkerProgressRequestSchema>;

export const WorkerResultRequestSchema = z.object({
  attemptId: z.string().min(1),
  status: z.enum(["SUCCEEDED", "FAILED"]),
  report: ReportSchema.optional(),
  errorCode: z.string().max(64).optional(),
  errorMessage: z.string().max(2000).optional(),
});
export type WorkerResultRequest = z.infer<typeof WorkerResultRequestSchema>;

// ---------------------------------------------------------------- 通用响应

export const ApiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const ApiErrorCode = {
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  VALIDATION_FAILED: "VALIDATION_FAILED",
  CONFLICT: "CONFLICT",
  USERNAME_TAKEN: "USERNAME_TAKEN",
  EMAIL_TAKEN: "EMAIL_TAKEN",
  CODE_INVALID: "CODE_INVALID",
  CODE_EXPIRED: "CODE_EXPIRED",
  TOO_MANY_REQUESTS: "TOO_MANY_REQUESTS",
  ACCOUNT_DISABLED: "ACCOUNT_DISABLED",
  UNSUPPORTED_VIDEO: "UNSUPPORTED_VIDEO",
  VIDEO_TOO_LARGE: "VIDEO_TOO_LARGE",
  INVALID_JOB_STATE: "INVALID_JOB_STATE",
  ATTEMPT_CONFLICT: "ATTEMPT_CONFLICT",
  LEASE_EXPIRED: "LEASE_EXPIRED",
  WORKER_UNAUTHORIZED: "WORKER_UNAUTHORIZED",
  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;
export type ApiErrorCodeValue = (typeof ApiErrorCode)[keyof typeof ApiErrorCode];

export function pageSchema<TItem extends z.ZodTypeAny>(item: TItem) {
  return z.object({
    items: z.array(item),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    total: z.number().int().nonnegative(),
  });
}

export const UserPageSchema = pageSchema(UserSchema);
export type UserPage = z.infer<typeof UserPageSchema>;

export const VideoPageSchema = pageSchema(VideoAssetSchema);
export type VideoPage = z.infer<typeof VideoPageSchema>;

export const AnalysisJobPageSchema = pageSchema(AnalysisJobSchema);
export type AnalysisJobPage = z.infer<typeof AnalysisJobPageSchema>;

// ---------------------------------------------------------------- 养殖场（V2：农场主饲养档案）
//
// 一个用户（农场主）可以管理多个养殖场；上传的视频、分析任务与报告都挂在养殖场下，
// 用于“我的养殖场 → 视频/报告存档 → 汇总与建议”的页面划分。

export const FarmSchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  name: z.string().trim().min(1).max(64),
  location: z.string().trim().max(128).optional(),
  areaMu: z.number().nonnegative().optional(),
  waterType: z.string().trim().max(32).optional(),
  species: z.string().trim().max(128).optional(),
  stockingDensity: z.number().nonnegative().optional(),
  description: z.string().trim().max(2000).optional(),
  coverUrl: z.string().optional(),
  photoCount: z.number().int().nonnegative().optional(),
  videoCount: z.number().int().nonnegative().optional(),
  reportCount: z.number().int().nonnegative().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime().optional(),
});
export type Farm = z.infer<typeof FarmSchema>;

export const FarmCreateSchema = z.object({
  name: z.string().trim().min(1).max(64),
  location: z.string().trim().max(128).optional(),
  areaMu: z.number().nonnegative().optional(),
  waterType: z.string().trim().max(32).optional(),
  species: z.string().trim().max(128).optional(),
  stockingDensity: z.number().nonnegative().optional(),
  description: z.string().trim().max(2000).optional(),
});
export type FarmCreateRequest = z.infer<typeof FarmCreateSchema>;

export const FarmUpdateSchema = FarmCreateSchema.partial();
export type FarmUpdateRequest = z.infer<typeof FarmUpdateSchema>;

export const FarmListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(64).optional(),
});
export type FarmListQuery = z.infer<typeof FarmListQuerySchema>;

export const FarmPageSchema = pageSchema(FarmSchema);
export type FarmPage = z.infer<typeof FarmPageSchema>;

/** 养殖场照片：本地对象存储只暴露同源 URL，不透出服务器绝对路径。 */
export const FarmPhotoSchema = z.object({
  id: z.string().min(1),
  farmId: z.string().min(1),
  fileName: z.string().min(1),
  caption: z.string().trim().max(200).optional(),
  url: z.string().min(1),
  sizeBytes: z.number().int().nonnegative().optional(),
  createdAt: z.string().datetime(),
});
export type FarmPhoto = z.infer<typeof FarmPhotoSchema>;

export const FarmPhotoPageSchema = pageSchema(FarmPhotoSchema);
export type FarmPhotoPage = z.infer<typeof FarmPhotoPageSchema>;

export const FarmSummarySchema = z.object({
  farmId: z.string().min(1),
  videoCount: z.number().int().nonnegative(),
  jobCount: z.number().int().nonnegative(),
  succeededCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  reportCount: z.number().int().nonnegative(),
  latestReportAt: z.string().datetime().optional(),
  averageFishPerFrame: z.number().nonnegative().optional(),
  trackCount: z.number().int().nonnegative().optional(),
  topSpecies: z.array(SpeciesStatSchema).optional(),
  health: HealthStatSchema.optional(),
});
export type FarmSummary = z.infer<typeof FarmSummarySchema>;

export const FarmAdviceLevelSchema = z.enum(["info", "warning", "action"]);
export type FarmAdviceLevel = z.infer<typeof FarmAdviceLevelSchema>;

/**
 * 养殖建议：基于已归档报告与养殖场档案的**规则化**建议，不是模型预测。
 * 页面必须同时展示 `basis`，说明建议依据。
 */
export const FarmAdviceSchema = z.object({
  farmId: z.string().min(1),
  generatedAt: z.string().datetime(),
  basis: z.string().optional(),
  items: z.array(
    z.object({
      title: z.string().min(1),
      detail: z.string().min(1),
      level: FarmAdviceLevelSchema,
    }),
  ),
});
export type FarmAdvice = z.infer<typeof FarmAdviceSchema>;

/** 报告归档列表项：/reports 与 /farms/:id/reports 共用。 */
export const ReportListItemSchema = z.object({
  jobId: z.string().min(1),
  mediaType: MediaTypeSchema.optional(),
  photoCount: z.number().int().nonnegative().optional(),
  farmId: z.string().optional(),
  farmName: z.string().optional(),
  videoId: z.string().min(1),
  fileName: z.string().min(1),
  modelVersion: z.string().min(1),
  status: AnalysisJobStatusSchema,
  createdAt: z.string().datetime(),
  finishedAt: z.string().datetime().optional(),
  averageFishPerFrame: z.number().nonnegative().optional(),
  trackCount: z.number().int().nonnegative().optional(),
  topSpecies: z.array(SpeciesStatSchema).optional(),
  health: HealthStatSchema.optional(),
});
export type ReportListItem = z.infer<typeof ReportListItemSchema>;

export const ReportListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(64).optional(),
  farmId: z.string().min(1).optional(),
  status: AnalysisJobStatusSchema.optional(),
});
export type ReportListQuery = z.infer<typeof ReportListQuerySchema>;

export const ReportListPageSchema = pageSchema(ReportListItemSchema);
export type ReportListPage = z.infer<typeof ReportListPageSchema>;

// ---------------------------------------------------------------- 个人资料（V2）

export const UserProfileSchema = PublicUserSchema.extend({
  status: UserStatusSchema.optional(),
  displayName: z.string().max(64).optional(),
  phone: z.string().max(32).optional(),
  farmCount: z.number().int().nonnegative().optional(),
  createdAt: z.string().datetime().optional(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const UserProfileUpdateSchema = z.object({
  displayName: z.string().trim().max(64).optional(),
  phone: z.string().trim().max(32).optional(),
});
export type UserProfileUpdateRequest = z.infer<typeof UserProfileUpdateSchema>;

// ---------------------------------------------------------------- 管理员总览（V2）

export const AdminSystemSummarySchema = z.object({
  users: z.object({ total: z.number().int().nonnegative(), active: z.number().int().nonnegative() }),
  farms: z.number().int().nonnegative(),
  videos: z.number().int().nonnegative(),
  jobs: z.object({
    total: z.number().int().nonnegative(),
    queued: z.number().int().nonnegative(),
    running: z.number().int().nonnegative(),
    succeeded: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
  }),
  reports: z.number().int().nonnegative(),
});
export type AdminSystemSummary = z.infer<typeof AdminSystemSummarySchema>;

// ---------------------------------------------------------------- 性能测试（站点只读快照）
export const PerformanceStartSchema = z.object({
  concurrency: z.coerce.number().int().min(1).max(3).default(2),
  durationSeconds: z.coerce.number().int().min(5).max(15).default(8),
});
export type PerformanceStartRequest = z.infer<typeof PerformanceStartSchema>;

export const PerformanceEndpointStatSchema = z.object({
  endpoint: z.string().min(1),
  requests: z.number().int().nonnegative(),
  errors: z.number().int().nonnegative(),
  errorRate: z.number().min(0).max(1),
  avgMs: z.number().nonnegative(),
  p95Ms: z.number().nonnegative(),
  maxMs: z.number().nonnegative(),
});
export type PerformanceEndpointStat = z.infer<typeof PerformanceEndpointStatSchema>;

export const PerformanceTimelinePointSchema = z.object({
  second: z.number().int().nonnegative(),
  requests: z.number().int().nonnegative(),
  errors: z.number().int().nonnegative(),
  avgMs: z.number().nonnegative(),
  p95Ms: z.number().nonnegative(),
  throughput: z.number().nonnegative(),
  successThroughput: z.number().nonnegative(),
});
export type PerformanceTimelinePoint = z.infer<typeof PerformanceTimelinePointSchema>;

export const PerformanceSummarySchema = z.object({
  totalRequests: z.number().int().nonnegative(),
  errorCount: z.number().int().nonnegative(),
  errorRate: z.number().min(0).max(1),
  avgMs: z.number().nonnegative(),
  p50Ms: z.number().nonnegative(),
  p95Ms: z.number().nonnegative(),
  p99Ms: z.number().nonnegative(),
  maxMs: z.number().nonnegative(),
  throughput: z.number().nonnegative(),
  successThroughput: z.number().nonnegative(),
  endpoints: z.array(PerformanceEndpointStatSchema),
  timeline: z.array(PerformanceTimelinePointSchema),
});
export type PerformanceSummary = z.infer<typeof PerformanceSummarySchema>;

export const PerformanceRunSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["RUNNING", "FINISHED", "FAILED"]),
  target: z.string().min(1),
  concurrency: z.number().int().positive(),
  durationSeconds: z.number().int().positive(),
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime().nullable(),
  errorMessage: z.string().nullable(),
  summary: PerformanceSummarySchema.nullable(),
});
export type PerformanceRun = z.infer<typeof PerformanceRunSchema>;

export const PerformanceRunPageSchema = z.object({
  items: z.array(PerformanceRunSchema),
});
export type PerformanceRunPage = z.infer<typeof PerformanceRunPageSchema>;
