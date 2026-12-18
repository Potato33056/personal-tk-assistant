@echo off
setlocal
chcp 65001 >nul
set "NODE_OPTIONS="
set "NODE_PATH="
set "NODE_COMPILE_CACHE="
set "DEBUG="
set "PWDEBUG="
set "PW_TEST_CONNECT_WS_ENDPOINT="
set "PLAYWRIGHT_BROWSERS_PATH="
set "ELECTRON_RUN_AS_NODE="
pushd "%~dp0程序"
if errorlevel 1 goto failed
if /i "%~1"=="--verify" goto test
"preview\node\node.exe" "quick.mjs"
goto done
:test
"preview\node\node.exe" "quick.mjs" --verify
:done
set "XG_EXIT=%ERRORLEVEL%"
popd
if "%XG_EXIT%"=="0" exit /b 0
:failed
if /i "%~1"=="--verify" exit /b 1
echo 请将整个压缩包解压到新的短路径目录再运行。
pause
exit /b 1
