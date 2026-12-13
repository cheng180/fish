# Fish Vision 闃块噷浜戦儴缃诧紙47.99.72.89锛?
## 褰撳墠鍙闂湴鍧€

- 缃戠珯锛歚https://fish.pengweicheng.cn/`锛圚TTPS 200锛?- 鐧诲綍锛歚https://fish.pengweicheng.cn/login?next=/farms`
- API 鍋ュ悍妫€鏌ワ細`https://fish.pengweicheng.cn/api/v1/health`
- 澶囩敤 IP锛歚http://47.99.72.89/`锛圚TTP 200锛?
> `fish.pengweicheng.cn` 鐨?DNS A 璁板綍宸叉寚鍚?`47.99.72.89`锛汱et's Encrypt 璇佷功宸茬鍙戯紝
> HTTP 浼?301 鍒?HTTPS锛岃瘉涔﹀埌鏈?2027-03-13锛宑ertbot 鑷姩缁湡銆?
## 鏈嶅姟鍣ㄧ幇鐘?
- Ubuntu 22.04锛? vCPU / 1.6 GiB锛?0 GB 鐩橈紱宸插姞 2 GB swap銆?- 鍘熸湁 `ai-car-sales`锛圝ava锛?080锛夈€乣chromadb`锛?001锛夈€乣minio`锛?000/9090锛夌户缁繚鐣欍€?- MySQL 8 鍦ㄥ涓绘満 3306锛屽簱 `fish`锛岀敤鎴?`fish`銆?- Nginx 1.18锛?  - 80/443锛歚fish.pengweicheng.cn` 鈫?`/var/www/fish`锛宍/api/` 鍙嶄唬 `127.0.0.1:3001`锛?  - 80锛歚47.99.72.89` 鈫?鍚屼竴涓?`/var/www/fish`锛?  - 80/443锛歚pengweicheng.cn` 鍘熺珯鐐逛繚鎸佷笉鍙橈紱
  - 8081锛氬鐢?Fish 绔欑偣锛堜粎鏈満/鏀捐鍚庡彲鐢級銆?- API 瀹瑰櫒 `fish-api`锛坔ost network锛?001锛夛紝worker 瀹瑰櫒 `fish-worker`锛坔ost network锛夈€?- 妯″瀷鍦?MinIO `fish-models`锛?  - `models/seg-002-fish10.onnx`
  - `models/det-002-ten-class.onnx`
  - `models/cls-exp006-seed0.onnx`
  - worker 鎸傝浇 `/home/ecs-user/fish/models`锛屽惎鍔ㄦ椂宸插瓨鍦ㄥ垯璺宠繃涓嬭浇銆?
## 鐩綍

```text
/home/ecs-user/fish/
  api-app/                 # API 杩愯鐩綍锛坉ist + node_modules锛?  worker-app/              # worker 闇€瑕佺殑 apps/api銆乼raining 绌虹洰褰?  storage/                 # API 涓婁紶/缁撴灉鎸佷箙鍖栵紙/data/storage锛?  models/                  # worker 妯″瀷锛?models锛?  docker-compose.yml
  .env.api                 # 鐪熷疄瀵嗛挜锛屾潈闄?600
  .env.worker
  nginx-fish-ip.conf
  nginx-fish-subdomain.conf
/var/www/fish/             # 鍓嶇 dist
```

## 鍚姩/閲嶅惎

```bash
cd /home/ecs-user/fish
docker compose up -d
docker compose ps
docker logs --tail 50 fish-api
docker logs --tail 50 fish-worker
curl -s http://127.0.0.1:3001/api/v1/health
curl -s -o /dev/null -w '%{http_code}\n' https://fish.pengweicheng.cn/
```

worker 蹇呴』鍜?API 浣跨敤鍚屼竴浠戒笂浼犵洰褰曪細

```ini
STORAGE_DIR=/data/storage
```

compose 閲?worker 闇€瑕佹寕杞斤細

```yaml
- /home/ecs-user/fish/storage:/data/storage
```

鍚﹀垯鍒嗘瀽浠诲姟浼氭姤 `VIDEO_MISSING`銆?
## 鍓嶇鏇存柊

鏈湴鏋勫缓锛?
```powershell
pnpm --filter @fish/web build
tar -czf fish-web.tar.gz -C apps/web/dist .
```

涓婁紶鍚庯細

```bash
sudo rm -rf /var/www/fish/*
sudo tar -xzf fish-web.tar.gz -C /var/www/fish
sudo chown -R www-data:www-data /var/www/fish
sudo systemctl reload nginx
```

## API 鏇存柊

褰撳墠鏈嶅姟鍣?Docker Hub 鎷夊彇涓嶇ǔ瀹氾紝API 浣跨敤鈥滄湰鍦版瀯寤恒€佷笂浼犺繍琛岀洰褰曘€乥ind mount鈥濈殑鏂瑰紡锛?
1. 鏈湴 `pnpm --filter @fish/api build`锛?2. `pnpm --filter @fish/api deploy --prod --legacy --config.node-linker=hoisted <out>`锛?3. 鎵撳寘 `<out>` 涓婁紶鍒?`/home/ecs-user/fish/api-app`锛?4. `docker restart fish-api`銆?
`deploy/aliyun/Dockerfile.api` 鏄父瑙?Linux Docker 鏋勫缓璺緞锛涘湪 Linux 鏋勫缓鏈轰笂鍙洿鎺ョ敤銆傛敞鎰忎笉瑕佺敤 Windows 涓?`pnpm deploy` 鐢熸垚鐨勭粷瀵圭鍙烽摼鎺ョ洿鎺ュ仛闀滃儚锛屽繀椤诲湪 Linux 鍐呭畨瑁呮垨鐢?hoisted 浜х墿銆?
## 妯″瀷鏇存柊

```powershell
curl.exe --aws-sigv4 "aws:amz:us-east-1:s3" --user "cheng:cheng123456" `
  -T .\best.onnx "http://47.99.72.89:9000/fish-models/models/seg-002-fish10.onnx"
```

鏈嶅姟鍣ㄤ笂涓嬭浇鍒?`models/` 鍚?`docker restart fish-worker`銆?
## 閭楠岃瘉鐮侊紙SMTP锛?
宸插湪鏈嶅姟鍣?`.env.api` 閰嶇疆 163 SMTP锛屾敞鍐?閭鐧诲綍楠岃瘉鐮佸彲鐢細

```ini
SMTP_HOST=smtp.163.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=lhy_sender@163.com
SMTP_PASS=***锛?63 瀹㈡埛绔巿鏉冪爜锛屽瓨鍦ㄦ湇鍔″櫒锛屼笉鎻愪氦浠撳簱锛?SMTP_FROM=lhy_sender@163.com
AUTH_EMAIL_DEBUG=false
```

楠岃瘉鏂瑰紡锛?
```bash
curl -sS https://fish.pengweicheng.cn/api/v1/auth/register/email-code \
  -H 'content-type: application/json' \
  -d '{"email":"lhy_sender@163.com"}'
```

杩斿洖 `{"ok":true,"cooldownSeconds":60}` 鍗冲凡鎻愪氦 SMTP 鍙戦€侊紱濡傛敹浠剁娌℃敹鍒帮紝妫€鏌?163 鎺堟潈鐮?鍙戜欢棰戠巼闄愬埗銆?
## HTTPS

璇佷功鐢?certbot 绠＄悊锛?
```bash
sudo certbot certificates
sudo certbot renew --dry-run
```

Nginx 閰嶇疆鍦?`/etc/nginx/sites-available/fish-subdomain`锛屼笉瑕佹墜宸ヨ鐩?certbot 鐢熸垚鐨?443 娈点€?
## 鍒濆鍖栬处鍙蜂笌瀹夊叏

- 鍒濆绠＄悊鍛樼敱 `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD` 鍦ㄩ娆″惎鍔ㄦ椂鍒涘缓銆?- 鐪熷疄瀵嗙爜鍦?`/home/ecs-user/fish/.env.api`锛屼笉瑕佹彁浜ゅ埌浠撳簱銆?- 鐢熶骇寤鸿鎶?`AUTH_CAPTCHA_REQUIRED` 淇濇寔寮€鍚紝骞堕厤缃?SMTP 鍚庡叧闂?`AUTH_EMAIL_DEBUG`銆?
## 宸茬煡闄愬埗

- 鏈嶅姟鍣ㄥ彧鏈?1.6 GiB 鍐呭瓨锛孌ocker 澶ф壒閲忛暅鍍忔搷浣滀細璁?SSH/鏈嶅姟鐭椂澶卞幓鍝嶅簲锛涙洿鏂板敖閲忓湪浣庡嘲銆佸垎姝ユ墽琛屻€?- 闈炴爣鍑嗙鍙ｏ紙8081/3001/9000锛夊湪鍏綉璁块棶涓嶇ǔ瀹氾紝缁熶竴璧?80/443 鐨?Nginx 鍙嶄唬銆?- 鏃х増鍓嶇 `/home.html`銆乣legacy/` 浠嶄繚鐣欍€?
