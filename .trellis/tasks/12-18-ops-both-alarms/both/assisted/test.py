from pathlib import Path
from zipfile import ZipFile
from tempfile import TemporaryDirectory
import subprocess,json
root=Path(__file__).resolve().parent
with TemporaryDirectory(dir=root,prefix="audit-") as temp:
    tmp=Path(temp)
    def unpack(archive,files=None):
        with ZipFile(archive) as z:
            for item in files or z.namelist():
                assert not item.startswith('/') and '..' not in item and ':' not in item and '\\' not in item
                z.extract(item,tmp)
    unpack(root/'星轨-检查并启动.zip')
    unpack(root.parent/'星轨-R32-双机定时-第二台.zip')
    src=json.loads((tmp/'XG32-clock/modules.json').read_text('utf8'))
    unpack(root.parents[1]/'ops-1218-r29/lan/星轨-R29-局域网联测-第二台.zip',[
        'XG29/runner/src/'+f for (f,h,c) in src if not c]+['XG29/node/node.exe','XG29/runner/reports/tooling/chrome-win64/chrome.exe','XG29/node_modules/playwright-core/index.mjs'])
    js="""import {checkFiles} from './XG32-check/check.mjs';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const keys=JSON.parse(readFileSync('XG32-check/package-check.json','utf8'));
const check=(prior='XG29',box='XG32-clock',hash=keys,local=true)=>checkFiles(prior,box,hash,local);
assert.equal(await check(),'ok');
assert.equal(await check('missing'),'01');assert.equal(await check(undefined,'missing'),'02');
assert.equal(await check(undefined,undefined,{...keys,'modules.json':'broken'}),'02');
assert.equal(await check(undefined,undefined,keys,false),'04');
console.log('Offline only: 310 files, missing files, invalid package, wrong PC all checked.');
"""
    subprocess.run(['node','--input-type=module','-e',js],cwd=tmp,check=True)
    assert (tmp/'XG32-check/检查并启动.cmd').read_bytes().count(b'\r\n')>20
