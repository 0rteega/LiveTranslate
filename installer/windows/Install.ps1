param([switch]$NonInteractiveSetup, [string]$LanIp, [string]$AdminInputFile, [switch]$ManagedShortcut)

# Windows PowerShell 5.1 can default to an older TLS protocol.
# Keep normal certificate validation enabled.
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$ErrorActionPreference = 'Stop'
$Distro = 'LiveTranslate'
$Root = Join-Path $env:LOCALAPPDATA 'LiveTranslate'
$Source = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$RootfsName = 'ubuntu-noble-wsl-amd64-wsl.rootfs.tar.gz'
# SHA-256 from Ubuntu's published 20240423 release manifest.
$RootfsSha256 = '8251e27ffff381a4af5f41dcb94d867de3e0d9774a9241908ab34555d99315ea'
$RootfsBase = 'https://cloud-images.ubuntu.com/wsl/releases/noble/20240423'
function Invoke-Wsl([string[]]$Arguments) {
    & wsl.exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "WSL command failed with exit code $LASTEXITCODE." }
}
try {
    if (-not (Test-Path (Join-Path $Source 'app\package-lock.json'))) { throw 'Extract the complete installer ZIP before running Install.cmd.' }
    if (-not [Environment]::Is64BitOperatingSystem -or $env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { throw 'This installer currently supports x64 Windows only.' }
    if (-not (Get-Command wsl.exe -ErrorAction SilentlyContinue)) { throw 'WSL is unavailable. Install WSL 2 first, restart Windows, and run this installer again: https://learn.microsoft.com/windows/wsl/install' }
    $Status = & wsl.exe --status 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-Host 'WSL 2 needs to be installed. Windows will request administrator permission.'
        $Process = Start-Process -FilePath 'wsl.exe' -ArgumentList '--install', '--no-distribution' -Verb RunAs -Wait -PassThru
        if ($Process.ExitCode -ne 0 -and $Process.ExitCode -ne 3010) { throw "WSL installation failed with exit code $($Process.ExitCode)." }
        Write-Host 'Restart Windows, then run Install.cmd again to continue.'
        exit 3010
    }
    $Distros = ((& wsl.exe --list --quiet) -join "`n") -replace "`0", ''
    if ($LASTEXITCODE -ne 0) { throw 'Could not list WSL distributions.' }
    New-Item -ItemType Directory -Force -Path $Root | Out-Null
    if (-not (($Distros -split "`r?`n" | ForEach-Object { $_.Trim() }) -contains $Distro)) {
        Write-Host 'Downloading the Ubuntu 24.04 WSL image...'
        $Archive = Join-Path $Root $RootfsName
        Invoke-WebRequest -UseBasicParsing -Uri "$RootfsBase/$RootfsName" -OutFile $Archive
        $ActualSha256 = (Get-FileHash -Algorithm SHA256 -Path $Archive).Hash
        if ($ActualSha256 -ne $RootfsSha256) {
            throw "Ubuntu image checksum verification failed. Expected: $RootfsSha256; downloaded: $ActualSha256. The image was not imported."
        }
        Write-Host 'Ubuntu image checksum verified.'
        Invoke-Wsl @('--import', $Distro, (Join-Path $Root 'wsl'), $Archive, '--version', '2')
        Invoke-Wsl @('-d', $Distro, '-u', 'root', '--', 'touch', '/etc/livetranslate-installer')
        Remove-Item $Archive
    } else {
        $Marker = & wsl.exe -d $Distro -u root --exec sh -c 'if test -f /etc/livetranslate-installer; then echo installer-owned; else echo marker-missing; fi'
        if ($LASTEXITCODE -ne 0) { throw 'WSL could not start the LiveTranslate distribution to check its installer marker. Check the WSL error above before retrying.' }
        if ($Marker -notcontains 'installer-owned') { throw 'The existing LiveTranslate distribution has no installer marker. Setup cannot reuse it.' }
    }
    Write-Host 'Preparing isolated LiveTranslate environment. This may take a long time and download several GB.'
    # Let WSL resolve the Windows working directory before starting Bash.
    if (-not $NonInteractiveSetup) { $LanIp = (Read-Host 'Windows LAN IPv4 for listener QR codes (Enter to keep the current setting)').Trim() }
    $InstallArguments = @('-d', $Distro, '-u', 'root', '--cd', $Source, '--exec', 'bash', './installer/linux/install.sh', '.')
    if ($LanIp) {
        if ($LanIp -notmatch '^[0-9]{1,3}(\.[0-9]{1,3}){3}$' -or ($LanIp.Split('.') | Where-Object { [int]$_ -gt 255 })) {
            throw 'Enter a valid IPv4 address, such as 192.168.1.136.'
        }
        $InstallArguments += $LanIp
    }
    Invoke-Wsl $InstallArguments
    if ($AdminInputFile) {
        $secureInput = (Get-Content -LiteralPath $AdminInputFile -Raw).Trim() | ConvertTo-SecureString
        Remove-Item -LiteralPath $AdminInputFile -Force
        $buffer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureInput)
        try {
            $bytes = [Text.Encoding]::UTF8.GetBytes([Runtime.InteropServices.Marshal]::PtrToStringBSTR($buffer))
            [Convert]::ToBase64String($bytes) | wsl.exe -d $Distro -u livetranslate --exec /bin/bash /opt/livetranslate/source/installer/linux/desktop-admin.sh
            if ($LASTEXITCODE -ne 0) { throw 'Administrator setup did not complete.' }
        } finally {
            if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($buffer)
            $secureInput.Dispose()
        }
    }
    if ($ManagedShortcut) {
        & wsl.exe -d $Distro -u root --exec /bin/bash /opt/livetranslate/source/installer/linux/check-admin.sh
        if ($LASTEXITCODE -ne 0) { throw 'No approved administrator was found. Run Setup and enter administrator details.' }
    }

    $Launcher = Join-Path $Root 'launcher'
    New-Item -ItemType Directory -Force -Path $Launcher | Out-Null
    if ($LanIp) {
        try {
            & (Join-Path $PSScriptRoot 'Set-LanForwarding.ps1') -LanIp $LanIp
        } catch {
            Write-Warning "LiveTranslate can start locally. Attendee access needs repair. $($_.Exception.Message)"
        }
        Set-Content -LiteralPath (Join-Path $Launcher 'app-url.txt') -Value "https://${LanIp}:3000" -Encoding ASCII
    } else {
        Write-Host 'No LAN address entered. Setup is leaving Windows LAN forwarding as configured.'
    }
    Write-Host 'Preparing the LiveTranslate desktop window...'
    & (Join-Path $PSScriptRoot 'Install-WebView2.ps1') -Launcher $Launcher
    Copy-Item (Join-Path $PSScriptRoot 'Start-LiveTranslate.*') $Launcher -Force
    Copy-Item (Join-Path $PSScriptRoot 'Stop-LiveTranslate.*') $Launcher -Force
    Copy-Item (Join-Path $PSScriptRoot 'Set-LanForwarding.ps1') $Launcher -Force
    Copy-Item (Join-Path $PSScriptRoot 'Desktop-Network.ps1') $Launcher -Force
    Copy-Item (Join-Path $PSScriptRoot 'LiveTranslate.ico') $Launcher -Force
    $Shell = New-Object -ComObject WScript.Shell
    $Programs = Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs'
    $LauncherTarget = Join-Path $Launcher 'Start-LiveTranslate.cmd'
    $ShortcutPath = Join-Path $Programs 'Start LiveTranslate.lnk'
    if (-not $ManagedShortcut) {
        $Shortcut = $Shell.CreateShortcut($ShortcutPath)
        $Shortcut.TargetPath = Join-Path $PSHOME 'powershell.exe'
        $Shortcut.Arguments = '-NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + (Join-Path $Launcher 'Start-LiveTranslate.ps1') + '"'
        $Shortcut.WorkingDirectory = $Launcher
        $Shortcut.Description = 'Start LiveTranslate'
        $Shortcut.IconLocation = (Join-Path $Launcher 'LiveTranslate.ico') + ',0'
        $Shortcut.Save()
    }

    # Remove the old app shortcut only when it points to our launcher.
    $OldShortcutPath = Join-Path $Programs 'LiveTranslate.lnk'
    if (Test-Path -LiteralPath $OldShortcutPath -PathType Leaf) {
        $OldShortcut = $Shell.CreateShortcut($OldShortcutPath)
        if ($OldShortcut.TargetPath -eq $LauncherTarget) {
            Remove-Item -LiteralPath $OldShortcutPath
        }
    }
    Write-Host 'Installation complete. Open Start LiveTranslate from the Start menu.'
} catch {
    [Console]::Error.WriteLine("LiveTranslate setup error: $($_.Exception.Message)")
    exit 1
}
