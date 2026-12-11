$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()

$mutex = New-Object Threading.Mutex($false, 'Local\LiveTranslateDesktop')
try { $ownsMutex = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $ownsMutex = $true }
if (-not $ownsMutex) {
    [void][Windows.Forms.MessageBox]::Show('LiveTranslate is already open.', 'LiveTranslate')
    $mutex.Dispose()
    exit
}

$script:ownsServices = $false
$script:worker = $null
$script:web = $null
$script:timer = $null
$work = Join-Path ([IO.Path]::GetTempPath()) ('LiveTranslate-' + [guid]::NewGuid())
try {
    $sdk = Join-Path $PSScriptRoot 'webview2'
    $env:PATH = "$sdk;$env:PATH"
    Add-Type -Path (Join-Path $sdk 'Microsoft.Web.WebView2.Core.dll')
    Add-Type -Path (Join-Path $sdk 'Microsoft.Web.WebView2.WinForms.dll')
    $null = [Microsoft.Web.WebView2.Core.CoreWebView2Environment]::GetAvailableBrowserVersionString($null)

    $url = [uri]'https://localhost:3000'
    $urlFile = Join-Path $PSScriptRoot 'app-url.txt'
    if (Test-Path -LiteralPath $urlFile) { $url = [uri](Get-Content -LiteralPath $urlFile -Raw).Trim() }
    $certDirectory = '/opt/livetranslate/source/app/certificates'
    $certificatePath = "$certDirectory/livetranslate-cert.pem"
    $profileJson = & wsl.exe -d LiveTranslate -u livetranslate --exec /bin/sh -c 'test ! -f /opt/livetranslate/source/app/certificates/network-profile.json || cat /opt/livetranslate/source/app/certificates/network-profile.json'
    if ($LASTEXITCODE -eq 0 -and $profileJson) {
        $profile = ($profileJson -join "`n") | ConvertFrom-Json
        if ($profile.id -cnotmatch '^[a-f0-9]{32}$' -or $profile.address -notmatch '^[0-9]{1,3}(\.[0-9]{1,3}){3}$') {
            throw 'Invalid LiveTranslate network profile.'
        }
        $url = [uri]("https://{0}:3000" -f $profile.address)
        $certificatePath = "$certDirectory/network-$($profile.id)/cert.pem"
    }
    $origin = $url.GetLeftPart([UriPartial]::Authority)
    if (-not $url.IsLoopback) {
        & (Join-Path $PSScriptRoot 'Set-LanForwarding.ps1') -LanIp $url.Host -RefreshOnly
    }

    New-Item -ItemType Directory -Path $work | Out-Null
    $out = Join-Path $work 'startup.log'
    $err = Join-Path $work 'error.log'
    $form = New-Object Windows.Forms.Form
    $form.Text = 'LiveTranslate'
    $form.Size = New-Object Drawing.Size(1200, 850)
    $form.MinimumSize = New-Object Drawing.Size(640, 480)
    $form.StartPosition = 'CenterScreen'
    $status = New-Object Windows.Forms.TextBox
    $status.Multiline = $true
    $status.ReadOnly = $true
    $status.ScrollBars = 'Vertical'
    $status.Dock = 'Fill'
    $status.Text = 'Starting LiveTranslate and warming the AI services...'
    $form.Controls.Add($status)

    $form.Add_Shown({
        try {
            & wsl.exe -d LiveTranslate -u root --exec /usr/bin/test -f /etc/livetranslate-installer
            if ($LASTEXITCODE -ne 0) { throw 'Could not verify the dedicated LiveTranslate WSL distribution.' }
            $script:ownsServices = $true
            $script:worker = Start-Process wsl.exe -WindowStyle Hidden -ArgumentList '-d LiveTranslate -u root --exec /bin/bash /opt/livetranslate/source/installer/linux/desktop-start.sh' -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
            # Keep the native handle so Windows PowerShell can read the exit code after completion.
            $null = $script:worker.Handle
            $script:timer.Start()
        } catch { $status.Text = $_.Exception.Message }
    })
    $script:timer = New-Object Windows.Forms.Timer
    $script:timer.Interval = 700
    $script:initialization = $null
    $script:timer.Add_Tick({
        try {
            if ($script:initialization) {
                if (-not $script:initialization.IsCompleted) { return }
                $script:timer.Stop()
                $script:initialization.GetAwaiter().GetResult()
                $core = $script:web.CoreWebView2
                $core.add_ServerCertificateErrorDetected({
                    param($sender, $eventArgs)
                    $request = [uri]$eventArgs.RequestUri
                    $presented = $eventArgs.ServerCertificate.ToPemEncoding() -replace '\s', ''
                    if ($request.GetLeftPart([UriPartial]::Authority) -eq $origin -and $presented -ceq $script:localCertificate) {
                        $eventArgs.Action = [Microsoft.Web.WebView2.Core.CoreWebView2ServerCertificateErrorAction]::AlwaysAllow
                    }
                })
                $core.add_NavigationStarting({
                    param($sender, $eventArgs)
                    $destination = [uri]$eventArgs.Uri
                    if ($destination.GetLeftPart([UriPartial]::Authority) -ne $origin) { $eventArgs.Cancel = $true }
                })
                $core.add_NewWindowRequested({ param($sender, $eventArgs) $eventArgs.Handled = $true })
                $script:web.BringToFront()
                $core.Navigate($url.AbsoluteUri)
                return
            }
            $output = (Get-Content -LiteralPath $out -Tail 100 -ErrorAction SilentlyContinue) -join "`r`n"
            if ($output -and $status.Text -ne $output) { $status.Text = $output; $status.SelectionStart = $status.TextLength; $status.ScrollToCaret() }
            if (-not $script:worker.HasExited) { return }
            $script:worker.WaitForExit()
            $exitCode = $script:worker.ExitCode
            if ($exitCode -ne 0 -and -not ($null -eq $exitCode -and $output -match '(?m)^LiveTranslate startup complete\.')) {
                $script:timer.Stop()
                if ($null -eq $exitCode) { $exitCode = 'unavailable' }
                $errors = (Get-Content -LiteralPath $err -Tail 50 -ErrorAction SilentlyContinue) -join "`r`n"
                $status.AppendText("`r`nStartup stopped (exit code: $exitCode).`r`n$errors")
                return
            }
            $setupCode = Get-Content -LiteralPath $out | Where-Object { $_ -like '*First-time setup:*' } | Select-Object -Last 1
            $pem = & wsl.exe -d LiveTranslate -u livetranslate --exec /bin/cat $certificatePath
            if ($LASTEXITCODE -ne 0) { throw 'Could not read the installed LiveTranslate certificate.' }
            $script:localCertificate = ($pem -join '') -replace '\s', ''
            $script:web = New-Object Microsoft.Web.WebView2.WinForms.WebView2
            $script:web.CreationProperties = New-Object Microsoft.Web.WebView2.WinForms.CoreWebView2CreationProperties
            $script:web.CreationProperties.UserDataFolder = Join-Path $env:LOCALAPPDATA 'LiveTranslate\browser-profile'
            $script:web.Dock = 'Fill'
            $form.Controls.Add($script:web)
            if ($setupCode) {
                # Keep browser setup available without blocking the desktop window.
                $codeBox = New-Object Windows.Forms.TextBox
                $codeBox.Dock = 'Bottom'
                $codeBox.ReadOnly = $true
                $codeBox.Text = $setupCode
                $form.Controls.Add($codeBox)
                $codeBox.SendToBack()
            }

            $script:initialization = $script:web.EnsureCoreWebView2Async($null)
        } catch {
            $script:timer.Stop()
            if ($script:web) { $script:web.Visible = $false }
            $status.Text = $_.Exception.Message
        }
    })
    [void]$form.ShowDialog()
} catch {
    [void][Windows.Forms.MessageBox]::Show($_.Exception.Message, 'LiveTranslate')
} finally {
    if ($script:timer) { $script:timer.Dispose() }
    if ($script:web) { $script:web.Dispose() }
    if ($script:ownsServices) {
        if ($script:worker -and -not $script:worker.HasExited) {
            try { $script:worker.Kill() } catch [InvalidOperationException] { }
        }
        & wsl.exe -d LiveTranslate -u root --exec /bin/bash /opt/livetranslate/source/installer/linux/desktop-stop.sh
        & wsl.exe --terminate LiveTranslate
        if ($LASTEXITCODE -ne 0) {
            [void][Windows.Forms.MessageBox]::Show('Windows could not confirm shutdown of the LiveTranslate WSL distribution.', 'LiveTranslate')
        }
    }
    if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force }
    $mutex.ReleaseMutex()
    $mutex.Dispose()
}
