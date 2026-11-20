@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title Baby Nest - dev

if not exist ".venv\Scripts\python.exe" (
    echo [Baby Nest] Virtual environment not found. Please run run.bat first.
    pause
    exit /b 1
)

if not exist ".env" (
    copy ".env.example" ".env" >nul
    echo [Baby Nest] Created .env with default password "baby520".
)

echo.
echo [Baby Nest] Dev server: http://localhost:8000
echo [Baby Nest] Backend changes will auto-reload. Press Ctrl+C to stop.
echo [Baby Nest] Logs also saved to backend\data\logs\server.log
echo.

".venv\Scripts\python.exe" -m uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload --reload-dir backend --log-config backend/logging.json

echo.
echo [Baby Nest] Dev server stopped.
exit /b 0
