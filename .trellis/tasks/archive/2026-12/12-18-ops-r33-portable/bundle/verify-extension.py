"""Exercise the distributed Windows launcher from a fresh extracted copy only."""
from runtime import here,repo,digest,safe
from pathlib import Path
from tempfile import mkdtemp
from zipfile import ZipFile
from subprocess import run
import os,json

check=here/'extension-check'/'星轨-0.2.118.33-扩展更新'
addon=check/'TK-assistant-latest.zip'
assert digest(addon.read_bytes())=='3899336e8e8f7f74c2cedcc329a25ba7553bd0e3a6fdd3bdb6d5f5ad78ac964e'
old=repo/'reports/ops-1218-r32/joint1/check/Xinggui/程序/TK-assistant-latest.zip'
assert digest(old.read_bytes())=='4a5d1abd2e5de91d87621779cbe4e5d9654b757d52379874d69ddbed48fbf22d'
practice=Path(mkdtemp(prefix='installer-test-',dir=here)).resolve()
assert practice.parent==here and check.resolve().parent==here/'extension-check'
target=practice/'dist'
with ZipFile(old) as z:
    for n in z.namelist():
        safe(n)
        assert n.startswith('dist/') and (practice/n).resolve().is_relative_to(target)
    z.extractall(practice)
config=practice/'profile'
config.mkdir()
def compare(folder,archive):
    with ZipFile(archive) as z:
        assert set('dist/'+item.relative_to(folder).as_posix() for item in folder.rglob('*') if item.is_file())==set(z.namelist())
        for path in z.namelist():
            assert z.read(path)==(folder/path[5:]).read_bytes(),path
def update():
    # Reset + a disposable LOCALAPPDATA keep the user's normal updater preferences intact.
    assert target.resolve()==target and target.parent==practice
    result=run([os.environ['COMSPEC'],'/d','/c','更新助手.cmd'],cwd=check,
        input=(str(target)+'\r\n\r\n').encode('ascii'),capture_output=True,timeout=150,
        env={**os.environ,'LOCALAPPDATA':str(config)},creationflags=0x08000000)
    if result.returncode:
        raise RuntimeError((result.stdout+result.stderr).decode('utf8','replace')[-480:])
    settings=json.loads((config/'PersonalTkAssistant/Test-0.2.118.33.json').read_text('utf-8-sig'))
    assert Path(settings['InstallPath'])==target
    assert not settings.get('SharedFolder')
    backups=list(practice.glob('dist.backup-*'))
    assert len(backups)==1 and backups[0].name.startswith('dist.backup-0.2.118.32-')
    compare(backups[0],old)
    compare(target,addon)
    return backups[0]
compare(target,old)
first=update()
assert first==update()
print('PASS distributed CMD twice. R32 backup and R33 install byte-identical to the respective 310-file ZIPs. Settings isolated.')
