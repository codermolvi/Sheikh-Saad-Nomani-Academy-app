@echo off
REM Post-build script to copy flutter_assets to the output directory
echo Copying flutter_assets to output directory...

set BUILD_DIR=%~1
set PROJECT_DIR=%~2

if not exist "%PROJECT_DIR%\build\flutter_assets" (
    echo Warning: flutter_assets not found at %PROJECT_DIR%\build\flutter_assets
    exit /b 0
)

if not exist "%BUILD_DIR%\data" (
    mkdir "%BUILD_DIR%\data"
)

xcopy /E /I /Y "%PROJECT_DIR%\build\flutter_assets" "%BUILD_DIR%\data\flutter_assets"
if %ERRORLEVEL% EQU 0 (
    echo Successfully copied flutter_assets
) else (
    echo Failed to copy flutter_assets
    exit /b 1
)
