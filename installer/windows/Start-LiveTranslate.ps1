$ErrorActionPreference = 'Stop'
try {
    & wsl.exe -d LiveTranslate -u root -- service postgresql start
    if ($LASTEXITCODE -ne 0) { throw 'Could not start PostgreSQL.' }
    & wsl.exe -d LiveTranslate -u livetranslate -- bash /opt/livetranslate/source/installer/linux/start.sh
    if ($LASTEXITCODE -ne 0) { throw 'LiveTranslate failed to start. Check the service log path shown above.' }
    Start-Process 'https://localhost:3000'
    Write-Host 'Open https://localhost:3000 in your browser. The setup code, if required, is shown above.'
} catch { Write-Error $_; exit 1 }
