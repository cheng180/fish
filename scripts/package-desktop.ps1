<#
.SYNOPSIS
  打包 Windows 桌面客户端为 zip 便携包（MSVC + WebEngine 3D 版）。
.DESCRIPTION
  编译 → windeployqt 部署 Qt/VC++ 运行时 → 拷贝 BMF 3D 资源 → 写干净 config.ini → 打 zip。
  产出：build/release/fish-desktop-win64-<Version>.zip
.EXAMPLE
  pwsh scripts/package-desktop.ps1 -Version v0.2.1
.EXAMPLE
  pwsh scripts/package-desktop.ps1 -Version v0.2.1 -SkipBuild
#>
param(
    [string]$Version = "v0.2.1",
    [string]$QtPrefix = "E:/Qt/6.5.3/msvc2019_64",
    [string]$ServerUrl = "https://fish.pengweicheng.cn",
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$buildDir = Join-Path $root "build/msvc"
$outDir = Join-Path $buildDir "Release"
$releaseDir = Join-Path $root "build/release"
$stageDir = Join-Path $releaseDir "fish-desktop-$Version"
$zipPath = Join-Path $releaseDir "fish-desktop-win64-$Version.zip"

function Assert-Ok($code, $what) {
    if ($code -ne 0) { throw "$what failed (exit $code)" }
}

# 1. 编译
if (-not $SkipBuild) {
    Write-Host "[1/5] cmake configure + build"
    cmake -S (Join-Path $root "apps/desktop") -B $buildDir -G "Visual Studio 17 2022" -A x64 "-DCMAKE_PREFIX_PATH=$QtPrefix"
    Assert-Ok $LASTEXITCODE "cmake configure"
    cmake --build $buildDir --config Release
    Assert-Ok $LASTEXITCODE "cmake build"
}

$exe = Join-Path $outDir "fish-desktop.exe"
if (-not (Test-Path $exe)) { throw "缺少 $exe，请先编译" }

# 2. 部署 Qt 依赖 + VC++ 运行时
Write-Host "[2/5] windeployqt（含 --compiler-runtime）"
& "$QtPrefix/bin/windeployqt.exe" --qmldir (Join-Path $root "apps/desktop/qml") --compiler-runtime --no-translations $exe
Assert-Ok $LASTEXITCODE "windeployqt"

# windeployqt 的 --compiler-runtime 在非 VS 开发环境下会静默跳过，这里显式拷 VC++ 运行时
$crt = Get-ChildItem "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Redist\MSVC" `
        -Recurse -Filter "Microsoft.VC143.CRT" -Directory -ErrorAction SilentlyContinue |
       Where-Object { $_.FullName -match "\\x64\\" } | Sort-Object FullName | Select-Object -Last 1
if ($crt) {
    Write-Host "    拷 VC++ 运行时: $($crt.FullName)"
    Copy-Item (Join-Path $crt.FullName "*.dll") $outDir -Force
} else {
    Write-Warning "未找到 VC++ 运行时，目标机可能需安装 vcredist_msvc2019_x64.exe"
}

# 清掉构建目录里的调试文件（c*.err / c*.out / qml.log），别混进发布包
Get-ChildItem $outDir -File | Where-Object { $_.Name -match "^(c\d*\.(err|out)|qml\.log)$" } | Remove-Item -Force

# 3. 拷贝 BMF 3D 资源 + 场景页
Write-Host "[3/5] 拷贝 webui (BMF 3D 场景)"
$webuiSrc = Join-Path $root "apps/web/public/the-sea-we-breathe"
$webuiDst = Join-Path $outDir "webui/the-sea-we-breathe"
New-Item -ItemType Directory -Force -Path $webuiDst | Out-Null
robocopy $webuiSrc $webuiDst /E /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy webui failed (exit $LASTEXITCODE)" }
Copy-Item (Join-Path $root "apps/desktop/assets/webui/scene.html") (Join-Path $outDir "webui/scene.html") -Force

# 4. 干净 config.ini（不带 token）
Write-Host "[4/5] 写干净 config.ini"
$cfg = @"
[server]
baseUrl=$ServerUrl

[auth]
token=
rememberMe=false
autoLogin=false
"@
Set-Content -Path (Join-Path $outDir "config.ini") -Value $cfg -Encoding ascii

# 5. 打 zip
Write-Host "[5/5] 打包 zip"
if (Test-Path $stageDir) { Remove-Item $stageDir -Recurse -Force }
New-Item -ItemType Directory -Force -Path $stageDir | Out-Null
robocopy $outDir $stageDir /E /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy stage failed (exit $LASTEXITCODE)" }
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
Compress-Archive -Path (Join-Path $stageDir "*") -DestinationPath $zipPath -CompressionLevel Optimal

$sizeMb = [math]::Round((Get-Item $zipPath).Length / 1MB, 1)
Write-Host ""
Write-Host "OK: $zipPath ($sizeMb MB)"
