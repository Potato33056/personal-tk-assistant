"""Offline boot test. Never connect to the active LAN service."""
from pathlib import Path
from zipfile import ZipFile
from tempfile import TemporaryDirectory
from hashlib import sha256
import json,subprocess,os
root=Path(__file__).resolve().parent
with ZipFile(root/'星轨-R32-双机定时-单独解压.zip') as z, TemporaryDirectory(dir=root,prefix='测试 有空格-') as d:
    assert all(name.startswith('XG32/') and '..' not in name.split('/') and ':' not in name and '\\' not in name for name in z.namelist())
    z.extractall(d)
    kit=Path(d)/'XG32'
    for name in ['side.mjs','fixture.mjs','modules.json','routes.mjs','dial.mjs']:
        assert (kit/name).read_bytes()==(root.parent/name).read_bytes()
    for name in ['pinned.pem','peers.json']:
        assert (kit/name).read_bytes()==(root.parent/'pair'/name).read_bytes()
    js="""import {checkFiles} from './start.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from './node_modules/playwright-core/index.mjs';
import {runSide} from './side.mjs';
import {pair} from './dial.mjs';
const key=JSON.parse(readFileSync('package-check.json','utf8'));
assert.equal(await checkFiles('.','.',key,true),'ok');
assert.equal(await checkFiles('.','.',key,false),'04');
assert.equal(typeof chromium.launchPersistentContext,'function');
assert.equal(typeof runSide,'function');
assert.equal(typeof pair,'function');
console.log('310 files, Node, Playwright, simulation imports, host rejected without pairing.');
"""
    subprocess.run([kit/'node/node.exe','--input-type=module','-e',js],cwd=kit,check=True)
    r=subprocess.run([os.environ['COMSPEC'],'/d','/c','启动.cmd'],cwd=kit,input=b'\r\n',stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=25)
    out=r.stdout.decode('utf8',errors='replace')
    assert '检查 04' in out and '请输入' not in out and r.returncode==1,(r.returncode,out[:250])
    print('Unzipped launcher works from a path with spaces and Chinese. No network or browser used.')
