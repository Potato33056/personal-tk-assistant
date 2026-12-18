param([Parameter(Mandatory=$true)][string]$LocalAddress, [Parameter(Mandatory=$true)][string]$PeerAddress)
$ErrorActionPreference = 'Stop'
$network='^192\.168\.110\.(?:[1-9]|[1-9]\d|1\d\d|2[0-4]\d|25[0-4])$'
if (!(($LocalAddress -match $network) -and ($PeerAddress -match $network) -and ($LocalAddress -ne $PeerAddress)) -and !(($LocalAddress -eq '127.0.0.1') -and ($PeerAddress -eq '127.0.0.1'))) {throw 'Only the test pair or a loopback preflight is supported.'}
$folder=Join-Path $PSScriptRoot $(if ($LocalAddress -eq '127.0.0.1') {'preflight2'}else{'pair'})
if (Test-Path -LiteralPath $folder) {throw 'Pairing directory already exists.'}
New-Item -ItemType Directory -Path $folder | Out-Null
$key=[System.Security.Cryptography.RSA]::Create(3072)
try {
    $request=[System.Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=R29 Local Pair',$key,[System.Security.Cryptography.HashAlgorithmName]::SHA256,[System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $san=[System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
    $san.AddIpAddress([System.Net.IPAddress]::Parse($LocalAddress))
    $request.CertificateExtensions.Add($san.Build())
    $request.CertificateExtensions.Add([System.Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($false,$false,0,$true))
    $now=[DateTimeOffset]::UtcNow
    $certificate=$request.CreateSelfSigned($now.AddMinutes(-5),$now.AddHours(21))
    [IO.File]::WriteAllText((Join-Path $folder 'host.key'),$key.ExportPkcs8PrivateKeyPem())
    [IO.File]::WriteAllText((Join-Path $folder 'pinned.pem'),$certificate.ExportCertificatePem())
    $certificate.Dispose()
    @{local=$LocalAddress;peer=$PeerAddress;port=44337} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $folder 'peers.json') -Encoding utf8
    Write-Output 'Local test certificate created in isolated files. The Windows certificate store was not used.'
}finally{$key.Dispose()}
