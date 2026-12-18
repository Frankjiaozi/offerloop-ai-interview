$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$gatewayDir = Split-Path -Parent $scriptDir
$serverDir = Join-Path $gatewayDir "server"
$botPath = Join-Path $gatewayDir "server\bot.py"

$runtimeRoot = Join-Path $env:LOCALAPPDATA "OfferLoopVoiceSpike"
$venvDir = Join-Path $runtimeRoot ".venv"
$pythonPath = Join-Path $venvDir "Scripts\python.exe"

New-Item -ItemType Directory -Force -Path $runtimeRoot | Out-Null

if (-not (Test-Path $pythonPath)) {
    Write-Host "Creating ASCII-path Python environment at $venvDir"
    uv venv --python 3.12 $venvDir
}

$env:UV_PROJECT_ENVIRONMENT = $venvDir
uv sync --project $serverDir --locked

$env:PYTHONUTF8 = "1"
$env:PYTHONIOENCODING = "utf-8"

Write-Host "Starting OfferLoop voice gateway: http://localhost:7860"
& $pythonPath $botPath

