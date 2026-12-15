#!/usr/bin/env bash
# Runs on the Aliyun server as ecs-user. Called by GitHub Actions.
set -euo pipefail

cd /home/ecs-user/fish

if [ ! -d api-app/node_modules ]; then
  echo "[deploy] api-app/node_modules missing; run a full API image/app deploy first" >&2
  exit 1
fi

echo "[deploy] API dist"
sudo rm -rf api-app/dist.prev
if [ -d api-app/dist ]; then
  mv api-app/dist api-app/dist.prev
fi
tar -xzf fish-api-dist.tar.gz -C api-app

echo "[deploy] worker source"
mkdir -p worker-app/apps/api worker-app/training
sudo rm -rf worker-app/model_service.prev
if [ -d worker-app/model_service ]; then
  mv worker-app/model_service worker-app/model_service.prev
fi
tar -xzf fish-worker-src.tar.gz -C worker-app
sudo chown -R ecs-user:ecs-user worker-app/model_service

echo "[deploy] recreate api"
docker compose up -d --force-recreate api

echo "[deploy] sync web from staging"
if [ ! -f /home/ecs-user/fish/web-staging/index.html ]; then
  echo "[deploy] web-staging/index.html missing; run the incremental web sync first" >&2
  exit 1
fi
sudo rm -rf /var/www/fish.prev
if [ -d /var/www/fish ]; then
  sudo cp -a /var/www/fish /var/www/fish.prev
fi
sudo rsync -a --delete /home/ecs-user/fish/web-staging/ /var/www/fish/
sudo chown -R www-data:www-data /var/www/fish
sudo nginx -t
sudo systemctl reload nginx

echo "[deploy] wait for API health"
healthy=0
for i in $(seq 1 45); do
  if curl -fsS --max-time 3 http://127.0.0.1:3001/api/v1/health >/dev/null; then
    healthy=1
    echo "[deploy] API healthy"
    break
  fi
  sleep 2
done

if [ "$healthy" -ne 1 ]; then
  echo "[deploy] API health check failed; rolling back dist" >&2
  docker logs --tail 100 fish-api >&2 || true
  rm -rf api-app/dist.failed
  mv api-app/dist api-app/dist.failed
  mv api-app/dist.prev api-app/dist
  docker compose up -d --force-recreate api || true
  exit 1
fi

echo "[deploy] recreate worker after API is ready"
docker compose up -d --force-recreate worker

echo "[deploy] public check"
curl -fsS --max-time 10 -o /dev/null https://fish.pengweicheng.cn/
echo "[deploy] done"
