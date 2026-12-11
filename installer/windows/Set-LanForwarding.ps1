param(
    [Parameter(Mandatory)][string]$LanIp,
    [string]$GuestIp,
    [switch]$Apply,
    [switch]$RefreshOnly
)

$ErrorActionPreference = 'Stop'

function Get-IPv4([string]$Value) {
    $address = $null
    if ($Value -notmatch '^\d{1,3}(\.\d{1,3}){3}$' -or
        -not [Net.IPAddress]::TryParse($Value, [ref]$address) -or
        $address.ToString() -ne $Value -or
        [Net.IPAddress]::IsLoopback($address) -or
        $address.GetAddressBytes()[0] -eq 0 -or
        $address.GetAddressBytes()[0] -ge 224) {
        throw "Expected a LAN IPv4 address. Received '$Value'."
    }
    return $address
}

$localAddress = Get-IPv4 $LanIp
$port = 3000
$portProxyPath = 'HKLM:\SYSTEM\CurrentControlSet\Services\PortProxy\v4tov4\tcp'
$listener = "$LanIp/$port"
$mapping = Get-ItemPropertyValue -LiteralPath $portProxyPath -Name $listener -ErrorAction SilentlyContinue

if (-not $Apply) {
    $guestAddresses = ((& wsl.exe -d LiveTranslate -u livetranslate --exec hostname -I) -join ' ').Trim()
    if ($LASTEXITCODE -ne 0 -or -not $guestAddresses) {
        throw 'Could not determine the LiveTranslate WSL address for LAN forwarding.'
    }
    $GuestIp = ($guestAddresses -split '\s+')[0]
    $null = Get-IPv4 $GuestIp
    if ($GuestIp -eq $LanIp -or ($RefreshOnly -and $mapping -eq "$GuestIp/$port")) { return }
    Write-Host "Configuring LAN access at https://${LanIp}:$port. Windows may request administrator permission."
    $arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -LanIp $LanIp -GuestIp $GuestIp -Apply"
    $process = Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -ArgumentList $arguments -Verb RunAs -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw "Windows LAN forwarding setup failed with exit code $($process.ExitCode)." }
    return
}

$null = Get-IPv4 $GuestIp
$interface = Get-NetIPAddress -IPAddress $LanIp -AddressFamily IPv4 | Select-Object -First 1
if (-not $interface -or $interface.PrefixLength -lt 1 -or $interface.PrefixLength -gt 31) {
    throw "$LanIp must belong to a Windows LAN adapter with a valid subnet."
}

$subnetBytes = $localAddress.GetAddressBytes()
for ($index = 0; $index -lt $subnetBytes.Length; $index++) {
    $bits = [Math]::Max(0, [Math]::Min(8, $interface.PrefixLength - 8 * $index))
    $mask = (255 -shl (8 - $bits)) -band 255
    $subnetBytes[$index] = $subnetBytes[$index] -band $mask
}
$subnet = ($subnetBytes -join '.') + '/' + $interface.PrefixLength
$ruleName = "LiveTranslate-LAN-$LanIp-$port"
$firewallRule = @{
    Direction = 'Inbound'
    Action = 'Allow'
    Protocol = 'TCP'
    LocalPort = $port
    LocalAddress = $LanIp
    RemoteAddress = $subnet
    InterfaceAlias = $interface.InterfaceAlias
    Enabled = 'True'
}

if (Get-NetFirewallRule -Name $ruleName -ErrorAction SilentlyContinue) {
    Set-NetFirewallRule -Name $ruleName @firewallRule | Out-Null
} else {
    New-NetFirewallRule -Name $ruleName -DisplayName "LiveTranslate LAN TCP $port ($LanIp)" @firewallRule | Out-Null
}
if ($mapping -ne "$GuestIp/$port") {
    $operation = if ($mapping) { 'set' } else { 'add' }
    & netsh.exe interface portproxy $operation v4tov4 "listenaddress=$LanIp" "listenport=$port" "connectaddress=$GuestIp" "connectport=$port"
    if ($LASTEXITCODE -ne 0) { throw 'Windows could not configure the LiveTranslate TCP port forward.' }
}
