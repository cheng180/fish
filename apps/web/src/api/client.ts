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

  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });

  if (!response.ok) {
    const payload = (await response.json().catch(() => undefined)) as
      | { code?: string; message?: string }
      | undefined;
    throw new ApiError(
      response.status,
      payload?.code ?? "HTTP_ERROR",
      payload?.message ?? `Request failed with status ${response.status}`,
    );
  }

  return response.json() as Promise<T>;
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
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!response.ok) return undefined;
  const blob = await response.blob();
  return URL.createObjectURL(blob);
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

  // ---------------------------------------------------------------- 照片分析
  /** 多选图片或 ZIP 一次提交，后端返回照片批次资产与排队中的分析任务。 */
  uploadPhotoAnalysis: (files: File[], farmId?: string) => {
    const formData = new FormData();
    for (const file of files) formData.append("files", file);
    if (farmId) formData.append("farmId", farmId);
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
