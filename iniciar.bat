@echo off
chcp 65001 >nul
title Autolote Royal - Servidor web
cd /d "%~dp0"

node server.js
pause
