@echo off
setlocal EnableExtensions
title Devil Dealer Bank
set "ROOT=%~dp0"
cd /d "%ROOT%"

echo ============================================================
echo   DEVIL DEALER BANK - Baslatma
echo ============================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [HATA] Node.js bulunamadi. Node 20+ kurun: https://nodejs.org
  pause
  exit /b 1
)

set "NEED_ENV=0"
if not exist ".env.local" (
  if exist ".env.example" copy /y ".env.example" ".env.local" >nul
  echo [UYARI] .env.local olusturuldu - .env.example kopyasi.
  set "NEED_ENV=1"
)
if not exist "agent\.env" (
  if exist "agent\.env.example" copy /y "agent\.env.example" "agent\.env" >nul
  echo [UYARI] agent\.env olusturuldu - agent\.env.example kopyasi.
  set "NEED_ENV=1"
)
if "%NEED_ENV%"=="1" (
  echo.
  echo Lutfen .env.local ve agent\.env icindeki Supabase bilgilerini doldurup
  echo agent-baslat.cmd dosyasini tekrar calistirin.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [bilgi] Panel bagimliliklari kuruluyor: npm install
  call npm install
  if errorlevel 1 (
    echo [HATA] npm install basarisiz.
    pause
    exit /b 1
  )
)
if not exist "agent\node_modules" (
  echo [bilgi] Agent bagimliliklari kuruluyor: npm install
  pushd "agent"
  call npm install
  if errorlevel 1 (
    popd
    echo [HATA] agent npm install basarisiz.
    pause
    exit /b 1
  )
  popd
)

if not exist "logs" mkdir "logs"

curl -s -o nul http://localhost:3000
if errorlevel 1 (
  echo [bilgi] Panel baslatiliyor...
  start "Devil Dealer Panel" /min /D "%ROOT%" cmd /c "npm run dev >> logs\panel.out 2>&1"
  set /a WAIT=0
) else (
  echo [bilgi] Panel zaten calisiyor.
  goto panel_ready
)

:wait_panel
curl -s -o nul http://localhost:3000
if not errorlevel 1 goto panel_ready
set /a WAIT+=1
if %WAIT% GEQ 45 goto panel_timeout
timeout /t 1 /nobreak >nul
goto wait_panel

:panel_timeout
echo [UYARI] Panel 45 sn icinde yanit vermedi. logs\panel.out dosyasina bakin.
goto after_panel

:panel_ready
echo [bilgi] Panel hazir.

:after_panel
echo.
echo ============================================================
echo   DEVIL DEALER BANK: http://localhost:3000
echo ============================================================
echo.
start "" "http://localhost:3000"

echo [bilgi] Eski agent dinleyicisi kapatiliyor...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -like '*riot-login.js*--loop*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1

cd /d "%ROOT%agent"
echo [bilgi] Agent baslatildi; bu pencereyi acik birakin (Ctrl+C: durdur).
echo.
:loop
node riot-login.js --loop
echo.
echo [bilgi] Agent kapandi; 5 saniye sonra yeniden baslatiliyor...
timeout /t 5 /nobreak >nul
goto loop
