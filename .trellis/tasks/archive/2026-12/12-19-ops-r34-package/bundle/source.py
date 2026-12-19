from pathlib import Path
from subprocess import check_output,run
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
from io import BytesIO
from hashlib import sha256
import shutil,json,sys,re,os,tempfile
here=Path(__file__).resolve().parent
repo=here.parents[1]
out=here/'combined'
refs={"ops":"d8dc4f2edbe32e55bfa7b861236877b590a78fb9","product":"3b73108b54036636eef88c04487b9e398c6ec4fa","prev":"870d9a2f4b397499e3cc539cc085db24b55283ef","tree":"e08252bebb65aee3d705d2e9fd9f0d6eaa6d82b6"}
version='0.2.118.34'
prior=repo/'reports/ops-1218-r33/extension/TK-assistant-latest.zip'
oldfiles=repo/'.trellis/tasks/archive/2026-12/12-18-ops-r33-portable/bundle'
def git(*args):
    return check_output(['git',*args],cwd=repo)
def rev(key):
    return git('rev-parse',key).decode().strip()
def digest(data):return sha256(data).hexdigest()
def safe(key):
    assert key and not set(key)&set('\\:') and not set(key.split('/'))&{'','.','..'},key
    assert not re.search(r'(?i)(^|/)(\.git|\.npmrc|\.env|profile|Default|User Data|Login Data|Cookies|Local State|History|联测码|本机模拟数据|登录资料|private-[^/]*)(/|$)|\.(pfx|pem|key|log|sqlite|db|bak|dump)$',key),key
def write(z,name,data,level=5):
    safe(name)
    zi=ZipInfo(name,(2026,12,19,12,0,0))
    zi.create_system=0
    z.writestr(zi,data,compress_type=ZIP_DEFLATED if level else 0,compresslevel=level if level else None)
def scan(z):
    assert z.testzip() is None
    assert len(z.namelist())==len({k.casefold() for k in z.namelist()})
    for k in z.namelist():safe(k)
def extract(z,path):
    assert not path.exists(),path
    scan(z)
    assert all((path/n).resolve().is_relative_to(path.resolve()) for n in z.namelist())
    z.extractall(path)
def txt(s,bom=True):
    return (s.strip().replace('\r\n','\n').replace('\n','\r\n')+'\r\n').encode('utf-8-sig' if bom else 'utf8')
def build():
    ops,product,prev,tree=(refs[k] for k in ['ops','product','prev','tree'])
    assert rev(ops+'^{commit}')==ops and rev(product+'^{commit}')==product
    assert rev(prev+'^2')==product
    assert git('merge-tree','--write-tree',ops,product).decode().strip()==tree
    assert not git('diff','--name-only','4292150',product,'--','src','tools','tests','operations-service')
    base=git('merge-base',ops,product).decode().strip()
    def changed(a,b):
        return set(git('diff','--name-only',a,b,'--','src','operations-service','tests','tools').decode().splitlines())
    left,right=changed(base,ops),changed(base,product)
    both=left&right
    print('overlap',both,flush=True)
    assert both=={'src/app.js'}
    assert changed(ops,tree)==right and changed(product,tree)==left
    assert not git('diff','--name-only',ops,tree,'--',*sorted(left-both))
    assert not git('diff','--name-only',product,tree,'--',*sorted(right-both))
    app=git('show',ops+':src/app.js')
    assert app.count(b"from './duohong-workspace.js'")==1
    assert git('show',tree+':src/app.js')==app.replace(b"from './duohong-workspace.js'",b"from './duohong-desk.js'")
    assert not git('diff','--name-only',ops,tree,'--','operations-service')
    branch='codex/operations-workbench-r34'
    if not git('branch','--list',branch):
        commit=git('commit-tree',tree,'-p',ops,'-p',product,'-m','整合运营中心和商品工作台，固定 R34 完整扩展与配套服务来源').decode().strip()
        git('branch',branch,commit)
    commit=rev(branch)
    assert git('show','-s','--format=%T %P',commit).decode().split()==[tree,ops,product]
    print('Combined',commit,'changed',len(left),len(right),flush=True)
    ref='.trellis/tasks/11-24-business-parity-audit/research/0.2.37-opportunity-config.json'
    source=here/'snapshot.zip'
    if not source.exists():
        run(['git','archive','--format=zip','--output='+str(source),commit,'src','tests','tools','package.json','README.md','CHANGELOG.md','notes','operations-service',ref],cwd=repo,check=True)
    with ZipFile(source) as z:
        assert z.testzip() is None
        for key in z.namelist():
            safe(key.rstrip('/'))
        assert z.read('src/app.js')==git('show',tree+':src/app.js')
        assert not out.exists()
        z.extractall(out)
    for name in ['app.js','manifest.json']:
        file=out/'src'/name
        raw=file.read_bytes()
        assert raw.count(b'0.2.118')==1
        file.write_bytes(raw.replace(b'0.2.118',version.encode()))
    run(['node','tools/build.mjs'],cwd=out,check=True)
    dist=out/'dist'
    assert "const packagedOrigin = '';" in (dist/'operations-workspace.js').read_text('utf8')
    files=sorted(p for p in dist.rglob('*') if p.is_file())
    addon=here/'addon.zip'
    with ZipFile(addon,'x') as z:
        for path in files:
            assert path.resolve().is_relative_to(dist.resolve()) and not path.is_symlink()
            data=path.read_bytes()
            key=path.relative_to(out).as_posix()
            original=out/'src'/key[5:]
            if original.is_file():assert data==original.read_bytes(),key
            write(z,key,data)
    assert digest(prior.read_bytes())=='3899336e8e8f7f74c2cedcc329a25ba7553bd0e3a6fdd3bdb6d5f5ad78ac964e'
    with ZipFile(addon) as z,ZipFile(prior) as old:
        scan(z)
        names=set(z.namelist())
        assert len(names)==len(files)
        assert set(old.namelist())<=names and all(k.startswith('dist/') for k in names)
        assert {'dist/tk-own-check.js','dist/tk-own-check-ui.js','dist/selection-sample.js','dist/duohong-desk.js','dist/workbench-assets/data.json'}<=names
        m=json.loads(z.read('dist/manifest.json'))
        p=json.loads(old.read('dist/manifest.json'))
        assert m['version']==version and p['version']=='0.2.118.33'
        p['version']=version
        assert p==m
        changes={n for n in names if n not in old.namelist() or z.read(n)!=old.read(n)}
        expected={'dist/'+k[4:] for k in changed(prev,tree) if k.startswith('src/')}|{'dist/manifest.json','dist/app.js'}
        if git('diff','--name-only',prev,tree,'--','CHANGELOG.md'):expected.add('dist/CHANGELOG.md')
        assert changes==expected,changes^expected
        for name in z.namelist():assert z.read(name)==(out/name).read_bytes()
        meta={**refs,'version':version,'commit':commit,'base':base,'files':len(files),'added':sorted(names-set(old.namelist())),'changes':sorted(changes),'sha256':digest(addon.read_bytes())}
        (here/'source.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n','utf8')
        print(meta,flush=True)
    shutil.copytree(repo/'operations-service/node_modules',out/'operations-service/node_modules')
if __name__=='__main__':build()
