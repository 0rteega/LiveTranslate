param(
    [string]$Compiler,
    [string]$OutputDirectory = (Join-Path $env:USERPROFILE 'Downloads')
)

$ErrorActionPreference = 'Stop'
if (-not $Compiler) {
    $Compiler = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\Inno Setup 7\ISCC.exe')
        (Join-Path $env:ProgramFiles 'Inno Setup 7\ISCC.exe')
        (Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 7\ISCC.exe')
    ) | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
}
if (-not $Compiler) {
    throw 'Inno Setup 7 compiler not found. Install Inno Setup 7 or pass the path to ISCC.exe with -Compiler.'
}
if (-not (Test-Path -LiteralPath $Compiler -PathType Leaf)) {
    throw "Inno Setup 7 compiler not found at $Compiler. Pass its location with -Compiler."
}

$repo = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$package = Join-Path $repo 'dist\LiveTranslate-Windows.zip'
if (-not (Test-Path -LiteralPath $package -PathType Leaf)) {
    throw 'Build dist/LiveTranslate-Windows.zip with python3 installer/build_package.py before running this script.'
}

# Compile from a Windows directory so ISCC never needs WSL interop or UNC input paths.
$stage = Join-Path ([IO.Path]::GetTempPath()) ('LiveTranslate-build-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    $localZip = Join-Path $stage 'payload.zip'
    Copy-Item -LiteralPath $package -Destination $localZip
    Expand-Archive -LiteralPath $localZip -DestinationPath $stage
    $payload = Join-Path $stage 'LiveTranslate'
    $wizard = Join-Path $payload 'installer\windows\LiveTranslate.iss'
    & $Compiler "/DPayloadDir=$payload" "/O$stage" $wizard
    if ($LASTEXITCODE -ne 0) { throw "Inno Setup compilation failed with exit code $LASTEXITCODE." }

    New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
    $output = Join-Path $OutputDirectory 'LiveTranslate-Setup.exe'
    Copy-Item -LiteralPath (Join-Path $stage 'LiveTranslate-Setup.exe') -Destination $output -Force
    Write-Host "Created $output"
} finally {
    Remove-Item -LiteralPath $stage -Recurse -Force
}
