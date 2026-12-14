param(
    [Parameter(Mandatory = $true)][string]$Plan,
    [ValidateSet("http", "https")][string]$Protocol = "https",
    [string]$HostName = "fish.pengweicheng.cn",
    [int]$Port = 443,
    [string]$Username = $env:FISH_USERNAME,
    [string]$Password = $env:FISH_PASSWORD,
    [string]$AccessToken = $env:FISH_ACCESS_TOKEN,
    [int]$Threads = 1,
    [int]$RampUp = 1,
    [int]$Loops = 1,
    [int]$Duration = 0,
    [int]$ThinkMs = 300,
    [string]$VideoFile = $env:FISH_VIDEO_FILE,
    [switch]$AllowWrites,
    [string]$Jmeter = $env:JMETER_BIN
)

$ErrorActionPreference = "Stop"

$planName = [System.IO.Path]::GetFileName($Plan)
if (-not $planName.EndsWith(".jmx")) { $planName += ".jmx" }
$planPath = if ([System.IO.Path]::IsPathRooted($Plan)) { $Plan } else { Join-Path (Join-Path $PSScriptRoot "..\plans") $planName }
if (-not (Test-Path -LiteralPath $planPath)) { throw "找不到测试计划：$planPath" }

if ($planName -match '^(03|04)-' -and -not $AllowWrites) {
    throw "$planName 会写入测试数据，仅允许 staging/批准环境执行；确认后加 -AllowWrites"
}
if ($planName -match '^04-' -and [string]::IsNullOrWhiteSpace($VideoFile)) {
    throw "04-video-flow 需要 -VideoFile（或 FISH_VIDEO_FILE）指向一个短 MP4 样片"
}

$needsToken = $planName -notmatch '^(00|01|06)-'
if ($needsToken -and [string]::IsNullOrWhiteSpace($AccessToken)) {
    if ([string]::IsNullOrWhiteSpace($Username) -or [string]::IsNullOrWhiteSpace($Password)) {
        throw "缺少测试凭据：设置 FISH_USERNAME/FISH_PASSWORD，或传 -AccessToken"
    }
    $AccessToken = & (Join-Path $PSScriptRoot "get-token.ps1") -Protocol $Protocol -HostName $HostName -Port $Port -Username $Username -Password $Password
    if ([string]::IsNullOrWhiteSpace($AccessToken)) { throw "获取 accessToken 失败" }
}

if (-not $Jmeter) {
    $candidates = @(
        (Join-Path $env:JMETER_HOME "bin\jmeter.bat"),
        "C:\apache-jmeter-5.6.3\bin\jmeter.bat",
        "D:\tools\jmeter\apache-jmeter-5.6.3\bin\jmeter.bat",
        (Join-Path $PSScriptRoot "..\..\..\tools\jmeter\apache-jmeter-5.6.3\bin\jmeter.bat")
    )
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) { $Jmeter = $candidate; break }
    }
}
if (-not $Jmeter -or -not (Test-Path -LiteralPath $Jmeter)) {
    throw "找不到 jmeter.bat：请设置 JMETER_HOME 或 JMETER_BIN"
}

$resultsRoot = Join-Path $PSScriptRoot "..\results"
New-Item -ItemType Directory -Force -Path $resultsRoot | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$runName = [System.IO.Path]::GetFileNameWithoutExtension($planName) + "-" + $stamp
$runDir = Join-Path $resultsRoot $runName
New-Item -ItemType Directory -Force -Path $runDir | Out-Null
$jtl = Join-Path $runDir "result.jtl"
$log = Join-Path $runDir "jmeter.log"
$reportDir = Join-Path $runDir "report"

$jmeterArgs = @(
    "-n", "-t", $planPath,
    "-l", $jtl,
    "-j", $log,
    "-e", "-o", $reportDir,
    "-Jprotocol=$Protocol",
    "-Jhost=$HostName",
    "-Jport=$Port",
    "-Jthreads=$Threads",
    "-JrampUp=$RampUp",
    "-Jloops=$Loops",
    "-Jduration=$Duration",
    "-JthinkMs=$ThinkMs"
)
if ($planName -match '^01-' -and $Username) { $jmeterArgs += "-Jusername=$Username" }
if ($planName -match '^01-' -and $Password) { $jmeterArgs += "-Jpassword=$Password" }
if ($AccessToken -and $needsToken) { $jmeterArgs += "-JaccessToken=$AccessToken" }
if ($planName -match '^04-' -and $VideoFile) { $jmeterArgs += "-JvideoFile=$VideoFile" }

Write-Host "Plan   : $planName"
Write-Host "Target : ${Protocol}://${HostName}:$Port"
Write-Host "Result : $runDir"
& $Jmeter @jmeterArgs
$exitCode = $LASTEXITCODE
if ($exitCode -ne 0) { throw "JMeter 退出码 $exitCode；见 $log" }
if (-not (Test-Path -LiteralPath $jtl)) { throw "JMeter 未生成 result.jtl" }
$failed = @(Import-Csv -LiteralPath $jtl | Where-Object { $_.success -ne "true" })
if ($failed.Count -gt 0) {
    throw "JMeter 有 $($failed.Count) 个失败样本；见 $jtl"
}
Write-Host "PASS   : $jtl"
