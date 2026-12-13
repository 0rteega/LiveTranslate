#ifndef PayloadDir
  #error Build with installer/build_windows_exe.py so only the clean payload is included.
#endif

[Setup]
AppId=LiveTranslate.Windows.Setup
AppName=LiveTranslate
AppVersion=1.0
DefaultDirName={localappdata}\LiveTranslate\setup-source
DefaultGroupName=LiveTranslate
PrivilegesRequired=lowest
AppMutex=Local\LiveTranslateDesktop
SetupArchitecture=x64
ArchitecturesAllowed=x64os
ArchitecturesInstallIn64BitMode=x64os
MinVersion=10.0.19041
WizardStyle=modern
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableWelcomePage=no
LicenseFile=LicenseAgreement.txt
OutputBaseFilename=LiveTranslate-Setup
SetupIconFile=LiveTranslate.ico
Compression=lzma2
SolidCompression=yes
SetupLogging=yes

[Files]
Source: "{#PayloadDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#PayloadDir}\installer\linux\check-admin.sh"; Flags: dontcopy

[Icons]
Name: "{userprograms}\Start LiveTranslate"; Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File ""{localappdata}\LiveTranslate\launcher\Start-LiveTranslate.ps1"""; WorkingDir: "{localappdata}\LiveTranslate\launcher"; IconFilename: "{localappdata}\LiveTranslate\launcher\LiveTranslate.ico"

[Run]
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\installer\windows\Add-DesktopShortcut.ps1"""; Description: "Create a desktop shortcut"; Flags: postinstall unchecked skipifsilent runhidden waituntilterminated; Check: CanLaunch
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File ""{app}\installer\windows\Show-TaskbarPinInstructions.ps1"""; Description: "Show how to pin LiveTranslate to the taskbar"; Flags: postinstall unchecked skipifsilent runhidden waituntilterminated; Check: CanLaunch
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File ""{localappdata}\LiveTranslate\launcher\Start-LiveTranslate.ps1"""; Description: "Open LiveTranslate"; Flags: postinstall nowait skipifsilent runhidden; Check: CanLaunch

[Code]
var
  LanPage, AdminPage: TInputQueryWizardPage;
  ProgressPage: TOutputMarqueeProgressWizardPage;
  RestartRequired, Provisioned, CheckedAdmin, KeepExistingAdmin: Boolean;
  LastDetail, ProvisioningError, FinishError: String;

procedure InitializeWizard;
begin
  LanPage := CreateInputQueryPage(wpLicense, 'Connect attendee phones',
    'Connect phones and tablets to the same network as this PC.',
    'Enter this PC''s local IPv4 address so attendees can join the conference using the QR code. For example, 192.168.1.136. Leave blank to keep your current setting or test on this PC only.');
  LanPage.Add('This PC''s local IPv4 address', False);

  AdminPage := CreateInputQueryPage(LanPage.ID, 'Administrator account',
    'Create your first LiveTranslate administrator.',
    'Enter your name, email, and a password of at least 12 characters.');
  AdminPage.Add('Name', False);
  AdminPage.Add('Email', False);
  AdminPage.Add('Password', True);
  AdminPage.Add('Confirm password', True);

  ProgressPage := CreateOutputMarqueeProgressPage('Installing LiveTranslate',
    'Setting up WSL, the database, and the AI services.');
end;

procedure CurPageChanged(CurPageID: Integer);
var
  ExitCode, I: Integer;
begin
  if CurPageID = wpFinished then
  begin
    if not Provisioned then
    begin
      WizardForm.FinishedHeadingLabel.Caption := 'LiveTranslate setup is incomplete';
      WizardForm.FinishedLabel.Caption := FinishError;
    end;
    Exit;
  end;
  if (CurPageID <> AdminPage.ID) or CheckedAdmin then Exit;
  CheckedAdmin := True;
  ExtractTemporaryFile('check-admin.sh');
  KeepExistingAdmin := Exec(ExpandConstant('{sys}\wsl.exe'),
    '-d LiveTranslate -u root --cd ' + AddQuotes(ExpandConstant('{tmp}')) +
    ' --exec /bin/bash ./check-admin.sh', '', SW_HIDE, ewWaitUntilTerminated, ExitCode) and
    (ExitCode = 0);
  if KeepExistingAdmin then
  begin
    AdminPage.SubCaptionLabel.Caption := 'Keep existing administrator. Click Next to continue.';
    for I := 0 to 3 do
      AdminPage.Edits[I].Enabled := False;
  end;
end;

function HasAdminInput: Boolean;
begin
  Result := (Trim(AdminPage.Values[0]) <> '') or (Trim(AdminPage.Values[1]) <> '') or
    (AdminPage.Values[2] <> '') or (AdminPage.Values[3] <> '');
end;

function IsIPv4(const Value: String): Boolean;
var
  I, Parts, Digits, Octet: Integer;
  Ch: Char;
begin
  Result := False;
  Parts := 1;
  Digits := 0;
  Octet := 0;
  for I := 1 to Length(Value) do
  begin
    Ch := Value[I];
    if Ch = '.' then
    begin
      if (Digits = 0) or (Parts = 4) then Exit;
      Parts := Parts + 1;
      Digits := 0;
      Octet := 0;
    end
    else
    begin
      if (Ch < '0') or (Ch > '9') then Exit;
      Digits := Digits + 1;
      Octet := Octet * 10 + Ord(Ch) - Ord('0');
      if (Digits > 3) or (Octet > 255) then Exit;
    end;
  end;
  Result := (Parts = 4) and (Digits > 0);
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var
  Address, Email: String;
begin
  Result := True;
  if CurPageID = LanPage.ID then
  begin
    Address := Trim(LanPage.Values[0]);
    if (Address <> '') and not IsIPv4(Address) then
    begin
      MsgBox('Enter a valid IPv4 address or leave the field blank.', mbError, MB_OK);
      Result := False;
    end;
  end;

  if (CurPageID = AdminPage.ID) and not KeepExistingAdmin then
  begin
    Email := Trim(AdminPage.Values[1]);
    if (Trim(AdminPage.Values[0]) = '') or (Length(Trim(AdminPage.Values[0])) > 100) or
      (Pos('@', Email) < 2) or (Length(Email) > 254) or
      (Length(AdminPage.Values[2]) < 12) or (AdminPage.Values[2] <> AdminPage.Values[3]) then
    begin
      MsgBox('Enter your name, email, and matching passwords of at least 12 characters.', mbError, MB_OK);
      Result := False;
    end;
  end;
end;

function JsonString(const Value: String): String;
var
  I: Integer;
begin
  Result := '"';
  for I := 1 to Length(Value) do
    Result := Result + Format('\u%.4x', [Ord(Value[I])]);
  Result := Result + '"';
end;

function ProtectAdminInput(const PowerShell, Destination: String): Boolean;
var
  Shell, Worker: Variant;
  Payload, Response: String;
begin
  Shell := CreateOleObject('WScript.Shell');
  Worker := Shell.Exec(AddQuotes(PowerShell) +
    ' -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File ' +
    AddQuotes(ExpandConstant('{app}\installer\windows\Protect-AdminInput.ps1')) +
    ' -Destination ' + AddQuotes(Destination));
  Payload := '{"name":' + JsonString(Trim(AdminPage.Values[0])) +
    ',"email":' + JsonString(Trim(AdminPage.Values[1])) +
    ',"password":' + JsonString(AdminPage.Values[2]) + '}';
  Worker.StdIn.WriteLine(Payload);
  Worker.StdIn.Close;
  Response := Worker.StdOut.ReadAll;
  Result := (Worker.ExitCode = 0) and FileExists(Destination);
end;

procedure ShowProvisioningOutput(const S: String; const Error, FirstLine: Boolean);
begin
  Log(S);
  if Pos('LiveTranslate setup error:', Trim(S)) = 1 then
    ProvisioningError := Trim(S);
  if Trim(S) <> '' then
  begin
    LastDetail := Copy(Trim(S), 1, 150);
    ProgressPage.SetText('Installing components. This may take several minutes.', LastDetail);
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  PowerShell, Args, Address, ProtectedFile: String;
  ExitCode: Integer;
begin
  if CurStep <> ssPostInstall then Exit;
  PowerShell := ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe');
  Args := '-NoProfile -ExecutionPolicy Bypass -File ' +
    AddQuotes(ExpandConstant('{app}\installer\windows\Install.ps1')) +
    ' -NonInteractiveSetup -ManagedShortcut';
  Address := Trim(LanPage.Values[0]);
  if Address <> '' then Args := Args + ' -LanIp ' + Address;
  ProtectedFile := ExpandConstant('{tmp}\administrator.protected');

  ProvisioningError := '';
  LastDetail := '';
  ProgressPage.SetText('Preparing LiveTranslate', 'Checking the Windows installation.');
  ProgressPage.Show;
  try
    try
      if HasAdminInput then
      begin
        if not ProtectAdminInput(PowerShell, ProtectedFile) then
          RaiseException('Could not protect the administrator details.');
        Args := Args + ' -AdminInputFile ' + AddQuotes(ProtectedFile);
        AdminPage.Values[2] := '';
        AdminPage.Values[3] := '';
      end;
      if not ExecAndLogOutputWithNativeSysDir(PowerShell, Args, ExpandConstant('{app}'), SW_HIDE,
        ewWaitUntilTerminated, ExitCode, @ShowProvisioningOutput) then
        RaiseException('Could not start LiveTranslate provisioning.');
      RestartRequired := ExitCode = 3010;
      Provisioned := ExitCode = 0;
      if RestartRequired then
        FinishError := 'Restart Windows to finish setting up WSL, then run this installer again.'
      else if not Provisioned then
      begin
        if ProvisioningError = '' then ProvisioningError := LastDetail;
        RaiseException(Format('LiveTranslate setup stopped (exit code %d). %s', [ExitCode, ProvisioningError]));
      end;
    except
      FinishError := GetExceptionMessage + Chr(13) + Chr(10) + 'Setup log: ' + ExpandConstant('{log}');
      Log(FinishError);
    end;
  finally
    DeleteFile(ProtectedFile);
    ProgressPage.Hide;
  end;
end;

function CanLaunch: Boolean;
begin
  Result := Provisioned and not RestartRequired;
end;
