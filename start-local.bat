@echo off
chcp 65001 >nul
title Smart Stock WMS - Inicializador Local

echo =======================================================
echo         SMART STOCK WMS - INICIALIZADOR LOCAL
echo =======================================================
echo.

:: 1. Verificar se Docker esta respondendo
echo [1/4] Verificando Docker Engine...
docker info >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] O servico do Docker nao esta respondendo.
    echo Abrindo o Docker Desktop...
    start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    echo Aguardando o Docker inicializar (pode levar ate 30 segundos)...
    
    :WAIT_DOCKER
    timeout /t 5 /nobreak >nul
    docker info >nul 2>&1
    if %ERRORLEVEL% NEQ 0 (
        echo Ainda aguardando o Docker Desktop inicializar...
        goto WAIT_DOCKER
    )
    echo [OK] Docker Desktop pronto!
) else (
    echo [OK] Docker Engine esta ativo!
)

:: 2. Subir os servicos de infraestrutura (PostgreSQL, MongoDB, RabbitMQ)
echo.
echo [2/4] Iniciando servicos de banco de dados (PostgreSQL, MongoDB, RabbitMQ)...
docker compose up -d postgres mongodb rabbitmq
if %ERRORLEVEL% NEQ 0 (
    echo [ERRO] Falha ao subir os containers via docker compose.
    pause
    exit /b 1
)

:: 3. Aguardar PostgreSQL e aplicar migracoes
echo.
echo [3/4] Aguardando inicializacao do PostgreSQL...
timeout /t 4 /nobreak >nul
echo Aplicando migracoes e verificando tabelas...
cd backend
node run-migration.js
cd ..

:: 4. Iniciar Backend e Frontend em janelas separadas
echo.
echo [4/4] Iniciando Servidores...
echo  - Iniciando Backend na porta 3001...
start "Smart Stock - Backend (Port 3001)" cmd /k "cd backend && npm run dev"

echo  - Iniciando Frontend na porta 5173...
start "Smart Stock - Frontend (Port 5173)" cmd /k "cd frontend && npm run dev"

timeout /t 4 /nobreak >nul
echo.
echo =======================================================
echo  SISTEMA PRONTO!
echo  Frontend: http://localhost:5173
echo  Backend:  http://localhost:3001
echo  Usuario:  admin@smartstock.com
echo  Senha:    admin123
echo =======================================================
echo.
start http://localhost:5173
pause
