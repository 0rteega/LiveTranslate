param([Parameter(Mandatory = $true)][string]$Destination)

$ErrorActionPreference = 'Stop'
try {
    # The wizard sends ASCII JSON with escaped Unicode over stdin.
    $inputJson = [Console]::ReadLine()
    if ([string]::IsNullOrWhiteSpace($inputJson)) { throw 'Administrator input is empty.' }
    $secure = ConvertTo-SecureString $inputJson -AsPlainText -Force
    try {
        $secure | ConvertFrom-SecureString | Set-Content -LiteralPath $Destination -Encoding ASCII
    } finally { $secure.Dispose() }
} catch {
    [Console]::Error.WriteLine('Could not protect administrator input.')
    exit 1
}
