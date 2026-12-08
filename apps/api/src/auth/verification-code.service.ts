import { Injectable } from "@nestjs/common";
import { createHash, randomInt } from "node:crypto";
import { HttpStatus } from "@nestjs/common";
import { apiError } from "../common/api-error.js";

export type CodePurpose = "register" | "login";

type CodeEntry = {
  hash: string;
  expiresAt: number;
  nextSendAt: number;
  attempts: number;
};

/** 邮箱验证码：6 位数字、5 分钟有效、一次性、60 秒重发、最多 5 次尝试。 */
@Injectable()
export class VerificationCodeService {
  private readonly entries = new Map<string, CodeEntry>();
  private readonly ttlMs = 5 * 60 * 1000;
  private readonly cooldownMs = 60 * 1000;
  private readonly maxAttempts = 5;

  issue(
    email: string,
    purpose: CodePurpose,
  ): { code: string; cooldownSeconds: number } {
    const normalized = normalizeEmail(email);
    const key = this.key(purpose, normalized);
    const now = Date.now();
    const existing = this.entries.get(key);
    if (existing && existing.nextSendAt > now) {
      const wait = Math.ceil((existing.nextSendAt - now) / 1000);
      throw apiError(
        HttpStatus.TOO_MANY_REQUESTS,
        "TOO_MANY_REQUESTS",
        `验证码发送过于频繁，请 ${wait} 秒后再试`,
      );
    }
    const code = String(randomInt(100000, 1000000));
    this.entries.set(key, {
      hash: hashCode(code),
      expiresAt: now + this.ttlMs,
      nextSendAt: now + this.cooldownMs,
      attempts: 0,
    });
    return { code, cooldownSeconds: Math.floor(this.cooldownMs / 1000) };
  }

  verify(email: string, purpose: CodePurpose, code: string): void {
    const key = this.key(purpose, normalizeEmail(email));
    const entry = this.entries.get(key);
    if (!entry) {
      throw apiError(HttpStatus.BAD_REQUEST, "CODE_EXPIRED", "验证码不存在或已过期，请重新获取");
    }
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      throw apiError(HttpStatus.BAD_REQUEST, "CODE_EXPIRED", "验证码已过期，请重新获取");
    }
    entry.attempts += 1;
    if (entry.attempts > this.maxAttempts) {
      this.entries.delete(key);
      throw apiError(
        HttpStatus.TOO_MANY_REQUESTS,
        "TOO_MANY_REQUESTS",
        "验证码尝试次数过多，请重新获取",
      );
    }
    if (entry.hash !== hashCode(code.trim())) {
      throw apiError(HttpStatus.BAD_REQUEST, "CODE_INVALID", "验证码错误");
    }
    this.entries.delete(key);
  }

  private key(purpose: CodePurpose, email: string): string {
    return `${purpose}:${email}`;
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashCode(code: string): string {
  return createHash("sha256").update(`fish-auth:${code}`).digest("hex");
}
