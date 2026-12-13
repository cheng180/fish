#!/usr/bin/env bash
# Runs on the Aliyun server as ecs-user. Called by GitHub Actions.
set -euo pipefail

cd /home/ecs-user/fish

echo "[deploy] API bundle"
rm -rf api-app.new
mkdir -p api-app.new
tar -xzf fish-api-app.tar.gz -C api-app.new

echo "[deploy] worker source"
mkdir -p worker-app/apps/api worker-app/training
sudo rm -rf worker-app/model_service.prev
if [ -d worker-app/model_service ]; then
  mv worker-app/model_service worker-app/model_service.prev
fi
tar -xzf fish-worker-src.tar.gz -C worker-app
sudo chown -R ecs-user:ecs-user worker-app/model_service

echo "[deploy] swap API with rollback copy"
sudo rm -rf api-app.prev
if [ -d api-app ]; then
  mv api-app api-app.prev
fi
mv api-app.new api-app

echo "[deploy] recreate api"
docker compose up -d --force-recreate api

echo "[deploy] extract web"
rm -rf /tmp/fish-web-deploy
mkdir -p /tmp/fish-web-deploy
tar -xzf fish-web.tar.gz -C /tmp/fish-web-deploy
sudo rm -rf /var/www/fish.prev
if [ -d /var/www/fish ]; then
  sudo cp -a /var/www/fish /var/www/fish.prev
fi
sudo rm -rf /var/www/fish/*
sudo cp -a /tmp/fish-web-deploy/. /var/www/fish/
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
  echo "[deploy] API health check failed; rolling back API bundle" >&2
  docker logs --tail 100 fish-api >&2 || true
  rm -rf api-app.failed
  mv api-app api-app.failed
  mv api-app.prev api-app
  docker compose up -d --force-recreate api || true
  exit 1
fi

echo "[deploy] recreate worker after API is ready"
docker compose up -d --force-recreate worker

echo "[deploy] public check"
curl -fsS --max-time 10 -o /dev/null https://fish.pengweicheng.cn/
echo "[deploy] done"
