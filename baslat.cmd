@echo off
cd /d "%~dp0agent"
start "riot agent" cmd /k run-loop.cmd
cd /d "%~dp0"
start "panel" cmd /k npm run dev
timeout /t 14 >nul
start "" http://localhost:3000
