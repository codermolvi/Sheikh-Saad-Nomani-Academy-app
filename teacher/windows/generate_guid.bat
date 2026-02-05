@echo off
REM Generate a unique GUID for the installer

echo.
echo ========================================
echo Generating Unique GUID for Installer
echo ========================================
echo.

powershell -Command "[guid]::NewGuid().ToString().ToUpper()"

echo.
echo Copy the GUID above and paste it in installer.iss:
echo AppId={{YOUR-GUID-HERE}}
echo.
pause
