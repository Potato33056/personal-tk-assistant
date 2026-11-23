$ErrorActionPreference = 'Stop'
$trialRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$trialPidFile = Join-Path $trialRoot 'reports\trial-server.pid'
if (-not (Test-Path -LiteralPath $trialPidFile)) { exit 0 }
$trialProcessId = [int](Get-Content -LiteralPath $trialPidFile)
$trialProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$trialProcessId"
$trialScript = Join-Path $trialRoot 'tools\serve.mjs'
if ($trialProcess -and $trialProcess.Name -eq 'node.exe' -and $trialProcess.CommandLine.Contains($trialScript)) {
    Stop-Process -Id $trialProcessId
}
