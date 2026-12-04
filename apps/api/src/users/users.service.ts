import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, type QueryDeepPartialEntity } from "typeorm";
import {
  UserProfileSchema,
  UserProfileUpdateSchema,
  type UserProfile,
} from "@fish/contracts";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { notFound, parseOrThrow } from "../common/api-error.js";
import { FarmEntity } from "../farms/farm.entity.js";
import { UserEntity } from "./user.entity.js";

function hasKey(value: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

/** 个人资料：只允许改 displayName/phone，角色、状态、密码都不在一等公民接口里。 */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectRepository(FarmEntity) private readonly farms: Repository<FarmEntity>,
  ) {}

  async getProfile(user: AuthenticatedUser): Promise<UserProfile> {
    const entity = await this.users.findOne({ where: { id: user.id } });
    if (!entity) throw notFound("用户不存在");
    return this.toProfile(entity);
  }

  async updateProfile(user: AuthenticatedUser, input: unknown): Promise<UserProfile> {
    const request = parseOrThrow(UserProfileUpdateSchema, input);
    const patch: QueryDeepPartialEntity<UserEntity> = {};
    // 空串统一存 NULL：旧用户 displayName/phone 为空时读取仍返回完整 profile。
    if (hasKey(request, "displayName")) patch.displayName = request.displayName || null;
    if (hasKey(request, "phone")) patch.phone = request.phone || null;
    if (Object.keys(patch).length > 0) {
      await this.users.update({ id: user.id }, patch);
    }
    return this.getProfile(user);
  }

  private async toProfile(entity: UserEntity): Promise<UserProfile> {
    const farmCount = await this.farms.count({ where: { ownerId: entity.id } });
    return UserProfileSchema.parse({
      id: entity.id,
      username: entity.username,
      role: entity.role,
      status: entity.status,
      farmCount,
      createdAt: entity.createdAt.toISOString(),
      ...(entity.displayName ? { displayName: entity.displayName } : {}),
      ...(entity.phone ? { phone: entity.phone } : {}),
    });
  }
}
