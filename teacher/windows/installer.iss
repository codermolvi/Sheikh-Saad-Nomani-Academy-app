; Tarteel Teacher App - Inno Setup Installer Script
; This creates a single-file installer that automatically installs the app

#define MyAppName "Tarteel Teacher"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "Tarteel"
#define MyAppExeName "teacher_desktop.exe"
#define MyAppAssocName MyAppName + " File"
#define MyAppAssocExt ".tarteel"
#define MyAppAssocKey StringChange(MyAppAssocName, " ", "") + MyAppAssocExt

[Setup]
; App Information
AppId={{D46A5CFD-6499-43AB-B3F5-3A18022484AB}}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={autopf}\{#MyAppName}
DisableProgramGroupPage=yes

; Installer Settings
; UninstallDisplayIcon={app}\{#MyAppExeName}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin

; Output Settings
OutputDir=installer_output
OutputBaseFilename=TarteelTeacherSetup
SetupIconFile=runner\resources\app_icon.ico

; UI Settings
AppPublisherURL=https://tarteel.com
AppSupportURL=https://tarteel.com/support
AppUpdatesURL=https://tarteel.com/updates

; Installation behavior
AlwaysRestart=no
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked
Name: "quicklaunchicon"; Description: "{cm:CreateQuickLaunchIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked; OnlyBelowVersion: 6.1; Check: not IsAdminInstallMode

[Files]
; Copy all files from the build/windows/x64/runner/Release directory
Source: "..\build\windows\x64\runner\Release\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
; NOTE: Don't use "Flags: ignoreversion" on any shared system files

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon
Name: "{userappdata}\Microsoft\Internet Explorer\Quick Launch\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: quicklaunchicon

[Run]
; Run the app after installation (optional)
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[Registry]
; Register camera and microphone permissions in Windows Registry
; This tells Windows that the app should have camera/mic access
Root: HKLM; Subkey: "SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone\{#MyAppName}"; ValueType: string; ValueName: "Value"; ValueData: "Allow"; Flags: createvalueifdoesntexist uninsdeletekey
Root: HKLM; Subkey: "SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\webcam\{#MyAppName}"; ValueType: string; ValueName: "Value"; ValueData: "Allow"; Flags: createvalueifdoesntexist uninsdeletekey

[Code]
// Custom Pascal Script for additional installation logic

// Check if app is already running and close it
function InitializeSetup(): Boolean;
var
  ResultCode: Integer;
begin
  // Try to gracefully close the running application
  if CheckForMutexes('TarteelTeacherMutex') then
  begin
    if MsgBox('Tarteel Teacher is currently running. Setup will now close the application. Continue?', mbConfirmation, MB_YESNO) = IDYES then
    begin
      // Close the application
      // You may need to implement a proper shutdown mechanism
      Result := True;
    end
    else
    begin
      Result := False;
    end;
  end
  else
  begin
    Result := True;
  end;
end;

// Post-installation script to set permissions
procedure CurStepChanged(CurStep: TSetupStep);
var
  ResultCode: Integer;
begin
  if CurStep = ssPostInstall then
  begin
    // Grant camera and microphone permissions via PowerShell
    // This runs after installation completes

    // Note: Windows 10/11 permissions are user-specific and require
    // the user to grant permissions on first run. However, we can
    // pre-configure some registry entries to make this smoother.

    Log('Post-installation: Setting up permissions...');

    // Add firewall exception (if needed for WebRTC)
    Exec('netsh', 'advfirewall firewall add rule name="Tarteel Teacher" dir=in action=allow program="' + ExpandConstant('{app}\{#MyAppExeName}') + '" enable=yes', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);

    Log('Installation completed successfully');
  end;
end;
