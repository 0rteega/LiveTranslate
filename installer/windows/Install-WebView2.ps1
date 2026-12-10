param([Parameter(Mandatory = $true)][string]$Launcher)

if (-not [Environment]::Is64BitProcess) {
    throw 'LiveTranslate requires 64-bit Windows PowerShell to load the x64 WebView2 runtime.'
}

$destination = Join-Path $Launcher 'webview2'
New-Item -ItemType Directory -Force -Path $destination | Out-Null
if (-not (Test-Path (Join-Path $destination 'Microsoft.Web.WebView2.WinForms.dll'))) {
    $version = '1.0.2792.45'
    $temp = Join-Path ([IO.Path]::GetTempPath()) ('LiveTranslate-WebView2-' + [guid]::NewGuid())
    New-Item -ItemType Directory -Path $temp | Out-Null
    try {
        $archive = Join-Path $temp 'sdk.zip'
        Invoke-WebRequest -UseBasicParsing -Uri "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $archive
        Expand-Archive -LiteralPath $archive -DestinationPath $temp
        Copy-Item (Join-Path $temp 'lib\net462\Microsoft.Web.WebView2.Core.dll') $destination -Force
        Copy-Item (Join-Path $temp 'runtimes\win-x64\native\WebView2Loader.dll') $destination -Force
        Copy-Item (Join-Path $temp 'lib\net462\Microsoft.Web.WebView2.WinForms.dll') $destination -Force
    } finally { Remove-Item -LiteralPath $temp -Recurse -Force }
}

$env:PATH = "$destination;$env:PATH"
Add-Type -Path (Join-Path $destination 'Microsoft.Web.WebView2.Core.dll')
try { $runtime = [Microsoft.Web.WebView2.Core.CoreWebView2Environment]::GetAvailableBrowserVersionString($null) }
catch {
    $cause = $_.Exception.GetBaseException()
    if ($cause -isnot [IO.FileNotFoundException] -and $cause.HResult -ne -2147024894) { throw }
    $runtime = $null
}
if (-not $runtime) {
    Write-Host 'Installing Microsoft Edge WebView2 Runtime...'
    $bootstrap = Join-Path ([IO.Path]::GetTempPath()) ("LiveTranslate-WebView2-" + [guid]::NewGuid() + ".exe")
    try {
        Invoke-WebRequest -UseBasicParsing -Uri 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $bootstrap
        $signature = Get-AuthenticodeSignature -LiteralPath $bootstrap
        if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch '(^|, )CN=Microsoft Corporation(,|$)') {
            throw 'Microsoft WebView2 Runtime signature could not be verified.'
        }
        $process = Start-Process -FilePath $bootstrap -ArgumentList '/silent', '/install' -Wait -PassThru
        if ($process.ExitCode -ne 0) { throw "WebView2 Runtime setup failed ($($process.ExitCode))." }
        $null = [Microsoft.Web.WebView2.Core.CoreWebView2Environment]::GetAvailableBrowserVersionString($null)
    } finally { Remove-Item -LiteralPath $bootstrap -Force -ErrorAction SilentlyContinue }
}
