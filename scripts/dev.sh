#!/usr/bin/env bash
#
# 一键启动开发环境（Linux / macOS / WSL）——前后端一起起，不需要分开。
#
#   1. 检查 node / pnpm
#   2. 生成 .env（自动填好本地 MySQL 密码与随机 JWT 密钥）
#   3. 启动 MySQL 容器并等待就绪
#   4. 安装依赖（--skip-install 跳过）
#   5. 数据库迁移 + 种子（--skip-seed 跳过）
#   6. 编译后端（tsc）
#   7. 同时启动：后端 node dist/main.js + 前端 vite
#
# 用法：
#   ./scripts/dev.sh
#   ./scripts/dev.sh --skip-install --skip-seed
#   ./scripts/dev.sh --api-only
#   ./scripts/dev.sh --web-only
#
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

MYSQL_CONTAINER="${MYSQL_CONTAINER:-mysql-test}"
MYSQL_ROOT_PASSWORD="${MYSQL_ROOT_PASSWORD:-123456}"
MYSQL_DATABASE="${MYSQL_DATABASE:-fish}"

API_ONLY=0
WEB_ONLY=0
SKIP_INSTALL=0
SKIP_SEED=0
SKIP_BUILD=0

for arg in "$@"; do
  case "$arg" in
    --api-only) API_ONLY=1 ;;
    --web-only) WEB_ONLY=1 ;;
    --skip-install) SKIP_INSTALL=1 ;;
    --skip-seed) SKIP_SEED=1 ;;
    --skip-build) SKIP_BUILD=1 ;;
    *) echo "[dev] 未知参数：$arg" >&2; exit 1 ;;
  esac
done

info() { printf '\033[36m[dev]\033[0m %s\n' "$1"; }
ok()   { printf '\033[32m[dev]\033[0m %s\n' "$1"; }
warn() { printf '\033[33m[dev]\033[0m %s\n' "$1"; }
fail() { printf '\033[31m[dev]\033[0m %s\n' "$1" >&2; exit 1; }

# ---------- 1. 工具链 ----------
command -v node >/dev/null || fail '未找到 node，请先安装 Node.js 22+'
command -v pnpm >/dev/null || fail '未找到 pnpm，可执行 corepack enable 或 npm i -g pnpm'
info "node $(node -v) / pnpm $(pnpm -v)"

# ---------- 2. 环境文件 ----------
make_env() {
  local target="$1"
  [ -f "$target" ] && return 0
  [ -f .env.example ] || fail '缺少 .env.example'
  mkdir -p "$(dirname "$target")"
  local jwt
  jwt="$(node -e 'console.log(require("crypto").randomBytes(24).toString("hex"))')"
  sed -e "s|^DB_PASSWORD=.*|DB_PASSWORD=${MYSQL_ROOT_PASSWORD}|" \
      -e "s|^DB_DATABASE=.*|DB_DATABASE=${MYSQL_DATABASE}|" \
      -e "s|^JWT_SECRET=.*|JWT_SECRET=${jwt}|" \
      .env.example > "$target"
  warn "已生成 $target（数据库密码、JWT 已自动填好）"
}
make_env .env
make_env apps/api/.env

# ---------- 3. MySQL ----------
if command -v docker >/dev/null; then
  if docker ps --format '{{.Names}}' | grep -qx "$MYSQL_CONTAINER"; then
    ok "MySQL 容器 $MYSQL_CONTAINER 已在运行"
  else
    if docker ps -a --format '{{.Names}}' | grep -qx "$MYSQL_CONTAINER"; then
      info "启动 MySQL 容器 $MYSQL_CONTAINER"
      docker start "$MYSQL_CONTAINER" >/dev/null
    else
      info "创建并启动 MySQL 容器 $MYSQL_CONTAINER"
      docker run -d --name "$MYSQL_CONTAINER" \
        -e "MYSQL_ROOT_PASSWORD=$MYSQL_ROOT_PASSWORD" \
        -e "MYSQL_DATABASE=$MYSQL_DATABASE" \
        -p 3306:3306 \
        mysql:8.0 >/dev/null
    fi

    info '等待 MySQL 就绪（最多 60 秒）...'
    ready=0
    for _ in $(seq 1 60); do
      if docker exec "$MYSQL_CONTAINER" mysqladmin ping -h 127.0.0.1 -uroot "-p$MYSQL_ROOT_PASSWORD" --silent >/dev/null 2>&1; then
        ready=1
        break
      fi
      sleep 1
    done
    [ "$ready" -eq 1 ] || fail "MySQL 60 秒内未就绪，请检查 docker logs $MYSQL_CONTAINER"
    ok 'MySQL 就绪'
  fi
else
  warn '未找到 docker，跳过容器管理（请确保 .env 里的 DB_* 指向可用 MySQL）'
fi

# ---------- 4. 依赖 ----------
if [ "$SKIP_INSTALL" -eq 0 ]; then
  info '安装依赖'
  pnpm install
fi

# ---------- 5. 迁移与种子 ----------
if [ "$SKIP_SEED" -eq 0 ]; then
  info '迁移数据库结构'
  pnpm --filter @fish/api db:migrate
  info '写入种子数据'
  pnpm --filter @fish/api db:seed
fi

# ---------- 6. 编译后端 ----------
if [ "$SKIP_BUILD" -eq 0 ] && [ "$WEB_ONLY" -eq 0 ]; then
  info '编译后端'
  pnpm --filter @fish/api build
fi

# ---------- 7. 启动 ----------
start_api() {
  info '后端 http://127.0.0.1:3001/api/v1/health（首次启动约 60 秒，TypeORM 要连库重试）'
  ( cd apps/api && exec node dist/main.js )
}

if [ "$API_ONLY" -eq 1 ]; then
  start_api
elif [ "$WEB_ONLY" -eq 1 ]; then
  info '前端 http://localhost:5173'
  pnpm --filter @fish/web dev
else
  info '同时启动：前端 http://localhost:5173   后端 http://127.0.0.1:3001'

  ( cd apps/api && exec node dist/main.js ) &
  API_PID=$!
  cleanup() {
    if kill -0 "$API_PID" 2>/dev/null; then
      info '停止后端进程'
      kill "$API_PID" 2>/dev/null || true
      wait "$API_PID" 2>/dev/null || true
    fi
  }
  trap cleanup EXIT INT TERM

  sleep 1
  ok "后端进程已启动 (PID $API_PID)"
  pnpm --filter @fish/web dev
fi
