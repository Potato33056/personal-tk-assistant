"""Build only the additional client files. Keep all existing test directories intact."""
from pathlib import Path
import json,hashlib
from zipfile import ZipFile,ZIP_DEFLATED
here=Path(__file__).resolve().parent
target=here/'星轨-R32-双机定时-第二台.zip'
assert not target.exists()
events=[json.loads(line)['event'] for line in (here/'rehearsal/measure.jsonl').read_text('utf8').splitlines()]
assert events[-1]=='peer_preview_done' and 'host_preview' in events and not any('failed' in e for e in events)
manifest=json.loads((here/'modules.json').read_text('utf8'))
assert len(manifest)==310
assert sum(1 for _,_,changed in manifest if changed)==22
prefix='XG32-clock/'
def windows(s):return (s.strip()+'\n').replace('\n','\r\n')
with ZipFile(target,'x',ZIP_DEFLATED) as z:
    for n in ['peer.mjs','side.mjs','dial.mjs','routes.mjs','fixture.mjs','modules.json']:
        z.write(here/n,prefix+n)
    for n in ['pinned.pem','peers.json']:
        z.write(here/'pair'/n,prefix+n)
    for name,h,revised in manifest:
        if not revised:continue
        file=here/'changed'/name
        assert name.endswith(('.js','.css','.html','.json','.png'))
        assert file.resolve().is_relative_to((here/'changed').resolve()) and not file.is_symlink()
        assert hashlib.sha256(file.read_bytes()).hexdigest()==h
        z.write(file,prefix+'changed/'+name)
    z.writestr(prefix+'启动双机定时.cmd',windows(r'''@echo off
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
if not exist "%XG%\runner\reports\tooling\chrome-win64\chrome.exe" goto missing
"%XG%\node\node.exe" "%~dp0peer.mjs"
set "RC=%ERRORLEVEL%"
popd
pause
exit /b %RC%
:missing
popd
:failed
echo 请将 XG32-clock 和原 XG29 放在同一层，确认两个目录都已完整解压。
pause
exit /b 1''').encode('utf8'))
    z.writestr(prefix+'说明.txt',windows('''星轨 · R32 双机定时测试

1. 保留原有的联测窗口和文件夹，完整解压。XG32-clock 和原 XG29 处于同一层。
2. 在第二台电脑双击「启动双机定时.cmd」。输入主机提供的新 12 位码并按一次回车。无需登录或打开网页。
3. 看到「第一轮通过」后保持两台电脑唤醒，并连接同一网络。等待约 15 小时。显示「联测通过」后可关闭这个新窗口。

两台电脑各用两个新建的临时配置，记录各自定时结果。关页时一站保持原模拟卖家，另一站使用更换身份的模拟返回，随后恢复。没有真实账户、真实订单或外网访问。程序只读 XG29 中原有的运行时和插件文件，不动已有联测和体验包。若提示未完成，留住窗口，不要重复运行。请不要转发或上传这个仅供本次联测的文件。''').encode('utf-8-sig'))
with ZipFile(target) as z:
    assert z.testzip() is None and len(z.namelist())==len(set(z.namelist()))==32
    for name in z.namelist():
        assert name.startswith(prefix) and '..' not in name and '\\' not in name and ':' not in name
        assert '联测码' not in name and not name.endswith('.key') and b'PRIVATE KEY-----' not in z.read(name)
print('checked 32 files',target.stat().st_size,hashlib.sha256(target.read_bytes()).hexdigest())
