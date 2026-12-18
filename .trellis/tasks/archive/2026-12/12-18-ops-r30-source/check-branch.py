"""Create a disposable unversioned sibling for the reference-based tests."""
from pathlib import Path
from zipfile import ZipFile
from io import BytesIO
from shutil import copytree
from subprocess import check_output
from tempfile import mkdtemp
from hashlib import sha256

root=Path.cwd().resolve()
def git(*args):
    return check_output(['git',*args],cwd=root)

branch='codex/operations-workbench-r30'
ref=git('rev-parse',branch).strip().decode()
assert ref=='ec815c511bc8870db085d776bf0b491858fc0f79'
assert git('show','-s','--format=%P',ref).decode().split()==[
    'f46b921596e4c3247b718a559233ab0a49b1cd8c','5075e9f6e5566faed4796a714dc854457835d6dd']
assert not git('diff','--name-only','d2fb69a75d8a50fd769a8537437252433d626706',ref,'--','src')
assert not git('diff','--name-only','f46b921',ref,'--','operations-service')
assert (root.parent/'tk-aurora-analysis').is_dir()
assert (root.parent/'tk-aurora-3.3.2-audit/recovered').is_dir()
area=Path(mkdtemp(prefix='verify-xg-r30-',dir=root.parent))
assert area.parent==root.parent and area.resolve()==area
with ZipFile(BytesIO(git('archive','--format=zip',ref,'src','tests','tools','operations-service','package.json','README.md','CHANGELOG.md','notes'))) as archive:
    assert archive.testzip() is None
    assert all((area/n).resolve().is_relative_to(area) for n in archive.namelist())
    archive.extractall(area)
# Both opportunity parity tests require this public 54-type fixture.
reference='.trellis/tasks/11-24-business-parity-audit/research/0.2.37-opportunity-config.json'
assert git('rev-parse',ref+':'+reference).strip()==b'8ce46730ea3514be96a893bfd21d9887d821d7cc'
(area/reference).parent.mkdir(parents=True,exist_ok=True)
(area/reference).write_bytes(git('show',ref+':'+reference))
for folder in ['operations-service/node_modules','node_modules/playwright-core']:
    copytree(root/folder,area/folder)
kit=root/'reports/ops-1218-integrated/joint1/星轨-0.2.118.30-运营中心与商品工作台-整合测试包.zip'
assert sha256(kit.read_bytes()).hexdigest()=='48088d8ba117d305f7417ff05b6c14e1418beffb04bcd93fc82bd3c2baf4a7f1'
with ZipFile(kit) as z:
    for name in ['server.mjs','web-products.js','preview-catalog.mjs','preview-integrated.mjs']:
        entry='operations-service/'+name
        assert z.read('Xinggui/程序/preview/'+entry).rstrip(b'\n')==(area/entry).read_bytes().rstrip(b'\n')
    with ZipFile(BytesIO(z.read('Xinggui/程序/TK-assistant-latest.zip'))) as addon:
        assert len(addon.namelist())==310 and addon.testzip() is None
        for name in addon.namelist():
            data=addon.read(name)
            assert data==z.read('Xinggui/星轨插件/'+name[5:])
            path=area/'src'/name[5:]
            if path.is_file():
                source=path.read_bytes()
                if name in ('dist/app.js','dist/manifest.json'):
                    source=source.replace(b'0.2.118',b'0.2.118.30')
                assert data==source,name
print(area.name)
