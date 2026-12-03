[CmdletBinding()]
param(
    [ValidateSet('Publish', 'Update')][string]$Mode = 'Update',
    [string]$SharedFolder,
    [string]$InstallPath,
    [string]$SourcePath,
    [string]$ConfigPath,
    [switch]$Reset
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$releaseName = 'TK-assistant-latest.zip'
$extensionNames = @('星轨 · 个人试用版', 'TK极光 · 个人试用版')
$requiredFiles = @('manifest.json', 'app.html', 'app.js', 'app.css', 'background.js', 'original-ui.json', 'product-metrics.json')

function Test-ExtensionFile([string]$Name) {
    if ($Name -notmatch '^(?:[a-zA-Z0-9][a-zA-Z0-9_.-]*|workbench-assets/(?:[a-zA-Z0-9][a-zA-Z0-9_.-]*|(?:images|sheets)/[a-zA-Z0-9][a-zA-Z0-9_.-]*))$') { return $false }
    foreach ($part in $Name.Split('/')) {
        if ($part.EndsWith('.') -or $part -match '^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)') { return $false }
    }
    return $true
}

function Resolve-Folder([string]$Path, [string]$Label) {
    $folder = Get-Item -LiteralPath $Path -ErrorAction SilentlyContinue
    if (!$folder -or !$folder.PSIsContainer -or $folder.PSProvider.Name -ne 'FileSystem') {
        throw "$Label 不存在或不是文件夹。"
    }
    return $folder.FullName
}

function Read-ExtensionManifest([string]$Folder, [switch]$IdentityOnly) {
    $info = Get-Content -LiteralPath (Join-Path $Folder 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($info.name -cnotin $extensionNames -or $info.manifest_version -ne 3 -or
        $info.background.service_worker -cne 'background.js' -or $info.version -notmatch '^\d+\.\d+\.\d+(?:\.\d+)?$') {
        throw '请选择星轨或旧版 TK 极光个人版的安装目录与更新包。'
    }
    if ($IdentityOnly) { return $info }
    $references = $requiredFiles + @($info.background.service_worker)
    if ($info.side_panel.default_path) { $references += @($info.side_panel.default_path, 'design-directory.js') }
    foreach ($script in $info.content_scripts) { $references += @($script.js) + @($script.css) }
    foreach ($group in $info.web_accessible_resources) { $references += @($group.resources) }
    $pending = [Collections.Generic.Queue[string]]::new()
    $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($name in $references | Where-Object { $_ }) {
        if ($name -in @('workbench-assets/*', 'workbench-assets/images/*', 'workbench-assets/sheets/*')) {
            $relative = $name.Substring(0, $name.Length - 2)
            $directory = Join-Path $Folder $relative
            if (!(Test-Path -LiteralPath $directory -PathType Container)) { throw "扩展缺少资源目录 $relative。" }
            foreach ($asset in Get-ChildItem -LiteralPath $directory -File -Force) { $pending.Enqueue($relative + '/' + $asset.Name) }
        } else { $pending.Enqueue($name) }
    }
    $importPattern = '(?m)(?:^\s*(?:import\s*|(?:import|export)\s+[^''";]*?\bfrom\s*)|(?<![\w.])import\s*\(\s*)[''"]\./([A-Za-z0-9][A-Za-z0-9_.-]*\.js)[''"]'
    while ($pending.Count) {
        $name = $pending.Dequeue()
        if (!$seen.Add($name)) { continue }
        if (!(Test-ExtensionFile $name) -or
            !(Test-Path -LiteralPath (Join-Path $Folder $name) -PathType Leaf)) {
            throw "扩展缺少或引用了不支持的文件 $name。"
        }
        if ($name.EndsWith('.js', [StringComparison]::OrdinalIgnoreCase)) {
            $sourceText = Get-Content -LiteralPath (Join-Path $Folder $name) -Raw -Encoding UTF8
            foreach ($module in [regex]::Matches($sourceText, $importPattern)) {
                $pending.Enqueue($module.Groups[1].Value)
            }
        }
    }
    return $info
}

function Read-Release([string]$ArchivePath, [string]$Stage) {
    $archive = [IO.Compression.ZipFile]::OpenRead($ArchivePath)
    try {
        $names = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
        $bytes = 0L
        foreach ($entry in $archive.Entries) {
            $name = $entry.FullName.Replace('\', '/')
            if ($name -eq 'dist/' -and $entry.Length -eq 0) { continue }
            if (!$name.StartsWith('dist/', [StringComparison]::Ordinal)) { throw '更新包包含不支持的文件路径。' }
            $file = $name.Substring(5)
            if (!(Test-ExtensionFile $file) -or !$names.Add($file)) {
                throw '更新包包含重复或无效文件名。'
            }
            $bytes += $entry.Length
            if ($names.Count -gt 512 -or $bytes -gt 128MB) { throw '更新包大小超出预期。' }
            $destination = [IO.Path]::GetFullPath((Join-Path $Stage $file))
            if (!$destination.StartsWith([IO.Path]::GetFullPath($Stage).TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw '资源路径超出更新目录。' }
            [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($destination))
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $destination)
        }
    } finally { $archive.Dispose() }
    return Read-ExtensionManifest $Stage
}

function Remove-Staging([string]$Stage, [string]$Parent) {
    $full = [IO.Path]::GetFullPath($Stage)
    if ([IO.Path]::GetDirectoryName($full).TrimEnd('\', '/') -ne [IO.Path]::GetFullPath($Parent).TrimEnd('\', '/') -or
        [IO.Path]::GetFileName($full) -notmatch '^\.tk-stage-[a-f0-9]{32}$') { return }
    if (Test-Path -LiteralPath $full) { Remove-Item -LiteralPath $full -Recurse -Force -ErrorAction SilentlyContinue }
}

function Write-Configuration {
    try {
        $directory = Split-Path $ConfigPath -Parent
        [void][IO.Directory]::CreateDirectory($directory)
        @{ SharedFolder = $SharedFolder; InstallPath = $InstallPath } | ConvertTo-Json | Set-Content -LiteralPath $ConfigPath -Encoding UTF8
    } catch { Write-Warning '无法保存路径，下次运行可能需要重新填写。' }
}

try {
    if (!$ConfigPath) { $ConfigPath = Join-Path $env:LOCALAPPDATA "PersonalTkAssistant\$Mode.json" }
    $ConfigPath = [IO.Path]::GetFullPath($ConfigPath)
    $config = $null
    if (!$Reset -and (Test-Path -LiteralPath $ConfigPath -PathType Leaf)) {
        $config = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
    }
    $toolFolder = Split-Path $PSScriptRoot -Parent
    if (!$SharedFolder) { $SharedFolder = $config.SharedFolder }
    $releaseFolder = $toolFolder
    if ($SharedFolder) {
        $SharedFolder = Resolve-Folder $SharedFolder '更新包文件夹'
        $releaseFolder = $SharedFolder
    }
    $release = Join-Path $releaseFolder $releaseName

    if ($Mode -eq 'Publish') {
        if (!$SourcePath) { $SourcePath = Join-Path $toolFolder 'dist' }
        $source = Resolve-Folder $SourcePath '构建输出目录'
        $info = Read-ExtensionManifest $source
        $temporary = Join-Path $releaseFolder ('.tk-publish-' + [guid]::NewGuid().ToString('N') + '.tmp')
        try {
            $archive = [IO.Compression.ZipFile]::Open($temporary, [IO.Compression.ZipArchiveMode]::Create)
            try {
                foreach ($file in Get-ChildItem -LiteralPath $source -Force -Recurse) {
                    $relative = $file.FullName.Substring($source.TrimEnd('\', '/').Length + 1).Replace('\', '/')
                    if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw '构建输出不能包含符号链接。' }
                    if ($file.PSIsContainer) {
                        if ($relative -notin @('workbench-assets', 'workbench-assets/images', 'workbench-assets/sheets')) { throw '构建输出包含不支持的资源目录。' }
                        continue
                    }
                    if (!(Test-ExtensionFile $relative)) { throw '构建输出应为当前个人版的普通扩展文件。' }
                    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, ('dist/' + $relative))
                }
            } finally { $archive.Dispose() }
            if (Test-Path -LiteralPath $release) { [IO.File]::Replace($temporary, $release, [NullString]::Value) }
            else { [IO.File]::Move($temporary, $release) }
        } finally {
            if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary -Force }
        }
        Write-Configuration
        Write-Host "已发布 $($info.version)：$release"
        if (!$SharedFolder) { Write-Host "把 $releaseName 发到远程电脑，放在更新助手.cmd 旁边。" }
        exit 0
    }

    if (!(Test-Path -LiteralPath $release -PathType Leaf)) { throw "未找到更新包。请把 $releaseName 放到此文件夹：$releaseFolder" }
    if (!$InstallPath) { $InstallPath = $config.InstallPath }
    if (!$InstallPath) { $InstallPath = (Read-Host '请输入浏览器已经加载的扩展目录（包含 manifest.json）').Trim().Trim('"') }
    if (!$InstallPath) { throw '尚未指定扩展安装目录。' }
    $InstallPath = Resolve-Folder $InstallPath '扩展安装目录'
    $install = Get-Item -LiteralPath $InstallPath
    if (!$install.Parent -or ($install.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw '请选择已经加载的普通扩展目录。' }
    $parent = $install.Parent.FullName
    if ($releaseFolder -eq $InstallPath -or $releaseFolder.StartsWith($InstallPath + '\', [StringComparison]::OrdinalIgnoreCase)) {
        throw '请把更新包和更新助手放在扩展安装目录之外。'
    }
    $lockPath = Join-Path $parent ('.' + $install.Name + '.tk-update.lock')
    try { $lock = [IO.File]::Open($lockPath, [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None) }
    catch { throw '无法锁定更新目录。请关闭其他更新窗口，检查目录写入权限后重试。' }
    $stage = Join-Path $parent ('.tk-stage-' + [guid]::NewGuid().ToString('N'))
    try {
        $oldInfo = Read-ExtensionManifest -Folder $InstallPath -IdentityOnly
        [void][IO.Directory]::CreateDirectory($stage)
        $newInfo = Read-Release $release $stage
        if ([version]$newInfo.version -le [version]$oldInfo.version) {
            Write-Configuration
            Write-Host "当前为 $($oldInfo.version)，更新包为 $($newInfo.version)，无需覆盖。"
            exit 0
        }
        $backup = $InstallPath + '.backup-' + $oldInfo.version + '-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0, 6)
        if ([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($backup)) -ne $parent -or
            [IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($stage)) -ne $parent) { throw '更新目标目录不在安装目录的同级位置。' }
        [IO.Directory]::Move($InstallPath, $backup)
        try { [IO.Directory]::Move($stage, $InstallPath) }
        catch {
            try { [IO.Directory]::Move($backup, $InstallPath) }
            catch { throw "恢复目录失败，旧版文件仍在：$backup" }
            throw '未能替换扩展目录，已恢复旧版。'
        }
        Write-Configuration
        Write-Host "已更新 $($oldInfo.version) → $($newInfo.version)。"
        Write-Host "旧版备份：$backup"
        Write-Host '请在浏览器扩展管理页点击「重新加载」，再刷新商家页面。'
    } finally {
        Remove-Staging $stage $parent
        $lock.Dispose()
    }
} catch {
    Write-Host "操作失败：$($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
