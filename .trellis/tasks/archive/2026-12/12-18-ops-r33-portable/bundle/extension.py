"""Prepare a self-contained test updater and a standalone dist ZIP under reports."""
from runtime import here,repo,safe,digest,text,check
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
from io import BytesIO
from subprocess import check_output
from pathlib import Path
import json,sys

rev='870d9a2f4b397499e3cc539cc085db24b55283ef'
version='0.2.118.33'
def git(*args):
    return check_output(['git',*args],cwd=repo)
def source(name):
    return git('show',rev+':'+name)
meta=json.loads((here/'source.json').read_text('utf8'))
assert meta['commit']==rev
assert git('show','-s','--format=%T %P',rev).decode().split()==[meta['tree'],meta['ops'],meta['product']]
addon=(here/'addon.zip').read_bytes()
assert digest(addon)==meta['extension_sha256']
old=repo/'reports/ops-1218-r32/joint1/check/Xinggui/程序/TK-assistant-latest.zip'
assert digest(old.read_bytes())=='4a5d1abd2e5de91d87621779cbe4e5d9654b757d52379874d69ddbed48fbf22d'
with ZipFile(BytesIO(addon)) as z, ZipFile(old) as before:
    assert z.testzip() is None
    names=set(z.namelist())
    assert len(names)==len({n.casefold() for n in names})==len(z.namelist())==meta['extension_files']
    assert names==set(before.namelist()),names^set(before.namelist())
    assert all(n.startswith('dist/') for n in names)
    m=json.loads(z.read('dist/manifest.json'))
    prior=json.loads(before.read('dist/manifest.json'))
    assert m['version']==version and m['name']==prior['name']
    assert {k:v for k,v in m.items() if k not in ('version','description')}=={k:v for k,v in prior.items() if k not in ('version','description')}
    changes={n for n in names if z.read(n)!=before.read(n)}
    expected={s.replace('src/','dist/',1) for s in git('diff','--name-only','f023e34fd1efa0af0679e1eaa61e1778415574e4',rev,'--','src').decode().splitlines()}
    expected|={'dist/manifest.json','dist/app.js'}
    if git('diff','--name-only','f023e34fd1efa0af0679e1eaa61e1778415574e4',rev,'--','CHANGELOG.md'):expected.add('dist/CHANGELOG.md')
    assert changes==expected,changes^expected
    for n in names:
        safe(n)
        assert (here/'combined'/n).read_bytes()==z.read(n),n
    assert all(n in names for n in ['dist/app.js','dist/duohong-desk.js','dist/workbench-assets/data.json','dist/operations-model.js'])
    print('Extension',version,'all',len(names),'changed',len(changes),'unchanged permissions, matches and identity')
    print('Changed',sorted(changes))
assistant=source('tools/extension-update.ps1')
launcher=text(r'''@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\extension-update.ps1" -Mode Update -Reset -ConfigPath "%LOCALAPPDATA%\PersonalTkAssistant\Test-0.2.118.33.json"
set "TK_UPDATE_EXIT=%ERRORLEVEL%"
pause
exit /b %TK_UPDATE_EXIT%''',False)
files={'TK-assistant-latest.zip':addon,'更新助手.cmd':launcher,'tools/extension-update.ps1':assistant,
    '使用说明.txt':text((here/'extension.txt').read_text('utf8'))}
files['SHA256SUMS.txt']=text('\n'.join(digest(data)+'  '+name for name,data in files.items()),False)
folder='星轨-'+version+'-扩展更新'
def build():
    buffer=BytesIO()
    with ZipFile(buffer,'w') as out:
        for name,data in files.items():
            safe(name)
            key=ZipInfo(folder+'/'+name,(2026,12,18,12,0,0))
            key.create_system=0
            out.writestr(key,data,compress_type=ZIP_DEFLATED,compresslevel=6)
    return buffer.getvalue()
complete=build()
assert complete==build()
out=here/'extension'
out.mkdir(exist_ok=False)
target=out/(folder+'-完整包.zip')
target.write_bytes(complete)
(out/'TK-assistant-latest.zip').write_bytes(addon)
checkdir=here/'extension-check'
assert not checkdir.exists()
with ZipFile(target) as z:
    assert z.testzip() is None and len(z.namelist())==len(files)
    assert all((checkdir/n).resolve().is_relative_to(checkdir.resolve()) for n in z.namelist())
    z.extractall(checkdir)
    for key,data in files.items():
        assert (checkdir/folder/key).read_bytes()==data
lines=[]
for path in [target,out/'TK-assistant-latest.zip']:
    lines.append(digest(path.read_bytes())+'  '+path.name)
    print(path.stat().st_size,lines[-1])
(out/'SHA256SUMS.txt').write_text('\n'.join(lines)+'\n','utf8')
