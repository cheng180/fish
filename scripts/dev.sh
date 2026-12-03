#!/usr/bin/env bash
#
# 一键启动开发环境（Linux / macOS / WSL）
#
#   1. 检查 node / pnpm
#   2. 没有 .env 时从 .env.example 生成
#   3. 启动 MySQL 容器（不存在则创建）并等待就绪
#   4. pnpm install（可跳过）
#   5. 数据库迁移 + 种子（可跳过）
#   6. 启动前端与后端
#
# 用法:
#   ./scripts/dev.sh                 # 前后端一起启动
#   ./scripts/dev.sh --api-only      # 只启动后端
#   ./scripts/dev.sh --web-only      # 只启动前端
#   ./scripts/dev.sh --skip-install --skip-seed
#
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

MYSQL_CONTAINER="${MYSQL_CONTAINER:-mysql-test}"
MYSQL_ROOT_PASSWORD="${MYSQL_ROOT_PASSWORD:-123456}"
MYSQL_DATABASE="${MYSQL_DATABASE:-fish}"

TARGET="all"
SKIP_INSTALL=0
SKIP_SEED=0

usage() {
  cat <<'EOF'
用法: ./scripts/dev.sh [选项]

选项:
  --api-only        只启动后端
  --web-only        只启动前端
  --skip-install    跳过 pnpm install
  --skip-seed       跳过数据库迁移与种子
  -h, --help        显示本帮助
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --api-only)      TARGET="api" ;;
    --web-only)      TARGET="web" ;;
    --skip-install)  SKIP_INSTALL=1 ;;
    --skip-seed)     SKIP_SEED=1 ;;
    -h|--help)       usage; exit 0 ;;
    *) echo "未知参数: $1" >&2; usage; exit 1 ;;
  esac
  shift
done

info() { printf '\033[36m[dev]\033[0m %s\n' "$*"; }
warn() { printf '\033[33m[dev]\033[0m %s\n' "$*"; }
fail() { printf '\033[31m[dev]\033[0m %s\n' "$*" >&2; exit 1; }

# ---------- 1. 工具链 ----------
command -v node >/dev/null 2>&1 || fail "未找到 node，请先安装 Node.js 22+"
command -v pnpm >/dev/null 2>&1 || fail "未找到 pnpm，可执行 corepack enable 或 npm i -g pnpm"
info "node $(node -v) / pnpm $(pnpm -v)"

# ---------- 2. 环境文件 ----------
if [ ! -f .env ]; then
  [ -f .env.example ] || fail "缺少 .env 与 .env.example，无法初始化本地配置"
  cp .env.example .env
  warn "已从 .env.example 生成 .env，请按需修改数据库密码、JWT_SECRET、管理员账号"
fi

# ---------- 3. MySQL ----------
if command -v docker >/dev/null 2>&1; then
  if docker ps --format '{{.Names}}' | grep -qx "$MYSQL_CONTAINER"; then
    info "MySQL 容器 $MYSQL_CONTAINER 已在运行"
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

    info "等待 MySQL 就绪（最多 60 秒）..."
    ready=0
    for _ in $(seq 1 60); do
      if docker exec "$MYSQL_CONTAINER" mysqladmin ping \
        -h 127.0.0.1 -uroot -p"$MYSQL_ROOT_PASSWORD" --silent >/dev/null 2>&1; then
        ready=1
        break
      fi
      sleep 1
    done
    [ "$ready" -eq 1 ] && info "MySQL 就绪" || fail "MySQL 60 秒内未就绪，请检查 docker logs $MYSQL_CONTAINER"
  fi
else
  warn "未找到 docker，跳过容器管理（请确保 .env 里的 DB_* 指向可用 MySQL）"
fi

# ---------- 4. 依赖 ----------
if [ "$SKIP_INSTALL" -eq 0 ]; then
  info "安装依赖"
  pnpm install
fi

# ---------- 5. 数据库迁移与种子（幂等，可重复执行）----------
if [ "$SKIP_SEED" -eq 0 ]; then
  info "迁移数据库结构"
  pnpm --filter @fish/api db:migrate
  info "写入种子数据"
  pnpm --filter @fish/api db:seed
fi

# ---------- 6. 启动 ----------
case "$TARGET" in
  api)
    info "启动后端 http://127.0.0.1:3001/api/v1/health"
    exec pnpm --filter @fish/api dev
    ;;
  web)
    info "启动前端 http://localhost:5173"
    exec pnpm --filter @fish/web dev
    ;;
  *)
    info "启动前端 http://localhost:5173  后端 http://127.0.0.1:3001"
    exec pnpm dev
    ;;
esac
