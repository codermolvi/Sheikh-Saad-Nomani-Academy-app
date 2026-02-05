# Tarteel Teacher - Complete Installation Guide

## Quick Start

### For Users (Installing the App)

1. **Download** `TarteelTeacherSetup.exe`
2. **Double-click** the installer
3. Click **"Next"** → **"Install"** → **"Finish"**
4. Launch the app from Desktop or Start Menu
5. On first run, click **"Allow"** when Windows asks for camera/microphone permissions

**That's it!** ✅

---

## For Developers (Building the Installer)

### Step 1: Install Prerequisites

#### 1.1 Install Inno Setup
```
https://jrsoftware.org/isdl.php
```
- Download **Inno Setup 6** (latest version)
- Run the installer
- Follow default installation options

#### 1.2 Verify Flutter
```bash
flutter --version
```

### Step 2: Build the Installer

#### Option A: Automated Build (Recommended)

**On Windows:**
```cmd
cd D:\tarteel\new-apps\teacher-new\teacher
windows\build_installer.bat
```

**On Linux/WSL:**
```bash
cd /mnt/d/tarteel/new-apps/teacher-new/teacher
cmd.exe /c windows\\build_installer.bat
```

#### Option B: Manual Build

1. **Clean and build:**
   ```bash
   flutter clean
   flutter pub get
   flutter build windows --release
   ```

2. **Compile installer:**
   - Open **Inno Setup Compiler**
   - File → Open → `windows/installer.iss`
   - Build → Compile

3. **Get the installer:**
   ```
   windows/installer_output/TarteelTeacherSetup.exe
   ```

### Step 3: Distribute

**Share the single file:**
```
TarteelTeacherSetup.exe
```

Users can install by double-clicking this file.

---

## Understanding Windows Permissions

### Camera & Microphone Permissions

**Important:** Windows 10/11 security policy requires **user consent** for camera/microphone access.

**What the installer CAN do:**
- ✅ Install the app in Program Files
- ✅ Create desktop shortcuts
- ✅ Add firewall rules for WebRTC
- ✅ Register the app with Windows

**What the installer CANNOT do:**
- ❌ Pre-approve camera/microphone without user clicking "Allow"
- ❌ Bypass Windows security prompts

**This is by design** - Microsoft enforces this for user privacy.

### First-Run Experience

**User's first launch:**
1. User opens Tarteel Teacher
2. Windows shows permission dialog:
   ```
   ┌─────────────────────────────────────┐
   │ Allow Tarteel Teacher to access    │
   │ your camera?                        │
   │                                     │
   │  [Allow]  [Deny]                   │
   └─────────────────────────────────────┘
   ```
3. User clicks **"Allow"**
4. Windows remembers this choice
5. **Never asks again** (unless user revokes permission)

### Minimizing Permission Prompts

You can improve the UX by requesting permissions early:

**Add to `lib/main.dart`:**

```dart
import 'dart:io';
import 'package:permission_handler/permission_handler.dart';

Future<void> requestPermissionsOnStartup() async {
  if (Platform.isWindows) {
    // Request camera
    final cameraStatus = await Permission.camera.request();

    // Request microphone
    final microphoneStatus = await Permission.microphone.request();

    if (!cameraStatus.isGranted || !microphoneStatus.isGranted) {
      // Show helpful message
      showDialog(
        context: context,
        builder: (context) => AlertDialog(
          title: Text('Permissions Required'),
          content: Text(
            'Tarteel Teacher needs camera and microphone access for video calls.\n\n'
            'Please allow access when Windows asks.'
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: Text('OK'),
            ),
          ],
        ),
      );
    }
  }
}

// Call this in initState() of your main screen
```

---

## Installer Configuration

### Changing App Version

Edit `windows/installer.iss`:

```pascal
#define MyAppVersion "1.0.0"  // ← Change version here
```

### Changing Installation Path

```pascal
DefaultDirName={autopf}\Tarteel Teacher  // ← Change folder name
```

Options:
- `{autopf}` = Program Files
- `{localappdata}` = AppData\Local
- `{userappdata}` = AppData\Roaming

### Desktop Icon by Default

```pascal
Name: "desktopicon"; ... Flags: unchecked
// Remove "unchecked" to create desktop icon by default
```

### Adding Auto-Start

Add to `[Run]` section:

```pascal
[Run]
; Auto-start on Windows login
Filename: "{app}\{#MyAppExeName}"; Parameters: "--minimized"; \
  StatusMsg: "Registering auto-start..."; \
  Flags: postinstall skipifsilent runhidden
```

---

## Advanced: Code Signing

### Why Sign Your Installer?

**Without signing:**
- Windows SmartScreen shows warning
- Users see "Unknown publisher"
- May be blocked by antivirus

**With signing:**
- ✅ No SmartScreen warning
- ✅ Shows your company name
- ✅ Trusted by Windows
- ✅ Better user experience

### How to Sign

1. **Get a code signing certificate:**
   - Purchase from: DigiCert, Sectigo, GlobalSign
   - Cost: $100-300/year
   - Requires company verification

2. **Install certificate:**
   - Receive `.pfx` or `.p12` file
   - Import to Windows Certificate Store
   - Or keep as file with password

3. **Sign the installer:**

   ```cmd
   "C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x64\signtool.exe" sign ^
     /f "certificate.pfx" ^
     /p "certificate_password" ^
     /tr "http://timestamp.digicert.com" ^
     /td SHA256 ^
     /fd SHA256 ^
     "windows\installer_output\TarteelTeacherSetup.exe"
   ```

4. **Verify signature:**

   ```cmd
   signtool verify /pa "TarteelTeacherSetup.exe"
   ```

### Automated Signing in Build Script

Add to `build_installer.bat` after Inno Setup compilation:

```batch
REM Sign the installer
set CERT_FILE=path\to\certificate.pfx
set CERT_PASS=your_password
set SIGNTOOL="C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x64\signtool.exe"

%SIGNTOOL% sign /f %CERT_FILE% /p %CERT_PASS% /tr http://timestamp.digicert.com /td SHA256 /fd SHA256 "windows\installer_output\TarteelTeacherSetup.exe"
```

---

## Comparison: Installer vs ZIP

### Installer (.exe) - Recommended ✅

**Advantages:**
- ✅ Professional appearance
- ✅ One-click installation
- ✅ Automatic shortcuts
- ✅ Uninstaller included
- ✅ Windows registry integration
- ✅ Can set firewall rules
- ✅ Users expect this format

**Disadvantages:**
- ❌ Larger file size (~10% overhead)
- ❌ Requires admin rights
- ❌ May trigger SmartScreen (if unsigned)

### ZIP Archive

**Advantages:**
- ✅ Smaller file size
- ✅ No admin required
- ✅ Portable (can run from USB)

**Disadvantages:**
- ❌ Unprofessional
- ❌ Users must extract manually
- ❌ No shortcuts created
- ❌ No uninstaller
- ❌ Can't set firewall rules
- ❌ Looks suspicious to users

**Recommendation:** Use installer for production distribution.

---

## Creating a ZIP (Alternative)

If you still want a portable ZIP:

```cmd
cd build\windows\x64\runner\Release
tar -a -c -f TarteelTeacher-Portable.zip *
```

Or use 7-Zip:
```cmd
"C:\Program Files\7-Zip\7z.exe" a -tzip TarteelTeacher-Portable.zip build\windows\x64\runner\Release\*
```

---

## Troubleshooting

### Build Issues

**"Inno Setup not found"**
- Install from: https://jrsoftware.org/isdl.php
- Verify path: `C:\Program Files (x86)\Inno Setup 6\ISCC.exe`

**"Flutter build failed"**
```bash
flutter clean
flutter pub get
flutter doctor -v
```

**"Missing DLL files"**
- Ensure you're building in Release mode
- Check `build/windows/x64/runner/Release` contains all DLLs

### Installation Issues

**"Windows SmartScreen blocked this app"**
- Click "More info" → "Run anyway"
- Or get your installer code-signed

**"Installation failed"**
- Run as Administrator
- Disable antivirus temporarily
- Check Windows Event Viewer

### Permission Issues

**"Camera/Mic not working after installation"**
- Check Windows Settings → Privacy → Camera
- Check Windows Settings → Privacy → Microphone
- Ensure app is listed and enabled

**"Permission dialog doesn't appear"**
- Permissions may be blocked system-wide
- Check Group Policy (in enterprise environments)
- Try running app as Administrator

---

## Testing Checklist

Before distributing your installer:

- [ ] Build completes without errors
- [ ] Installer file created successfully
- [ ] Double-click installer works
- [ ] Installation completes without errors
- [ ] Desktop shortcut created
- [ ] Start Menu entry created
- [ ] App launches successfully
- [ ] Camera permission prompt appears
- [ ] Microphone permission prompt appears
- [ ] Video call works correctly
- [ ] Uninstaller works (in Control Panel)
- [ ] Reinstallation works
- [ ] Test on clean Windows 10 machine
- [ ] Test on Windows 11 machine

---

## File Sizes

**Typical sizes:**
- Flutter build output: ~80-100 MB
- Installer (compressed): ~50-70 MB
- Installed size: ~100-120 MB

**Reducing size:**
1. Remove debug symbols
2. Use LZMA2 compression (already enabled)
3. Exclude unnecessary files
4. Strip unused dependencies

---

## Distribution Channels

### Direct Download
- Upload to your website
- Provide download link
- Include SHA-256 hash for verification

### Cloud Storage
- Google Drive
- Dropbox
- OneDrive

### Microsoft Store
- Requires MSIX package (different format)
- Needs Microsoft Developer account ($19)
- Automatic updates included

### Enterprise Deployment
- Use MSI format (convert with WiX Toolset)
- Deploy via Group Policy
- Use SCCM or Intune

---

## Updating the App

### Manual Updates

Users download new installer and run it. Old version is automatically replaced.

### Auto-Update (Future Enhancement)

Consider adding **Sparkle** or **Squirrel.Windows** for automatic updates:

1. App checks for updates on startup
2. Downloads new installer
3. Prompts user to install
4. Restarts with new version

---

## Legal & Compliance

### Privacy Policy

Since you're requesting camera/microphone access, ensure:
- Privacy policy is visible during installation
- Users can review before granting permissions
- Explain data usage clearly

### GDPR Compliance (if targeting EU)
- Obtain explicit consent
- Allow users to revoke permissions
- Provide data deletion option

---

## Support & Resources

**Flutter Documentation:**
- https://docs.flutter.dev/deployment/windows

**Inno Setup Documentation:**
- https://jrsoftware.org/ishelp/

**Windows App Certification:**
- https://docs.microsoft.com/en-us/windows/apps/get-started/

**Code Signing:**
- https://docs.microsoft.com/en-us/windows-hardware/drivers/install/code-signing-best-practices

---

**Last Updated:** February 2, 2025
**Version:** 1.0.0
