import { Injectable, Optional } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import {
  AuthLoginSchema,
  AuthRegisterSchema,
  type PublicUser,
} from "@fish/contracts";
import { Repository } from "typeorm";
import { InjectRepository } from "@nestjs/typeorm";
import { badRequest, conflict, parseOrThrow, unauthorized } from "../common/api-error.js";
import { loadEnv } from "../config/env.js";
import { UserEntity } from "../users/user.entity.js";
import type { AuthenticatedUser, JwtPayload } from "./auth.types.js";
import { CaptchaService } from "./captcha.service.js";
import { MailService } from "./mail.service.js";
import { VerificationCodeService, normalizeEmail } from "./verification-code.service.js";

@Injectable()
export class AuthService {
  private readonly jwt: JwtService;

  constructor(
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    jwt?: JwtService,
    @Optional() private readonly captcha?: CaptchaService,
    @Optional() private readonly codes?: VerificationCodeService,
    @Optional() private readonly mailer?: MailService,
  ) {
    const env = loadEnv();
    this.jwt = jwt ?? new JwtService({ secret: env.jwtSecret });
  }

  /** 发送注册邮箱验证码。邮箱已注册时返回 EMAIL_TAKEN，方便前端提示改邮箱。 */
  async requestRegisterCode(emailInput: string) {
    const email = normalizeEmail(emailInput);
    const existing = await this.users.findOne({ where: { email } });
    if (existing) {
      throw conflict("EMAIL_TAKEN", "该邮箱已被注册");
    }
    if (!this.codes || !this.mailer) {
      throw badRequest("EMAIL_UNAVAILABLE", "邮箱验证服务未配置");
    }
    const { code, cooldownSeconds } = this.codes.issue(email, "register");
    await this.mailer.sendCode(email, code, "register");
    return {
      ok: true,
      cooldownSeconds,
      ...(this.mailer.debugCodeEnabled ? { debugCode: code } : {}),
    };
  }

  async register(input: unknown) {
    const request = parseOrThrow(AuthRegisterSchema, input);
    const email = normalizeEmail(request.email);
    const [usernameTaken, emailTaken] = await Promise.all([
      this.users.findOne({ where: { username: request.username } }),
      this.users.findOne({ where: { email } }),
    ]);
    if (usernameTaken) throw conflict("USERNAME_TAKEN", "该用户名已被注册");
    if (emailTaken) throw conflict("EMAIL_TAKEN", "该邮箱已被注册");
    // 生产环境 Nest 会注入 codes；单元测试可省略以保持纯仓库测试。
    this.codes?.verify(email, "register", request.emailCode);

    const user = this.users.create({
      id: randomUUID(),
      username: request.username,
      email,
      passwordHash: await bcrypt.hash(request.password, 10),
      role: "USER",
      status: "ACTIVE",
    });
    await this.users.insert(user);
    return this.buildSession(user);
  }

  async login(input: unknown) {
    const request = parseOrThrow(AuthLoginSchema, input);
    const env = loadEnv();
    if (this.captcha && env.authCaptchaRequired) {
      if (!this.captcha.verify(request.captchaId, request.captchaCode)) {
        throw badRequest("CODE_INVALID", "图形验证码错误或已过期，请刷新重试");
      }
    }

    const user = await this.findByLoginIdentifier(request.username);
    if (!user || !(await bcrypt.compare(request.password, user.passwordHash))) {
      throw unauthorized("用户名/邮箱或密码错误");
    }
    if (user.status === "DISABLED") {
      throw unauthorized("账号已被禁用，请联系管理员");
    }
    return this.buildSession(user);
  }

  /** 发送邮箱登录验证码。为避免邮箱枚举，未注册邮箱也返回同样的 ok。 */
  async requestLoginCode(emailInput: string) {
    const email = normalizeEmail(emailInput);
    if (!this.codes || !this.mailer) {
      throw badRequest("EMAIL_UNAVAILABLE", "邮箱验证服务未配置");
    }
    const { code, cooldownSeconds } = this.codes.issue(email, "login");
    const user = await this.users.findOne({ where: { email } });
    if (user && user.status !== "DISABLED") {
      await this.mailer.sendCode(email, code, "login");
    }
    return {
      ok: true,
      cooldownSeconds,
      ...(this.mailer.debugCodeEnabled ? { debugCode: code } : {}),
    };
  }

  async loginWithEmailCode(emailInput: string, code: string) {
    const email = normalizeEmail(emailInput);
    if (!this.codes) throw badRequest("EMAIL_UNAVAILABLE", "邮箱验证服务未配置");
    this.codes.verify(email, "login", code);
    const user = await this.users.findOne({ where: { email } });
    if (!user || user.status === "DISABLED") {
      throw unauthorized("账号不可用，请联系管理员");
    }
    return this.buildSession(user);
  }

  /** JWT guard 每次请求都回查数据库，禁用账号立即失效。 */
  async findActiveUser(id: string): Promise<AuthenticatedUser | undefined> {
    const user = await this.users.findOne({ where: { id } });
    if (!user || user.status !== "ACTIVE") return undefined;
    return { id: user.id, username: user.username, role: user.role };
  }

  async findById(id: string) {
    return this.users.findOne({ where: { id } });
  }

  /** 修改密码：用于管理员首次登录后改掉默认密码。 */
  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw unauthorized();
    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw unauthorized("当前密码不正确");
    }
    await this.users.update({ id: userId }, { passwordHash: await bcrypt.hash(newPassword, 10) });
    return { ok: true };
  }

  private async findByLoginIdentifier(identifier: string): Promise<UserEntity | null> {
    const normalized = identifier.trim();
    if (normalized.includes("@")) {
      return this.users.findOne({ where: { email: normalizeEmail(normalized) } });
    }
    return this.users.findOne({ where: { username: normalized } });
  }

  private async buildSession(user: UserEntity) {
    const payload: JwtPayload = { sub: user.id, username: user.username, role: user.role };
    // 桌面端“自动登录”只保存 accessToken（没有 refresh token），用户要求保持到主动退出登录。
    // 这里签发 100 年的长期 token；退出登录由客户端清除本地 token，账号状态仍由 JwtAuthGuard 每次回查。
    const expiresIn = 100 * 365 * 24 * 60 * 60;
    return {
      accessToken: await this.jwt.signAsync(payload, { expiresIn }),
      expiresIn,
      user: toPublicUser(user),
    };
  }
}

export function toPublicUser(
  user: Pick<UserEntity, "id" | "username" | "role" | "email">,
): PublicUser {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    ...(user.email ? { email: user.email } : {}),
  };
}
