"""Self-contained second PC: no dependency on sibling files or older test folders."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
from hashlib import sha256
from shutil import copyfileobj
import json
root=Path(__file__).resolve().parent
base=root.parent
dest=root/'星轨-R32-双机定时-单独解压.zip'
assert not dest.exists()
def check(name):
    assert name and all(p not in ('','.','..') for p in name.split('/')) and ':' not in name and '\\' not in name
    assert not name.endswith(('.key','.pfx','.sqlite','.db','.log','.env'))
def crlf(s):return s.strip().replace('\r\n','\n').replace('\n','\r\n').encode('utf8')+b'\r\n'
entry=r"""@echo off
setlocal
chcp 65001 >nul
echo [00] 正在启动独立双机联测。无需打开其他联测文件夹。
set "NODE_OPTIONS="
set "NODE_PATH="
set "NODE_EXTRA_CA_CERTS="
set "NODE_COMPILE_CACHE="
set "NODE_TLS_REJECT_UNAUTHORIZED=1"
set "PW_TEST_CONNECT_WS_ENDPOINT="
set "PWDEBUG="
set "DEBUG="
set "ELECTRON_RUN_AS_NODE="
if not exist "%~dp0node\node.exe" goto missing
if not exist "%~dp0start.mjs" goto missing
if not exist "%~dp0package-check.json" goto missing
"%~dp0node\node.exe" "%~dp0start.mjs"
set "RC=%ERRORLEVEL%"
pause
exit /b %RC%
:missing
echo [00] 文件没有解压完整。请将压缩包全部解压到一个新目录，别直接在压缩包内运行。
pause
exit /b 1"""
hint="""星轨 R32 双机定时 · 单独解压版

在第二台指定的 Windows 电脑上使用。请将整个压缩包解压到一个新的短目录。
打开 XG32，双击「启动.cmd」，只输入这一次的 12 位联测码。无需移动任何旧文件。
如果其他入口已经显示「已连接」或「第一轮通过」，无需再启动本入口。
看到「第一轮通过」后让两台电脑保持唤醒并留在同一网络，保留窗口约 15 小时。
每十分钟显示一次本机运行时间。若未完成，请将检查编号告诉主机。不要发送联测码。
仅用于本次隔离模拟，不会登录真店、安装插件到原浏览器或修改系统设置。
保留旧的 XG29 和分项联测窗口。本包不用于升级体验版或正式版。不可转发。"""
independent=(base/'assisted/check.mjs').read_text('utf8')
for before,after in [
    ("const lab=path.join(root,'../XG29'),both=path.join(root,'../XG32-clock');","const lab=root,both=root;"),
    ('没有读到原 XG29 的运行文件。请确认解压完整，并把文件夹放在同一层。','未找到运行文件。请将整个压缩包解压到新目录。'),
    ('没能核对完整的 XG32-clock 联测包。请使用本轮的原文件。','联测文件缺失或不匹配。请确认本次完整解压成功。'),
    ('请保留原 XG29 和 XG32-clock 文件。','请确认解压到一个新目录。'),
    ('正在离线检查 XG29 和 XG32-clock，不会修改原文件。','正在检查本目录的运行环境和 310 个插件文件。')]:
    assert independent.count(before)==1
    independent=independent.replace(before,after)
assert 'XG29' not in independent and 'XG32-clock' not in independent
kit=base/'星轨-R32-双机定时-第二台.zip'
assert sha256(kit.read_bytes()).hexdigest()=='9e6c79b23c5837aea89bd84163216cf18f6d8fc070b57cafffee99bc31b77da3'
manifest=json.loads((base/'modules.json').read_text('utf8'))
names=set()
def put(z,name,data):
    check(name)
    assert name.lower() not in names
    names.add(name.lower())
    z.writestr('XG32/'+name,data)
with ZipFile(base.parent/'ops-1218-r29/lan/星轨-R29-局域网联测-第二台.zip') as old,ZipFile(kit) as new,ZipFile(dest,'x',ZIP_DEFLATED,compresslevel=2) as z:
    for info in old.infolist():
        assert info.filename.startswith('XG29/')
        name=info.filename[5:]
        if name.startswith(('node/','node_modules/playwright-core/','runner/reports/tooling/chrome-win64/')):
            check(name)
            assert name.lower() not in names
            names.add(name.lower())
            with old.open(info) as src,z.open('XG32/'+name,'w') as out:copyfileobj(src,out,length=1024*1024)
    for name,h,changed in manifest:
        src=('changed/' if changed else 'runner/src/')+name
        data=new.read('XG32-clock/'+src) if changed else old.read('XG29/'+src)
        assert sha256(data).hexdigest()==h
        put(z,src,data)
    expected=json.loads((base/'assisted/package-check.json').read_text('utf8'))
    for name,h in expected.items():
        data=new.read('XG32-clock/'+name)
        assert sha256(data).hexdigest()==h
        put(z,name,data)
    put(z,'start.mjs',independent.encode('utf8'))
    put(z,'package-check.json',(base/'assisted/package-check.json').read_bytes())
    put(z,'启动.cmd',crlf(entry))
    put(z,'使用说明.txt',b'\xef\xbb\xbf'+crlf(hint))
with ZipFile(dest) as z:
    assert not z.testzip()
    assert len(names)==len(z.namelist())
    for n in ['启动.cmd','node/node.exe','node/license.txt','node_modules/playwright-core/index.mjs','runner/reports/tooling/chrome-win64/chrome.exe','start.mjs']:
        assert n in names,n
    assert not any('联测码' in n or 'private' in n and n.endswith('.pem') for n in names)
print(len(names),dest.stat().st_size,sha256(dest.read_bytes()).hexdigest())
