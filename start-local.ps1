# Smart Stock WMS - Script PowerShell de Inicializacao Local
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host "=======================================================" -ForegroundColor Cyan
Write-Host "         SMART STOCK WMS - INICIALIZADOR LOCAL         " -ForegroundColor Cyan
Write-Host "=======================================================" -ForegroundColor Cyan
Write-Host ""

Set-Location $PSScriptRoot

# 1. Verificar Docker
Write-Host "[1/4] Verificando Docker Engine..." -ForegroundColor Yellow
$dockerReady = $false
try {
    $null = docker info 2>&1
    if ($LASTEXITCODE -eq 0) { $dockerReady = $true }
} catch {}

if (-not $dockerReady) {
    Write-Host "[AVISO] O Docker nao esta respondendo. Abrindo Docker Desktop..." -ForegroundColor Yellow
    Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    
    $maxTries = 24
    $tries = 0
    while (-not $dockerReady -and $tries -lt $maxTries) {
        $tries++
        Write-Host "Aguardando o Docker Desktop iniciar ($tries/$maxTries)..." -ForegroundColor Gray
        Start-Sleep -Seconds 5
        try {
            $null = docker info 2>&1
            if ($LASTEXITCODE -eq 0) { $dockerReady = $true }
        } catch {}
    }

    if (-not $dockerReady) {
        Write-Host "[ERRO] Tempo limite excedido aguardando o Docker Desktop iniciar." -ForegroundColor Red
        exit 1
    }
}
Write-Host "[OK] Docker Engine ativo!" -ForegroundColor Green

# 2. Subir containers
Write-Host ""
Write-Host "[2/4] Subindo banco de dados (PostgreSQL e RabbitMQ)..." -ForegroundColor Yellow
docker compose up -d postgres rabbitmq
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERRO] Falha ao subir os containers via docker compose." -ForegroundColor Red
    exit 1
}

# 3. Migracoes
Write-Host ""
Write-Host "[3/4] Aguardando banco e aplicando migracoes..." -ForegroundColor Yellow
Start-Sleep -Seconds 4
Set-Location "$PSScriptRoot\backend"
node run-migration.js
$migrationExit = $LASTEXITCODE
Set-Location "$PSScriptRoot"
if ($migrationExit -ne 0) {
    Write-Host "[ERRO] Falha ao aplicar migracoes no banco de dados." -ForegroundColor Red
    exit 1
}

# 4. Iniciar servidores
Write-Host ""
Write-Host "[4/4] Iniciando Servidores em novas janelas..." -ForegroundColor Yellow
Start-Process cmd -ArgumentList "/k", "cd /d `"$PSScriptRoot\backend`" && npm run dev"
Start-Process cmd -ArgumentList "/k", "cd /d `"$PSScriptRoot\frontend`" && npm run dev"

Start-Sleep -Seconds 4
Write-Host ""
Write-Host "=======================================================" -ForegroundColor Green
Write-Host "  SISTEMA INICIADO!" -ForegroundColor Green
Write-Host "  Frontend: http://localhost:5173" -ForegroundColor Cyan
Write-Host "  Backend:  http://localhost:3001" -ForegroundColor Cyan
Write-Host "  Usuario:  admin@smartstock.com" -ForegroundColor White
Write-Host "  Senha:    admin123" -ForegroundColor White
Write-Host "=======================================================" -ForegroundColor Green
Write-Host ""

Start-Process "http://localhost:5173"
