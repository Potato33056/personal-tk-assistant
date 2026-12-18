"""Set up a private Windows preview beside the existing R30 ZIP. Never touch an old profile."""
from pathlib import Path
from zipfile import ZipFile
import hashlib
import json

here = Path(__file__).resolve().parent
assert here.name == 'ops-1218-integrated' and here.parent.name == 'reports'
delivery = here/'joint1'
target = delivery/'体验程序'
kit = delivery/'星轨-0.2.118.30-运营中心与商品工作台-整合测试包.zip'
assert not target.exists() and not target.is_symlink()
assert hashlib.sha256(kit.read_bytes()).hexdigest() == '48088d8ba117d305f7417ff05b6c14e1418beffb04bcd93fc82bd3c2baf4a7f1'
assert (here.parent/'tooling/chrome-win64/chrome.exe').is_file()
assert (here.parents[1]/'node_modules/playwright-core/index.js').is_file()
with ZipFile(kit) as archive:
    names = archive.namelist()
    assert len(names) == 936 and all(p.startswith('Xinggui/') and not set(p.split('/')) & {'..','.'} and not set(p) & {':','\\'} for p in names)
    assert archive.testzip() is None
    target.mkdir(exist_ok=False)
    archive.extractall(target)
    for file in names:
        assert archive.read(file) == (target/file).read_bytes()
manifest = json.loads((target/'Xinggui/星轨插件/manifest.json').read_text('utf8'))
assert manifest['version'] == '0.2.118.30'
assert not (target/'Xinggui/程序/preview/本机模拟数据').exists()
cmd = delivery/'双击体验星轨.cmd'
assert not cmd.exists()
script = r'''@echo off
setlocal
chcp 65001 >nul
set "NODE_OPTIONS="
set "NODE_PATH="
set "NODE_COMPILE_CACHE="
set "PWDEBUG="
set "DEBUG="
set "ELECTRON_RUN_AS_NODE="
set "PW_TEST_CONNECT_WS_ENDPOINT="
set "PLAYWRIGHT_BROWSERS_PATH="
pushd "%~dp0"
if errorlevel 1 exit /b 1
if /i "%~1"=="--verify" goto verify
"体验程序\Xinggui\程序\preview\node\node.exe" "..\quick.mjs"
set "XG_EXIT=%ERRORLEVEL%"
popd
if not "%XG_EXIT%"=="0" pause
exit /b %XG_EXIT%
:verify
"体验程序\Xinggui\程序\preview\node\node.exe" "..\quick.mjs" --verify
set "XG_EXIT=%ERRORLEVEL%"
popd
exit /b %XG_EXIT%'''
with cmd.open('xb') as f:
    f.write((script.replace('\n','\r\n')+'\r\n').encode('utf8'))
print('Ready: R30, 936 files verified. No database or browser profile initialized.')
