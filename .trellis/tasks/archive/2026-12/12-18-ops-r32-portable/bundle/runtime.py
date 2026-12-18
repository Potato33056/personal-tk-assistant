"""R32 offline runtime for a Windows x64 simulation. Never package an installed browser profile."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from hashlib import sha256
import json,re

here=Path(__file__).resolve().parent
repo=here.parents[1]
reports=repo/'reports'
root='Xinggui/'
program='程序/'
prior=reports/'ops-1218-integrated/joint1/星轨-0.2.118.30-运营中心与商品工作台-整合测试包.zip'
browser=reports/'tooling/chrome-win64.zip'
module=repo/'node_modules/playwright-core'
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

def make():
    assert digest(prior.read_bytes())=='48088d8ba117d305f7417ff05b6c14e1418beffb04bcd93fc82bd3c2baf4a7f1'
    assert digest(browser.read_bytes())=='6a8ad290952cc612c7777ffb3eb62f345539a2a1a8d440cfac190c6d36b34d2c'
    assert json.loads((module/'package.json').read_text('utf8'))['version']=='1.65.1'
    assert (module/'index.mjs').is_file()
    assert not module.is_symlink()
    with ZipFile(runtime,'x') as out, ZipFile(prior) as old, ZipFile(browser) as chrome:
        assert old.testzip() is None and chrome.testzip() is None
        for key in old.namelist():
            if not key.startswith(root+program):continue
            name=key[len(root):]
            if name=='程序/TK-assistant-latest.zip' or name=='程序/更新与回退.txt': continue
            data=old.read(key)
            if name=='程序/更新助手.cmd':
                assert data.count(b'0.2.118.30')==1
                data=data.replace(b'0.2.118.30',b'0.2.118.32')
            if name.startswith('程序/构建时记录/'):
                name=name.replace('程序/构建时记录/','程序/历史资料/R29/')
            if name in ['程序/preview/operations-service/preview-catalog.mjs','程序/preview/operations-service/preview-integrated.mjs']:
                assert data.count(b'18450') in (1,2)
                data=data.replace(b'18450',b'18453')
            write(out,name,data)
        script=old.read(root+'启动星轨.cmd').decode('utf8')
        assert script.count('%~dp0程序\\preview')==1
        write(out,program+'单独启动运营中心.cmd',text(script.replace('%~dp0程序\\preview','%~dp0preview'),False))
        for item in chrome.infolist():
            if item.is_dir():continue
            assert item.filename.startswith('chrome-win64/')
            content=chrome.read(item)
            if item.filename in ['chrome-win64/chrome.exe','chrome-win64/chrome.dll']:
                assert digest(content)==digest((reports/'tooling'/item.filename).read_bytes())
            write(out,program+item.filename,content)
        for p in sorted(module.rglob('*')):
            assert not p.is_symlink() and p.resolve().is_relative_to(module.resolve())
            if p.is_file():write(out,program+'node_modules/playwright-core/'+p.relative_to(module).as_posix(),p.read_bytes())
    with ZipFile(runtime) as z:
        check(z)
        print('runtime',len(z.namelist()),runtime.stat().st_size,digest(runtime.read_bytes()))

if __name__=='__main__':make()
