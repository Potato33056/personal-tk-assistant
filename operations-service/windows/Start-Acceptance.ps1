#Requires -Version 7.0
[CmdletBinding()]
param(
    [ValidateRange(1, 65535)]
    [int] $Port = 4337,

    [string] $DataRoot,

    [switch] $LocalCheck
)

$ErrorActionPreference = 'Stop'

function Test-PrivateIPv4([string] $Text) {
    $address = $null
    if (-not [Net.IPAddress]::TryParse($Text, [ref] $address) -or
        $address.AddressFamily -ne [Net.Sockets.AddressFamily]::InterNetwork -or
        $address.ToString() -ne $Text) { return $false }
    $ip = $address.GetAddressBytes()
    return ($ip[0] -eq 10 -or ($ip[0] -eq 172 -and $ip[1] -in 16..31) -or
        ($ip[0] -eq 192 -and $ip[1] -eq 168) -or ($ip[0] -eq 169 -and $ip[1] -eq 254))
}

function Select-LanAddress {
    $candidates = @(foreach ($adapter in (Get-NetAdapter -Physical)) {
        if ($adapter.Status -ne 'Up' -or $adapter.InterfaceType -notin 6, 71) { continue }
        $addresses = Get-NetIPAddress -InterfaceIndex $adapter.ifIndex -AddressFamily IPv4 `
            -AddressState Preferred -SkipAsSource $false -ErrorAction SilentlyContinue
        foreach ($ip in $addresses) {
            if (Test-PrivateIPv4 $ip.IPAddress) {
                [pscustomobject] @{ Address = $ip.IPAddress; Name = $adapter.Name; Index = $adapter.ifIndex }
            }
        }
    })

    if ($candidates.Count -eq 0) { throw '请先连接与另一台电脑相同的 Wi-Fi 或有线局域网，再重新启动验收。' }
    if ($candidates.Count -eq 1) { return $candidates[0] }
    for ($i = 0; $i -lt $candidates.Count; $i++) {
        Write-Host ('{0}. {1}   {2}' -f ($i + 1), $candidates[$i].Name, $candidates[$i].Address)
    }
    $selected = 0
    while (-not [int]::TryParse((Read-Host '请选择与另一台电脑相通的网卡编号'), [ref] $selected) -or
        $selected -lt 1 -or $selected -gt $candidates.Count) {}
    return $candidates[$selected - 1]
}

function Confirm-AcceptanceCertificate([string] $CertificatePath) {
    $certificate = [Security.Cryptography.X509Certificates.X509Certificate2]::new($CertificatePath)
    $userRoots = [Security.Cryptography.X509Certificates.X509Store]::new('Root', 'CurrentUser')
    try {
        $userRoots.Open('ReadOnly, OpenExistingOnly')
        try {
            if ($userRoots.Certificates.Find('FindByThumbprint', $certificate.Thumbprint, $false).Count) { return }
        } finally { $userRoots.Close() }

        Write-Host ('验收 HTTPS 公共证书 SHA-256  {0}' -f (Get-FileHash -Algorithm SHA256 -LiteralPath $CertificatePath).Hash)
        if ((Read-Host '是否为当前 Windows 用户信任此验收证书？选择 Y 后可能还要确认 Windows 提示 [y/N]') -ne 'y') {
            Write-Host '可稍后导入上述证书，浏览器信任后才能打开验收页。'
            return
        }
        try {
            $userRoots.Open('ReadWrite, OpenExistingOnly')
            $userRoots.Add($certificate)
        } catch {
            Write-Warning '当前 Windows 用户未能添加验收证书。可按部署说明稍后导入。'
        }
    } finally {
        $userRoots.Dispose()
        $certificate.Dispose()
    }
}

function Confirm-AcceptanceFirewall($Network, [int] $ListenPort, [string] $NodePath) {
    $profile = Get-NetConnectionProfile -InterfaceIndex $Network.Index -ErrorAction SilentlyContinue
    $profiles = @('Private', 'Domain')
    $remoteAddress = 'LocalSubnet'
    $remoteLabel = '同一局域网'
    if ($profile.NetworkCategory -eq 'Public') {
        $peer = (Read-Host 'Windows 当前使用公用网络。请输入第一台电脑的局域网 IPv4，仅对该电脑开放验收端口。回车跳过').Trim()
        if (-not $peer) { return }
        if (-not (Test-PrivateIPv4 $peer) -or $peer -eq $Network.Address) {
            Write-Warning '需要填写第一台电脑有效的局域网 IPv4。可以稍后重新启动验收脚本并填写。'
            return
        }
        $profiles = @('Public')
        $remoteAddress = $remoteLabel = $peer
    } elseif ($profile.NetworkCategory -notin 'Private', 'DomainAuthenticated') {
        Write-Warning '无法确认所选网卡的 Windows 网络类型，本次跳过防火墙规则。'
        return
    }
    $ruleKey = [Text.Encoding]::UTF8.GetBytes("$NodePath|$($Network.Address)|$ListenPort|$($profiles -join ',')|$remoteAddress")
    $digest = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($ruleKey))
    $ruleName = 'XingguiOperationsAcceptance-' + $digest.Substring(0, 16)
    $rule = Get-NetFirewallRule -Name $ruleName -ErrorAction SilentlyContinue
    if ($rule.Enabled -eq 'True') { return }
    if ((Read-Host "是否放行本机 $($Network.Address) TCP $ListenPort，允许来自 $remoteLabel 的访问？选择 Y 后会出现管理员确认 [y/N]") -ne 'y') { return }

    $details = @{ Name = $ruleName; Node = $NodePath; Address = $Network.Address; Port = $ListenPort;
        Profiles = $profiles; Remote = $remoteAddress }
    $encodedDetails = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(($details | ConvertTo-Json -Compress)))
    $command = @"
`$ErrorActionPreference = 'Stop'
`$rule = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('$encodedDetails')) | ConvertFrom-Json
if (Get-NetFirewallRule -Name `$rule.Name -ErrorAction SilentlyContinue) {
    Enable-NetFirewallRule -Name `$rule.Name
} else {
    New-NetFirewallRule -Name `$rule.Name -DisplayName 'Xinggui Operations Acceptance' -Direction Inbound -Action Allow ``
        -Profile `$rule.Profiles -Protocol TCP -LocalAddress `$rule.Address -LocalPort `$rule.Port ``
        -RemoteAddress `$rule.Remote -Program `$rule.Node | Out-Null
}
"@
    $encodedCommand = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($command))
    $windowsPowerShell = Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell/v1.0/powershell.exe'
    try {
        $worker = Start-Process -FilePath $windowsPowerShell -Verb RunAs -WindowStyle Hidden -Wait -PassThru `
            -ArgumentList '-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', $encodedCommand
        if ($worker.ExitCode -ne 0) { throw '防火墙规则添加操作未完成。' }
    } catch {
        Write-Warning '防火墙规则未添加。如果另一台电脑无法连接，请重新启动并确认管理员提示。'
    }
}

$packageRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$nodePath = Join-Path $packageRoot 'runtime/node/node.exe'
if (-not (Test-Path -LiteralPath $nodePath -PathType Leaf)) { throw '请解压完整的验收部署包后再启动。' }

if (-not $DataRoot) {
    $DataRoot = if ($LocalCheck) { Join-Path ([IO.Path]::GetTempPath()) ('XingguiOperationsCheck-' + [guid]::NewGuid().ToString('N')) }
        else { Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'XingguiOperations' }
}
$DataRoot = [IO.Path]::GetFullPath($DataRoot)

$oldPath = $env:Path
try {
    $env:Path = (Split-Path -Parent $nodePath) + [IO.Path]::PathSeparator + $oldPath
    if ($LocalCheck) {
        $address = '127.0.0.1'
    } else {
        $network = Select-LanAddress
        $address = $network.Address
        $tlsDirectory = Join-Path $DataRoot 'acceptance/tls'
        if (-not (Test-Path -LiteralPath $tlsDirectory)) {
            & (Join-Path $PSScriptRoot 'New-OperationsTls.ps1') -ServerName $address -OutputDirectory $tlsDirectory
        }
        $savedName = Join-Path $tlsDirectory 'operations-server-name.txt'
        if (-not (Test-Path -LiteralPath $savedName -PathType Leaf) -or [IO.File]::ReadAllText($savedName).Trim() -ne $address) {
            throw '验收证书与选定的局域网地址不一致。请按部署说明处理原 TLS 目录后重试。'
        }
        Confirm-AcceptanceCertificate (Join-Path $tlsDirectory 'operations-ca.cer')
        Confirm-AcceptanceFirewall $network $Port $nodePath
    }
    Write-Host ("验收健康检查地址 https://{0}:{1}/api/health" -f $address, $Port)
    & (Join-Path $PSScriptRoot 'Start-Operations.ps1') -Mode Acceptance -LanAddress $address -Port $Port -DataRoot $DataRoot
} finally {
    $env:Path = $oldPath
}
