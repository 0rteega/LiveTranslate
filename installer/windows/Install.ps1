$ErrorActionPreference = 'Stop'
$Distro = 'LiveTranslate'
$Root = Join-Path $env:LOCALAPPDATA 'LiveTranslate'
$Source = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$RootfsName = 'ubuntu-noble-wsl-amd64-wsl.rootfs.tar.gz'
$RootfsBase = 'https://partner.cloud-images.ubuntu.com/wsl/releases/noble/20240423'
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
        exit 0
    }
    $Distros = ((& wsl.exe --list --quiet) -join "`n") -replace "`0", ''
    if ($LASTEXITCODE -ne 0) { throw 'Could not list WSL distributions.' }
    New-Item -ItemType Directory -Force -Path $Root | Out-Null
    if (-not (($Distros -split "`r?`n" | ForEach-Object { $_.Trim() }) -contains $Distro)) {
        Write-Host 'Downloading the Ubuntu 24.04 WSL image...'
        $Archive = Join-Path $Root $RootfsName
        Invoke-WebRequest -UseBasicParsing -Uri "$RootfsBase/$RootfsName" -OutFile $Archive
        $Sums = (Invoke-WebRequest -UseBasicParsing -Uri "$RootfsBase/SHA256SUMS").Content
        $Match = [regex]::Match($Sums, "(?m)^([a-fA-F0-9]{64})\s+\*?$([regex]::Escape($RootfsName))\s*$")
        if (-not $Match.Success -or (Get-FileHash -Algorithm SHA256 $Archive).Hash -ne $Match.Groups[1].Value) { throw 'Ubuntu image checksum verification failed.' }
        Invoke-Wsl @('--import', $Distro, (Join-Path $Root 'wsl'), $Archive, '--version', '2')
        Invoke-Wsl @('-d', $Distro, '-u', 'root', '--', 'touch', '/etc/livetranslate-installer')
        Remove-Item $Archive
    } else {
        & wsl.exe -d $Distro -u root -- test -f /etc/livetranslate-installer
        if ($LASTEXITCODE -ne 0) { throw 'A WSL distribution named LiveTranslate already exists but was not created by this installer. It has not been changed.' }
    }
    Write-Host 'Preparing isolated LiveTranslate environment. This may take a long time and download several GB.'
    $WslSource = (& wsl.exe -d $Distro -u root -- wslpath -a -u $Source).Trim()
    if ($LASTEXITCODE -ne 0 -or -not $WslSource) { throw 'Could not access the installer files from WSL.' }
    Invoke-Wsl @('-d', $Distro, '-u', 'root', '--', 'bash', "$WslSource/installer/linux/install.sh", $WslSource)
    $Launcher = Join-Path $Root 'launcher'
    New-Item -ItemType Directory -Force -Path $Launcher | Out-Null
    Copy-Item (Join-Path $PSScriptRoot 'Start-LiveTranslate.*') $Launcher -Force
    Copy-Item (Join-Path $PSScriptRoot 'Stop-LiveTranslate.*') $Launcher -Force
    $Shell = New-Object -ComObject WScript.Shell
    $ShortcutPath = Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs\LiveTranslate.lnk'
    $Shortcut = $Shell.CreateShortcut($ShortcutPath)
    $Shortcut.TargetPath = Join-Path $Launcher 'Start-LiveTranslate.cmd'
    $Shortcut.WorkingDirectory = $Launcher
    $Shortcut.Description = 'Start LiveTranslate'
    $Shortcut.Save()
    Write-Host 'Installation complete. Start LiveTranslate from the Start menu.'
} catch { Write-Error $_; exit 1 }
