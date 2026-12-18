from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from hashlib import sha256
import json
base=Path(__file__).resolve().parent
work=base.parent
orig=work/'星轨-R32-双机定时-第二台.zip'
assert sha256(orig.read_bytes()).hexdigest()=='9e6c79b23c5837aea89bd84163216cf18f6d8fc070b57cafffee99bc31b77da3'
files=['modules.json','dial.mjs','routes.mjs','side.mjs','fixture.mjs','pinned.pem','peers.json']
with ZipFile(orig) as previous:
    manifest={s:sha256(previous.read('XG32-clock/'+s)).hexdigest() for s in files}
    assert all(sha256((work/('pair' if s in ['pinned.pem','peers.json'] else '')/s).read_bytes()).hexdigest()==h for s,h in manifest.items())
launch=r"""@echo off
setlocal
chcp 65001 >nul
echo [00] 正在检查原联测目录。无需再启动原来的双机定时窗口。
set "NODE_OPTIONS="
set "NODE_PATH="
set "NODE_EXTRA_CA_CERTS="
set "NODE_COMPILE_CACHE="
set "NODE_TLS_REJECT_UNAUTHORIZED=1"
set "PW_TEST_CONNECT_WS_ENDPOINT="
set "PWDEBUG="
set "DEBUG="
set "ELECTRON_RUN_AS_NODE="
if not exist "%~dp0..\XG29\node\node.exe" goto missing
if not exist "%~dp0..\XG32-clock\side.mjs" goto missing
if not exist "%~dp0package-check.json" goto missing
if not exist "%~dp0check.mjs" goto missing
echo [01] 已找到两个联测文件夹，正在启动本机检查。
"%~dp0..\XG29\node\node.exe" "%~dp0check.mjs"
set "RC=%ERRORLEVEL%"
pause
exit /b %RC%
:missing
echo [00] 缺少文件。请将 XG32-check 放在 XG29 和 XG32-clock 旁边。不要放在任何一个文件夹内。
pause
exit /b 1
"""
(base/'package-check.json').write_text(json.dumps(manifest,separators=(',',':')),'utf8')
(base/'检查并启动.cmd').write_bytes(launch.replace('\n','\r\n').encode('utf8'))
out=base/'星轨-检查并启动.zip'
with ZipFile(out,'x',ZIP_DEFLATED) as z:
    for file in ['检查并启动.cmd','package-check.json','check.mjs']:
        z.write(base/file,'XG32-check/'+file)
with ZipFile(out) as z:
    assert not z.testzip() and len(z.namelist())==3
    assert all(b'PRIVATE KEY' not in z.read(f) and b'192.168.' not in z.read(f) for f in z.namelist())
print(out.stat().st_size,sha256(out.read_bytes()).hexdigest())
