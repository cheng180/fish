import type { UserRole } from "@fish/contracts";

/** JWT 里只放最小身份信息，角色和状态每次从数据库校验。 */
export type JwtPayload = {
  sub: string;
  username: string;
  role: UserRole;
};

export type AuthenticatedUser = {
  id: string;
  username: string;
  role: UserRole;
};
