import { describe, expect, it } from "vitest";
import { CaptchaService } from "./captcha.service.js";
import { VerificationCodeService } from "./verification-code.service.js";

describe("VerificationCodeService", () => {
  it("issues a one-time 6-digit code and verifies it", () => {
    const service = new VerificationCodeService();
    const { code, cooldownSeconds } = service.issue("Alice@Example.com", "register");
    expect(code).toMatch(/^\d{6}$/);
    expect(cooldownSeconds).toBe(60);
    expect(() => service.verify("alice@example.com", "register", code)).not.toThrow();
    // 一次性：验证成功后再次验证应要求重新获取。
    expect(() => service.verify("alice@example.com", "register", code)).toThrow();
  });

  it("rejects a wrong code and keeps the entry for retry", () => {
    const service = new VerificationCodeService();
    const { code } = service.issue("bob@example.com", "login");
    expect(() => service.verify("bob@example.com", "login", code === "000000" ? "111111" : "000000")).toThrow();
    expect(() => service.verify("bob@example.com", "login", code)).not.toThrow();
  });

  it("enforces a 60 second resend cooldown", () => {
    const service = new VerificationCodeService();
    service.issue("carol@example.com", "register");
    expect(() => service.issue("carol@example.com", "register")).toThrow();
  });
});

describe("CaptchaService", () => {
  it("issues an SVG data URI and rejects an unknown challenge", () => {
    const service = new CaptchaService();
    const challenge = service.issue();
    expect(challenge.captchaId).toMatch(/[0-9a-f-]{36}/);
    expect(challenge.image.startsWith("data:image/svg+xml;base64,")).toBe(true);
    expect(challenge.expiresIn).toBeGreaterThan(0);
    expect(service.verify("missing", "ABCD")).toBe(false);
  });
});
