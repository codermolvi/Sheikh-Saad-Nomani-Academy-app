@echo off
echo Finding Inno Setup installation...
echo.

REM Check common locations
if exist "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" (
    echo FOUND: C:\Program Files (x86)\Inno Setup 6\ISCC.exe
    echo.
    "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" /? | findstr "Inno"
    exit /b 0
)

if exist "C:\Program Files\Inno Setup 6\ISCC.exe" (
    echo FOUND: C:\Program Files\Inno Setup 6\ISCC.exe
    echo.
    "C:\Program Files\Inno Setup 6\ISCC.exe" /? | findstr "Inno"
    exit /b 0
)

REM Check in user's local programs
for /r "C:\Users\%USERNAME%\AppData\Local\Programs" %%f in (ISCC.exe) do (
    if exist "%%f" (
        echo FOUND: %%f
        echo.
        "%%f" /? | findstr "Inno"
        exit /b 0
    )
)

echo NOT FOUND - Please check where Inno Setup is installed
echo.
pause
