param(
    [string]$Protocol = "https",
    [string]$HostName = "fish.pengweicheng.cn",
    [int]$Port = 443,
    [string]$Username = $env:FISH_USERNAME,
    [string]$Password = $env:FISH_PASSWORD
)

$ErrorActionPreference = "Stop"
if ([string]::IsNullOrWhiteSpace($Username)) { throw "FISH_USERNAME 未设置（使用 -Username 或环境变量）" }
if ([string]::IsNullOrWhiteSpace($Password)) { throw "FISH_PASSWORD 未设置（使用 -Password 或环境变量）" }

$base = "$Protocol`://$HostName`:$Port/api/v1"
$captcha = Invoke-RestMethod -Method Get -Uri "$base/auth/captcha" -TimeoutSec 20
if (-not $captcha.image -or $captcha.image -notmatch ",") { throw "验证码响应缺少 image data URL" }

$encoded = ($captcha.image -split ",", 2)[1]
$svg = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($encoded))
$matches = [regex]::Matches($svg, ">([A-Za-z0-9])</text>")
$code = -join ($matches | ForEach-Object { $_.Groups[1].Value })
if ([string]::IsNullOrWhiteSpace($code)) { throw "无法从验证码 SVG 解析字符" }

$payload = @{
    username    = $Username
    password    = $Password
    captchaId   = $captcha.captchaId
    captchaCode = $code
} | ConvertTo-Json -Compress

$login = Invoke-RestMethod -Method Post -Uri "$base/auth/login" -ContentType "application/json" -Body ([System.Text.Encoding]::UTF8.GetBytes($payload)) -TimeoutSec 20
if ([string]::IsNullOrWhiteSpace($login.accessToken)) { throw "登录响应没有 accessToken" }
Write-Output $login.accessToken
