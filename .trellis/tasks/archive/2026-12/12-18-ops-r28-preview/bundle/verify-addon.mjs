// Exercise the unpacked extension assets with the same controlled merchant
// transports as the source checks. The test modules still live in tests/.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,cp,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {testChromeExecutable} from '../../tests/browser-runtime.mjs';
const base=fileURLToPath(new URL('./check/',import.meta.url));
const root=path.resolve(base,'../../..');
const cwd=await mkdtemp(path.join(base,'unpacked-addon-'));
const source=path.join(base,'manual','dist');
const copy=path.join(cwd,'src');
await cp(source,copy,{recursive:true,force:false,errorOnExist:true});
const files=await readdir(source,{recursive:true,withFileTypes:true});
for(const entry of files){
  if(entry.isDirectory())continue;
  assert.ok(entry.isFile());
  const name=path.relative(source,path.join(entry.parentPath,entry.name));
  assert.ok((await readFile(path.join(copy,name))).equals(await readFile(path.join(source,name))),name);
}
assert.equal(JSON.parse(await readFile(path.join(copy,'manifest.json'),'utf8')).version,'0.2.118.28');
const env={...process.env,TK_TEST_CHROME:testChromeExecutable(path.join(root,'reports'))};
console.log('Unpacked extension copy verified at',cwd);
for(const name of ['operations-health','tk-products','operations-dashboard','tk-health']){
  const script=path.join(root,'tests',name+'-ui-smoke.mjs');
  const check=spawnSync(process.execPath,[script,name==='operations-dashboard'?'src':'--source'],{
    cwd,env,windowsHide:true,timeout:300000,encoding:'utf8'
  });
  if(check.status!==0)console.error(check.error,check.stderr,check.stdout);
  assert.equal(check.status,0,name);
  console.log('Passed',name);
}
