@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title Baby Nest

echo.
echo  ============================================
echo     Baby Nest - local server
echo  ============================================
echo.

if not exist ".venv\Scripts\python.exe" (
    echo [Baby Nest] First run: creating virtual environment...
    python -m venv .venv
    if errorlevel 1 goto :error
    ".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt
    if errorlevel 1 goto :error
)

if not exist ".env" (
    copy ".env.example" ".env" >nul
    echo [Baby Nest] Created .env with default password "baby520". Change it before going public!
)

echo [Baby Nest] Starting... open http://localhost:8000
echo [Baby Nest] Live logs are shown below and saved to backend\data\logs\server.log
echo [Baby Nest] Press Ctrl+C to stop.
echo.

".venv\Scripts\python.exe" -m uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000 --log-config backend/logging.json

echo.
echo [Baby Nest] Server stopped. Full log: backend\data\logs\server.log
echo [Baby Nest] Press any key to close this window...
pause >nul
exit /b 0

:error
echo.
echo [Baby Nest] Startup failed. Check the error messages above.
pause
exit /b 1
