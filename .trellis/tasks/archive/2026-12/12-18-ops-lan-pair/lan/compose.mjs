// Reuse the tested login UI, mock-only request interception and MV3 timer test.
// Build new files in the local harness. The R29 ZIP and the original tests stay unchanged.
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('.',import.meta.url));
const base=process.argv[2];
assert.match(base,/^pair-r29-[a-zA-Z0-9]{6}$/);
const verified=path.resolve(here,'..',base);
let s=await fs.readFile(path.join(verified,'operations-service/acceptance-natural.mjs'),'utf8');
function replace(before,after){
  assert.equal(s.split(before).length,2,before);
  s=s.replace(before,()=>after);
}
function cut(a,b,after){
  const start=s.indexOf(a),end=s.indexOf(b,start+a.length);
  assert.ok(start>=0&&end>start);
  s=s.slice(0,start)+after+s.slice(end);
}
s=s.slice(s.indexOf("import assert "));
s=s.slice(0,s.indexOf('async function saved()'));
replace("import {PGlite} from '@electric-sql/pglite';","");
replace("import {createOperationsService} from './server.mjs';",'');
replace("import {checkFiveProfiles} from '../tests/operations-five-profiles.mjs';",'');
cut("const natural=process.argv","const minute=",`export async function openFixture({account,devices,forward}){
const accountUI=true;
`);
cut('const account={username:',"const alarm=",`const report={events:[]};
`);
cut('async function checkpoint(','async function until(', '');
replace('Date.now()+30_000','Date.now()+90_000');
replace("base_region:region", "base_region:d.home||region");
replace('const db=new PGlite();','');
replace('if(!service){', 'if(!service||req.headers.host!==new URL(origin).host){');
replace("  service.emit('request',req,res);","  void forward(req,res);");
replace("  await fs.copyFile(path.join(root,'CHANGELOG.md'),path.join(dir,'CHANGELOG.md'));","");
replace("manifest.name='星轨 · 本机计时模拟 '+d.region;","manifest.name='星轨 · R29 独立模拟 '+d.region;");
replace('context.setDefaultTimeout(20_000);','context.setDefaultTimeout(90000);');
replace("  if(d===devices[0])await send('HEALTH',{enabled:true});","  if(d===devices[0]&&!(await send('OVERVIEW')).healthEnabled)await send('HEALTH',{enabled:true});");
replace("  const page=await visit();",`  const own=(await send('OVERVIEW')).shops.find(s=>s.region===d.region&&s.sellerId===d.id);
  const page=await visit();`);
cut("  await page.locator('#tk-personal-page-root [data-open-main]').click();","  await page.close();",`  if(!own&&!d.home){
    await page.locator('#tk-personal-page-root [data-open-main]').click();
    const frame=page.frameLocator('iframe[src*="app.html"]');
    await frame.locator('#workspace-nav [data-nav=violations]').click();
    await frame.locator('[data-ops-action=sync]').click();
    await frame.getByRole('dialog').getByRole('button',{name:'确认绑定',exact:true}).click();
    await frame.getByRole('status').filter({hasText:'当前店铺已同步，违规记录 1 条'}).waitFor();
  }else{
    await until(()=>count('read-0',d.region)>0);
    await until(async()=>Boolean((await times()).lastSentAt));
  }
`);
s+=`
await new Promise((resolve,reject)=>listener.once('error',reject).listen(0,'127.0.0.1',resolve));
origin='http://127.0.0.1:'+listener.address().port;service=true;
return {
  count, report, resume, directory, setup, until,
  async close(){
    await Promise.allSettled(contexts.map(c=>c.close()));
    listener.closeAllConnections();
    await new Promise(resolve=>listener.close(resolve));
  }
};
}
`;
const folder=path.join(here,'runner');
await fs.mkdir(path.join(folder,'tests'),{recursive:true});
await fs.mkdir(path.join(folder,'operations-service'),{recursive:true});
await fs.writeFile(path.join(folder,'package.json'),'{"type":"module","private":true}\n');
await fs.writeFile(path.join(folder,'operations-service/fixture.mjs'),s);
await fs.copyFile(path.join(verified,'tests/browser-runtime.mjs'),path.join(folder,'tests/browser-runtime.mjs'));
if(!(await fs.stat(path.join(folder,'src')).catch(()=>null))){
  await fs.cp(path.join(verified,'src'),path.join(folder,'src'),{recursive:true,errorOnExist:true,force:false});
}
const source=JSON.parse(await fs.readFile(path.join(folder,'src/manifest.json')));
assert.equal(source.version,'0.2.118.29');
console.log('Compiled paired fixture',source.version);
