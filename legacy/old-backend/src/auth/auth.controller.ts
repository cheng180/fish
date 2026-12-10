import { Body, Controller, Get, Patch, Post } from "@nestjs/common";
import {
  AuthLoginSchema,
  AuthRegisterSchema,
  EmailCodeRequestSchema,
  EmailCodeVerifySchema,
} from "@fish/contracts";
import { z } from "zod";
import { CurrentUser } from "./current-user.decorator.js";
import { Public } from "./public.decorator.js";
import { AuthService } from "./auth.service.js";
import { CaptchaService } from "./captcha.service.js";
import type { AuthenticatedUser } from "./auth.types.js";
import { parseOrThrow } from "../common/api-error.js";

const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(128),
  newPassword: z.string().min(8).max(128),
});

@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly captcha: CaptchaService,
  ) {}

  @Public()
  @Get("captcha")
  getCaptcha() {
    return this.captcha.issue();
  }

  @Public()
  @Post("register/email-code")
  requestRegisterCode(@Body() input: unknown) {
    const request = parseOrThrow(EmailCodeRequestSchema, input);
    return this.authService.requestRegisterCode(request.email);
  }

  @Public()
  @Post("register")
  register(@Body() input: unknown) {
    parseOrThrow(AuthRegisterSchema, input);
    return this.authService.register(input);
  }

  @Public()
  @Post("login/email-code/request")
  requestLoginCode(@Body() input: unknown) {
    const request = parseOrThrow(EmailCodeRequestSchema, input);
    return this.authService.requestLoginCode(request.email);
  }

  @Public()
  @Post("login/email-code/verify")
  loginWithEmailCode(@Body() input: unknown) {
    const request = parseOrThrow(EmailCodeVerifySchema, input);
    return this.authService.loginWithEmailCode(request.email, request.code);
  }

  @Public()
  @Post("login")
  login(@Body() input: unknown) {
    parseOrThrow(AuthLoginSchema, input);
    return this.authService.login(input);
  }

  @Get("me")
  me(@CurrentUser() user: AuthenticatedUser) {
    return { user };
  }

  @Patch("password")
  changePassword(@CurrentUser() user: AuthenticatedUser, @Body() input: unknown) {
    const request = parseOrThrow(ChangePasswordSchema, input);
    return this.authService.changePassword(user.id, request.currentPassword, request.newPassword);
  }
}
