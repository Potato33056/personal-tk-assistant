"""R33 offline runtime for a Windows x64 simulation. Never package an installed browser profile."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from hashlib import sha256
from io import BytesIO
from subprocess import check_output
import json,re

here=Path(__file__).resolve().parent
repo=here.parents[1]
reports=repo/'reports'
root='Xinggui/'
program='程序/'
prior=reports/'ops-1218-r32/runtime.zip'
runtime=here/'runtime.zip'
def digest(data):
    return sha256(data).hexdigest()

def safe(path):
    assert path and not set(path) & set('\\:') and not set(path.split('/')) & {'','.','..'},path
    assert not re.search(r'(?i)(^|/)(\.git|\.npmrc|\.env|profiles?|Default|logs?|User Data|Login Data|Cookies|Local State|History|联测码|本机模拟数据|登录资料|private-[^/]*)(/|$)|\.(pfx|pem|key|log|sqlite|db|bak|dump)$',path),path

def write(z,name,data):
    safe(name)
    info=ZipInfo(root+name,(2026,12,18,12,0,0))
    info.create_system=0
    z.writestr(info,data,compress_type=ZIP_DEFLATED,compresslevel=3)

def text(s,bom=True):
    return (s.strip().replace('\r\n','\n').replace('\n','\r\n')+'\r\n').encode('utf-8-sig' if bom else 'utf-8')

def check(z):
    names=z.namelist()
    assert len(names)==len(set(p.casefold() for p in names))
    for key in names:
        safe(key)
        assert key.startswith(root) and len(key)<184,key
    assert z.testzip() is None

def git(*args):
    return check_output(['git',*args],cwd=repo)

def make():
    # Reuse only the archived runtime dependencies. Every shipped service
    # file is re-read from the pinned tree, including shared extension modules.
    assert digest(prior.read_bytes())=='79c9fca9d74a3b0b97a9fc64fd6745f607c6c323d9aaa8160dad431e5cc841a3'
    meta=json.loads((here/'source.json').read_text('utf8'))
    assert git('show','-s','--format=%T %P',meta['commit']).decode().split()==[meta['tree'],meta['ops'],meta['product']]
    sources=BytesIO(git('archive','--format=zip',meta['tree'],'operations-service','src'))
    prefix=program+'preview/'
    shipped=set()
    def preview(src,data):
        if src in ['operations-service/preview-catalog.mjs','operations-service/preview-integrated.mjs']:
            assert data.count(b'18450') in (1,2)
            data=data.replace(b'18450',b'18455')
        return data
    with ZipFile(runtime,'x') as out, ZipFile(prior) as old, ZipFile(sources) as tree:
        check(old)
        assert tree.testzip() is None
        expected={k for k in tree.namelist() if k.startswith('operations-service/') and k.count('/')==1
            and not k.endswith('/') and not k.startswith('operations-service/acceptance') and k!='operations-service/penalty-samples.mjs'}
        for key in old.namelist():
            assert key.startswith(root+program)
            name=key[len(root):]
            data=old.read(key)
            if name=='程序/更新助手.cmd':
                assert data.count(b'0.2.118.32')==1
                data=data.replace(b'0.2.118.32',b'0.2.118.33')
            if name.startswith((prefix+'src/',prefix+'operations-service/')) and '/node_modules/' not in name:
                src=name[len(prefix):]
                if src!='operations-service/start-preview.mjs':
                    data=preview(src,tree.read(src))
                    shipped.add(src)
            write(out,name,data)
        assert expected-shipped=={'operations-service/web-selection-menus.js'},expected-shipped
        for src in sorted(expected-shipped):
            write(out,prefix+src,tree.read(src))
            shipped.add(src)
        assert 'src/operations-infringement-result.js' in shipped
        assert 'operations-service/product-risk.mjs' in shipped
    with ZipFile(runtime) as z,ZipFile(sources) as tree:
        check(z)
        for src in shipped:
            assert z.read(root+prefix+src)==preview(src,tree.read(src)),src
        assert len(z.namelist())==1045
        print('Verified staged service and shared modules',len(shipped))
        print('runtime',len(z.namelist()),runtime.stat().st_size,digest(runtime.read_bytes()))

if __name__=='__main__':make()
