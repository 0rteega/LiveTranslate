$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()

$form = New-Object Windows.Forms.Form
$form.Text = 'LiveTranslate Setup'
$form.Size = New-Object Drawing.Size(780, 560)
$form.MinimumSize = New-Object Drawing.Size(600, 400)
$form.StartPosition = 'CenterScreen'

$header = New-Object Windows.Forms.FlowLayoutPanel
$header.Dock = 'Top'
$header.Height = 150
$header.Padding = New-Object Windows.Forms.Padding(8)
$label = New-Object Windows.Forms.Label
$label.Text = "This PC's local IPv4 address"
$label.AutoSize = $true
$ip = New-Object Windows.Forms.TextBox
$ip.Width = 150
$install = New-Object Windows.Forms.Button
$install.Text = 'Install'
$open = New-Object Windows.Forms.Button
$open.Text = 'Open LiveTranslate'
$open.AutoSize = $true
$open.Enabled = $false
$adminRow = New-Object Windows.Forms.FlowLayoutPanel
$adminRow.Width = 560
$adminRow.Height = 64
$adminRow.Margin = New-Object Windows.Forms.Padding(0, 4, 0, 0)
$adminFields = @{}
foreach ($fieldName in @('Name', 'Email', 'Password', 'Confirm password')) {
    $field = New-Object Windows.Forms.Panel
    $field.Width = 128
    $field.Height = 54
    $caption = New-Object Windows.Forms.Label
    $caption.Text = $fieldName
    $caption.Dock = 'Top'
    $entry = New-Object Windows.Forms.TextBox
    $entry.Top = 24
    $entry.Width = 125
    if ($fieldName -like '*password*') { $entry.UseSystemPasswordChar = $true }
    $field.Controls.AddRange(@($entry, $caption))
    $adminRow.Controls.Add($field)
    $adminFields[$fieldName] = $entry
}
$adminHint = New-Object Windows.Forms.Label
$adminHint.Text = 'First administrator (new password: at least 12 characters). Leave blank to keep an existing account.'
$adminHint.AutoSize = $true
$header.Controls.AddRange(@($label, $ip, $install, $open, $adminHint, $adminRow))
$header.SetFlowBreak($open, $true)
$header.SetFlowBreak($adminHint, $true)
$open.Add_Click({
    $launcher = Join-Path $env:LOCALAPPDATA 'LiveTranslate\launcher\Start-LiveTranslate.ps1'
    Start-Process powershell.exe -WindowStyle Hidden -ArgumentList "-NoProfile -STA -ExecutionPolicy Bypass -File `"$launcher`""
    $form.Close()
})

$log = New-Object Windows.Forms.TextBox
$log.Multiline = $true
$log.ReadOnly = $true
$log.ScrollBars = 'Vertical'
$log.Dock = 'Fill'
$log.Text = "Phones and tablets must be connected to the same network as this PC. Enter this PC's local IPv4 address so attendees can join using the QR code. Leave blank to keep your current setting or test on this PC only."
$form.Controls.Add($log)
$form.Controls.Add($header)

$timer = New-Object Windows.Forms.Timer
$timer.Interval = 750
$script:worker = $null
$work = Join-Path ([IO.Path]::GetTempPath()) ('LiveTranslate-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $work | Out-Null
$out = Join-Path $work 'setup.log'
$err = Join-Path $work 'error.log'
$adminFile = Join-Path $work 'administrator.protected'

$install.Add_Click({
    $address = $ip.Text.Trim()
    if ($address -and ($address -notmatch '^[0-9]{1,3}(\.[0-9]{1,3}){3}$' -or ($address.Split('.') | Where-Object { [int]$_ -gt 255 }))) {
        [void][Windows.Forms.MessageBox]::Show('Enter a valid IPv4 address, or leave it blank.', $form.Text)
        return
    }
    $name = $adminFields['Name'].Text.Trim()
    $email = $adminFields['Email'].Text.Trim()
    $password = $adminFields['Password'].Text
    $confirm = $adminFields['Confirm password'].Text
    $hasAdminInput = $name -or $email -or $password -or $confirm
    if ($hasAdminInput -and (-not $name -or $name.Length -gt 100 -or $email.Length -gt 254 -or $email -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$' -or $password.Length -lt 12 -or [Text.Encoding]::UTF8.GetByteCount($password) -gt 72 -or $password -cne $confirm)) {
        [void][Windows.Forms.MessageBox]::Show('Enter a name, valid email and matching passwords of at least 12 characters and at most 72 bytes.', $form.Text)
        return
    }
    try {
        $argsForSetup = "-NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\Install.ps1`" -NonInteractiveSetup"
        if ($address) { $argsForSetup += " -LanIp $address" }
        if ($hasAdminInput) {
            # Windows DPAPI encrypts the handoff for this user. The password stays out of command arguments and logs.
            $json = @{ name = $name; email = $email; password = $password } | ConvertTo-Json -Compress
            ConvertTo-SecureString $json -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $adminFile -Encoding ASCII
            $argsForSetup += " -AdminInputFile `"$adminFile`""
            $adminFields['Password'].Clear()
            $adminFields['Confirm password'].Clear()
        }
        $script:worker = Start-Process powershell.exe -ArgumentList $argsForSetup -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
        # Keep the native handle so Windows PowerShell can read the exit code after completion.
        $null = $script:worker.Handle
        $open.Enabled = $false
        $install.Enabled = $false
        $ip.Enabled = $false
        $adminRow.Enabled = $false
        $log.Text = 'Starting setup...'
        $timer.Start()
    } catch { $log.Text = $_.Exception.Message }
})
$timer.Add_Tick({
    $output = (Get-Content -LiteralPath $out -Tail 160 -ErrorAction SilentlyContinue) -join "`r`n"
    if ($script:worker.HasExited) {
        $timer.Stop()
        $errors = (Get-Content -LiteralPath $err -Tail 40 -ErrorAction SilentlyContinue) -join "`r`n"
        $script:worker.WaitForExit()
        $exitCode = $script:worker.ExitCode
        if ($exitCode -eq 0 -or ($null -eq $exitCode -and $output -match '(?m)^Installation complete\.')) {
            $open.Enabled = $true
            $log.Text = $output
            try { $open.PerformClick() }
            catch { $log.AppendText("`r`nSetup completed. Use Open LiveTranslate to retry.`r`n" + $_.Exception.Message) }
            return
        }
        if ($exitCode -eq 3010 -or $output -match 'Restart Windows, then run Install.cmd again') {
            $output += "`r`nRestart Windows to finish setting up WSL, then open this installer again."
        } else {
            if ($null -eq $exitCode) { $exitCode = 'unavailable' }
            $output += "`r`nSetup stopped (exit code: $exitCode).`r`n$errors"
        }
        $install.Enabled = $true
        $ip.Enabled = $true
        $adminRow.Enabled = $true
    }
    if ($output -and $log.Text -ne $output) {
        $log.Text = $output
        $log.SelectionStart = $log.TextLength
        $log.ScrollToCaret()
    }
})
$form.Add_FormClosing({
    param($sender, $eventArgs)
    if ($script:worker -and -not $script:worker.HasExited) {
        $eventArgs.Cancel = $true
        [void][Windows.Forms.MessageBox]::Show('Setup is still running. Wait for it to finish before closing.', $form.Text)
    }
})
$agreement = New-Object Windows.Forms.Form
$agreement.Text = 'LiveTranslate License Agreement'
$agreement.Size = New-Object Drawing.Size(720, 520)
$agreement.StartPosition = 'CenterScreen'
$terms = New-Object Windows.Forms.TextBox
$terms.Dock = 'Fill'
$terms.Multiline = $true
$terms.ReadOnly = $true
$terms.ScrollBars = 'Vertical'
$terms.Text = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'LicenseAgreement.txt'))
$buttons = New-Object Windows.Forms.FlowLayoutPanel
$buttons.Dock = 'Bottom'
$buttons.Height = 44
$buttons.FlowDirection = 'RightToLeft'
$accept = New-Object Windows.Forms.Button
$accept.Text = 'I accept'
$accept.DialogResult = 'OK'
$decline = New-Object Windows.Forms.Button
$decline.Text = 'Cancel'
$decline.DialogResult = 'Cancel'
$buttons.Controls.AddRange(@($decline, $accept))
$agreement.Controls.AddRange(@($terms, $buttons))
$agreement.CancelButton = $decline

try {
    if ($agreement.ShowDialog() -eq 'OK') { [void]$form.ShowDialog() }
} finally {
    $agreement.Dispose()
    Remove-Item -LiteralPath $work -Recurse -Force
}
