// Copy only the verified, unpacked release files and the named local tests.
// Run from reports/ops-1218-r29 in the checkout that built R29.
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,copyFile,cp,readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const here=fileURLToPath(new URL('.',import.meta.url));
const root=path.resolve(here,'../..');
const release=path.resolve(root,'reports/ops-1218-r29/check');
const packed=path.join(release,'Xinggui-R29');
const preview=path.join(packed,'preview');
const extension=path.join(release,'manual','dist');
const target=await mkdtemp(path.join(here,'pair-r29-'));
const bytes=async file=>createHash('sha256').update(await readFile(file)).digest('hex');
const sums = await readFile(path.join(here,'SHA256SUMS.txt'),'utf8');
assert.equal(await bytes(path.join(packed,'TK-assistant-latest.zip')),sums.match(/^([0-9a-f]{64})  TK-assistant-latest.zip$/m)?.[1]);
assert.equal(JSON.parse(await readFile(path.join(extension,'manifest.json'),'utf8')).version,'0.2.118.29');
const dup=async(from,to)=>{
  await cp(from,to,{recursive:true,force:false,errorOnExist:true});
  const files=await readdir(from,{recursive:true,withFileTypes:true});
  let count=0;
  for(const item of files){
    if(item.isDirectory())continue;
    assert.ok(item.isFile());
    const file=path.relative(from,path.join(item.parentPath,item.name));
    assert.equal(await bytes(path.join(from,file)),await bytes(path.join(to,file)),file);
    count++;
  }
  return count;
};
const count=await dup(extension,path.join(target,'src'));
assert.equal(count,297);
const server=await dup(path.join(preview,'operations-service'),path.join(target,'operations-service'));
for(const name of await readdir(path.join(preview,'src'))) {
  assert.equal(await bytes(path.join(preview,'src',name)),await bytes(path.join(target,'src',name)),name);
}
await copyFile(path.join(preview,'package.json'),path.join(target,'package.json'));
await copyFile(path.join(extension,'CHANGELOG.md'),path.join(target,'CHANGELOG.md'));
await mkdir(path.join(target,'tests'));
await mkdir(path.join(target,'reports'));
for(const script of ['browser-runtime','operations-five-profiles','operations-binding.test','operations-sync.test','operations-health-paired','operations-health-workbook','operations-selection-quotes',
  'operations-disconnect-read.test','operations-product-catalog.test','operations-finance-read.test','operations-sample-sheet.test',
  'operations-summary-read.test','operations-summary-service.test','operations-summary-sync.test','operations-read-tools.test',
  ...['seller','website','badges','limits','partial','markers','silent'].map(v=>'operations-commerce-'+v)]){
  const file=path.join('tests',script+'.mjs');
  await copyFile(path.join(root,file),path.join(target,file));
}
await copyFile(path.join(root,'operations-service','acceptance.mjs'),path.join(target,'operations-service','acceptance.mjs'));
// The local --advice case supplies a synthetic penalty list. The three
// launchers never enable this fixture and do not ship its test adapter.
const sample='operations-service/penalty-samples.mjs';
await copyFile(path.join(here,'build',sample),path.join(target,sample));
for(const scenario of ['natural','commerce','fixture','product-preflight','history','grants','concurrency','sessions','session-writes','penalty','sheets','selection']){
  const file=path.join('operations-service','acceptance-'+scenario+'.mjs');
  await copyFile(path.join(root,file),path.join(target,file));
}
console.log(path.basename(target),count,server);
