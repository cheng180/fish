import { Injectable } from "@nestjs/common";
import { randomInt, randomUUID } from "node:crypto";

type CaptchaEntry = {
  code: string;
  expiresAt: number;
  attempts: number;
};

/** 4 位图形验证码；内存存储，单实例部署使用，多实例需换 Redis/DB。 */
@Injectable()
export class CaptchaService {
  private readonly entries = new Map<string, CaptchaEntry>();
  private readonly ttlMs = 3 * 60 * 1000;
  private readonly maxAttempts = 3;

  constructor() {
    const timer = setInterval(() => this.sweep(), 60_000);
    timer.unref?.();
  }

  issue(): { captchaId: string; image: string; expiresIn: number } {
    const code = Array.from({ length: 4 }, () =>
      "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(0, 32)],
    ).join("");
    const captchaId = randomUUID();
    this.entries.set(captchaId, {
      code,
      expiresAt: Date.now() + this.ttlMs,
      attempts: 0,
    });
    return {
      captchaId,
      image: `data:image/svg+xml;base64,${Buffer.from(renderCaptchaSvg(code)).toString("base64")}`,
      expiresIn: Math.floor(this.ttlMs / 1000),
    };
  }

  verify(captchaId: string | undefined, code: string | undefined): boolean {
    if (!captchaId || !code) return false;
    const entry = this.entries.get(captchaId);
    if (!entry) return false;
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(captchaId);
      return false;
    }
    entry.attempts += 1;
    if (entry.attempts > this.maxAttempts) {
      this.entries.delete(captchaId);
      return false;
    }
    if (entry.code.toUpperCase() !== code.trim().toUpperCase()) return false;
    this.entries.delete(captchaId);
    return true;
  }

  private sweep(): void {
    const now = Date.now();
    for (const [id, entry] of this.entries) {
      if (entry.expiresAt <= now) this.entries.delete(id);
    }
  }
}

function renderCaptchaSvg(code: string): string {
  const noise = Array.from({ length: 6 }, () => {
    const x1 = randomInt(0, 160);
    const y1 = randomInt(0, 50);
    const x2 = randomInt(0, 160);
    const y2 = randomInt(0, 50);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#8090b0" stroke-width="1" opacity=".5"/>`;
  }).join("");
  const text = code
    .split("")
    .map(
      (char, index) =>
        `<text x="${18 + index * 32}" y="${34 + randomInt(-3, 4)}" font-size="28" font-family="monospace" fill="#17324d" transform="rotate(${randomInt(-12, 13)} ${18 + index * 32} 30)">${char}</text>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="50" viewBox="0 0 160 50"><rect width="160" height="50" fill="#eef4fb"/>${noise}${text}</svg>`;
}
