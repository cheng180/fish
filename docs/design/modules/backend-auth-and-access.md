# 账号与权限模块详细设计

对应需求：FR-01（账号与权限）。

## 1. 目标和边界

负责注册、登录、当前用户、改密，以及全站鉴权和角色判断。

- **负责**：账号数据、密码哈希、登录态签发与校验、角色（`USER`/`ADMIN`）、禁用账号拦截、越权判定。
- **不负责**：管理员对用户的增删改（在[报告与管理台模块](./backend-reports-and-admin.md)），第三方登录、短信/邮箱验证、找回密码邮件。

## 2. 数据

`users` 表：

| 列 | 类型 | 说明 |
|---|---|---|
| `id` | char(36) | UUID |
| `username` | varchar(64) | 唯一索引 `uq_users_username` |
| `password_hash` | varchar(100) | bcrypt cost 10，从不返回给客户端 |
| `role` | enum('USER','ADMIN') | 默认 USER |
| `status` | enum('ACTIVE','DISABLED') | 默认 ACTIVE |
| `created_at` / `updated_at` | datetime(3) | |

密码策略：长度 8-128（zod 校验），只存哈希。种子管理员来自 `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD`，已存在时**不覆盖密码**。

## 3. 接口

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| POST | `/api/v1/auth/register` | 公开 | 创建 USER，返回 `{ user }` |
| POST | `/api/v1/auth/login` | 公开 | 返回 `{ accessToken, expiresIn, user }` |
| GET | `/api/v1/auth/me` | 登录 | 返回当前用户 |
| PATCH | `/api/v1/auth/password` | 登录 | 校验旧密码后更新哈希 |

JWT payload 只放 `{ sub, username, role }`；登录 token 有效期固定为 100 年（`auth.service.ts` 的 `buildSession`），对应桌面端“自动登录保持到用户主动退出登录”。`JWT_EXPIRES_IN_SECONDS` 仅保留为 JwtModule 默认值。**角色和状态不信任 token**，每次请求从数据库重新读取（账号禁用/删除立即失效）。

## 4. 鉴权流程

```text
请求 → 是否 @Public?
      ├─ 是 → 放行（worker 接口另有 X-Worker-Token 校验）
      └─ 否 → Authorization: Bearer <jwt>?
              ├─ 缺失/过期 → 401 UNAUTHORIZED
              ├─ 用户不存在或 DISABLED → 401 UNAUTHORIZED
              └─ 通过 → 检查 @Roles
                        ├─ 不满足 → 403 FORBIDDEN
                        └─ 通过 → 进入 controller
```

## 5. 验收口径

- 注册重名返回 409 `USERNAME_TAKEN`；登录密码错误返回 401（不区分账号不存在与密码错误）。
- 禁用账号：已签发的 token 立即失效（401），重新登录也返回 401。
- 普通用户访问 `/admin/**` 返回 403。
- 单测覆盖：注册登录、重名、禁用账号、`findActiveUser`。

## 6. 风险与后续

- 没有 refresh token；登录 token 为 100 年长期有效（见上），退出登录只清客户端本地 token。服务端仍每次回查账号状态（禁用/删除即失效），但没有 token 吊销列表；后续可加 token 版本号。
- 没有登录失败次数限制和验证码，生产前需要加限流。
- 没有找回密码和邮箱验证流程，当前靠管理员重置（下一步补）。
- 管理员改自己密码不强制下线：改密后旧 token 仍然有效到过期，后续可加 token 版本号。
