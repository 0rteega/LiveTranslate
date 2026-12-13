$ErrorActionPreference = 'Stop'
$launcher = Join-Path $env:LOCALAPPDATA 'LiveTranslate\launcher'
$script = Join-Path $launcher 'Start-LiveTranslate.ps1'
if (-not (Test-Path -LiteralPath $script -PathType Leaf)) {
    throw 'The LiveTranslate desktop launcher is missing. Run Setup again.'
}
$desktop = [Environment]::GetFolderPath('DesktopDirectory')
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut((Join-Path $desktop 'Start LiveTranslate.lnk'))
$shortcut.TargetPath = Join-Path $PSHOME 'powershell.exe'
$shortcut.Arguments = '-NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $script + '"'
$shortcut.WorkingDirectory = $launcher
$shortcut.Description = 'Start LiveTranslate'
$shortcut.IconLocation = (Join-Path $launcher 'LiveTranslate.ico') + ',0'
$shortcut.Save()
