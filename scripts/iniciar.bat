@echo off
chcp 65001 >nul
title Heróis do Saber - Servidor
rem pushd (em vez de cd) funciona também em caminhos de rede como \\wsl.localhost\...
pushd "%~dp0\.."
where node >nul 2>nul
if errorlevel 1 (
  echo Instale o Node.js 20 ou mais novo em https://nodejs.org e rode de novo.
  pause
  exit /b 1
)
rem Instala dependências se não existirem ou se vieram do Linux/WSL (binários incompatíveis)
if not exist node_modules\@esbuild\win32-x64 (
  echo Instalando dependencias para Windows, aguarde...
  if exist node_modules rmdir /s /q node_modules
  call npm install
)
call npm run build
echo.
echo Se o Windows perguntar sobre o Firewall, marque "Redes privadas" e clique em Permitir.
echo.
call npx tsx server/src/index.ts %*
popd
pause
