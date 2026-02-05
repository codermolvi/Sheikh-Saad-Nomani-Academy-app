# Tarteel Teacher - Windows Installer Guide

## Overview
This guide explains how to create a **single-file installer** for the Tarteel Teacher app that users can double-click to install.

## Prerequisites

### 1. Install Inno Setup
Download and install Inno Setup (free):
- **Download:** https://jrsoftware.org/isdl.php
- **Version:** Inno Setup 6 (recommended)
- **Installation:** Run the installer and follow default options

### 2. Verify Flutter is Installed
```bash
flutter --version
```

## Building the Installer

### Method 1: Using the Build Script (Easiest)

1. **Open Command Prompt** in the teacher app directory:
   ```
   cd /mnt/d/tarteel/new-apps/teacher-new/teacher
   ```

2. **Run the build script:**
   ```
   windows\build_installer.bat
   ```

3. **Wait for the build to complete** (this may take 5-10 minutes)

4. **Find the installer:**
   ```
   windows\installer_output\TarteelTeacherSetup.exe
   ```

### Method 2: Manual Steps

1. **Build the Flutter app:**
   ```bash
   flutter clean
   flutter pub get
   flutter build windows --release
   ```

2. **Open Inno Setup:**
   - Launch Inno Setup Compiler
   - File → Open → Select `windows/installer.iss`
   - Build → Compile

3. **Get the installer:**
   - Output: `windows/installer_output/TarteelTeacherSetup.exe`

## Customizing the Installer

### Update App Information
Edit `windows/installer.iss`:

```pascal
#define MyAppName "Tarteel Teacher"
#define MyAppVersion "1.0.0"           // ← Change version here
#define MyAppPublisher "Tarteel"
```

### Change Installation Directory
```pascal
DefaultDirName={autopf}\{#MyAppName}  // ← Change install location
```

### Add/Remove Desktop Icon by Default
```pascal
Name: "desktopicon"; ... Flags: unchecked  // ← Remove "unchecked" to enable by default
```

## Important Notes

### Permissions Handling

**Windows Camera/Microphone Permissions:**
- Windows 10/11 require **user consent** for camera/microphone access
- Permissions are **per-user**, not system-wide
- The installer sets registry keys to prepare permissions, but Windows will still show a prompt on first use

**What the installer does:**
1. ✅ Sets up app in Program Files
2. ✅ Creates desktop shortcuts
3. ✅ Adds firewall exception for WebRTC
4. ✅ Prepares permission registry entries
5. ❌ **Cannot** pre-approve camera/mic without user consent (Windows security policy)

**First Run Experience:**
- User opens the app
- Windows shows: "Allow Tarteel Teacher to access your camera?"
- User clicks "Allow"
- **This only happens once per user**

### Improving First-Run Permissions

To minimize permission prompts, you can:

1. **Add a welcome screen** that explains permissions
2. **Request permissions early** in the app startup
3. **Test permissions** before starting a call

Example code to add in `main.dart`:

```dart
Future<void> checkPermissionsOnStartup() async {
  if (Platform.isWindows) {
    // Request camera permission
    final cameraStatus = await Permission.camera.request();
    // Request microphone permission
    final micStatus = await Permission.microphone.request();

    if (cameraStatus.isGranted && micStatus.isGranted) {
      print('✅ Permissions granted');
    } else {
      // Show error dialog
      showPermissionErrorDialog();
    }
  }
}
```

## Generating a Unique App ID

Before distributing, replace the placeholder GUID in `installer.iss`:

```pascal
AppId={{UNIQUE-GUID-HERE-REPLACE-ME}}
```

**Generate a new GUID:**
1. Visit: https://www.guidgenerator.com/
2. Copy the generated GUID
3. Replace in the installer script

Example:
```pascal
AppId={{8E6F0B3A-4C2D-4E9F-A1B2-3C4D5E6F7G8H}}
```

## Testing the Installer

1. **Build the installer** using the script
2. **Copy to a test machine** (or VM)
3. **Double-click** `TarteelTeacherSetup.exe`
4. **Follow the installation wizard**
5. **Launch the app** from Desktop or Start Menu
6. **Test camera/mic permissions**

## Distribution

### Sharing with Users

**Single File Distribution:**
```
TarteelTeacherSetup.exe  (Size: ~50-100MB)
```

**User Installation Steps:**
1. Download `TarteelTeacherSetup.exe`
2. Double-click the file
3. Click "Next" → "Install"
4. Click "Finish" and launch the app
5. On first run, allow camera/microphone when prompted

### Digital Signature (Recommended)

For production distribution, **sign your installer** to avoid Windows SmartScreen warnings:

1. **Get a code signing certificate**
   - DigiCert, Sectigo, or similar CA
   - Cost: ~$100-300/year

2. **Sign the installer:**
   ```bash
   signtool sign /f certificate.pfx /p password /tr http://timestamp.digicert.com TarteelTeacherSetup.exe
   ```

3. **Verify signature:**
   ```bash
   signtool verify /pa TarteelTeacherSetup.exe
   ```

## Troubleshooting

### "Inno Setup not found"
- Install Inno Setup from https://jrsoftware.org/isdl.php
- Verify installation path: `C:\Program Files (x86)\Inno Setup 6\`

### "Flutter build failed"
- Run `flutter doctor` to check for issues
- Ensure all dependencies are installed
- Try `flutter clean` then rebuild

### "App doesn't start after installation"
- Check if antivirus is blocking the app
- Run as administrator
- Check Windows Event Viewer for crash logs

### "Permissions not working"
- Permissions require user consent in Windows 10/11
- Cannot be pre-approved by installer
- User must click "Allow" on first run

## Advanced: Creating MSI Installer

If you need an MSI instead of EXE:

1. **Use WiX Toolset** instead of Inno Setup
2. **Download:** https://wixtoolset.org/
3. Create `.wxs` file similar to `.iss`
4. Build with `candle.exe` and `light.exe`

MSI is preferred for:
- Enterprise deployment (Group Policy)
- System Center Configuration Manager
- Microsoft Store for Business

## Support

For issues or questions:
- Check the main README.md
- Review Flutter Windows documentation
- Contact: support@tarteel.com

---

**Last Updated:** February 2, 2025
