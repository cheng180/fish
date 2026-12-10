import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { UserEntity } from "../users/user.entity.js";
import { loadEnv } from "../config/env.js";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { CaptchaService } from "./captcha.service.js";
import { MailService } from "./mail.service.js";
import { VerificationCodeService } from "./verification-code.service.js";

@Module({
  imports: [
    TypeOrmModule.forFeature([UserEntity]),
    JwtModule.registerAsync({
      useFactory: () => {
        const env = loadEnv();
        return { secret: env.jwtSecret, signOptions: { expiresIn: env.jwtExpiresInSeconds } };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, CaptchaService, VerificationCodeService, MailService],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
