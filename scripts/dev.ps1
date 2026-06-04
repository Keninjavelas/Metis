$apiEnv = Join-Path $PSScriptRoot "..\apps\api\.env"
$webEnv = Join-Path $PSScriptRoot "..\apps\web\.env.local"

if (-not (Test-Path $apiEnv)) {
    Copy-Item (Join-Path $PSScriptRoot "..\apps\api\.env.example") $apiEnv
}

if (-not (Test-Path $webEnv)) {
    Copy-Item (Join-Path $PSScriptRoot "..\apps\web\.env.example") $webEnv
}

Write-Host "Environment files are ready."
Write-Host "Run the stack with: docker compose up -d --build"
