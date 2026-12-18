from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import json,sys,hashlib,shutil,re
here=Path(__file__).resolve().parent
report=here.parent.parent
repo=report.parent
root='XG29/'
def add(z,prefix,folder):
    assert folder.is_dir() and not folder.is_symlink()
    for file in sorted(folder.rglob('*')):
        assert not file.is_symlink()
        if file.is_file():
            rel=file.relative_to(folder).as_posix()
            assert not re.search(r'(^|/)(\.git|\.npmrc|\.env|profiles?|Default|log)(/|$)|\.(pfx|pem|key|log|sqlite|db)$',rel,re.I),rel
            z.write(file,root+prefix+'/'+rel)
def sha(b):return hashlib.sha256(b).hexdigest()
def lines(s):return (s.strip()+'\n').replace('\n','\r\n')
base=here/'runtime.zip'
if sys.argv[1]=='base':
    with ZipFile(base,'x',ZIP_DEFLATED,compresslevel=2) as z:
        node=here.parent/'check/Xinggui-R29/preview/node'
        for name in ['node.exe','LICENSE.txt']:z.write(node/name,root+'node/'+name)
        add(z,'node_modules/playwright-core',repo/'node_modules/playwright-core')
        add(z,'runner/src',here/'runner/src')
        with ZipFile(report/'tooling/chrome-win64.zip') as chrome:
            assert chrome.testzip() is None
            for item in chrome.infolist():
                if item.is_dir():continue
                name=item.filename
                assert name.startswith('chrome-win64/') and '\\' not in name and '..' not in name and ':' not in name
                assert not re.search('(?i)(^|/)(user data|Default|Cookies|Local State|Login Data|History|profile)(/|$)',name)
                data=chrome.read(item)
                if name in ('chrome-win64/chrome.exe','chrome-win64/chrome.dll'):
                    assert sha(data)==sha((report/'tooling'/name).read_bytes())
                z.writestr(root+'runner/reports/tooling/'+name,data)
    print('Base bytes',base.stat().st_size)
    raise SystemExit
assert sys.argv[1]=='package'
final=here/'星轨-R29-局域网联测-第二台.zip'
if final.exists():raise RuntimeError('Previous bundle retained.')
shutil.copyfile(base,final)
with ZipFile(final,'a',ZIP_DEFLATED,compresslevel=3) as z:
    for script in ['peer.mjs','routes.mjs','dial.mjs','runner/package.json','runner/tests/browser-runtime.mjs','runner/operations-service/fixture.mjs']:
        z.write(here/script,root+script)
    for name in ['peers.json','pinned.pem']:
        z.write(here/'pair'/name,root+name)
    z.writestr(root+'启动第二台联测.cmd',lines(r'''@echo off
setlocal
chcp 65001 >nul
set "NODE_OPTIONS="
set "NODE_PATH="
set "NODE_EXTRA_CA_CERTS="
set "TK_PLAYWRIGHT_MODULE="
set "TK_TEST_CHROME="
set "NODE_TLS_REJECT_UNAUTHORIZED=1"
pushd "%~dp0"
if errorlevel 1 goto failed
"%~dp0node\node.exe" "%~dp0peer.mjs"
set "RC=%ERRORLEVEL%"
popd
pause
exit /b %RC%
:failed
pause
exit /b 1''').encode('ascii'))
    z.writestr(root+'先读我.txt',lines((here/'client.md').read_text('utf8')).encode('utf-8-sig'))
with ZipFile(final) as z:
    assert z.testzip() is None
    names=z.namelist()
    assert len(set(n.casefold() for n in names))==len(names)
    assert all(s.startswith(root) and not re.search(r'\.\.|:|\\|(^|/)(private-|\.env|\.npmrc|\.git|Default(?:/|$)|R29-result|联测码)|\.(pfx|key|db|sqlite|log)$',s,re.I) for s in names)
    assert all(root+s in names for s in ['peer.mjs','pinned.pem','node/node.exe','runner/reports/tooling/chrome-win64/chrome.exe','node_modules/playwright-core/index.js'])
    assert json.loads(z.read(root+'runner/src/manifest.json'))['version']=='0.2.118.29'
    assert b'PRIVATE KEY' not in z.read(root+'pinned.pem')
    print(len(names),'files',final.stat().st_size,'bytes',max(map(len,names)))
digest=sha(final.read_bytes())
print(digest)
(here/'client.sha256').write_text(digest+'  '+final.name+'\n',encoding='utf8')
