$ErrorActionPreference = 'Stop'
try {
    & wsl.exe -d LiveTranslate -u livetranslate -- bash /opt/livetranslate/source/installer/linux/stop.sh
    if ($LASTEXITCODE -ne 0) { throw 'Could not stop LiveTranslate services.' }
    Write-Host 'LiveTranslate services stopped. PostgreSQL remains running in the dedicated distribution.'
} catch { Write-Error $_; exit 1 }
