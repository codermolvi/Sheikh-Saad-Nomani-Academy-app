# Tarteel Teacher - Build Installer Script (PowerShell)
# This script builds the Flutter app and creates an installer

Write-Host "========================================"
Write-Host "Tarteel Teacher - Build Installer"
Write-Host "========================================"
Write-Host ""

# Step 1: Clean previous builds
Write-Host "[1/4] Cleaning previous builds..." -ForegroundColor Cyan
flutter clean
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Flutter clean failed" -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit $LASTEXITCODE
}

# Step 2: Get dependencies
Write-Host ""
Write-Host "[2/4] Getting Flutter dependencies..." -ForegroundColor Cyan
flutter pub get
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Flutter pub get failed" -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit $LASTEXITCODE
}

# Step 3: Build Windows release
Write-Host ""
Write-Host "[3/4] Building Windows release executable..." -ForegroundColor Cyan
flutter build windows --release
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Flutter build failed" -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit $LASTEXITCODE
}

# Step 4: Create installer using Inno Setup
Write-Host ""
Write-Host "[4/4] Creating installer with Inno Setup..." -ForegroundColor Cyan

# Check if Inno Setup is installed
$innoSetupPath = "C:\Program Files (x86)\Inno Setup 6\ISCC.exe"
if (-not (Test-Path $innoSetupPath)) {
    Write-Host ""
    Write-Host "WARNING: Inno Setup not found at $innoSetupPath" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Please install Inno Setup from: https://jrsoftware.org/isdl.php" -ForegroundColor Yellow
    Write-Host "After installation, run this script again." -ForegroundColor Yellow
    Write-Host ""
    Read-Host "Press Enter to exit"
    exit 1
}

# Compile the installer script
& $innoSetupPath "windows\installer.iss"
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Inno Setup compilation failed" -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit $LASTEXITCODE
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "SUCCESS! Installer created successfully" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Output location: windows\installer_output\TarteelTeacherSetup.exe" -ForegroundColor Yellow
Write-Host ""
Write-Host "You can now share this single .exe file with users." -ForegroundColor White
Write-Host "Users just need to double-click to install." -ForegroundColor White
Write-Host ""
Read-Host "Press Enter to exit"
