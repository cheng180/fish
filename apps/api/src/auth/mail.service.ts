import { Injectable, Logger } from "@nestjs/common";
import nodemailer, { type Transporter } from "nodemailer";
import { HttpStatus } from "@nestjs/common";
import { loadEnv } from "../config/env.js";
import { apiError } from "../common/api-error.js";
import type { CodePurpose } from "./verification-code.service.js";

/** 邮件发送端口：开发环境无 SMTP 时只写服务端日志，绝不把验证码返回给 HTTP。 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly env = loadEnv();
  private readonly transporter: Transporter | null;

  constructor() {
    const { smtp } = this.env;
    this.transporter =
      smtp.host && smtp.user && smtp.pass
        ? nodemailer.createTransport({
            host: smtp.host,
            port: smtp.port,
            secure: smtp.secure,
            auth: { user: smtp.user, pass: smtp.pass },
          })
        : null;
  }

  async sendCode(email: string, code: string, purpose: CodePurpose): Promise<void> {
    const subject = purpose === "register" ? "【Fish Vision】注册验证码" : "【Fish Vision】登录验证码";
    const text = `您的${purpose === "register" ? "注册" : "登录"}验证码是 ${code}，5 分钟内有效。请勿转发给他人。`;
    if (this.transporter) {
      await this.transporter.sendMail({
        from: this.env.smtp.from,
        to: email,
        subject,
        text,
      });
      return;
    }
    if (this.env.nodeEnv === "production") {
      throw apiError(
        HttpStatus.SERVICE_UNAVAILABLE,
        "EMAIL_UNAVAILABLE",
        "邮件服务未配置，暂时无法发送验证码",
      );
    }
    // 开发环境只写服务端日志；AUTH_EMAIL_DEBUG=true 时由 controller 返回 debugCode。
    this.logger.warn(`[auth-email-dev] ${subject} -> ${email}: ${code}`);
  }

  get debugCodeEnabled(): boolean {
    return this.env.authEmailDebug;
  }
}
