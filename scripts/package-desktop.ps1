<#
.SYNOPSIS
  鎵撳寘 Windows 妗岄潰瀹㈡埛绔负 zip 渚挎惡鍖咃紙MSVC + WebEngine 3D 鐗堬級銆?
.DESCRIPTION
  缂栬瘧 鈫?windeployqt 閮ㄧ讲 Qt/VC++ 杩愯搴?鈫?鎷疯礉 BMF 3D 璧勬簮 鈫?鍐欏共鍑€ config.ini 鈫?鎵?zip銆?  浜у嚭锛歜uild/release/fish-desktop-win64-<Version>.zip

.EXAMPLE
  pwsh scripts/package-desktop.ps1 -Version v0.1.0

.EXAMPLE
  pwsh scripts/package-desktop.ps1 -Version v0.1.0 -SkipBuild
#>
param(
    [string]$Version = "v0.2.0-remote",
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

# 1. 缂栬瘧
if (-not $SkipBuild) {
    Write-Host "[1/5] cmake configure + build (MSVC + WebEngine)"
    cmake -S (Join-Path $root "apps/desktop") -B $buildDir -G "Visual Studio 17 2022" -A x64 "-DCMAKE_PREFIX_PATH=$QtPrefix"
    Assert-Ok $LASTEXITCODE "cmake configure"
    cmake --build $buildDir --config Release
    Assert-Ok $LASTEXITCODE "cmake build"
}

$exe = Join-Path $outDir "fish-desktop.exe"
if (-not (Test-Path $exe)) { throw "缂哄皯 $exe锛岃鍏堢紪璇? }

# 2. 閮ㄧ讲 Qt 渚濊禆 + VC++ 杩愯搴?Write-Host "[2/5] windeployqt (鍚?--compiler-runtime)"
& "$QtPrefix/bin/windeployqt.exe" --qmldir (Join-Path $root "apps/desktop/qml") --compiler-runtime --no-translations $exe
Assert-Ok $LASTEXITCODE "windeployqt"

# windeployqt 鐨?--compiler-runtime 鍦ㄩ潪 VS 寮€鍙戠幆澧冧笅浼氶潤榛樿烦杩囷紝杩欓噷鏄惧紡琛?VC++ 杩愯搴?$crt = Get-ChildItem "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Redist\MSVC" -Recurse -Filter "Microsoft.VC143.CRT" -Directory -ErrorAction SilentlyContinue |
       Where-Object { $_.FullName -match "\\x64\\" } | Sort-Object FullName | Select-Object -Last 1
if ($crt) {
    Write-Host "    琛?VC++ 杩愯搴? $($crt.FullName)"
    Copy-Item (Join-Path $crt.FullName "*.dll") $outDir -Force
} else {
    Write-Warning "鏈壘鍒?VC++ 杩愯搴擄紝鐩爣鏈哄彲鑳介渶瀹夎 vcredist_msvc2019_x64.exe"
}

# 娓呮帀鏋勫缓鐩綍閲岀殑璋冭瘯鏂囦欢锛坈*.err / c*.out / qml.log锛夛紝鍒贩杩涘彂甯冨寘
Get-ChildItem $outDir -File | Where-Object { $_.Name -match "^(c\d*\.(err|out)|qml\.log)$" } | Remove-Item -Force

# 3. 鎷疯礉 BMF 3D 璧勬簮 + 鍦烘櫙椤?Write-Host "[3/5] 鎷疯礉 webui (BMF 3D 鍦烘櫙)"
$webuiSrc = Join-Path $root "apps/web/public/the-sea-we-breathe"
$webuiDst = Join-Path $outDir "webui/the-sea-we-breathe"
New-Item -ItemType Directory -Force -Path $webuiDst | Out-Null
robocopy $webuiSrc $webuiDst /E /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy webui failed (exit $LASTEXITCODE)" }
Copy-Item (Join-Path $root "apps/desktop/assets/webui/scene.html") (Join-Path $outDir "webui/scene.html") -Force

# 4. 骞插噣 config.ini锛堜笉鍚?token锛?Write-Host "[4/5] 鍐欏共鍑€ config.ini"
$cfg = @"
[server]
baseUrl=$ServerUrl

[auth]
token=

"@
Set-Content -Path (Join-Path $outDir "config.ini") -Value $cfg -Encoding ascii

# 5. 鎵?zip
Write-Host "[5/5] 鎵撳寘 zip"
if (Test-Path $stageDir) { Remove-Item $stageDir -Recurse -Force }
New-Item -ItemType Directory -Force -Path $stageDir | Out-Null
robocopy $outDir $stageDir /E /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy stage failed (exit $LASTEXITCODE)" }
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
Compress-Archive -Path (Join-Path $stageDir "*") -DestinationPath $zipPath -CompressionLevel Optimal

$sizeMb = [math]::Round((Get-Item $zipPath).Length / 1MB, 1)
Write-Host ""
Write-Host "OK: $zipPath ($sizeMb MB)"
Write-Host "涓婁紶锛歡h release create $Version $zipPath --title `"Desktop $Version`" --notes-file docs/releases/desktop-$Version.md"

