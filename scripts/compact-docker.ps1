<#
.SYNOPSIS
    压缩 Docker Desktop 的 WSL2 虚拟磁盘（回收 C 盘空间）。

.DESCRIPTION
    Docker Desktop 的 docker_data.vhdx 只增不减：容器里删掉的东西不会还给 Windows。
    本脚本先停 Docker 和 WSL，再用 diskpart 把 vhdx 里的空洞压掉，最后重启 Docker。

    注意：执行期间所有容器都会停止（mysql-test、langfuse、chromadb 等），
    Docker 里的数据不会丢，只是把未使用的空间还给系统盘。

.PARAMETER VhdxPath
    Docker 数据盘路径，默认 %LOCALAPPDATA%\Docker\wsl\disk\docker_data.vhdx

.PARAMETER SkipRestart
    压缩完成后不自动启动 Docker Desktop

.EXAMPLE
    # 必须以管理员身份运行 PowerShell
    .\scripts\compact-docker.ps1

.EXAMPLE
    .\scripts\compact-docker.ps1 -SkipRestart
#>
[CmdletBinding()]
param(
    [string]$VhdxPath = "$env:LOCALAPPDATA\Docker\wsl\disk\docker_data.vhdx",
    [switch]$SkipRestart
)

$ErrorActionPreference = 'Stop'

function Write-Step { param([string]$m) Write-Host "`n==> $m" -ForegroundColor Cyan }
function Write-Ok   { param([string]$m) Write-Host "    $m" -ForegroundColor Green }
function Write-Warn { param([string]$m) Write-Host "    $m" -ForegroundColor Yellow }

# ---------- 0. 前置检查 ----------
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator
)
if (-not $isAdmin) {
    Write-Host '需要管理员权限。请右键 PowerShell -> 以管理员身份运行，然后重新执行本脚本。' -ForegroundColor Red
    exit 1
}

if (-not (Test-Path $VhdxPath)) {
    Write-Host "找不到虚拟磁盘：$VhdxPath" -ForegroundColor Red
    Write-Host 'Docker 可能还没初始化，或者安装在别的位置。' -ForegroundColor Red
    exit 1
}

$before = (Get-Item $VhdxPath).Length
Write-Step "压缩前：$([math]::Round($before/1GB,2)) GB  ($VhdxPath)"

# 磁盘可用空间（压缩过程需要临时空间）
$drive = (Get-Item $VhdxPath).PSDrive
if ($drive) {
    Write-Ok "所在盘剩余：$([math]::Round($drive.Free/1GB,1)) GB"
}

# ---------- 1. 停止 Docker ----------
Write-Step '停止 Docker Desktop'
Get-Process -Name 'Docker Desktop', 'com.docker.backend', 'com.docker.build', 'com.docker.dev-envs', 'docker' -ErrorAction SilentlyContinue |
    ForEach-Object {
        Write-Warn "结束进程 $($_.ProcessName) (PID $($_.Id))"
        Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
    }
Start-Sleep -Seconds 3

Write-Step '停止 WSL'
wsl --shutdown
Start-Sleep -Seconds 5
Write-Ok 'WSL 已停止'

# 确认 vhdx 没有被占用
$lock = Get-Process -Name 'vmmem*', 'wslservice', 'Docker Desktop' -ErrorAction SilentlyContinue
if ($lock) {
    Write-Warn '仍有相关进程在运行，等待 5 秒…'
    Start-Sleep -Seconds 5
}

# ---------- 2. 用 diskpart 压缩 ----------
Write-Step 'diskpart 压缩虚拟磁盘（可能耗时几分钟，请勿中断）'

$script = @"
select vdisk file="$VhdxPath"
attach vdisk readonly
compact vdisk
detach vdisk
exit
"@
$tmp = Join-Path $env:TEMP "compact-vhdx-$([guid]::NewGuid().ToString('N')).txt"
$script | Out-File -FilePath $tmp -Encoding ASCII

try {
    $output = diskpart /s $tmp 2>&1 | Out-String
    Write-Host $output
    if ($output -match 'DiskPart successfully compacted|已成功压缩') {
        Write-Ok 'diskpart 压缩完成'
    } elseif ($output -match 'error|错误') {
        Write-Warn 'diskpart 输出里有错误信息，请检查上面的日志'
    } else {
        Write-Ok 'diskpart 执行完毕'
    }
} finally {
    Remove-Item $tmp -Force -ErrorAction SilentlyContinue
}

# ---------- 3. 结果 ----------
$after = (Get-Item $VhdxPath).Length
$saved = $before - $after
Write-Step '完成'
Write-Ok ("压缩后：{0:N2} GB" -f ($after / 1GB))
if ($saved -gt 0) {
    Write-Ok ("回收：{0:N2} GB" -f ($saved / 1GB))
} else {
    Write-Warn '没有回收空间（说明 vhdx 内部本来就没有空洞，需要先在 Docker 里删数据）'
}

# ---------- 4. 重启 Docker ----------
if (-not $SkipRestart) {
    Write-Step '启动 Docker Desktop'
    $exe = @(
        "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe",
        "${env:ProgramFiles(x86)}\Docker\Docker\Docker Desktop.exe"
    ) | Where-Object { Test-Path $_ } | Select-Object -First 1

    if ($exe) {
        Start-Process $exe
        Write-Ok 'Docker Desktop 启动中，等它就绪后容器会自动恢复'
    } else {
        Write-Warn '没找到 Docker Desktop.exe，请手动启动'
    }
}
