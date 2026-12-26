@echo off
title Wildpile
cd /d "%~dp0"
where node >nul 2>nul && goto checked
if exist "%ProgramFiles%\nodejs\node.exe" goto found
echo Wildpile needs Node.js, a free program that runs it.
choice /m "Install it now"
if errorlevel 2 exit /b 1
winget install --id OpenJS.NodeJS.LTS -e
if not exist "%ProgramFiles%\nodejs\node.exe" goto nonode
:found
set "PATH=%ProgramFiles%\nodejs;%PATH%"
:checked
node -e "process.exit(parseInt(process.versions.node) >= 24 ? 0 : 1)" || goto nonode
node scripts\setup.js || goto failed
echo.
echo   Where are your friends?
echo.
echo   [1] Here with me, on the same Wi-Fi or hotspot. No internet needed.
echo   [2] Anywhere, over the internet.
echo.
choice /c 12 /n /m "  Press 1 or 2: "
if errorlevel 2 goto online
echo   Keep this window open while you play. Close it to stop.
node server.js --open
if errorlevel 1 goto failed
exit /b
:online
where cloudflared >nul 2>nul && goto share
if exist "%ProgramFiles(x86)%\cloudflared\cloudflared.exe" goto share
if exist "%ProgramFiles%\cloudflared\cloudflared.exe" goto share
echo   Online play uses cloudflared, a free program from Cloudflare. No account is needed.
choice /m "  Install it now"
if errorlevel 2 exit /b 1
winget install --id Cloudflare.cloudflared -e
:share
echo   Keep this window open while you play. Close it to stop.
node server.js --share --open
if errorlevel 1 goto failed
exit /b
:nonode
echo Please install Node.js 24 or newer from https://nodejs.org and start again.
:failed
pause
exit /b 1
