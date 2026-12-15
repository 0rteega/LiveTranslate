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

    . (Join-Path $PSScriptRoot 'Desktop-Network.ps1')
    $url = [uri]'https://localhost:3000'
    $origin = $url.GetLeftPart([UriPartial]::Authority)
    $script:networkProfile = Get-DesktopNetworkProfile
    $script:networkError = $null
    $script:restartForNetwork = $false
    try {
        $script:networkProfile = Repair-DesktopNetwork $script:networkProfile
    } catch {
        # The operator can still sign in over localhost and retry the repair.
        $script:networkError = $_.Exception.Message
        $script:networkProfile = Get-DesktopNetworkProfile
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

    $networkStatus = New-Object Windows.Forms.Label
    $networkStatus.Dock = 'Top'
    $networkStatus.Height = 40
    $networkStatus.Padding = New-Object Windows.Forms.Padding(12, 4, 12, 4)
    $networkStatus.TextAlign = [Drawing.ContentAlignment]::MiddleLeft
    $networkStatus.Visible = $false
    $form.Controls.Add($networkStatus)

    function Update-AttendeeStatus {
        $networkStatus.Visible = $true
        if ($script:networkError) {
            $networkStatus.Text = "Attendee access needs repair. $script:networkError"
        } elseif (-not $script:networkProfile.Address) {
            $networkStatus.Text = 'Attendee access is off. To enable it, open App Settings and select Repair attendee access.'
        } elseif (Test-DesktopAttendeeUrl $script:networkProfile.Address $script:localCertificate) {
            $networkStatus.Text = "Attendee access ready at https://$($script:networkProfile.Address):3000"
        } else {
            $networkStatus.Text = 'Attendee access needs repair. Open App Settings and select Repair attendee access.'
        }
    }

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
                $core.add_WebMessageReceived({
                    param($sender, $eventArgs)
                    $source = [uri]$eventArgs.Source
                    if ($source.GetLeftPart([UriPartial]::Authority) -ne $origin -or
                        $source.AbsolutePath.TrimEnd('/') -ne '/console/app-settings') { return }
                    try { $message = $eventArgs.TryGetWebMessageAsString() } catch { return }
                    if ($message -cne 'repair-attendee-access') { return }

                    $choice = [Windows.Forms.MessageBox]::Show($form,
                        'LiveTranslate will check your network and may restart to apply a new address. Finish any live session before continuing.',
                        'Repair attendee access', [Windows.Forms.MessageBoxButtons]::OKCancel)
                    if ($choice -ne [Windows.Forms.DialogResult]::OK) { return }
                    try {
                        $savedProfile = Get-DesktopNetworkProfile
                        $repaired = Repair-DesktopNetwork $savedProfile -Manual -UseSavedAddress:($savedProfile.Certificate -ne $script:networkProfile.Certificate)
                        if ($repaired.Certificate -ne $script:networkProfile.Certificate) {
                            $script:restartForNetwork = $true
                            $form.Close()
                            return
                        }
                        $script:networkProfile = $repaired
                        $script:networkError = $null
                    } catch { $script:networkError = $_.Exception.Message }
                    Update-AttendeeStatus
                })
                $core.add_NewWindowRequested({ param($sender, $eventArgs) $eventArgs.Handled = $true })
                $script:web.BringToFront()
                $core.Navigate($url.AbsoluteUri)
                Update-AttendeeStatus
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
            $pem = & wsl.exe -d LiveTranslate -u livetranslate --exec /bin/cat $script:networkProfile.Certificate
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
        if (-not $script:restartForNetwork) {
            & wsl.exe --terminate LiveTranslate
            if ($LASTEXITCODE -ne 0) {
                [void][Windows.Forms.MessageBox]::Show('Windows could not confirm shutdown of the LiveTranslate WSL distribution.', 'LiveTranslate')
            }
        }
    }
    if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force }
    $mutex.ReleaseMutex()
    $mutex.Dispose()
}

if ($script:restartForNetwork) {
    $arguments = '-NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $PSCommandPath + '"'
    Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -ArgumentList $arguments -WindowStyle Hidden
}
