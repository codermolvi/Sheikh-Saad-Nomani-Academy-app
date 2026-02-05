@echo off
REM Tarteel Teacher - Build Installer Script
REM This script builds the Flutter app and creates an installer

REM Change to the correct directory (one level up from windows folder)
cd /d "%~dp0.."

echo ========================================
echo Tarteel Teacher - Build Installer
echo ========================================
echo.
echo Working directory: %CD%
echo.

REM Step 1: Clean previous builds
echo [1/4] Cleaning previous builds...
flutter clean
if %errorlevel% neq 0 (
    echo ERROR: Flutter clean failed
    pause
    exit /b %errorlevel%
)

REM Step 2: Get dependencies
echo.
echo [2/4] Getting Flutter dependencies...
flutter pub get
if %errorlevel% neq 0 (
    echo ERROR: Flutter pub get failed
    pause
    exit /b %errorlevel%
)

REM Step 3: Build Windows release
echo.
echo [3/4] Building Windows release executable...
flutter build windows --release
if %errorlevel% neq 0 (
    echo ERROR: Flutter build failed
    pause
    exit /b %errorlevel%
)

REM Step 4: Create installer using Inno Setup
echo.
echo [4/4] Creating installer with Inno Setup...

REM Check if Inno Setup is installed (try multiple locations)
set INNO_SETUP_PATH="C:\Users\habib\AppData\Local\Programs\Inno Setup 6\ISCC.exe"
if not exist %INNO_SETUP_PATH% set INNO_SETUP_PATH="C:\Program Files (x86)\Inno Setup 6\ISCC.exe"
if not exist %INNO_SETUP_PATH% set INNO_SETUP_PATH="C:\Program Files\Inno Setup 6\ISCC.exe"
if not exist %INNO_SETUP_PATH% (
    echo.
    echo WARNING: Inno Setup not found at %INNO_SETUP_PATH%
    echo.
    echo Please install Inno Setup from: https://jrsoftware.org/isdl.php
    echo After installation, run this script again.
    echo.
    pause
    exit /b 1
)

REM Compile the installer script
%INNO_SETUP_PATH% "windows\installer.iss"
if %errorlevel% neq 0 (
    echo ERROR: Inno Setup compilation failed
    pause
    exit /b %errorlevel%
)

echo.
echo ========================================
echo SUCCESS! Installer created successfully
echo ========================================
echo.
echo Output location: windows\installer_output\TarteelTeacherSetup.exe
echo.
echo You can now share this single .exe file with users.
echo Users just need to double-click to install.
echo.
pause
