#!/usr/bin/env bash
# Runs on the Aliyun server as ecs-user. Called by GitHub Actions.
set -euo pipefail

cd /home/ecs-user/fish

echo "[deploy] pull images"
docker compose pull api worker

echo "[deploy] recreate api/worker"
docker compose up -d --force-recreate api worker

echo "[deploy] extract web"
rm -rf /tmp/fish-web-deploy
mkdir -p /tmp/fish-web-deploy
tar -xzf fish-web.tar.gz -C /tmp/fish-web-deploy
sudo rm -rf /var/www/fish/*
sudo cp -a /tmp/fish-web-deploy/. /var/www/fish/
sudo chown -R www-data:www-data /var/www/fish
sudo nginx -t
sudo systemctl reload nginx

echo "[deploy] wait for API health"
for i in $(seq 1 45); do
  if curl -fsS --max-time 3 http://127.0.0.1:3001/api/v1/health >/dev/null; then
    echo "[deploy] API healthy"
    break
  fi
  if [ "$i" -eq 45 ]; then
    echo "[deploy] API health check failed" >&2
    docker logs --tail 80 fish-api >&2 || true
    exit 1
  fi
  sleep 2
done

echo "[deploy] public check"
curl -fsS --max-time 10 -o /dev/null https://fish.pengweicheng.cn/
echo "[deploy] done"
