import { beforeEach, describe, expect, it } from "vitest";
import {
  clearHttpTraces,
  getHttpTraces,
  recordHttpTrace,
  sanitizeHeaders,
  sanitizePreview,
  subscribeHttpTraces,
} from "./http-trace.js";

describe("http trace", () => {
  beforeEach(() => {
    clearHttpTraces();
    sessionStorage.clear();
  });

  it("redacts sensitive headers and body fields", () => {
    expect(
      sanitizeHeaders({
        Authorization: "Bearer secret",
        Cookie: "fish.accessToken=secret",
        "Content-Type": "application/json",
      }),
    ).toEqual({ "Content-Type": "application/json" });

    const preview = sanitizePreview(
      JSON.stringify({ username: "u", password: "p", accessToken: "t", email: "a@b.c", ok: true }),
    );
    expect(preview).toContain("[redacted]");
    expect(preview).not.toContain('"p"');
    expect(preview).not.toContain('"t"');
    expect(preview).not.toContain("a@b.c");
    expect(preview).toContain('"ok": true');
  });

  it("records newest first, notifies subscribers and clears", () => {
    let notifications = 0;
    const unsubscribe = subscribeHttpTraces(() => {
      notifications += 1;
    });
    recordHttpTrace({
      method: "get",
      path: "/api/v1/health",
      url: "https://example.test/api/v1/health",
      status: 200,
      ok: true,
      startedAt: Date.now(),
      startedPerf: performance.now(),
      durationMs: 12,
    });
    recordHttpTrace({
      method: "GET",
      path: "/api/v1/farms",
      url: "https://example.test/api/v1/farms",
      status: 401,
      ok: false,
      startedAt: Date.now(),
      startedPerf: performance.now(),
      durationMs: 20,
    });
    const traces = getHttpTraces();
    expect(traces).toHaveLength(2);
    expect(traces[0].path).toBe("/api/v1/farms");
    expect(traces[1].method).toBe("GET");
    expect(notifications).toBe(2);
    unsubscribe();
    clearHttpTraces();
    expect(getHttpTraces()).toHaveLength(0);
  });
});
