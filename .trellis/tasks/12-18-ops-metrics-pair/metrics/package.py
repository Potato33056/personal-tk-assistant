"""Prepare only the add-on files for an existing isolated XG29 client."""
from pathlib import Path
import json,hashlib
from zipfile import ZipFile,ZIP_DEFLATED
here=Path(__file__).resolve().parent
lab=here.parent/'ops-1218-r29/lan'
target=here/'星轨-分项联测-第二台.zip'
assert not target.exists()
def sha(d):
    return hashlib.sha256(d).hexdigest()
with ZipFile(lab/'星轨-R29-局域网联测-第二台.zip') as old:
    assert json.loads(old.read('XG29/runner/src/manifest.json'))['version']=='0.2.118.29'
    for n,h in json.loads((here/'modules.json').read_text('utf8')).items():
        assert sha(old.read('XG29/runner/src/'+n))==h
    for name in ['runner/reports/tooling/chrome-win64/chrome.exe','node/node.exe','node_modules/playwright-core/index.mjs']:
        assert old.getinfo('XG29/'+name).file_size>0
ok=[json.loads(line)['event'] for line in (here/'rehearsal/observations.jsonl').read_text('utf8').splitlines()]
assert ok[-1]=='preview_done' and 'race' in ok and 'th_late' in ok and 'us_failed' in ok
prefix='XG-metrics/'
def windows(s):
    return (s.strip()+'\n').replace('\n','\r\n')
with ZipFile(target,'x',ZIP_DEFLATED) as z:
    for name in ['peer.mjs','dial.mjs','routes.mjs','seller.mjs','modules.json']:
        z.write(here/name,prefix+name)
    for name in ['pinned.pem','peers.json']:
        z.write(here/'pair'/name,prefix+name)
    z.writestr(prefix+'分项联测.cmd',windows(r'''@echo off
setlocal
chcp 65001 >nul
set "NODE_OPTIONS="
set "NODE_PATH="
set "NODE_EXTRA_CA_CERTS="
set "NODE_COMPILE_CACHE="
set "NODE_TLS_REJECT_UNAUTHORIZED=1"
set "PW_TEST_CONNECT_WS_ENDPOINT="
set "PWDEBUG="
set "DEBUG="
set "ELECTRON_RUN_AS_NODE="
pushd "%~dp0"
if errorlevel 1 goto failed
set "XG=%~dp0..\XG29"
if not exist "%XG%\node\node.exe" goto missing
if not exist "%XG%\runner\src\manifest.json" goto missing
"%XG%\node\node.exe" "%~dp0peer.mjs"
set "RC=%ERRORLEVEL%"
popd
pause
exit /b %RC%
:missing
popd
:failed
echo 请将解压后的 XG-metrics 放在原 XG29 旁边，两者为同级目录。不要覆盖原文件。
pause
exit /b 1''').encode('utf8'))
    z.writestr(prefix+'说明.txt',windows('''星轨 · 第二台电脑的分项联测

1. 保留正在运行的 R29 联测窗口。将 XG-metrics 文件夹放在原 XG29 文件夹旁边，不要放进 XG29。
2. 双击「分项联测.cmd」，只输入新的 12 位联测码。不要输入账号、密码或登录网站。若超时，不要重复运行。
3. 第一轮约 1～3 分钟。之后约 110 分钟测试泰国模拟店的资金限流、美国模拟店的 5、15、30、60 分钟重查。通过后可关闭本窗口。原 R29 窗口仍要保留。

仅从 XG29 读取测试程序。不改原脚本、资料或浏览器。使用全新的本地临时配置，接入同一局域网的独立内存模拟库。仅联测电脑互通，不读取个人浏览器、比特、广州或实际订单。测试包只能在这次配对的另一台电脑使用，不要转发。''').encode('utf-8-sig'))
with ZipFile(target) as z:
    assert len(z.namelist())==9 and z.testzip() is None
    for p in z.namelist():
        assert p.startswith(prefix) and '/' not in p[len(prefix):] and '..' not in p
        assert b'PRIVATE KEY' not in z.read(p)
print('9 files, same 17 business modules',target.stat().st_size,sha(target.read_bytes()))
