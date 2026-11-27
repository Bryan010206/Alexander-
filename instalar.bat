@echo off
chcp 65001 >nul
title Autolote Royal - Instalacion
cd /d "%~dp0"
echo ==============================================
echo   AUTOLOTE ROYAL - Instalacion
echo ==============================================
echo.
echo [1/3] Revisando Node.js...
node -v > instalacion.log 2>&1
if errorlevel 1 (echo Node.js no esta instalado. & pause & exit /b 1)
type instalacion.log
echo.
echo [2/3] Descargando librerias (npm install)... puede tardar 1-2 minutos
call npm install >> instalacion.log 2>&1
if errorlevel 1 (echo ERROR en npm install. Revisa instalacion.log & type instalacion.log & pause & exit /b 1)
echo      listo.
echo.
echo [3/3] Creando la base de datos en SQL Server...
node scripts\instalar-bd.js > bd.log 2>&1
type bd.log
type bd.log >> instalacion.log
echo.
echo ==============================================
echo   Instalacion terminada. Ahora abre iniciar.bat
echo ==============================================
pause
