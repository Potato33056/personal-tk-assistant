@echo off
setlocal DisableDelayedExpansion
set "portable=%~dp0runtime\pwsh\pwsh.exe"
set "launcher=%~dp0operations-service\windows\Start-Acceptance.ps1"
if not exist "%portable%" goto :missing
if not exist "%launcher%" goto :missing
"%portable%" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%launcher%" %*
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%

:missing
echo Extract the entire Xinggui Operations acceptance ZIP before starting.
pause
exit /b 1
