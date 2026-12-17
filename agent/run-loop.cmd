@echo off
rem Agent kuyrugu dinler; panelden (RAM ya da HAM HESAP) eklenen satirlari sirayla isler.
:loop
node riot-login.js --loop
timeout /t 5 >nul
goto loop
