param([switch]$NoOpen)
$ErrorActionPreference = 'Stop'
$trialRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$trialNode = (Get-Command node -CommandType Application -ErrorAction Stop).Source
$trialUrl = 'http://127.0.0.1:4320'
$trialRunning = $false
try {
    $trialHealth = Invoke-RestMethod -Uri "$trialUrl/api/health" -TimeoutSec 2
    if ($trialHealth.app -ne 'personal-tk-assistant') { throw 'Port 4320 is occupied by another application.' }
    $trialRunning = $true
} catch {
    if ($_.Exception.Message -like '*occupied*') { throw }
}
if (-not $trialRunning) {
    & $trialNode (Join-Path $trialRoot 'tools\build.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
    $trialReports = Join-Path $trialRoot 'reports'
    New-Item -ItemType Directory -Path $trialReports -Force | Out-Null
    $env:TK_TRIAL_PORT = '4320'
    $trialServer = Join-Path $trialRoot 'tools\serve.mjs'
    $trialProcess = Start-Process -FilePath $trialNode -ArgumentList @('"' + $trialServer + '"') -WorkingDirectory $trialRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $trialReports 'trial-server.log') -RedirectStandardError (Join-Path $trialReports 'trial-server-error.log')
    Set-Content -LiteralPath (Join-Path $trialReports 'trial-server.pid') -Value $trialProcess.Id
    for ($trialAttempt = 0; $trialAttempt -lt 30; $trialAttempt++) {
        Start-Sleep -Milliseconds 200
        try {
            $trialHealth = Invoke-RestMethod -Uri "$trialUrl/api/health" -TimeoutSec 1
            if ($trialHealth.app -eq 'personal-tk-assistant') { $trialRunning = $true; break }
        } catch {}
    }
    if (-not $trialRunning) { throw 'Local trial did not start. See reports/trial-server-error.log.' }
}
if (-not $NoOpen) { Start-Process "$trialUrl/app.html" }
