import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC_KEY = "fish:isPublic";

/** 标记不需要登录态的路由（注册、登录、健康检查、worker 内部接口单独用 token 校验）。 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
