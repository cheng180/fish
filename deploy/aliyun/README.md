# Fish Vision 阿里云部署（47.99.72.89）

## 当前可访问地址

- 网站：`http://47.99.72.89/`
- 登录：`http://47.99.72.89/login?next=/farms`
- API 健康检查：`http://47.99.72.89/api/v1/health`

> `fish.pengweicheng.cn` 的 Nginx 配置已就绪，但 DNS 的 `fish` 记录仍指向 `28.0.0.91`（泛解析），需要在 DNS 控制台加一条 A 记录：
> `fish` → `47.99.72.89`
> 加上后即可使用 `http://fish.pengweicheng.cn/`。HTTPS 需要等 DNS 生效后再用 certbot 签发。

## 服务器现状

- Ubuntu 22.04，2 vCPU / 1.6 GiB，40 GB 盘；已加 2 GB swap。
- 原有 `ai-car-sales`（Java，8080）、`chromadb`（8001）、`minio`（9000/9090）继续保留。
- MySQL 8 在宿主机 3306，库 `fish`，用户 `fish`。
- Nginx 1.18：
  - 80：`47.99.72.89` 指向 `/var/www/fish`（Fish 网站）；
  - 80/443：`pengweicheng.cn` 原站点保持不变；
  - 8081：备用 Fish 站点（仅本机/放行后可用）。
- API 容器 `fish-api`（host network，3001），worker 容器 `fish-worker`（host network）。
- 模型在 MinIO `fish-models`：
  - `models/seg-002-fish10.onnx`
  - `models/det-002-ten-class.onnx`
  - `models/cls-exp006-seed0.onnx`
  - worker 挂载 `/home/ecs-user/fish/models`，启动时已存在则跳过下载。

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
/var/www/fish/             # 前端 dist
```

## 启动/重启

```bash
cd /home/ecs-user/fish
docker compose up -d
docker compose ps
docker logs --tail 50 fish-api
docker logs --tail 50 fish-worker
curl -s http://127.0.0.1:3001/api/v1/health
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1/
```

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
curl.exe --aws-sigv4 "aws:amz:us-east-1:s3" --user "cheng:cheng123456" `
  -T .\best.onnx "http://47.99.72.89:9000/fish-models/models/seg-002-fish10.onnx"
```

服务器上下载到 `models/` 后 `docker restart fish-worker`。

## 初始化账号与安全

- 初始管理员由 `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD` 在首次启动时创建。
- 真实密码在 `/home/ecs-user/fish/.env.api`，不要提交到仓库。
- 公网 HTTP 会明文传输登录 token；对外发行客户端前应配置 HTTPS（DNS 生效后 certbot）。
- 生产建议把 `AUTH_CAPTCHA_REQUIRED` 保持开启，并配置 SMTP 后关闭 `AUTH_EMAIL_DEBUG`。

## 已知限制

- 服务器只有 1.6 GiB 内存，Docker 大批量镜像操作会让 SSH/服务短时失去响应；更新尽量在低峰、分步执行。
- 非标准端口（8081/3001/9000）在公网访问不稳定，统一走 80 的 Nginx 反代。
- `fish.pengweicheng.cn` 依赖 DNS 记录；当前 IP 地址可直接访问。
- 旧版前端 `/home.html`、`legacy/` 仍保留。
