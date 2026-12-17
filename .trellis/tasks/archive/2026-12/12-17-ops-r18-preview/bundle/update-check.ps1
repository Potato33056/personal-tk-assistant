$ErrorActionPreference = 'Stop'
$base = Join-Path $PSScriptRoot 'check'
$bundle = Join-Path $base 'Xinggui-R18'
$script = Join-Path $bundle 'tools\extension-update.ps1'
foreach ($previous in 6,7,8,9,10,11,12,13,14,15,16,17) {
    $cfg = Join-Path $base "test-update-$previous.json"
    $install = Join-Path $base "old-$previous\dist"
    foreach ($run in 1,2) {
        powershell.exe -NoProfile -ExecutionPolicy Bypass -File $script -Mode Update -InstallPath $install -SharedFolder $bundle -ConfigPath $cfg
        if ($LASTEXITCODE -ne 0) {exit $LASTEXITCODE}
    }
}
python -X utf8 (Join-Path $PSScriptRoot 'verify-update.py')
exit $LASTEXITCODE
