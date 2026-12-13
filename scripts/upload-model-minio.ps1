# Upload a Fish Farm model artifact + model card to MinIO (S3 API).
# Requires curl.exe (Windows 10+). Credentials come from environment, never hardcode.
param(
    [Parameter(Mandatory = $true)][string]$ModelId,
    [Parameter(Mandatory = $true)][string]$Onnx,
    [Parameter(Mandatory = $true)][string]$Card,
    [ValidateSet("seg", "det", "cls")][string]$Task = "seg",
    [string]$Bucket = "fish-models"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $Onnx)) { throw "ONNX not found: $Onnx" }
if (-not (Test-Path $Card)) { throw "model card not found: $Card" }
if (-not $env:MINIO_ENDPOINT) { throw "set MINIO_ENDPOINT, e.g. http://47.99.72.89:9000" }
if (-not $env:MINIO_ACCESS_KEY) { throw "set MINIO_ACCESS_KEY" }
if (-not $env:MINIO_SECRET_KEY) { throw "set MINIO_SECRET_KEY" }

$endpoint = $env:MINIO_ENDPOINT.TrimEnd("/")
$key = "models/$Task/$ModelId"
$onnxKey = "$key/best.onnx"
$cardKey = "$key/model.card.json"

$sha = (Get-FileHash -Algorithm SHA256 -LiteralPath $Onnx).Hash.ToLowerInvariant()
$bytes = (Get-Item -LiteralPath $Onnx).Length
Write-Host "modelId : $ModelId"
Write-Host "onnx    : $Onnx"
Write-Host "bytes   : $bytes"
Write-Host "sha256  : $sha"

function Put-Object([string]$local, [string]$objectKey) {
    $url = "$endpoint/$Bucket/$objectKey"
    Write-Host "PUT $url"
    & curl.exe -fsS --retry 3 --retry-delay 2 `
        --aws-sigv4 "aws:amz:us-east-1:s3" `
        --user "$($env:MINIO_ACCESS_KEY):$($env:MINIO_SECRET_KEY)" `
        -X PUT -T $local $url
    if ($LASTEXITCODE -ne 0) { throw "upload failed: $objectKey" }
}

Put-Object $Onnx $onnxKey
Put-Object $Card $cardKey

$artifactUri = "minio://$Bucket/$onnxKey"
Write-Host ""
Write-Host "OK"
Write-Host "artifactUri = $artifactUri"
Write-Host "cardUri     = minio://$Bucket/$cardKey"
Write-Host ""
Write-Host "Next: put artifactUri + sha256 into model.card.json, then commit card + ONNX to Git."
