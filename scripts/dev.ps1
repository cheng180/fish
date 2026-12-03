<#
.SYNOPSIS
    一键启动开发环境（Windows）。

.DESCRIPTION
    1. 检查 node / pnpm
    2. 没有 .env 时从 .env.example 生成
    3. 启动 MySQL 容器（不存在则创建）并等待就绪
    4. pnpm install（可用 -SkipInstall 跳过）
    5. 数据库迁移 + 种子（可用 -SkipSeed 跳过）
    6. 启动前端与后端

.EXAMPLE
    .\scripts\dev.ps1

.EXAMPLE
    .\scripts\dev.ps1 -ApiOnly -SkipSeed
#>
[CmdletBinding()]
param(
    [switch]$ApiOnly,
    [switch]$WebOnly,
    [switch]$SkipInstall,
    [switch]$SkipSeed
)

$ErrorActionPreference = 'Stop'

$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $RootDir

$MysqlContainer = if ($env:MYSQL_CONTAINER) { $env:MYSQL_CONTAINER } else { 'mysql-test' }
$MysqlRootPassword = if ($env:MYSQL_ROOT_PASSWORD) { $env:MYSQL_ROOT_PASSWORD } else { '123456' }
$MysqlDatabase = if ($env:MYSQL_DATABASE) { $env:MYSQL_DATABASE } else { 'fish' }

function Write-Info { param([string]$Message) Write-Host "[dev] $Message" -ForegroundColor Cyan }
function Write-Warn { param([string]$Message) Write-Host "[dev] $Message" -ForegroundColor Yellow }
function Fail { param([string]$Message) Write-Host "[dev] $Message" -ForegroundColor Red; exit 1 }

# ---------- 1. 工具链 ----------
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fail '未找到 node，请先安装 Node.js 22+' }
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) { Fail '未找到 pnpm，可执行 corepack enable 或 npm i -g pnpm' }
Write-Info "node $(node -v) / pnpm $(pnpm -v)"

# ---------- 2. 环境文件 ----------
if (-not (Test-Path '.env')) {
    if (-not (Test-Path '.env.example')) { Fail '缺少 .env 与 .env.example，无法初始化本地配置' }
    Copy-Item '.env.example' '.env'
    Write-Warn '已从 .env.example 生成 .env，请按需修改数据库密码、JWT_SECRET、管理员账号'
}

# ---------- 3. MySQL ----------
if (Get-Command docker -ErrorAction SilentlyContinue) {
    $running = docker ps --format '{{.Names}}'
    if ($running -contains $MysqlContainer) {
        Write-Info "MySQL 容器 $MysqlContainer 已在运行"
    }
    else {
        $exists = (docker ps -a --format '{{.Names}}') -contains $MysqlContainer
        if ($exists) {
            Write-Info "启动 MySQL 容器 $MysqlContainer"
            docker start $MysqlContainer | Out-Null
        }
        else {
            Write-Info "创建并启动 MySQL 容器 $MysqlContainer"
            docker run -d --name $MysqlContainer `
                -e "MYSQL_ROOT_PASSWORD=$MysqlRootPassword" `
                -e "MYSQL_DATABASE=$MysqlDatabase" `
                -p 3306:3306 `
                mysql:8.0 | Out-Null
        }

        Write-Info '等待 MySQL 就绪（最多 60 秒）...'
        $ready = $false
        for ($i = 0; $i -lt 60; $i++) {
            docker exec $MysqlContainer mysqladmin ping -h 127.0.0.1 -uroot "-p$MysqlRootPassword" --silent *> $null
            if ($LASTEXITCODE -eq 0) { $ready = $true; break }
            Start-Sleep -Seconds 1
        }
        if (-not $ready) { Fail "MySQL 60 秒内未就绪，请检查 docker logs $MysqlContainer" }
        Write-Info 'MySQL 就绪'
    }
}
else {
    Write-Warn '未找到 docker，跳过容器管理（请确保 .env 里的 DB_* 指向可用 MySQL）'
}

# ---------- 4. 依赖 ----------
if (-not $SkipInstall) {
    Write-Info '安装依赖'
    pnpm install
}

# ---------- 5. 数据库迁移与种子（幂等，可重复执行）----------
if (-not $SkipSeed) {
    Write-Info '迁移数据库结构'
    pnpm --filter @fish/api db:migrate
    Write-Info '写入种子数据'
    pnpm --filter @fish/api db:seed
}

# ---------- 6. 启动 ----------
if ($ApiOnly) {
    Write-Info '启动后端 http://127.0.0.1:3001/api/v1/health'
    pnpm --filter @fish/api dev
}
elseif ($WebOnly) {
    Write-Info '启动前端 http://localhost:5173'
    pnpm --filter @fish/web dev
}
else {
    Write-Info '启动前端 http://localhost:5173  后端 http://127.0.0.1:3001'
    pnpm dev
}
