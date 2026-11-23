@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\extension-update.ps1" -Mode Publish %*
set "TK_UPDATE_EXIT=%ERRORLEVEL%"
pause
exit /b %TK_UPDATE_EXIT%
