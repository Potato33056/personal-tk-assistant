from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json,shutil,subprocess,os
r=Path(__file__).resolve().parent
repo=r.parent.parent
b=r/'build'
out=r/'out'
ver='0.2.118.14'
def copy(src,dst):
    assert src.is_file() and not src.is_symlink()
    dst.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(src,dst)
def txt(dst,s,bom=False):
    dst.write_bytes(s.strip().replace('\n','\r\n').encode('utf-8-sig' if bom else 'utf-8')+b'\r\n')
for f in ('manifest.json','app.js'):
    src=b/'src'/f
    val=src.read_bytes()
    if ver.encode() not in val:
        assert val.count(b'0.2.118')==1
        src.write_bytes(val.replace(b'0.2.118',ver.encode()))
subprocess.run(['node',b/'tools/build.mjs'],check=True,cwd=b)
d=b/'dist'
manifest=json.loads((d/'manifest.json').read_text('utf8'))
assert manifest['version']==ver and manifest['name']=='星轨 · 个人试用版' and manifest['manifest_version']==3
assert "const packagedOrigin = '';" in (d/'operations-workspace.js').read_text('utf8')
out.mkdir(exist_ok=True)
files=sorted(f for f in d.rglob('*') if f.is_file())
assert 50<len(files)<512 and sum(f.stat().st_size for f in files)<128*1024**2
with ZipFile(out/'TK-assistant-latest.zip','w',ZIP_DEFLATED,compresslevel=7) as z:
    for f in files:
        assert not f.is_symlink() and b'192.0.2.41' not in f.read_bytes()
        z.write(f,f.relative_to(b).as_posix())
print('addon',ver,len(files))
copy(b/'tools/extension-update.ps1',out/'tools/extension-update.ps1')
cmd=(repo/'reports/ops-1215-r6/out/更新助手.cmd').read_text(encoding='ascii')
assert '-Mode Update -Reset -ConfigPath' in cmd and cmd.count('0.2.118.6')==1
txt(out/'更新助手.cmd',cmd.replace('0.2.118.6',ver))
p=out/'preview'
s=p/'operations-service'
for f in ('node.exe','LICENSE.txt'):
    copy(repo/'reports/operations-portable-runtimes/runtime/node'/f,p/'node'/f)
txt(p/'package.json','{"private":true,"type":"module","engines":{"node":">=22"}}')
for f in ('operations-model.js','operations-ui.js','ui-appearance.js','shop-health-model.js','shop-health-suggestion.js','operations-product-fingerprint.js','operations-infringement-result.js','ui-theme.css','operations-workspace.css','store-zip.js'):
    copy(b/'src'/f,p/'src'/f)
base=b/'operations-service'
for f in ['server.mjs','product-risk.mjs','product-sync.mjs','shop-summary.mjs','finance-summary.mjs','selection-samples.mjs','selection-quotes.mjs','index.html','web.js','web.css','package.json','package-lock.json']+[f.name for pat in ['publishing-*.mjs','advertising-*.mjs','web-*.js','web-*.css'] for f in base.glob(pat)]:
    copy(base/f,s/f)
for f in ['web-finance-status.js','web-violation-groups.js','web-money.js','publishing-media.mjs','publishing-samples.mjs','publishing-time.mjs','publishing-videos.mjs','web-posting-music.js','web-video-workbook.js','web-rules.css','web-rules.js','advertising-rules.mjs','advertising-studio.mjs','advertising-posts.mjs','advertising-centers.mjs']:
    assert (s/f).is_file() and (s/f).read_bytes()==(base/f).read_bytes()
for f in ['selection-samples.mjs','selection-quotes.mjs','web-selection-model.js','web-selection-list.js','web-selection-source-model.js','web-selection-sources.js','web-selection-preview.js','web-selection-tree.js','web-selection.css']:
    assert (s/f).is_file() and (s/f).read_bytes()==(base/f).read_bytes()
lock=json.loads((base/'package-lock.json').read_text('utf8'))['packages']
for name,dep in lock.items():
    if not name: continue
    assert name.startswith('node_modules/') and dep['version']==json.loads((base/name/'package.json').read_text('utf8'))['version']
for f in (base/'node_modules').rglob('*'):
    if f.is_file() and not any(a.startswith('.') for a in f.relative_to(base).parts):
        copy(f,s/f.relative_to(base))
copy(r/'start-preview.mjs',s/'start-preview.mjs')
copy(r/'sample-shops.mjs',s/'sample-shops.mjs')
for name in ['read-contract','read-grants','read-mcp','read-sample']:
    copy(base/(name+'.mjs'),s/(name+'.mjs'))
copy(b/'notes/operations-read-sample.md',out/'只读助手说明.md')
launcher=r'''@echo off
setlocal
chcp 65001 >nul
set "NODE_OPTIONS="
set "NODE_PATH="
set "NODE_COMPILE_CACHE="
pushd "%~dp0preview"
if errorlevel 1 goto failed
"%~dp0preview\node\node.exe" "%~dp0preview\operations-service\start-preview.mjs" %1
set "R14_RESULT=%ERRORLEVEL%"
popd
if "%R14_RESULT%"=="0" exit /b 0
:failed
pause
exit /b 1'''
txt(out/'启动本机运营中心.cmd',launcher)
txt(out/'启动本机广告和发布模拟.cmd',launcher.replace(' %1',' --publishing %1'))
txt(out/'启动本机店铺操作模拟.cmd',launcher.replace(' %1',' --shops %1'))
assert (out/'模拟素材/本机色卡.webm').stat().st_size>100000
assert (out/'模拟素材/竖图.png').stat().st_size>4000
print('web',len(lock)-1,'dependencies',len(list(s.glob('web*'))),'assets')
