import type {
  AdminSystemSummary,
  AnalysisJob,
  AnalysisJobCreateRequest,
  AnalysisJobPage,
  AuthCaptcha,
  AuthLoginRequest,
  AuthRegisterRequest,
  AuthResponse,
  EmailCodeSent,
  Farm,
  FarmAdvice,
  FarmCreateRequest,
  FarmPage,
  FarmPhoto,
  FarmPhotoPage,
  FarmSummary,
  FarmUpdateRequest,
  JobAttempt,
  ModelVersion,
  PerformanceRun,
  PerformanceRunPage,
  PerformanceStartRequest,
  PhotoAnalysisResponse,
  Report,
  ReportListPage,
  UserPage,
  UserProfile,
  UserProfileUpdateRequest,
  VideoAsset,
  VideoPage,
} from "@fish/contracts";
import { recordHttpTrace } from "../lib/http-trace.js";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";
const TOKEN_STORAGE_KEY = "fish.accessToken";

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** 登录态只在客户端保存 accessToken，权限判断一律由后端做。 */
export function getAccessToken(): string | undefined {
  return globalThis.localStorage?.getItem(TOKEN_STORAGE_KEY) ?? undefined;
}

export function setAccessToken(token: string | undefined) {
  if (token) {
    globalThis.localStorage?.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    globalThis.localStorage?.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(init?.headers);
  if (!(init?.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const rawUrl = `${API_BASE_URL}${path}`;
  const url = (() => {
    try {
      return new URL(rawUrl, globalThis.location?.href ?? "http://localhost").toString();
    } catch {
      return rawUrl;
    }
  })();
  const method = (init?.method ?? "GET").toUpperCase();
  const startedAt = Date.now();
  const startedPerf = globalThis.performance?.now?.() ?? 0;
  const requestHeaders = Object.fromEntries(headers.entries());
  const requestBodyPreview =
    typeof init?.body === "string"
      ? init.body
      : init?.body instanceof FormData
        ? "[multipart/form-data]"
        : undefined;

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers });
  } catch (error) {
    recordHttpTrace({
      method,
      path,
      url,
      status: 0,
      ok: false,
      startedAt,
      startedPerf,
      durationMs: Date.now() - startedAt,
      requestHeaders,
      requestBodyPreview,
      failure: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }

  const raw = await response.text();
  const durationMs = Date.now() - startedAt;
  // Resource Timing 在 fetch Promise 结束后才进入条目；让出一个宏任务再读取协议/阶段耗时。
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  const responseHeaders = Object.fromEntries(response.headers.entries());
  const responseBytes = raw ? new Blob([raw]).size : 0;
  let payload: unknown;
  try {
    payload = raw ? JSON.parse(raw) : undefined;
  } catch {
    recordHttpTrace({
      method,
      path,
      url,
      status: response.status,
      ok: response.ok,
      startedAt,
      startedPerf,
      durationMs,
      requestHeaders,
      responseHeaders,
      requestBodyPreview,
      responseBodyPreview: raw,
      responseBytes,
      failure: "响应不是合法 JSON",
    });
    throw new Error(`响应不是合法 JSON：${path}`);
  }

  if (!response.ok) {
    recordHttpTrace({
      method,
      path,
      url,
      status: response.status,
      ok: false,
      startedAt,
      startedPerf,
      durationMs,
      requestHeaders,
      responseHeaders,
      requestBodyPreview,
      responseBodyPreview: raw,
      responseBytes,
    });
    const failurePayload = payload as { code?: string; message?: string } | undefined;
    throw new ApiError(
      response.status,
      failurePayload?.code ?? "HTTP_ERROR",
      failurePayload?.message ?? `Request failed with status ${response.status}`,
    );
  }

  recordHttpTrace({
    method,
    path,
    url,
    status: response.status,
    ok: true,
    startedAt,
    startedPerf,
    durationMs,
    requestHeaders,
    responseHeaders,
    requestBodyPreview,
    responseBodyPreview: raw,
    responseBytes,
  });
  return payload as T;
}

function queryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

/** 需要 Bearer 的二进制资源（养殖场照片、结果视频）先取 blob，再交给 <img>/<video>。 */
async function fetchBlobUrl(path: string): Promise<string | undefined> {
  const token = getAccessToken();
  const rawUrl = `${API_BASE_URL}${path}`;
  const url = (() => {
    try {
      return new URL(rawUrl, globalThis.location?.href ?? "http://localhost").toString();
    } catch {
      return rawUrl;
    }
  })();
  const startedAt = Date.now();
  const startedPerf = globalThis.performance?.now?.() ?? 0;
  const requestHeaders: Record<string, string> = {};
  if (token) requestHeaders.Authorization = `Bearer ${token}`;
  try {
    const response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    const responseHeaders = Object.fromEntries(response.headers.entries());
    if (!response.ok) {
      recordHttpTrace({
        method: "GET",
        path,
        url,
        status: response.status,
        ok: false,
        startedAt,
        startedPerf,
        durationMs: Date.now() - startedAt,
        requestHeaders,
        responseHeaders,
        kind: "blob",
      });
      return undefined;
    }
    const blob = await response.blob();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    recordHttpTrace({
      method: "GET",
      path,
      url,
      status: response.status,
      ok: true,
      startedAt,
      startedPerf,
      durationMs: Date.now() - startedAt,
      requestHeaders,
      responseHeaders,
      responseBytes: blob.size,
      kind: "blob",
    });
    return URL.createObjectURL(blob);
  } catch (error) {
    recordHttpTrace({
      method: "GET",
      path,
      url,
      status: 0,
      ok: false,
      startedAt,
      startedPerf,
      durationMs: Date.now() - startedAt,
      requestHeaders,
      kind: "blob",
      failure: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

export const apiClient = {
  // ---------------------------------------------------------------- 账号
  register: async (input: AuthRegisterRequest) => {
    const result = await request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
    setAccessToken(result.accessToken);
    return result;
  },
  login: async (input: AuthLoginRequest) => {
    const result = await request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
    setAccessToken(result.accessToken);
    return result;
  },
  loginWithEmailCode: async (email: string, code: string) => {
    const result = await request<AuthResponse>("/auth/login/email-code/verify", {
      method: "POST",
      body: JSON.stringify({ email, code }),
    });
    setAccessToken(result.accessToken);
    return result;
  },
  getCaptcha: () => request<AuthCaptcha>("/auth/captcha"),
  requestRegisterCode: (email: string) =>
    request<EmailCodeSent>("/auth/register/email-code", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  requestLoginCode: (email: string) =>
    request<EmailCodeSent>("/auth/login/email-code/request", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  logout: () => setAccessToken(undefined),
  me: () => request<{ user: { id: string; username: string; email?: string; role: string } }>("/auth/me"),

  // ---------------------------------------------------------------- 个人资料
  getProfile: () => request<UserProfile>("/users/me"),
  updateProfile: (input: UserProfileUpdateRequest) =>
    request<UserProfile>("/users/me", { method: "PATCH", body: JSON.stringify(input) }),

  // ---------------------------------------------------------------- 养殖场
  listFarms: (page = 1, pageSize = 20, q?: string) =>
    request<FarmPage>(`/farms${queryString({ page, pageSize, q })}`),
  createFarm: (input: FarmCreateRequest) =>
    request<Farm>("/farms", { method: "POST", body: JSON.stringify(input) }),
  getFarm: (id: string) => request<Farm>(`/farms/${id}`),
  updateFarm: (id: string, input: FarmUpdateRequest) =>
    request<Farm>(`/farms/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  getFarmSummary: (id: string) => request<FarmSummary>(`/farms/${id}/summary`),
  getFarmAdvice: (id: string) => request<FarmAdvice>(`/farms/${id}/advice`),
  listFarmReports: (id: string, page = 1, pageSize = 20, status?: string, q?: string) =>
    request<ReportListPage>(`/farms/${id}/reports${queryString({ page, pageSize, status, q })}`),
  listFarmPhotos: (id: string, page = 1, pageSize = 24) =>
    request<FarmPhotoPage>(`/farms/${id}/photos${queryString({ page, pageSize })}`),
  uploadFarmPhoto: (id: string, file: File, caption?: string) => {
    const formData = new FormData();
    formData.append("file", file);
    if (caption) formData.append("caption", caption);
    return request<FarmPhoto>(`/farms/${id}/photos`, { method: "POST", body: formData });
  },
  deleteFarmPhoto: (farmId: string, photoId: string) =>
    request<{ ok: boolean }>(`/farms/${farmId}/photos/${photoId}`, { method: "DELETE" }),
  fetchFarmPhotoUrl: (photoUrl: string) => {
    // photoUrl 可能是绝对路径 /api/v1/...，裁掉 API base 前缀后复用鉴权请求。
    const normalized = photoUrl.startsWith(API_BASE_URL)
      ? photoUrl.slice(API_BASE_URL.length)
      : photoUrl.startsWith("/api/v1")
        ? photoUrl.slice("/api/v1".length)
        : photoUrl;
    return fetchBlobUrl(normalized.startsWith("/") ? normalized : `/${normalized}`);
  },

  // ---------------------------------------------------------------- 视频
  uploadVideo: (file: File, farmId?: string) => {
    const formData = new FormData();
    formData.append("file", file);
    if (farmId) formData.append("farmId", farmId);
    return request<VideoAsset>("/videos", { method: "POST", body: formData });
  },
  listVideos: (page = 1, pageSize = 20, status?: string, farmId?: string) =>
    request<VideoPage>(`/videos${queryString({ page, pageSize, status, farmId })}`),
  getVideo: (id: string) => request<VideoAsset>(`/videos/${id}`),

  // ---------------------------------------------------------------- 模型目录
  listModelVersions: (task?: string) =>
    request<ModelVersion[]>(`/model-versions${queryString({ task })}`),

  // ---------------------------------------------------------------- 照片分析
  /** 多选图片或 ZIP 一次提交，后端返回照片批次资产与排队中的分析任务。 */
  uploadPhotoAnalysis: (files: File[], farmId?: string, modelVersion?: string) => {
    const formData = new FormData();
    for (const file of files) formData.append("files", file);
    if (farmId) formData.append("farmId", farmId);
    if (modelVersion) formData.append("modelVersion", modelVersion);
    return request<PhotoAnalysisResponse>("/photo-analysis", { method: "POST", body: formData });
  },
  /** 照片任务的标注图要带 Bearer，先换 blob URL 再交给 <img>；name 为纯文件名。 */
  fetchResultPhoto: (jobId: string, name: string) =>
    fetchBlobUrl(`/analysis-jobs/${jobId}/result-photo/${encodeURIComponent(name)}`),

  // ---------------------------------------------------------------- 分析任务
  createAnalysisJob: (input: AnalysisJobCreateRequest) =>
    request<AnalysisJob>("/analysis-jobs", { method: "POST", body: JSON.stringify(input) }),
  listAnalysisJobs: (page = 1, pageSize = 20, status?: string, videoId?: string) =>
    request<AnalysisJobPage>(
      `/analysis-jobs${queryString({ page, pageSize, status, videoId })}`,
    ),
  getAnalysisJob: (id: string) => request<AnalysisJob>(`/analysis-jobs/${id}`),
  listJobAttempts: (id: string) =>
    request<{ items: JobAttempt[] }>(`/analysis-jobs/${id}/attempts`),
  cancelAnalysisJob: (id: string) =>
    request<AnalysisJob>(`/analysis-jobs/${id}/cancel`, { method: "POST" }),
  getReport: (jobId: string) => request<Report>(`/analysis-jobs/${jobId}/report`),
  fetchResultVideo: (jobId: string) =>
    fetchBlobUrl(`/analysis-jobs/${jobId}/result-video`),

  // ---------------------------------------------------------------- 报告中心
  listReports: (page = 1, pageSize = 20, q?: string, farmId?: string, status?: string) =>
    request<ReportListPage>(`/reports${queryString({ page, pageSize, q, farmId, status })}`),

  // ---------------------------------------------------------------- 管理员
  getAdminSummary: () => request<AdminSystemSummary>("/admin/system/summary"),
  listUsers: (page = 1, pageSize = 20, status?: string, q?: string) =>
    request<UserPage>(`/admin/users${queryString({ page, pageSize, status, q })}`),
  setUserStatus: (id: string, status: "ACTIVE" | "DISABLED") =>
    request<{ ok: boolean }>(`/admin/users/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  listAdminJobs: (page = 1, pageSize = 20, status?: string) =>
    request<AnalysisJobPage>(`/admin/jobs${queryString({ page, pageSize, status })}`),
  retryAdminJob: (id: string) =>
    request<AnalysisJob>(`/admin/jobs/${id}/retry`, { method: "POST" }),
  cancelAdminJob: (id: string) =>
    request<AnalysisJob>(`/admin/jobs/${id}/cancel`, { method: "POST" }),

  // ---------------------------------------------------------------- 性能测试
  listPerformanceRuns: () => request<PerformanceRunPage>("/performance-tests"),
  getPerformanceRun: (id: string) => request<PerformanceRun>(`/performance-tests/${id}`),
  startPerformanceRun: (input: PerformanceStartRequest) =>
    request<PerformanceRun>("/performance-tests", {
      method: "POST",
      body: JSON.stringify(input),
    }),
};
