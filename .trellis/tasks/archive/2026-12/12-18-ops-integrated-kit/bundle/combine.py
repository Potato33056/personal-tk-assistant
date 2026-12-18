from pathlib import Path
import subprocess, zipfile, io, json, hashlib, os
here=Path(__file__).resolve().parent
repo=here.parents[1]
ops='2f35fe932773ef85bfe305223f182cb109559ac6'
product='5075e9f6e5566faed4796a714dc854457835d6dd'
def git(*args):
    return subprocess.check_output(['git',*args],cwd=repo)
tree=git('merge-tree','--write-tree',ops,product).decode().strip()
assert tree=='d2fb69a75d8a50fd769a8537437252433d626706'
common=git('merge-base',ops,product).decode().strip()
assert common.startswith('782614e')
def edits(a,b):return set(git('diff','--name-only',a,b,'--','src','tests','tools').decode().splitlines())
left,right=edits(common,ops),edits(common,product)
assert not left & right
assert edits(ops,tree)==right and edits(product,tree)==left
print('Tree',tree,'base',common,'ops',len(left),'product',len(right))
out=here/'combined'
out.mkdir(exist_ok=False)
with zipfile.ZipFile(io.BytesIO(git('archive','--format=zip',tree,'src','tools','tests','notes','CHANGELOG.md','package.json','README.md','operations-service'))) as z:
    assert z.testzip() is None
    z.extractall(out)
for p in sorted(right):
    assert (out/p).read_bytes()==git('show',product+':'+p)
for p in sorted(left):
    if p.startswith('src/') and (out/p).is_file():assert (out/p).read_bytes()==git('show',ops+':'+p)
for filename in ['manifest.json','app.js']:
    f=out/'src'/filename
    assert f.read_bytes().count(b'0.2.118')==1
    f.write_bytes(f.read_bytes().replace(b'0.2.118',b'0.2.118.30'))
subprocess.run(['node','tools/build.mjs'],cwd=out,check=True)
dist=out/'dist'
p=json.loads((dist/'manifest.json').read_text('utf8'))
assert p['version']=='0.2.118.30'
assert "const packagedOrigin = '';" in (dist/'operations-workspace.js').read_text('utf8')
for p in ('duohong-native-orders.js','duohong-push-page.js','duohong-sku-data.js','duohong-desk.js','duohong-demo.png','duohong-order-flow.js','operations-finance-values.js','operations-product-sync.js','operations-bridge.js','operations-workspace.js'):
    assert (dist/p).read_bytes()==(out/'src'/p).read_bytes()
files=sorted(f for f in dist.rglob('*') if f.is_file())
with zipfile.ZipFile(here/'combined-plugin.zip','x',zipfile.ZIP_DEFLATED,compresslevel=7) as z:
    for f in files:
        k=f.relative_to(out).as_posix()
        assert not f.is_symlink()
        info=zipfile.ZipInfo(k,(2026,12,18,0,0,0))
        z.writestr(info,f.read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=7)
sha=hashlib.sha256((here/'combined-plugin.zip').read_bytes()).hexdigest()
assert sha=='80524934a25e82c84474b1c166ad76e1d01bec3543b208ccf5ee62bd18984915'
print(len(files),'files',sha)
for name in ['server.mjs','web-products.js','preview-catalog.mjs','preview-integrated.mjs']:
    (out/'operations-service'/name).write_bytes((repo/'operations-service'/name).read_bytes())
