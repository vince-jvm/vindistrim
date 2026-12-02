@echo off
REM VindiStream Backend Server Launcher
REM This batch file installs dependencies and starts the backend server

echo.
echo =========================================
echo VindiStream Backend Server
echo =========================================
echo.

REM Check if node_modules/tsx exists
if not exist "node_modules\.bin\tsx.cmd" (
    echo Installing tsx...
    call npm install --save-dev tsx
    if errorlevel 1 (
        echo ERROR: Failed to install tsx
        pause
        exit /b 1
    )
)

echo.
echo Starting backend server on port 5000...
echo Press Ctrl+C to stop the server
echo.

node node_modules/.bin/tsx server.ts

pause
