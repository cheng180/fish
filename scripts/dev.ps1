<#
.SYNOPSIS
    一键启动开发环境（Windows）——前后端一起起，不需要分开。

.DESCRIPTION
    1. 检查 node / pnpm
    2. 生成 .env（自动填好本地 MySQL 密码与随机 JWT 密钥）
    3. 启动 MySQL 容器并等待就绪
    4. 安装依赖（-SkipInstall 跳过）
    5. 数据库迁移 + 种子（-SkipSeed 跳过）
    6. 编译后端（tsc）
    7. 同时启动：后端 node dist/main.js + 前端 vite

    后端不用 tsc --watch：watch 会在 dist 变化时反复重启，
    导致 3001 端口一直起不来。改脚本后改完代码重新跑一次即可。

.EXAMPLE
    .\scripts\dev.ps1                     # 前后端一起起

.EXAMPLE
    .\scripts\dev.ps1 -SkipInstall -SkipSeed   # 依赖和库都就绪时，最快启动

.EXAMPLE
    .\scripts\dev.ps1 -ApiOnly            # 只起后端
#>
[CmdletBinding()]
param(
    [switch]$ApiOnly,
    [switch]$WebOnly,
    [switch]$SkipInstall,
    [switch]$SkipSeed,
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'

$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $RootDir

$MysqlContainer = if ($env:MYSQL_CONTAINER) { $env:MYSQL_CONTAINER } else { 'mysql-test' }
$MysqlRootPassword = if ($env:MYSQL_ROOT_PASSWORD) { $env:MYSQL_ROOT_PASSWORD } else { '123456' }
$MysqlDatabase = if ($env:MYSQL_DATABASE) { $env:MYSQL_DATABASE } else { 'fish' }

function Write-Info { param([string]$Message) Write-Host "[dev] $Message" -ForegroundColor Cyan }
function Write-Warn { param([string]$Message) Write-Host "[dev] $Message" -ForegroundColor Yellow }
function Write-Ok { param([string]$Message) Write-Host "[dev] $Message" -ForegroundColor Green }
function Fail { param([string]$Message) Write-Host "[dev] $Message" -ForegroundColor Red; exit 1 }

# ---------- 1. 工具链 ----------
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fail '未找到 node，请先安装 Node.js 22+' }
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) { Fail '未找到 pnpm，可执行 corepack enable 或 npm i -g pnpm' }
Write-Info "node $(node -v) / pnpm $(pnpm -v)"

# ---------- 2. 环境文件（缺哪补哪，密码自动填）----------
$envPaths = @('.env', 'apps\api\.env')
foreach ($p in $envPaths) {
    $dir = Split-Path -Parent $p
    if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    if (-not (Test-Path $p)) {
        if (-not (Test-Path '.env.example')) { Fail '缺少 .env.example，无法初始化本地配置' }
        $content = Get-Content '.env.example' -Raw
        $content = $content -replace '(?m)^DB_PASSWORD=.*$', "DB_PASSWORD=$MysqlRootPassword"
        $content = $content -replace '(?m)^DB_DATABASE=.*$', "DB_DATABASE=$MysqlDatabase"
        $content = $content -replace '(?m)^JWT_SECRET=.*$', "JWT_SECRET=$([guid]::NewGuid().ToString('N'))"
        [System.IO.File]::WriteAllText((Join-Path $RootDir $p), $content, (New-Object System.Text.UTF8Encoding($false)))
        Write-Warn "已生成 $p（数据库密码、JWT 已自动填好）"
    }
}

# ---------- 3. MySQL ----------
if (Get-Command docker -ErrorAction SilentlyContinue) {
    $running = docker ps --format '{{.Names}}'
    if ($running -contains $MysqlContainer) {
        Write-Ok "MySQL 容器 $MysqlContainer 已在运行"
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
        Write-Ok 'MySQL 就绪'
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

# ---------- 5. 数据库迁移与种子（幂等）----------
if (-not $SkipSeed) {
    Write-Info '迁移数据库结构'
    pnpm --filter @fish/api db:migrate
    Write-Info '写入种子数据'
    pnpm --filter @fish/api db:seed
}

# ---------- 6. 编译后端 ----------
if (-not $SkipBuild -and -not $WebOnly) {
    Write-Info '编译后端'
    pnpm --filter @fish/api build
}

# ---------- 7. 启动 ----------
function Start-Api {
    Write-Info '后端 http://127.0.0.1:3001/api/v1/health（首次启动约 60 秒，TypeORM 要连库重试）'
    $apiDir = Join-Path $RootDir 'apps\api'
    Push-Location $apiDir
    try { node dist/main.js } finally { Pop-Location }
}

if ($ApiOnly) {
    Start-Api
}
elseif ($WebOnly) {
    Write-Info '前端 http://localhost:5173'
    pnpm --filter @fish/web dev
}
else {
    Write-Info '同时启动：前端 http://localhost:5173   后端 http://127.0.0.1:3001'

    $apiDir = Join-Path $RootDir 'apps\api'
    $apiProcess = Start-Process -FilePath 'node' -ArgumentList 'dist/main.js' `
        -WorkingDirectory $apiDir -PassThru -NoNewWindow

    try {
        Start-Sleep -Seconds 1
        Write-Ok "后端进程已启动 (PID $($apiProcess.Id))"
        pnpm --filter @fish/web dev
    }
    finally {
        if ($apiProcess -and -not $apiProcess.HasExited) {
            Write-Info '停止后端进程'
            Stop-Process -Id $apiProcess.Id -Force -ErrorAction SilentlyContinue
        }
    }
}
