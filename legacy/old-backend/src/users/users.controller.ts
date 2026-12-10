import { Body, Controller, Get, Patch } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { CurrentUser } from "../auth/current-user.decorator.js";
import { UsersService } from "./users.service.js";

@Controller("users")
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get("me")
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getProfile(user);
  }

  @Patch("me")
  updateMe(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) {
    return this.usersService.updateProfile(user, body);
  }
}
