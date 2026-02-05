@echo off
REM Start Signaling Server (Port 5003)

echo 🚀 Starting Signaling Server on port 5003...
echo.

REM Check if .env exists
if not exist .env (
    echo ❌ Error: .env file not found!
    echo Please create .env file. See README.md for configuration.
    pause
    exit /b 1
)

REM Start the server
node server-m.js
