"""Build the verified offline package from an isolated source tree and the fixed runtime."""
from runtime import digest,here,root,runtime,program,write,text,check,repo
from zipfile import ZipFile
from subprocess import check_output
from pathlib import Path
from io import BytesIO
from shutil import copyfile
import re,json,sys

def meta(file):
    return (here/file).read_text('utf8').strip()
def git(*args):
    return check_output(['git',*args],cwd=repo)
def check_links(name,data):
    if not name.endswith(('.js','.mjs','.json','.cmd','.txt','.ps1','.html','.css')):return
    assert b'PRIVATE KEY-----' not in data,name
    if b'192.168.' in data:
        assert name==root+'程序/preview/operations-service/node_modules/pg-types/test/types.js'
        assert data.count(b'192.168.')==4
    for addr in re.findall(rb'https?://((?:\d{1,3}\.){3}\d{1,3})',data):
        assert addr.startswith(b'127.'),name

m=json.loads(meta('source.json'))
assert m['product']=='3b73108b54036636eef88c04487b9e398c6ec4fa'
assert m['tree']=='86a89410aaea371b032c2943af900150a2ab790f'
assert m['commit']=='870d9a2f4b397499e3cc539cc085db24b55283ef'
assert git('show','-s','--format=%T %P',m['commit']).decode().split()==[m['tree'],m['ops'],m['product']]
assert git('merge-tree','--write-tree',m['ops'],m['product']).decode().strip()==m['tree']
assert digest(runtime.read_bytes())=='3c8c21401c3e67bc0c7e2cf0d7664b64a6d347047ea46860dcee053306861de8'
addon=(here/'addon.zip').read_bytes()
assert digest(addon)==m['extension_sha256']=='3899336e8e8f7f74c2cedcc329a25ba7553bd0e3a6fdd3bdb6d5f5ad78ac964e'
assert (here/'extension/TK-assistant-latest.zip').read_bytes()==addon
progress=repo/'reports/ops-progress'/m['ops'][:7]/'星轨-206项进度对照.html'
assert progress.is_file() and 'R32' in progress.read_text('utf8') and m['ops'][:7] in progress.read_text('utf8')
items={
  '启动星轨.cmd':text(meta('launch.cmd'),False),
  '使用说明.txt':text(meta('guide.txt')),
  '旧订单三步图解.html':(meta('guide.html')+'\n').encode(),
  '旧订单匹配练习.html':(here/'practice'/'旧订单匹配练习.html').read_bytes(),
  '程序/更新与回退.txt':text(meta('update.txt')),
  '程序/quick.mjs':(meta('quick.mjs')+'\n').encode(),
  '程序/TK-assistant-latest.zip':addon,
  '进度/星轨-206项进度对照.html':progress.read_bytes(),
  '进度/星轨-206项核对表.xlsx':git('show',m['ops']+':notes/operations-inventory.xlsx'),
  '进度/未结事项.txt':text(git('show',m['ops']+':notes/operations-open.md').decode('utf8'))
}
assert b'18455' in items['程序/quick.mjs']
assert b'operationsLoginPreferences' in items['程序/quick.mjs']
exercise=json.loads((here/'practice'/'exercise.json').read_text('utf8'))
assert len(exercise['result'])==8 and exercise['errors']==exercise['stray']==[]
assert all('suffix' in case['checked'] for case in exercise['result'])
for name in ['01-before-match','02-matched','03-saved']:
    data=(here/'shots'/(name+'.png')).read_bytes()
    assert data[:8]==b'\x89PNG\r\n\x1a\n'
    assert int.from_bytes(data[16:20])==1560 and int.from_bytes(data[20:24])==1000
    key='程序/演示/'+name+'.png'
    assert key in meta('guide.html')
    items[key]=data
with ZipFile(BytesIO(addon)) as z:
    assert z.testzip() is None and len(z.namelist())==m['extension_files']
    for path in z.namelist():
        assert path.startswith('dist/') and z.read(path)==(here/'combined'/path).read_bytes(),path
        items['星轨插件/'+path[5:]]=z.read(path)
assert json.loads(items['星轨插件/manifest.json'])['version']=='0.2.118.33'
for name in ('duohong-desk.js','duohong-desk-session.js','duohong-native-orders.js','duohong-bridge.js','duohong-model-page.js','duohong-sku.js','duohong-order-flow.js','duohong-desk-view.js','duohong-desk-panels.js'):
    assert items['星轨插件/'+name]==git('show',m['product']+':src/'+name)
for name in ('operations-model.js','operations-product-sync.js','operations-workspace.js','operations-finance-values.js','operations-infringement-result.js','tk-infringement.js'):
    assert items['星轨插件/'+name]==git('show',m['ops']+':src/'+name)

tag=sys.argv[1]
assert re.fullmatch('[a-z0-9-]{1,20}',tag)
out=here/tag
out.mkdir(exist_ok=False)
target=out/'星轨-0.2.118.33-运营中心与新版商品工作台-离线体验包.zip'
copyfile(runtime,target)
with ZipFile(target,'a') as z:
    for name,data in items.items():write(z,name,data)
with ZipFile(target) as z:
    check(z)
    assert len(z.namelist())==1045+len(items)
    assert z.read(root+program+'tools/extension-update.ps1').replace(b'\r\n',b'\n')==git('show',m['ops']+':tools/extension-update.ps1').replace(b'\r\n',b'\n')
    assert b'0.2.118.33' in z.read(root+program+'更新助手.cmd')
    for name in ['web-selection-menus.js','web-selection.js','product-risk.mjs','web-filters.js','server.mjs']:
        assert z.read(root+program+'preview/operations-service/'+name)==git('show',m['ops']+':operations-service/'+name)
    assert all(z.read(root+n)==d for n,d in items.items())
    for p in ['chrome-win64/chrome.exe','preview/node/node.exe','node_modules/playwright-core/index.mjs','更新助手.cmd','单独启动运营中心.cmd']:
        assert root+program+p in z.namelist()
    for name in z.namelist():
        if not name.startswith(root+'程序/chrome-win64/') and not name.startswith(root+'程序/node_modules/'):
            check_links(name,z.read(name))
    if tag=='joint2':
        original=here/'joint1'/target.name
        with original.open('rb') as a,target.open('rb') as b:
            for block in iter(lambda:a.read(1024*1024),b''):
                assert block==b.read(len(block))
            assert b.read(1)==b''
        print('Second assembly byte-identical to joint1')
    else:
        z.extractall(out/'check')
        for key in z.namelist():
            assert z.read(key)==(out/'check'/key).read_bytes(),key
    print(len(z.namelist()),'files, longest path',max(map(len,z.namelist())),flush=True)
checksum=digest(target.read_bytes())
(out/'SHA256SUMS.txt').write_text(checksum+'  '+target.name+'\n'+m['extension_sha256']+'  Xinggui/程序/TK-assistant-latest.zip\n','utf8')
print(target.name,checksum,target.stat().st_size,flush=True)
