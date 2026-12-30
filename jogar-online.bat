@echo off
cd /d "%~dp0"
where cloudflared >nul 2>nul
if errorlevel 1 (
  echo Instalando o cloudflared...
  winget install --id Cloudflare.cloudflared -e
  echo Feche esta janela e abra o jogar-online.bat de novo.
  pause
  exit /b
)
if not exist node_modules call npm install
start "Servidor Zona Quente" cmd /k node server.js
echo Procure abaixo o link que termina em trycloudflare.com e mande para os amigos.
cloudflared tunnel --url http://localhost:3000
pause
