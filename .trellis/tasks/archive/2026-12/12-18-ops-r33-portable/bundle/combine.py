"""Prepare a clean source snapshot of the two verified branches. No checkout is touched."""
from runtime import here,repo,digest,safe
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
from io import BytesIO
from pathlib import Path
from subprocess import check_output, run
import json,sys,shutil,re

def git(*args):
    return check_output(['git',*args],cwd=repo)
def oid(ref):
    return git('rev-parse',ref).decode().strip()
ops,product=sys.argv[1:3]
for rev in (ops,product):
    assert re.fullmatch('[0-9a-f]{40}',rev) and oid(rev+'^{commit}')==rev
prior='eb8298163b9650d8134b475ad347afcdb4637a4a'
commit='870d9a2f4b397499e3cc539cc085db24b55283ef'
assert product=='3b73108b54036636eef88c04487b9e398c6ec4fa' and ops=='36abbce05fbe709d1fea3c400d14be72262950a7'
assert prior!=product and not git('merge-base','--is-ancestor',prior,product)
assert not git('merge-base','--is-ancestor','f3e28fc8b6acf682e6f92f82ca50452ad53badab',ops)
assert not git('diff','--name-only','4292150',product,'--','src','tests','tools','operations-service')
tree=git('merge-tree','--write-tree',ops,product).decode().strip()
assert re.fullmatch('[0-9a-f]{40}',tree)
base=git('merge-base',ops,product).decode().strip()
assert base.startswith('782614e')
def names(a,b):
    return set(git('diff','--name-only',a,b,'--','src','tests','tools','operations-service').decode().splitlines())
left,right=names(base,ops),names(base,product)
assert not left & right
assert names(ops,tree)==right and names(product,tree)==left
assert not git('diff','--name-only',product,tree,'--',*sorted(right))
assert not git('diff','--name-only',ops,tree,'--',*sorted(left))
changed=names(prior,product)
assert {path for path in changed if path.startswith('src/')}=={
    'src/duohong-bridge.js','src/duohong-desk-panels.js','src/duohong-desk-session.js','src/duohong-desk-view.js',
    'src/duohong-desk.css','src/duohong-desk.js','src/duohong-model-page.js','src/duohong-order-flow.js','src/manifest.json'}
assert len(changed)==12 and 'tests/duohong-page-match.test.mjs' in changed
assert tree=='86a89410aaea371b032c2943af900150a2ab790f'
assert git('show','-s','--format=%T %P',commit).decode().split()==[tree,ops,product]
out=here/'combined'
out.mkdir(exist_ok=False)
with ZipFile(BytesIO(git('archive','--format=zip',tree,'src','tools','tests','notes','CHANGELOG.md','package.json','README.md','operations-service'))) as source:
    assert source.testzip() is None
    for name in source.namelist():safe(name.rstrip('/'))
    source.extractall(out)
for name in ('app.js','manifest.json'):
    file=out/'src'/name
    raw=file.read_bytes()
    assert raw.count(b'0.2.118')==1
    file.write_bytes(raw.replace(b'0.2.118',b'0.2.118.33'))
run(['node','tools/build.mjs'],cwd=out,check=True)
dist=out/'dist'
assert json.loads((dist/'manifest.json').read_text('utf8'))['version']=='0.2.118.33'
assert "const packagedOrigin = '';" in (dist/'operations-workspace.js').read_text('utf8')
assert (out/'src/duohong-native-orders.js').read_bytes()==git('show',product+':src/duohong-native-orders.js')
for key in changed:
    if key.startswith('src/') and (out/key).is_file():
        assert (dist/key[4:]).read_bytes()==(out/key).read_bytes(),key
files=sorted(p for p in dist.rglob('*') if p.is_file())
addon=here/'addon.zip'
with ZipFile(addon,'x',ZIP_DEFLATED,compresslevel=6) as z:
    for file in files:
        name=file.relative_to(out).as_posix()
        safe(name)
        assert file.resolve().is_relative_to(dist.resolve()) and not file.is_symlink()
        data=file.read_bytes()
        src=out/'src'/name[5:]
        if src.is_file():assert data==src.read_bytes(),name
        zi=ZipInfo(name,(2026,12,18,12,0,0))
        zi.create_system=0
        z.writestr(zi,data,compress_type=ZIP_DEFLATED,compresslevel=6)
with ZipFile(addon) as z:
    assert z.testzip() is None and len(z.namelist())==len(files)
    for name in z.namelist():
        assert z.read(name)==(out/name).read_bytes()
result=dict(ops=ops,product=product,base=base,tree=tree,commit=commit,left=len(left),right=len(right),delta=sorted(changed),
            extension_files=len(files),extension_sha256=digest(addon.read_bytes()))
(here/'source.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n','utf8')
print(result)
shutil.copytree(repo/'operations-service/node_modules',out/'operations-service/node_modules')
