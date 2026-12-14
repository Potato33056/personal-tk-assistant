#requires -Version 7.0
using namespace System.IO
using namespace System.Net
using namespace System.Security.Cryptography
using namespace System.Security.Cryptography.X509Certificates
using namespace System.Text

[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$ServerName,
    [Parameter(Mandatory)][string]$OutputDirectory
)

$ErrorActionPreference = 'Stop'

function New-RandomBytes([int]$Length) {
    $bytes = [byte[]]::new($Length)
    $rng = [RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return ,$bytes
}

$name = $ServerName.Trim().ToLowerInvariant()
$address = $null
$san = [SubjectAlternativeNameBuilder]::new()
if ([IPAddress]::TryParse($name, [ref]$address)) {
    if ($address.AddressFamily -ne [Sockets.AddressFamily]::InterNetwork -or $address.ToString() -ne $name) {
        throw '请输入完整的局域网 IPv4 地址或主机名。'
    }
    $octets = $address.GetAddressBytes()
    $privateIp = $octets[0] -eq 10 -or
        ($octets[0] -eq 172 -and $octets[1] -ge 16 -and $octets[1] -le 31) -or
        ($octets[0] -eq 192 -and $octets[1] -eq 168) -or
        ($octets[0] -eq 169 -and $octets[1] -eq 254)
    if (!$privateIp -and $name -ne '127.0.0.1') {
        throw '请输入局域网 IPv4 地址。本机测试可用 127.0.0.1。'
    }
    $san.AddIpAddress($address)
} else {
    $dnsLabel = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?'
    if ($name.Length -gt 253 -or $name -notmatch "^$dnsLabel(?:\.$dnsLabel)*$" -or $name -match '^[\d.]+$') {
        throw '请输入局域网 IPv4 地址或主机名，无需添加协议、端口或路径。'
    }
    $san.AddDnsName($name)
}

$destination = [Path]::TrimEndingDirectorySeparator([Path]::GetFullPath($OutputDirectory, $PWD.ProviderPath))
if (Test-Path -LiteralPath $destination) { throw "已有 TLS 目录，请检查或复用现有文件。$destination" }
$parent = [Path]::GetDirectoryName($destination)
[void][Directory]::CreateDirectory($parent)
$stage = [Path]::Combine($parent, '.operations-tls-' + [Guid]::NewGuid().ToString('N'))
$files = @('operations-server.pfx', 'operations-pfx-password.txt', 'operations-ca.cer', 'operations-ca.pem', 'operations-server-name.txt')
[void][Directory]::CreateDirectory($stage)

$caKey = $serverKey = $ca = $server = $unsigned = $null
try {
    $caKey = [RSA]::Create(3072)
    $serverKey = [RSA]::Create(2048)
    $hash = [HashAlgorithmName]::SHA256
    $padding = [RSASignaturePadding]::Pkcs1
    $caId = [Guid]::NewGuid().ToString('N').Substring(0, 12)
    $caRequest = [CertificateRequest]::new("CN=Xinggui Operations Local CA $caId", $caKey, $hash, $padding)
    $caRequest.CertificateExtensions.Add([X509BasicConstraintsExtension]::new($true, $true, 0, $true))
    $caRequest.CertificateExtensions.Add([X509KeyUsageExtension]::new(
        ([X509KeyUsageFlags]::KeyCertSign -bor [X509KeyUsageFlags]::CrlSign), $true))
    $caRequest.CertificateExtensions.Add([X509SubjectKeyIdentifierExtension]::new($caRequest.PublicKey, $false))
    $now = [DateTimeOffset]::UtcNow
    $notBefore = $now.AddMinutes(-10)
    $ca = $caRequest.CreateSelfSigned($notBefore, $now.AddDays(400))

    $serverRequest = [CertificateRequest]::new('CN=Xinggui Operations Server', $serverKey, $hash, $padding)
    $serverRequest.CertificateExtensions.Add($san.Build())
    $serverRequest.CertificateExtensions.Add([X509BasicConstraintsExtension]::new($false, $false, 0, $true))
    $serverRequest.CertificateExtensions.Add([X509KeyUsageExtension]::new(
        ([X509KeyUsageFlags]::DigitalSignature -bor [X509KeyUsageFlags]::KeyEncipherment), $true))
    $serverUsage = [OidCollection]::new()
    [void]$serverUsage.Add([Oid]::new('1.3.6.1.5.5.7.3.1'))
    $serverRequest.CertificateExtensions.Add([X509EnhancedKeyUsageExtension]::new($serverUsage, $false))
    $serial = New-RandomBytes 16
    $serial[0] = ($serial[0] -band 0x3f) -bor 0x40
    $unsigned = $serverRequest.Create($ca, $notBefore, $now.AddDays(365), $serial)
    $server = [RSACertificateExtensions]::CopyWithPrivateKey($unsigned, $serverKey)

    $password = [Convert]::ToBase64String((New-RandomBytes 32))
    $caBytes = $ca.Export([X509ContentType]::Cert)
    $lines = [regex]::Matches([Convert]::ToBase64String($caBytes), '.{1,64}') | ForEach-Object Value
    $pem = "-----BEGIN CERTIFICATE-----`n$($lines -join "`n")`n-----END CERTIFICATE-----`n"
    [File]::WriteAllBytes([Path]::Combine($stage, $files[0]), $server.Export([X509ContentType]::Pfx, $password))
    [File]::WriteAllText([Path]::Combine($stage, $files[1]), $password, [Encoding]::ASCII)
    [File]::WriteAllBytes([Path]::Combine($stage, $files[2]), $caBytes)
    [File]::WriteAllText([Path]::Combine($stage, $files[3]), $pem, [Encoding]::ASCII)
    [File]::WriteAllText([Path]::Combine($stage, $files[4]), "$name`n", [UTF8Encoding]::new($false))
    [Directory]::Move($stage, $destination)
} finally {
    foreach ($resource in @($server, $unsigned, $ca, $serverKey, $caKey)) {
        if ($null -ne $resource) { $resource.Dispose() }
    }
    if ([Directory]::Exists($stage)) {
        foreach ($file in $files) { [File]::Delete([Path]::Combine($stage, $file)) }
        [Directory]::Delete($stage)
    }
}

Write-Output "已为 $name 生成 TLS 文件。用于客户端信任的公开证书位于 $([Path]::Combine($destination, $files[2]))"
