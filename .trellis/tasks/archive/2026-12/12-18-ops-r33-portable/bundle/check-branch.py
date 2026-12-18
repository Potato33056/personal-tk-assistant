"""Prepare an isolated R33 sibling checkout for baseline comparisons."""
from pathlib import Path
from zipfile import ZipFile
from io import BytesIO
from shutil import copytree
from subprocess import check_output
from tempfile import mkdtemp
from hashlib import sha256
import json

root=Path.cwd().resolve()
here=Path(__file__).resolve().parent
def git(*args):
    return check_output(['git',*args],cwd=root)

m=json.loads((here/'source.json').read_text(encoding='utf8'))
ref=git('rev-parse','codex/operations-workbench-r33').strip().decode()
assert ref==m['commit']=='870d9a2f4b397499e3cc539cc085db24b55283ef'
assert git('show','-s','--format=%T %P',ref).decode().split()==[m['tree'],m['ops'],m['product']]
assert not git('diff','--name-only',m['ops'],ref,'--','operations-service')
assert (root.parent/'tk-aurora-analysis').is_dir()
assert (root.parent/'tk-aurora-3.3.2-audit/recovered').is_dir()
reference='.trellis/tasks/11-24-business-parity-audit/research/0.2.37-opportunity-config.json'
assert git('rev-parse',ref+':'+reference).strip()==b'8ce46730ea3514be96a893bfd21d9887d821d7cc'
area=Path(mkdtemp(prefix='verify-xg-r33-',dir=root.parent))
assert area.parent==root.parent and area.resolve()==area
with ZipFile(BytesIO(git('archive','--format=zip',ref,'src','tests','tools','operations-service',
                       'package.json','README.md','CHANGELOG.md','notes',reference))) as archive:
    assert archive.testzip() is None
    assert all((area/n).resolve().is_relative_to(area) for n in archive.namelist())
    archive.extractall(area)
assert (area/reference).is_file()
for folder in ['operations-service/node_modules','node_modules/playwright-core']:
    copytree(root/folder,area/folder)
data=(here/'addon.zip').read_bytes()
assert sha256(data).hexdigest()==m['extension_sha256']
with ZipFile(BytesIO(data)) as addon:
    assert len(addon.namelist())==m['extension_files'] and addon.testzip() is None
    for name in addon.namelist():
        data=addon.read(name)
        assert data==(here/'combined'/name).read_bytes()
        src=area/'src'/name[5:]
        if src.is_file():
            source=src.read_bytes()
            if name in ('dist/app.js','dist/manifest.json'):
                source=source.replace(b'0.2.118',b'0.2.118.33')
            assert data==source,name
print(area.name)
