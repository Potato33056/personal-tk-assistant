// Keep the upstream sources out of the bundle. Adapt only the path in two local test copies.
import {readFile,writeFile,access,mkdtemp} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const here=fileURLToPath(new URL('.',import.meta.url));
const folder=process.argv[2];
assert.match(folder,/^pair-r29-[A-Za-z0-9]{6}$/);
const sample=path.join(here,folder);
const original=new URL('../../../tk-aurora-3.3.2-audit/recovered/',import.meta.url);
for(const name of ['project/common/pluginShopSummary__background__bK9pW.js','readable/static/background/index.js'])
  await access(new URL(name,original));
const suite=await mkdtemp(path.join(sample,'parity-'));
const cases=[];
for(const name of ['operations-finance-read','operations-summary-read']){
  const file=name+'.test.mjs';
  const text=await readFile(path.join(sample,'tests',file),'utf8');
  assert.equal(text,await readFile(path.resolve(here,'../../tests',file),'utf8'));
  const prefix='../../tk-aurora-3.3.2-audit/recovered/';
  assert.equal(text.split(prefix).length,2);
  const inSuite=path.join(suite,file);
  await writeFile(inSuite,text.replace(prefix,()=>original.href),{flag:'wx'});
  cases.push(inSuite);
}
const result=spawnSync(process.execPath,['--test','--test-reporter=spec',...cases],{
  windowsHide:true,encoding:'utf8',env:{...process.env,NO_COLOR:'1'}
});
process.stdout.write(result.stdout||'');
process.stderr.write(result.stderr||'');
assert.equal(result.status,0);
assert.match(result.stdout,/skipped 0\b/);
assert.match(result.stdout,/fail 0\b/);
