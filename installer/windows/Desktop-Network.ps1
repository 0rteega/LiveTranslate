function Get-DesktopNetworkProfile {
    $certDirectory = '/opt/livetranslate/source/app/certificates'
    $profileJson = & wsl.exe -d LiveTranslate -u livetranslate --exec /bin/sh -c 'test ! -f /opt/livetranslate/source/app/certificates/network-profile.json || cat /opt/livetranslate/source/app/certificates/network-profile.json'
    if ($LASTEXITCODE -ne 0) { throw 'Could not read the LiveTranslate network profile.' }
    if ($profileJson) {
        $profile = ($profileJson -join "") | ConvertFrom-Json
        if ($profile.id -cnotmatch '^[a-f0-9]{32}$' -or $profile.address -notmatch '^([0-9]{1,3}\.){3}[0-9]{1,3}$') {
            throw 'Invalid LiveTranslate network profile.'
        }
        return [pscustomobject]@{
            Address = [string]$profile.address
            Certificate = "$certDirectory/network-$($profile.id)/cert.pem"
        }
    }

    $urlFile = Join-Path $PSScriptRoot 'app-url.txt'
    $address = if (Test-Path -LiteralPath $urlFile) {
        $url = [uri](Get-Content -LiteralPath $urlFile -Raw).Trim()
        if (-not $url.IsLoopback) { $url.Host }
    }
    return [pscustomobject]@{ Address = $address; Certificate = "$certDirectory/livetranslate-cert.pem" }
}

function Get-AttendeeAdapters([string]$SavedAddress) {
    # Include explicitly configured addresses even on adapters Windows classifies as virtual.
    $physical = @(Get-NetAdapter -Physical | ForEach-Object { $_.ifIndex })
    $addresses = @(Get-NetIPAddress -AddressFamily IPv4 -AddressState Preferred)
    foreach ($adapter in (Get-NetAdapter | Where-Object Status -eq 'Up')) {
        foreach ($ip in ($addresses | Where-Object InterfaceIndex -eq $adapter.ifIndex)) {
            if ($ip.IPAddress -match '^(0\.|127\.|169\.254\.)' -or $ip.PrefixLength -lt 1 -or $ip.PrefixLength -gt 31) { continue }
            if ($adapter.ifIndex -notin $physical -and $ip.IPAddress -ne $SavedAddress) { continue }
            [pscustomobject]@{ Id = [string]$adapter.InterfaceGuid; Address = $ip.IPAddress; Name = $adapter.Name }
        }
    }
}

function Select-AttendeeAdapter($Candidates) {
    $dialog = New-Object Windows.Forms.Form
    try {
        $dialog.Text = 'Choose a network for attendees'
        $dialog.ClientSize = New-Object Drawing.Size(490, 250)
        $dialog.StartPosition = 'CenterScreen'
        $label = New-Object Windows.Forms.Label
        $label.Text = 'Choose the network that attendee phones and tablets will use.'
        $label.SetBounds(14, 14, 460, 28)
        $list = New-Object Windows.Forms.ListBox
        $list.SetBounds(14, 48, 460, 142)
        foreach ($candidate in $Candidates) {
            [void]$list.Items.Add("$($candidate.Name) ($($candidate.Address))")
        }
        $apply = New-Object Windows.Forms.Button
        $apply.Text = 'Use network'
        $apply.SetBounds(205, 206, 120, 29)
        $apply.DialogResult = [Windows.Forms.DialogResult]::OK
        $apply.Enabled = $false
        $list.Add_SelectedIndexChanged({ $apply.Enabled = $list.SelectedIndex -ge 0 })
        $cancel = New-Object Windows.Forms.Button
        $cancel.Text = 'Continue locally'
        $cancel.SetBounds(338, 206, 135, 29)
        $cancel.DialogResult = [Windows.Forms.DialogResult]::Cancel
        $dialog.Controls.AddRange(@($label, $list, $apply, $cancel))
        $dialog.AcceptButton = $apply
        $dialog.CancelButton = $cancel
        if ($dialog.ShowDialog() -eq [Windows.Forms.DialogResult]::OK -and $list.SelectedIndex -ge 0) {
            return $Candidates[$list.SelectedIndex]
        }
    } finally { $dialog.Dispose() }
}

function Find-AttendeeAdapter($Candidates, [string]$SavedAddress, $Preference) {
    $matchingAddress = @($Candidates | Where-Object Address -eq $SavedAddress)
    if ($Preference -and $Preference.address -eq $SavedAddress) {
        $matchingAdapter = @($Candidates | Where-Object Id -eq $Preference.id)
        $sameAddress = @($matchingAdapter | Where-Object Address -eq $SavedAddress)
        if ($sameAddress.Count -eq 1) { return $sameAddress[0] }
        if ($matchingAdapter.Count -eq 1) { return $matchingAdapter[0] }
    } elseif ($matchingAddress.Count -eq 1) {
        return $matchingAddress[0]
    }
}

function Repair-DesktopNetwork($Profile, [switch]$Manual, [switch]$UseSavedAddress) {
    if (-not $Profile.Address -and -not $Manual) { return $Profile }
    $preferencePath = Join-Path $PSScriptRoot 'network-adapter.json'
    $savedAdapter = if (Test-Path -LiteralPath $preferencePath) {
        try { Get-Content -LiteralPath $preferencePath -Raw | ConvertFrom-Json } catch { $null }
    }
    $candidates = @(Get-AttendeeAdapters $Profile.Address)
    if (-not $candidates.Count) { throw 'Connect this computer to Wi-Fi or Ethernet and use Repair attendee access.' }

    $selected = if (-not $Manual -or $UseSavedAddress) {
        Find-AttendeeAdapter $candidates $Profile.Address $savedAdapter
    }
    if (-not $selected) { $selected = Select-AttendeeAdapter $candidates }
    if (-not $selected) { throw 'No attendee network was selected.' }

    $changed = $selected.Address -ne $Profile.Address
    $explanation = if ($changed -and $Profile.Address) {
        "LiveTranslate detected that the attendee IP address changed from $($Profile.Address) to $($selected.Address) since the last setup."
    } else {
        'LiveTranslate needs to update the Windows connection that lets attendees reach this computer.'
    }
    & (Join-Path $PSScriptRoot 'Set-LanForwarding.ps1') -LanIp $selected.Address -RefreshOnly:(-not $Manual) -ApprovalMessage $explanation

    if ($changed) {
        $result = & wsl.exe -d LiveTranslate -u livetranslate --cd /opt/livetranslate/source/app --exec /opt/livetranslate/node/bin/node node_modules/tsx/dist/cli.mjs scripts/set-network-profile.ts $selected.Address
        if ($LASTEXITCODE -ne 0 -or -not $result) { throw 'Could not update the attendee address and HTTPS certificate.' }
        $Profile = Get-DesktopNetworkProfile
    }
    @{ id = $selected.Id; address = $selected.Address } | ConvertTo-Json -Compress |
        Set-Content -LiteralPath $preferencePath -Encoding ASCII
    return $Profile
}

function Test-DesktopAttendeeUrl([string]$Address, [string]$Certificate) {
    if (-not $Address) { return $false }
    # Pin the certificate served by this installation without changing Windows trust settings.
    try {
        if (-not ('LiveTranslateAttendeeProbe' -as [type])) {
            Add-Type -IgnoreWarnings -TypeDefinition @'
using System;
using System.Net;
using System.Net.Security;

public static class LiveTranslateAttendeeProbe {
    public static bool Test(string address, string certificate) {
        var request = (HttpWebRequest)WebRequest.Create("https://" + address + ":3000/api/setup");
        request.Timeout = 4000;
        request.ReadWriteTimeout = 4000;
        request.AllowAutoRedirect = false;
        request.Proxy = null;
        request.ServerCertificateValidationCallback = (sender, cert, chain, errors) =>
            cert != null &&
            (errors & ~SslPolicyErrors.RemoteCertificateChainErrors) == SslPolicyErrors.None &&
            Convert.ToBase64String(cert.GetRawCertData()) == certificate;
        using (var response = (HttpWebResponse)request.GetResponse()) {
            return response.StatusCode == HttpStatusCode.OK;
        }
    }
}
'@
        }
        $base64 = $Certificate -replace '-----BEGIN\s*CERTIFICATE-----|-----END\s*CERTIFICATE-----|\s', ''
        return [LiveTranslateAttendeeProbe]::Test($Address, $base64)
    } catch { return $false }
}
