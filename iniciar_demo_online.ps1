# =====================================================================
# Smart Stock WMS - Script de Inicializacao para Demonstracao Online
# =====================================================================

Write-Host "======================================================" -ForegroundColor Cyan
Write-Host " SMART STOCK WMS - INICIALIZANDO DEMONSTRACAO ONLINE" -ForegroundColor Cyan
Write-Host "======================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Testar conexao com o banco de dados (Supabase)
Write-Host "[1/3] Verificando status do banco de dados (Supabase)..." -ForegroundColor Yellow
$pingOutput = node "$PSScriptRoot\backend\test-supabase-ping.js" 2>&1
$isActive = $pingOutput | Select-String "STATUS: SUPABASE ATIVO E RESPONDENDO"

if (-not $isActive) {
    Write-Host ""
    Write-Host "AVISO CRITICO: O projeto no Supabase esta PAUSADO por inatividade!" -ForegroundColor Red
    Write-Host "Para reativar em 1 minuto:" -ForegroundColor Yellow
    Write-Host "1. Acesse: https://supabase.com/dashboard" -ForegroundColor White
    Write-Host "2. Clique no seu projeto e clique no botao 'Restore project' (Despausar)." -ForegroundColor White
    Write-Host "3. Aguarde 60 segundos e execute este script novamente." -ForegroundColor White
    Write-Host ""
    Read-Host "Pressione ENTER apos reativar no Supabase para tentar novamente..."
}

$cloudflaredCmd = Get-Command cloudflared -ErrorAction SilentlyContinue
$cloudflaredPath = if ($cloudflaredCmd) {
    $cloudflaredCmd.Source
} elseif (Test-Path "C:\Program Files\cloudflared\cloudflared.exe") {
    "C:\Program Files\cloudflared\cloudflared.exe"
} elseif (Test-Path "C:\Program Files (x86)\cloudflared\cloudflared.exe") {
    "C:\Program Files (x86)\cloudflared\cloudflared.exe"
} else {
    $null
}

if (-not $cloudflaredPath) {
    Write-Host "[ERRO] O binario 'cloudflared' nao foi encontrado no PATH nem em Program Files." -ForegroundColor Red
    Write-Host "Instale via 'winget install Cloudflare.cloudflared' e execute novamente." -ForegroundColor Yellow
    exit 1
}

# 2. Iniciar Backend
Write-Host "[2/3] Iniciando Backend na porta 3001..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot\backend'; npm run dev" -WindowStyle Minimized

# 3. Iniciar Frontend
Write-Host "[3/3] Iniciando Frontend na porta 5173..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot\frontend'; npm run dev" -WindowStyle Minimized

# Aguardar 4 segundos para os servidores subirem
Start-Sleep -Seconds 4

Write-Host ""
Write-Host "Servidores iniciados localmente!" -ForegroundColor Green
Write-Host "Iniciando tunel seguro Cloudflare..." -ForegroundColor Cyan
Write-Host ""
Write-Host "Copie o link 'https://...trycloudflare.com' gerado abaixo e envie para o seu professor." -ForegroundColor Green
Write-Host "Pressione CTRL+C quando quiser encerrar a demonstracao." -ForegroundColor Gray
Write-Host "======================================================" -ForegroundColor Cyan
Write-Host ""

& $cloudflaredPath tunnel --url http://localhost:5173
