# Fish Vision 阿里云部署（47.99.72.89）

## 当前可访问地址

- 三项目控制台：`http://47.99.72.89/`
- 鱼类系统：`https://fish.pengweicheng.cn/`
- 登录：`https://fish.pengweicheng.cn/login?next=/farms`
- API 健康检查：`https://fish.pengweicheng.cn/api/v1/health`
- 备用 IP：`http://47.99.72.89/`

> `fish.pengweicheng.cn` 的 DNS A 记录已指向 `47.99.72.89`；Let's Encrypt 证书已签发，HTTP 会 301 到 HTTPS，证书到期 2027-03-13，certbot 自动续期。
> `pengweicheng.cn` 的过期证书也已替换为 Let's Encrypt，图书系统 HTTPS 正常。

## 服务器现状

- Ubuntu 22.04，2 vCPU / 1.6 GiB，40 GB 盘；已加 2 GB swap。
- 原有 `ai-car-sales`（Java，8080）、`chromadb`（8001）、`minio`（9000/9090）继续保留。
- MySQL 8 在宿主机 3306，库 `fish`，用户 `fish`。
- Nginx 1.18：
  - 80/443：`fish.pengweicheng.cn` → `/var/www/fish`，`/api/` 反代 `127.0.0.1:3001`；
  - 80：`47.99.72.89` → `/var/www/fish`，根路径为三项目控制台；
  - 80/443：`pengweicheng.cn` 原站点保持，证书已更新；
  - 8081：备用 Fish 站点（仅本机/放行后可用）。
- API 容器 `fish-api`（host network，3001），worker 容器 `fish-worker`（host network）。
- 模型在 MinIO `fish-models`：
  - `models/seg-002-fish10.onnx`
  - `models/det-002-ten-class.onnx`
  - `models/cls-exp006-seed0.onnx`
  - worker 挂载 `/home/ecs-user/fish/models`，启动时已存在则跳过下载。

## 三项目控制台

`/var/www/fish/portal.html` 是静态控制台，IP 根路径直接返回它：

- 图书管理系统：`https://pengweicheng.cn/`
- Java Spring AI 智能客服：`http://47.99.72.89/ai/`（Nginx 反代 8080，并重写页面里的 `fetch('/api/chat')`）
- 鱼类分割检测系统：`https://fish.pengweicheng.cn/`（海洋首页）

鱼类系统的“返回首页”直接回 `/the-sea-we-breathe/`，不再经过 React 任务台。

## 目录

```text
/home/ecs-user/fish/
  api-app/                 # API 运行目录（dist + node_modules）
  worker-app/              # worker 需要的 apps/api、training 空目录
  storage/                 # API 上传/结果持久化（/data/storage）
  models/                  # worker 模型（/models）
  docker-compose.yml
  .env.api                 # 真实密钥，权限 600
  .env.worker
  nginx-fish-ip.conf
  nginx-fish-subdomain.conf
/var/www/fish/             # 前端 dist + portal.html
```

## 启动/重启

```bash
cd /home/ecs-user/fish
docker compose up -d
docker compose ps
docker logs --tail 50 fish-api
docker logs --tail 50 fish-worker
curl -s http://127.0.0.1:3001/api/v1/health
curl -s -o /dev/null -w '%{http_code}\n' https://fish.pengweicheng.cn/
```

worker 必须和 API 使用同一份上传目录：

```ini
STORAGE_DIR=/data/storage
```

compose 里 worker 需要挂载：

```yaml
- /home/ecs-user/fish/storage:/data/storage
```

否则分析任务会报 `VIDEO_MISSING`。

## 前端更新

本地构建：

```powershell
pnpm --filter @fish/web build
tar -czf fish-web.tar.gz -C apps/web/dist .
```

上传后：

```bash
sudo rm -rf /var/www/fish/*
sudo tar -xzf fish-web.tar.gz -C /var/www/fish
sudo chown -R www-data:www-data /var/www/fish
sudo systemctl reload nginx
```

## API 更新

当前服务器 Docker Hub 拉取不稳定，API 使用“本地构建、上传运行目录、bind mount”的方式：

1. 本地 `pnpm --filter @fish/api build`；
2. `pnpm --filter @fish/api deploy --prod --legacy --config.node-linker=hoisted <out>`；
3. 打包 `<out>` 上传到 `/home/ecs-user/fish/api-app`；
4. `docker restart fish-api`。

`deploy/aliyun/Dockerfile.api` 是常规 Linux Docker 构建路径；在 Linux 构建机上可直接用。注意不要用 Windows 上 `pnpm deploy` 生成的绝对符号链接直接做镜像，必须在 Linux 内安装或用 hoisted 产物。

## 模型更新

```powershell
curl.exe --aws-sigv4 "aws:amz:us-east-1:s3" --user "cheng:$MINIO_SECRET_KEY" `
  -T .\best.onnx "http://47.99.72.89:9000/fish-models/models/seg-002-fish10.onnx"
```

服务器上下载到 `models/` 后 `docker restart fish-worker`。

## 邮箱验证码（SMTP）

服务器 `.env.api` 已配置 163 SMTP，注册/邮箱登录可用：

```ini
SMTP_HOST=smtp.163.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=lhy_sender@163.com
SMTP_PASS=***（163 客户端授权码，存在服务器，不提交仓库）
SMTP_FROM=lhy_sender@163.com
AUTH_EMAIL_DEBUG=false
```

测试：

```bash
curl -sS https://fish.pengweicheng.cn/api/v1/auth/register/email-code \
  -H 'content-type: application/json' \
  -d '{"email":"lhy_sender@163.com"}'
```

返回 `{"ok":true,"cooldownSeconds":60}` 即已提交 SMTP 发送。

## GitHub Actions 自动部署

工作流：`.github/workflows/deploy.yml`，push 到 `main` 或手动触发。

流程：

1. CI 构建 `@fish/contracts`、API、Web；
2. API 打包为 dist、worker 上传源码、Web 打 dist tar；
3. SSH 上传 API dist、worker 源码、compose 和部署脚本；Web 用 `rsync` 增量同步到 `/home/ecs-user/fish/web-staging/`，只传输变化文件；
4. 服务器替换 `api-app`、`worker-app/model_service`、`/var/www/fish`；
5. 先重启 API 并轮询 health，成功后再重启 worker；
6. API 健康失败时自动恢复上一份 `api-app` 并退出。

需要的 GitHub Secrets：

```text
SERVER_HOST      47.99.72.89
SERVER_USER      ecs-user
SERVER_SSH_KEY   专用 ed25519 私钥（公钥已加到服务器 ~/.ssh/authorized_keys）
```

说明：

- 自动部署使用**预构建产物 + bind mount**，不在 2C/1.6G 服务器上拉取 600MB 级镜像；GHCR 镜像仍由 `publish-ghcr.yml` 单独发布，供外部使用。
- Web 使用 `rsync -az --delete` 到 `web-staging`，再由部署脚本 `sudo rsync -a --delete` 到 `/var/www/fish`；避免每次上传约 141MB 的完整前端包。
- `push main` 时 `docs/**`、`testing/**`、`README.md`、`CONTRIBUTING.md`、`LICENSE` 变更不触发部署；需要人工触发时使用 `workflow_dispatch`。
- 部署会直接更新生产；`main` 的规则集要保留 PR + review，不要把自动部署当成绕过评审的理由。
- 前端替换前会保留 `/var/www/fish.prev`；API 失败自动回滚 `api-app`。

## HTTPS## HTTPS

证书由 certbot 管理：

```bash
sudo certbot certificates
sudo certbot renew --dry-run
```

Nginx 配置在 `/etc/nginx/sites-available/fish-subdomain`，不要手工覆盖 certbot 生成的 443 段。

## 已知限制

- 服务器只有 1.6 GiB 内存，Docker 大批量镜像操作会让 SSH/服务短时失去响应；更新尽量在低峰、分步执行。
- 非标准端口（8081/3001/9000）在公网访问不稳定，统一走 80/443 的 Nginx 反代。
- Java 智能客服页面已接入 `/ai/`；其对话接口本身如返回 500，需要单独检查该 Java 项目的模型/API 配置。
- 旧版前端 `/home.html`、`legacy/` 仍保留。
