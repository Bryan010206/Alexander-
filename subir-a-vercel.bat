@echo off
chcp 65001 >nul
title Autolote Royal - Pasar la base de datos a Vercel
cd /d "%~dp0"
echo Instalando librerias (npm install)... puede tardar 1 minuto
call npm install --no-audit --no-fund
echo.
node scripts\subir-a-vercel.js
pause
