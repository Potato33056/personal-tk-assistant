// Exercise upgrade persistence in a disposable *unmodified* unpacked install.
// Run beside combined and joint1. Accept only disposable prior copies in the R29 lab.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {cp,lstat,mkdtemp,readFile,readdir,realpath,rename,stat} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium,testChromeExecutable} from '../../tests/browser-runtime.mjs';

const run=promisify(execFile);
const here=fileURLToPath(new URL('.',import.meta.url)),root=path.resolve(here,'../..');
const base=path.join(root,'reports','ops-1218-r29','check');
const bundle=process.argv.includes('--portable')?path.join(here,'joint1','check','Xinggui','程序'):
  path.join(here,'extension-check','星轨-0.2.118.33-扩展更新');
const setup=path.join(here,'combined');
const {fixture}=await import(pathToFileURL(path.join(setup,'operations-service','acceptance-fixture.mjs')));
const {operationsShopKey}=await import(pathToFileURL(path.join(setup,'src','operations-model.js')));
const browser=testChromeExecutable(path.join(root,'reports'));
const options=process.argv.slice(2);
const renew=options.includes('--renew');
const rollback=options.includes('--rollback');
const old=options.filter(v=>v!=='--renew'&&v!=='--rollback'&&v!=='--portable').map(Number);
if(renew)assert.ok(!old.includes(6),'R6 has no catalog receipts');
assert.ok(old.length && new Set(old).size===old.length && old.every(n=>Number.isInteger(n)&&n>=6&&n<=32));
const account=['https://operations.invalid','local-fixture'];
const shop={origin:'https://seller-th.tiktok.com',region:'TH',sellerId:'9007199254740993201',
  name:'模拟泰国店',bindingKey:'9007199254740993301TH'};
const shopKey=operationsShopKey(shop);
const syncKey='operationsProductSync:'+JSON.stringify([...account,shop.bindingKey,shopKey]);
const otherKey='operationsProductSync:'+JSON.stringify([...account,shop.bindingKey,
  operationsShopKey({...shop,origin:'https://seller-my.tiktok.com',region:'MY'})]);
const historyKey='operationsSync:'+JSON.stringify([...account,shop.bindingKey,shop.sellerId,shop.region]);
const healthKey='operationsHealth:'+JSON.stringify(account);
const oldTask='miaoshou-sync-pending:TH:'+shop.sellerId;
const requestPaths=['products/begin','products/upload','products/complete','products/status'];
const query=async(page,scope,disconnect=false)=>page.evaluate(async({account,scope,disconnect})=>{
  const {uploadCatalog}=await import(chrome.runtime.getURL('operations-product-sync.js'));
  const local=chrome.storage.local;
  return await uploadCatalog({account,scope,items:[{product_id:'200',title:'模拟商品'}],total:1,
    local,assertPage:async()=>{},request:async(path,input)=>{
      const value=await window.testProductTransport(path,input);
      if(value.testConflict)throw Object.assign(new Error('fixture scope changed'),{status:409});
      if(disconnect && path==='products/complete')throw new Error('lost fixture reply');
      return value;
    }});
},{account,scope,disconnect});

async function check(previous) {
  const oldDir=previous>=31?path.join(root,'reports/ops-1218-r'+previous+'/joint1/check/Xinggui'):
    previous===30?path.join(root,'reports/ops-1218-integrated/repeat1/check/Xinggui'):
    path.join(base,'old-'+(previous===29?6:previous));
  const matches=previous>=30?['星轨插件']:previous===29?['dist']:
    (await readdir(oldDir)).filter(n=>n.startsWith('dist.backup-0.2.118.'+previous+'-'));
  assert.equal(matches.length,1);
  const installation=await mkdtemp(path.join(here,'up'+previous+'-'));
  const dist=path.join(installation,'dist');
  const profile=path.join(installation,'isolated');
  await cp(path.join(oldDir,matches[0]),dist,{recursive:true,errorOnExist:true,force:false});
  const useCatalog=previous!==6;
  assert.equal(!!await stat(path.join(dist,'operations-product-sync.js')).catch(()=>null),useCatalog);
  const calls=[],outside=[];
  const callbacks=[];
  let context;
  try {
    const f=await fixture({after:cb=>callbacks.push(cb)},{fixtureMode:false,now:Date.now});
    const device=randomUUID();
    let headers=await f.device(device);
    const send=async (route,input)=>(await f.request('device/'+route,headers,input)).data;
    await send('shops/bind',{shop});
    const observedAt=Date.now();
    const {sequence}=await send('summary/start',{shop,observedAt,productVersion:1});
    const scope={key:shopKey,bindingKey:shop.bindingKey,sequence};
    const count=await send('summary/finish',{key:shopKey,sequence,group:'count',observedAt,value:{count:1}});
    assert.equal(count.saved,true);
    const state={
      'xinggui.ui.theme':'dark','xinggui.ui.density':'compact',
      operationsLoginPreferences:{origin:account[0],username:account[1]},
      [healthKey]:{enabled:true,checkedAt:observedAt},
      [historyKey]:{lastSentAt:observedAt,nextSyncAt:observedAt+15*3600000},
      [oldTask]:{operationId:randomUUID(),startedAt:observedAt,count:1,runId:randomUUID(),recordIds:['local-17']},
      ...(useCatalog?{[otherKey]:{pending:randomUUID(),sequence:1,startedAt:observedAt,until:observedAt+3600000}}:{})
    };
    const keys=[...Object.keys(state),syncKey];
    const read=page=>page.evaluate(keys=>chrome.storage.local.get(keys),keys);
    const launch=async version=>{
      context=await chromium.launchPersistentContext(profile,{
        executablePath:browser,headless:true,locale:'zh-CN',viewport:{width:1366,height:800},
        ignoreDefaultArgs:['--disable-extensions'],
        args:['--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND',
          '--disable-extensions-except='+dist,'--load-extension='+dist,'--enable-unsafe-extension-debugging']
      });
      context.setDefaultTimeout(20000);
      await context.route(/^https?:/,r=>{outside.push(new URL(r.request().url()).origin);return r.abort();});
      const worker=context.serviceWorkers().find(w=>w.url().endsWith('/background.js'))||
        await context.waitForEvent('serviceworker',{predicate:w=>w.url().endsWith('/background.js')});
      const page=await context.newPage();
      await page.goto(new URL('app.html?view=account',worker.url()).href);
      await page.locator('[data-ops-login]').waitFor();
      const meta=await page.evaluate(()=>({id:chrome.runtime.id,version:chrome.runtime.getManifest().version}));
      assert.equal(meta.version,'0.2.118.'+version);
      await page.exposeFunction('testProductTransport',async (route,body)=>{
        assert.ok(requestPaths.includes(route));
        assert.equal(body.key,shopKey);
        assert.equal(body.sequence,scope.sequence);
        calls.push(route);
        if(version===33){
          assert.equal(route,'products/status');
          if(renew){
            await f.request('device/products/status',headers,body,409);
            return {testConflict:true};
          }
        }
        return send(route,body);
      });
      return {page,id:meta.id};
    };
    const initial=await launch(previous);
    await initial.page.evaluate(values=>chrome.storage.local.set(values),state);
    if(useCatalog){
      await assert.rejects(query(initial.page,scope,true),/lost fixture reply/);
      assert.deepEqual(calls,requestPaths.slice(0,3));
    }
    const before=await read(initial.page);
    if(useCatalog){
      assert.ok(before[syncKey].pending);
      assert.equal(before[syncKey].sequence,sequence);
    }
    for(const [key,value] of Object.entries(state))assert.deepEqual(before[key],value,key);
    await context.close();context=undefined;
    if(renew)await send('logout',{});
    await f.restart();
    if(renew){
      headers=await f.device(device);
      const newStart=Date.now();
      const next=await send('summary/start',{shop,observedAt:newStart,productVersion:1});
      assert.ok(next.sequence>scope.sequence);
      scope.sequence=next.sequence;
      const saved=await send('summary/finish',{key:shopKey,sequence:scope.sequence,
        group:'count',observedAt:newStart,value:{count:1}});
      assert.ok(saved.saved);
    }
    const updater=path.join(bundle,'tools','extension-update.ps1');
    const update=()=>run('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',updater,'-Mode','Update',
      '-InstallPath',dist,'-SharedFolder',bundle,'-ConfigPath',path.join(installation,'test-config.json')],
      {cwd:installation,windowsHide:true,timeout:120000});
    await update();
    assert.equal((await readdir(installation)).filter(n=>n.startsWith('dist.backup-')).length,1);
    await update();
    assert.equal((await readdir(installation)).filter(n=>n.startsWith('dist.backup-')).length,1);
    const after=await launch(33);
    assert.equal(after.id,initial.id);
    await after.page.locator('[data-xg-theme=dark][data-xg-density=compact]').first().waitFor({state:'attached'});
    await after.page.waitForFunction(([origin,username])=>{
      const form=document.querySelector('[data-ops-login]');
      return form?.elements.origin.value===origin && form.elements.username.value===username;
    },account);
    assert.equal(await after.page.locator('[data-ops-login] [name=password]').inputValue(),'');
    assert.deepEqual(await read(after.page),before);
    if(useCatalog){
      const verified=await query(after.page,scope);
      const settled=await read(after.page);
      if(renew){
        assert.equal(verified.skip,'local_recent');
        assert.deepEqual(settled,before);
        const archive=syncKey+':unconfirmed:'+before[syncKey].pending;
        const retained=await after.page.evaluate(k=>chrome.storage.local.get(k),archive);
        assert.deepEqual(retained[archive],before[syncKey]);
      } else {
        assert.equal(verified.status,'completed');
        assert.deepEqual(settled[syncKey],{until:verified.next_sync_at});
        assert.deepEqual(await query(after.page,scope),{skip:'local_recent'});
      }
      assert.ok(settled[syncKey].until>Date.now());
      for(const [key,value] of Object.entries(state))assert.deepEqual(settled[key],value,key);
      assert.deepEqual(calls,requestPaths);
      assert.deepEqual(await read(after.page),settled);
      const {rows}=await f.db.query('SELECT shop_key,completed_at FROM operations_product_runs');
      assert.equal(rows.length,1);assert.ok(rows[0].completed_at);assert.equal(rows[0].shop_key,shopKey);
    }else assert.deepEqual(calls,[]);
    if(rollback){
      const archive=renew?syncKey+':unconfirmed:'+before[syncKey].pending:null;
      const ledger='duohong.orders.ledger.v1';
      const scope='simulation-only',shop='模拟工单',id='101';
      const key=JSON.stringify([scope,shop,id]);
      const pending={scope,shop,id,key,identity:'test-identity',operation:randomUUID(),action:'push',
        automatic:false,time:Date.now(),count:1,quantity:1,outcome:'unknown',detail:'已登记操作，结果待核对。',saved:0};
      const value={pending:{[key]:pending},history:[],facts:{[key]:{identity:pending.identity,lines:{}}}};
      await after.page.evaluate(entry=>chrome.storage.local.set(entry),{[ledger]:value});
      const tracked=[...keys,...(archive?[archive]:[]),ledger];
      const saved=await after.page.evaluate(k=>chrome.storage.local.get(k),tracked);
      assert.deepEqual(saved[ledger],value);
      const requests=calls.slice();
      await context.close();context=undefined;
      // Each run created its own new upN-XXXXXX under this test directory.
      // Never accept an installation path on the command line or follow a link.
      const rootDir=await realpath(installation);
      assert.equal(path.dirname(rootDir),await realpath(here));
      assert.ok(path.basename(rootDir).startsWith('up'+previous+'-'));
      const checked=async name=>{
        assert.equal(path.basename(name),name);
        const target=path.resolve(rootDir,name);
        assert.equal(path.dirname(target),rootDir);
        const info=await lstat(target);
        assert.ok(info.isDirectory()&&!info.isSymbolicLink());
        assert.equal(await realpath(target),target);
        return target;
      };
      const contents=await readdir(rootDir);
      const backups=contents.filter(n=>n.startsWith('dist.backup-0.2.118.'+previous+'-'));
      assert.equal(backups.length,1);
      const original=await checked(backups[0]),current=await checked('dist');
      const retained=path.resolve(rootDir,'verified-r33');
      assert.equal(path.dirname(retained),rootDir);
      assert.ok(!contents.includes(path.basename(retained)));
      await rename(current,retained);
      await cp(original,current,{recursive:true,errorOnExist:true,force:false});
      for(const v of [previous,33]){
        if(v===33)await update();
        const restored=await launch(v);
        assert.equal(restored.id,initial.id);
        await restored.page.locator('[data-xg-theme=dark][data-xg-density=compact]').first().waitFor({state:'attached'});
        assert.equal(await restored.page.locator('[data-ops-login] [name=password]').inputValue(),'');
        assert.deepEqual(await restored.page.evaluate(k=>chrome.storage.local.get(k),tracked),saved);
        assert.deepEqual(calls,requests);
        await context.close();context=undefined;
      }
      console.log('R'+previous+' rollback and re-upgrade verified. Preserved original extension ID, clock, pending tasks, Duohong replay guard and receipts.',{renew});
    }
    assert.deepEqual(outside,[]);
    const sourceVersion=JSON.parse(await readFile(path.join(oldDir,matches[0],'manifest.json'),'utf8')).version;
    assert.equal(sourceVersion,'0.2.118.'+previous);
    console.log('R'+previous+' -> R33',JSON.stringify({sameId:true,theme:'dark',density:'compact',
      oldTask:true,healthSchedule:true,loginPreferences:true,external:outside.length,
      product:renew?'expired login, old receipt retained without replay':useCatalog?
        'lost reply resolved once, other site preserved':'legacy version without catalog',calls}));
  } finally {
    await context?.close();
    for(const fn of callbacks)await fn();
  }
}
for(const version of old)await check(version);
