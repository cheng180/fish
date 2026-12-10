import { SetMetadata } from "@nestjs/common";
import type { UserRole } from "@fish/contracts";

export const ROLES_KEY = "fish:roles";

/** 角色要求，配合全局 RolesGuard 使用。 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
