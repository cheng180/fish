/**
 * 前端调用轨迹（HTTP Trace）：
 * - 只采集当前浏览器会话中由前端发起的 fetch/API 调用；
 * - 记录协议、状态、耗时、Resource Timing 分阶段耗时、请求/响应头和脱敏后的 body 预览；
 * - 内存 + sessionStorage 环形缓冲，最多 200 条；
 * - 不记录 Authorization、cookie、密码、token、验证码、邮箱/手机号等敏感内容。
 *
 * 规范见 docs/design/request-tracing.md。
 */

export type HttpTraceTiming = {
  totalMs: number;
  dnsMs: number;
  connectMs: number;
  tlsMs: number;
  ttfbMs: number;
  downloadMs: number;
};

export type HttpTrace = {
  id: string;
  traceId: string;
  startedAt: number;
  method: string;
  path: string;
  url: string;
  protocol: string;
  status: number;
  ok: boolean;
  durationMs: number;
  requestHeaders: Record<string, string>;
  responseHeaders: Record<string, string>;
  requestBodyPreview?: string;
  responseBodyPreview?: string;
  responseBytes?: number;
  kind: "api" | "blob";
  failure?: string;
  timing: HttpTraceTiming;
};

export type RecordHttpTraceInput = {
  method: string;
  path: string;
  url: string;
  status: number;
  ok: boolean;
  startedAt: number;
  startedPerf?: number;
  durationMs: number;
  requestHeaders?: Record<string, string>;
  responseHeaders?: Record<string, string>;
  requestBodyPreview?: string;
  responseBodyPreview?: string;
  responseBytes?: number;
  kind?: "api" | "blob";
  failure?: string;
};

const MAX_TRACES = 200;
const STORAGE_KEY = "fish.http-trace.v1";
const listeners = new Set<() => void>();
let traces: HttpTrace[] = load();

function load(): HttpTrace[] {
  try {
    const raw = globalThis.sessionStorage?.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HttpTrace[]).slice(0, MAX_TRACES) : [];
  } catch {
    return [];
  }
}

function persist(): void {
  try {
    globalThis.sessionStorage?.setItem(STORAGE_KEY, JSON.stringify(traces));
  } catch {
    /* 存储配额/隐私模式：保留内存轨迹即可 */
  }
}

function notify(): void {
  for (const listener of listeners) listener();
}

function makeId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") return cryptoApi.randomUUID();
  return `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function phase(start: number, end: number): number {
  return start > 0 && end >= start ? Math.max(0, end - start) : 0;
}

function timingFor(url: string, startedPerf: number | undefined, startedAt: number, durationMs: number): {
  protocol: string;
  timing: HttpTraceTiming;
  found: boolean;
} {
  let entry: PerformanceResourceTiming | undefined;
  try {
    const entries = performance.getEntriesByName(url, "resource") as PerformanceResourceTiming[];
    entry = entries
      .filter((candidate) => startedPerf === undefined || candidate.startTime >= startedPerf - 5)
      .at(-1);
  } catch {
    entry = undefined;
  }
  if (!entry) {
    let protocol = "unknown";
    try {
      protocol = new URL(url, globalThis.location?.href ?? "http://localhost").protocol.replace(":", "");
    } catch {
      /* ignore */
    }
    return {
      protocol,
      timing: { totalMs: round(durationMs), dnsMs: 0, connectMs: 0, tlsMs: 0, ttfbMs: 0, downloadMs: 0 },
      found: false,
    };
  }
  const dnsMs = phase(entry.domainLookupStart, entry.domainLookupEnd);
  const connectMs = phase(entry.connectStart, entry.connectEnd);
  const tlsMs = entry.secureConnectionStart > 0 ? phase(entry.secureConnectionStart, entry.connectEnd) : 0;
  const ttfbMs = phase(entry.requestStart || entry.connectEnd, entry.responseStart);
  const downloadMs = phase(entry.responseStart, entry.responseEnd);
  return {
    protocol: entry.nextHopProtocol || "unknown",
    timing: {
      totalMs: round(entry.duration || durationMs),
      dnsMs: round(dnsMs),
      connectMs: round(connectMs),
      tlsMs: round(tlsMs),
      ttfbMs: round(ttfbMs),
      downloadMs: round(downloadMs),
    },
    found: true,
  };
}

function sensitiveKey(key: string): boolean {
  return /(password|passwd|token|secret|authorization|cookie|captcha|email|phone|credential|signature|^image$)/i.test(key);
}

function redactValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactValue);
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      result[key] = sensitiveKey(key) ? "[redacted]" : redactValue(item);
    }
    return result;
  }
  if (typeof value === "string") {
    return value
      .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
      .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, "[jwt redacted]");
  }
  return value;
}

/** 供 UI/测试使用：先按 JSON 结构脱敏，再截断为可读预览。 */
export function sanitizePreview(raw: string | undefined, maxLength = 1400): string | undefined {
  if (!raw) return undefined;
  const text = raw.trim();
  if (!text) return undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    return JSON.stringify(redactValue(parsed), null, 2).slice(0, maxLength);
  } catch {
    return String(redactValue(text)).slice(0, maxLength);
  }
}

/** 请求/响应头只保留安全字段；Authorization/Cookie 永远不进入轨迹。 */
export function sanitizeHeaders(headers: Record<string, string> | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers ?? {})) {
    if (!key || sensitiveKey(key)) continue;
    result[key] = String(value).slice(0, 300);
  }
  return result;
}

export function getHttpTraces(): HttpTrace[] {
  return traces;
}

export function subscribeHttpTraces(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function clearHttpTraces(): void {
  traces = [];
  persist();
  notify();
}

export function recordHttpTrace(input: RecordHttpTraceInput): HttpTrace {
  const { protocol, timing } = timingFor(
    input.url,
    input.startedPerf,
    input.startedAt,
    input.durationMs,
  );
  const trace: HttpTrace = {
    id: makeId(),
    traceId: makeId(),
    startedAt: input.startedAt,
    method: input.method.toUpperCase(),
    path: input.path,
    url: input.url,
    protocol,
    status: input.status,
    ok: input.ok,
    durationMs: round(input.durationMs),
    requestHeaders: sanitizeHeaders(input.requestHeaders),
    responseHeaders: sanitizeHeaders(input.responseHeaders),
    requestBodyPreview: sanitizePreview(input.requestBodyPreview),
    responseBodyPreview: sanitizePreview(input.responseBodyPreview),
    responseBytes: input.responseBytes,
    kind: input.kind ?? "api",
    failure: input.failure?.slice(0, 300),
    timing,
  };
  traces = [trace, ...traces].slice(0, MAX_TRACES);
  persist();
  notify();
  // Resource Timing 可能比 fetch Promise 晚一个任务才出现；稍后补全协议和阶段瀑布，
  // 不在请求路径上阻塞 UI。
  if (typeof globalThis.setTimeout === "function") {
    globalThis.setTimeout(() => {
      const current = traces.find((item) => item.id === trace.id);
      if (!current) return;
      const later = timingFor(input.url, input.startedPerf, input.startedAt, input.durationMs);
      if (!later.found) return;
      current.protocol = later.protocol;
      current.timing = later.timing;
      current.durationMs = later.timing.totalMs;
      persist();
      notify();
    }, 150);
  }
  return trace;
}
