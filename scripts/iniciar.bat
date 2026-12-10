@echo off
chcp 65001 >nul
title Heróis do Saber - Servidor
cd /d "%~dp0\.."
where node >nul 2>nul
if errorlevel 1 (
  echo Instale o Node.js 20 ou mais novo em https://nodejs.org e rode de novo.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Instalando dependencias, aguarde...
  call npm install
)
call npm run build
echo.
echo Se o Windows perguntar sobre o Firewall, marque "Redes privadas" e clique em Permitir.
echo.
call npx tsx server/src/index.ts %*
pause
