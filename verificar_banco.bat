@echo off
title Smart Stock WMS - Comprovacao de Persistencia no Banco
cd /d "%~dp0backend"
node verificar-banco.js
pause
