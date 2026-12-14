#Requires -Version 7.0
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateSet('Acceptance', 'Work')]
    [string] $Mode,

    [Parameter(Mandatory)]
    [string] $LanAddress,

    [string] $BindAddress,

    [ValidateRange(1, 65535)]
    [int] $Port,

    [string] $DataRoot = (Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'XingguiOperations')
)

$ErrorActionPreference = 'Stop'

function Get-LanIPv4([string] $Address) {
    $parsed = $null
    if ($Address -notmatch '^\d{1,3}(?:\.\d{1,3}){3}$' -or
        -not [Net.IPAddress]::TryParse($Address, [ref] $parsed) -or
        $parsed.AddressFamily -ne [Net.Sockets.AddressFamily]::InterNetwork -or
        $parsed.ToString() -ne $Address) { return $null }
    $ip = $parsed.GetAddressBytes()
    $private = $ip[0] -eq 10 -or ($ip[0] -eq 172 -and $ip[1] -ge 16 -and $ip[1] -le 31) -or
        ($ip[0] -eq 192 -and $ip[1] -eq 168) -or ($ip[0] -eq 169 -and $ip[1] -eq 254)
    if ($private -or $Address -eq '127.0.0.1') { return $Address }
    return $null
}

$serverName = $LanAddress.Trim().ToLowerInvariant()
$serverIP = Get-LanIPv4 $serverName
if (-not $serverIP -and [Uri]::CheckHostName($serverName) -ne [UriHostNameType]::Dns) {
    throw '请填写宿主机的局域网 IPv4 或主机名，例如 192.168.1.20。'
}
if (-not $BindAddress) {
    $BindAddress = if ($serverName -eq 'localhost') { '127.0.0.1' } else { $serverIP }
}
$listenAddress = Get-LanIPv4 (([string] $BindAddress).Trim())
if (-not $listenAddress) { throw '请用 -BindAddress 指定本机局域网网卡的 IPv4。使用主机名时必须明确指定绑定网卡。' }
if ($serverIP -and $serverIP -ne $listenAddress) { throw '访问地址和绑定地址应为同一个 IPv4。' }
if ($serverName -eq 'localhost' -and $listenAddress -ne '127.0.0.1') { throw 'localhost 用于本机验收，请绑定 127.0.0.1。' }
if ($Port -eq 0) { $Port = if ($Mode -eq 'Acceptance') { 4337 } else { 4336 } }

$serviceDirectory = Split-Path -Parent $PSScriptRoot
$node = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $node) { throw '请先安装 Node.js 22 或更新版本。' }
$nodeMajor = & $node.Source -p 'Number(process.versions.node.split(".")[0])'
if ($LASTEXITCODE -ne 0 -or [int] $nodeMajor -lt 22) { throw '请先安装 Node.js 22 或更新版本。' }
if (-not (Test-Path -LiteralPath (Join-Path $serviceDirectory 'node_modules/@electric-sql/pglite/package.json'))) {
    throw '缺少服务依赖。请在 operations-service 目录运行 npm ci --omit=dev，再启动。'
}

$modeDirectory = Join-Path ([IO.Path]::GetFullPath($DataRoot)) $Mode.ToLowerInvariant()
$databaseDirectory = Join-Path $modeDirectory 'database'
$tlsDirectory = Join-Path $modeDirectory 'tls'
$pfxPath = Join-Path $tlsDirectory 'operations-server.pfx'
$pfxPasswordPath = Join-Path $tlsDirectory 'operations-pfx-password.txt'
$caPath = Join-Path $tlsDirectory 'operations-ca.cer'
$serverNamePath = Join-Path $tlsDirectory 'operations-server-name.txt'

if (-not (Test-Path -LiteralPath $tlsDirectory)) {
    & (Join-Path $PSScriptRoot 'New-OperationsTls.ps1') -ServerName $serverName -OutputDirectory $tlsDirectory
}
foreach ($requiredFile in @($pfxPath, $pfxPasswordPath, $caPath, $serverNamePath)) {
    if (-not (Test-Path -LiteralPath $requiredFile -PathType Leaf)) { throw "TLS 目录缺少文件 $requiredFile。请检查已有证书。" }
}
if ([IO.File]::ReadAllText($serverNamePath).Trim() -ne $serverName) {
    throw '访问地址与已有证书不一致。先保留并移开 TLS 目录，再用新地址启动并重新核对证书。数据库目录继续沿用。'
}

$username = $env:XINGGUI_OPERATIONS_USERNAME
$password = $env:XINGGUI_OPERATIONS_PASSWORD
if (-not (Test-Path -LiteralPath (Join-Path $databaseDirectory 'PG_VERSION'))) {
    if (-not $username) { $username = (Read-Host '设置此环境的星轨账号').Trim() }
    if (-not $password) {
        $securePassword = Read-Host '设置星轨密码' -AsSecureString
        try { $password = [Net.NetworkCredential]::new('', $securePassword).Password }
        finally { $securePassword.Dispose() }
    }
    if (-not $username -or -not $password -or $password.Length -gt 256) {
        throw '首次启动需要星轨账号和密码，密码最多 256 个字符。'
    }
}

$origin = "https://${serverName}:$Port"
$settings = @{
    XINGGUI_OPERATIONS_HOST = $listenAddress
    XINGGUI_OPERATIONS_PORT = $Port.ToString()
    XINGGUI_OPERATIONS_ORIGIN = $origin
    XINGGUI_OPERATIONS_DB_DIR = $databaseDirectory
    XINGGUI_OPERATIONS_TEST_DB = $null
    XINGGUI_OPERATIONS_FIXTURES = if ($Mode -eq 'Acceptance') { '1' } else { '0' }
    XINGGUI_OPERATIONS_USERNAME = $username
    XINGGUI_OPERATIONS_PASSWORD = $password
    XINGGUI_OPERATIONS_CERT_PFX = $pfxPath
    XINGGUI_OPERATIONS_CERT_PASSWORD = [IO.File]::ReadAllText($pfxPasswordPath).Trim()
}
$previousSettings = @{}
try {
    foreach ($key in $settings.Keys) {
        $previousSettings[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
        [Environment]::SetEnvironmentVariable($key, $settings[$key], 'Process')
    }
    $modeName = if ($Mode -eq 'Acceptance') { '模拟店验收' } else { '日常使用' }
    Write-Host ("{0}地址 {1}" -f $modeName, $origin)
    Write-Host "数据目录 $databaseDirectory"
    Write-Host "可供两台电脑核对的公开证书 $caPath"
    & $node.Source (Join-Path $serviceDirectory 'server.mjs')
    if ($LASTEXITCODE -ne 0) { throw "星轨运营中心退出，状态码 $LASTEXITCODE。" }
} finally {
    foreach ($key in $previousSettings.Keys) {
        [Environment]::SetEnvironmentVariable($key, $previousSettings[$key], 'Process')
    }
}
