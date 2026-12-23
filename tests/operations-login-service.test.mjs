import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {operationsShopKey} from '../src/operations-model.js';

const requireService=createRequire(new URL('../operations-service/package.json',import.meta.url));
let skip=false;
try{for(const lib of ['pg','@electric-sql/pglite'])requireService.resolve(lib);}
catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;skip='Requires operations-service dependencies';}

const shop={bindingKey:'789TH',sellerId:'9007199254740993234',region:'TH',origin:'https://seller-th.tiktok.com'};
const key=operationsShopKey(shop),scope={key,bindingKey:shop.bindingKey};
const hour=3600000,start=Date.UTC(2026,11,15);
const snapshot={score:{value:222,complete:true},violations:{records:[],total:0,complete:true}};

async function setup(t){
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const f=await fixture(t,{fixtureMode:false});
  const browser=randomUUID(),a=await f.device(browser),b=await f.device();
  const send=async(route,input,headers=a,status=200)=>(await f.request('device/'+route,headers,input,status)).data;
  const login=(device,extra)=>send('auto/start',{shop,loginRefresh:true,...extra},device);
  const end=(device,{autoId},retry)=>send('auto/finish',{key,autoId,retry},device);
  await send('shops/bind',{shop});
  return {...f,a,b,browser,send,login,end};
}

test('concurrent profile logins share one snapshot, same-session replay stays quiet and relogin refreshes once',{skip},async t=>{
  const {send,a,b,browser,device,restart,end,login}=await setup(t);
  await send('health',{enabled:true});
  const read=async(device,{autoId,healthEnabled,loginRefresh})=>{
    assert.equal(healthEnabled,true);
    assert.equal(loginRefresh,true);
    const {sequence}=await send('sync/start',{shop,autoId},device);
    assert.ok(sequence);
    assert.equal((await send('sync/start',{shop,autoId,force:true},device)).skipped,'interval');
    assert.equal((await send('sync/finish',{key,sequence,autoId,snapshot},device)).saved,true);
    assert.equal((await end(device,{autoId})).released,true);
  };
  const first=await login(a);
  assert.equal((await login(b)).skipped,'busy');
  await read(a,first);
  await restart();
  for(const profile of [a,b])assert.equal((await login(profile)).skipped,'interval');
  const newer=await device(browser);
  await send('auto/start',{shop,loginRefresh:true},a,401);
  await read(newer,await login(newer));
  for(const profile of [newer,b])assert.equal((await login(profile)).skipped,'interval');
  assert.doesNotMatch(JSON.stringify(await send('overview',undefined,newer)),/sessions|deviceDigest|loginRefresh/);
});

test('login recovery keeps unsupported or unfinished metrics pending without overriding retry and denial windows',{skip},async t=>{
  const {a,browser,device,send,end,login,restart,advance}=await setup(t);
  const read=(headers,lease,group,value,retry)=>send('summary/finish',{
    key,sequence:lease.metricSequence,autoId:lease.autoId,group,observedAt:start,
    ...(value?{value}:{failed:true,retry})},headers);
  const first=await login(a,{metricVersion:1});
  for(const args of [['identity',{shop_name:'模拟店'}],['growth'],['sps',undefined,'denied']])
    assert.equal((await read(a,first,...args)).saved,true);
  await end(a,first);
  const fresh=await device(browser);
  assert.equal((await login(fresh)).skipped,'disabled');
  const scan=()=>send('auto/start',{shop,metricVersion:1},fresh);
  const interrupted=await scan();
  assert.deepEqual(interrupted.metricDue,['identity']);
  await end(fresh,interrupted);
  await restart();
  const resumed=await scan();
  assert.deepEqual(resumed.metricDue,['identity']);
  assert.equal((await read(fresh,resumed,'identity',{shop_name:'模拟店'})).saved,true);
  await end(fresh,resumed);
  assert.equal((await login(fresh,{metricVersion:1})).skipped,'interval');
  advance(5*60000);
  assert.deepEqual((await scan()).metricDue,['growth']);
});

test('login catalog refresh traverses preflight, count, writes, insights and preserves the shorter count-only clock',{skip},async t=>{
  const {a,browser,device,send,login,end,advance}=await setup(t);
  await send('product-flags',{name:'product_auto_sync_enabled',enabled:true});
  const begin=headers=>login(headers,{performanceVersion:1});
  const count=async(headers,{autoId,loginRefresh,productEnabled},total)=>{
    assert.equal(loginRefresh,true);
    assert.equal(productEnabled,true);
    assert.equal((await send('products/preflight',{...scope,autoId},headers)).run,true);
    const {sequence}=await send('summary/start',{shop,productVersion:1,observedAt:start,autoId},headers);
    assert.equal((await send('summary/finish',{key,sequence,observedAt:start,group:'count',value:{count:total}},headers)).saved,true);
    return sequence;
  };
  for(const profile of [a,null]){
    const headers=profile??await device(browser),lease=await begin(headers);
    const sequence=await count(headers,lease,1);
    const ticket={...scope,sequence,silent:true,total:1};
    const {sync_key}=await send('products/begin',ticket,headers);
    assert.ok(sync_key);
    await send('products/upload',{...ticket,sync_key,batch_no:1,items:[{product_id:'22',title:'模拟商品'}]},headers);
    assert.equal((await send('products/complete',{...ticket,sync_key,product_ids:['22']},headers)).status,'completed');
    const task={...scope,autoId:lease.autoId};
    assert.equal((await send('products/preflight',task,headers)).skip,'recent');
    assert.deepEqual((await send('products/performance-ids',task,headers)).product_ids,['22']);
    assert.equal((await send('products/performance',{...task,sequence,observedAt:start,timeZone:'UTC',
      dateRange:['2026-12-08','2026-12-15'],items:[{product_id:'22',stats:{pv:1}}]},headers)).saved,true);
    await end(headers,lease);
    assert.equal((await begin(headers)).skipped,'interval');
  }
  const headers=await device(browser),lease=await begin(headers);
  await count(headers,lease,0);
  assert.equal((await end(headers,lease)).nextSyncAt,start+6*hour);
  assert.equal((await begin(headers)).skipped,'interval');
  advance(6*hour);
  const next=await send('auto/start',{shop},headers);
  assert.equal(next.productEnabled,true);
  assert.equal(next.loginRefresh,true);
});

test('a login flag cannot bypass an invalid site, disabled setting, ignored shop, pause or shelved grant',{skip},async t=>{
  const {login,a,b,send,advance,website,request,end}=await setup(t);
  assert.equal((await login(a)).skipped,'disabled');
  await send('health',{enabled:true});
  for(const patch of [{region:'VN'},{bindingKey:'111TH'},{sellerId:'9007199254740993235'}])
    assert.equal((await login(a,{shop:{...shop,...patch}})).skipped,'unbound');
  await send('shops/ignore',{keys:[key],ignored:true});
  assert.equal((await login(a)).skipped,'ignored');
  await send('shops/ignore',{keys:[key],ignored:false});
  await end(a,await login(a),'limited');
  assert.deepEqual(await login(b),{skipped:'limited',nextSyncAt:start+hour});
  advance(hour);
  await end(b,await login(b),'blocked');
  assert.equal((await login(a)).skipped,'blocked');
  assert.equal((await login(a,{metricVersion:1})).skipped,'blocked');
  assert.equal((await login(a,{resumeMetrics:true})).skipped,'blocked');
  const {revision,bindingKey}=(await send('overview')).bindings[0];
  await request('shops/shelve',await website(),{revision,bindingKey,shelved:true});
  assert.equal((await login(a)).skipped,'shelved');
});
