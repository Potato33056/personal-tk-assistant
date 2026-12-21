import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {HEALTH_BATCH_SIZE,healthSyncBatches,operationsShopKey} from '../src/operations-model.js';

const requireService=createRequire(new URL('../operations-service/package.json',import.meta.url));
let skip=false;
try{for(const lib of ['pg','@electric-sql/pglite'])requireService.resolve(lib);}
catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;skip='Requires operations-service dependencies';}

const shop={bindingKey:'789TH',sellerId:'9007199254740993234',region:'TH',origin:'https://seller-th.tiktok.com'};
const key=operationsShopKey(shop),scope={key,bindingKey:shop.bindingKey};
const start=Date.UTC(2026,11,15),hour=3600000;
const snapshot={score:{value:222,complete:true},violations:{records:[],total:0,complete:true}};
async function setup(t) {
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const f=await fixture(t,{fixtureMode:false});
  const browser=randomUUID(),a=await f.device(browser),b=await f.device(),web=await f.website();
  const send=async(route,input,headers=a,status=200)=>(await f.request('device/'+route,headers,input,status)).data;
  const reserve=(headers=a,site=shop)=>send('auto/start',{shop:site},headers);
  const release=(autoId,headers=a)=>send('auto/finish',{key,autoId},headers);
  const product=enabled=>send('product-flags',{name:'product_auto_sync_enabled',enabled});
  const health=enabled=>send('health',{enabled});
  const shelf=async shelved=>{
    const {bindingKey,revision}=(await send('overview')).bindings[0];
    await f.request('shops/shelve',web,{bindingKey,revision,shelved});
  };
  return {...f,a,b,browser,web,send,reserve,release,product,health,shelf};
}

test('automatic reservation requires an exact site grant and shares its health window across browsers',{skip},async t=>{
  const {a,b,web,send,reserve,release,health,shelf,restart,advance}=await setup(t);
  assert.deepEqual(await send('health'),{healthEnabled:false,autoSyncVersion:1});
  await send('auto/start',{shop},web,401);
  assert.equal((await reserve()).skipped,'unbound');
  await send('shops/bind',{shop});
  assert.equal((await reserve()).skipped,'disabled');
  await health(true);
  for(const patch of [{bindingKey:'654TH'},{sellerId:'99999'},{region:'VN'},{origin:'https://other.tiktok.com'}]){
    assert.equal((await reserve(a,{...shop,...patch})).skipped,'unbound');
  }
  assert.equal((await send('overview')).shops.length,1);
  await shelf(true);
  assert.equal((await reserve()).skipped,'shelved');
  await shelf(false);
  await send('shops/ignore',{keys:[key],ignored:true});
  assert.equal((await reserve()).skipped,'ignored');
  await send('shops/ignore',{keys:[key],ignored:false});
  const results=await Promise.all([reserve(a),reserve(b)]);
  const owner=results[0].autoId?a:b,other=owner===a?b:a;
  const {autoId,expiresAt,healthEnabled,healthAllowed,productEnabled}=results.find(x=>x.autoId);
  assert.deepEqual([expiresAt,healthEnabled,healthAllowed,productEnabled],[start+hour,true,true,false]);
  assert.deepEqual(results.find(x=>!x.autoId),{skipped:'busy',nextSyncAt:expiresAt});
  assert.equal((await release(autoId,other)).released,false);
  assert.equal((await send('sync/start',{shop,autoId},other)).skipped,'unbound');
  await restart();
  assert.equal((await reserve(other)).skipped,'busy');
  const {sequence,batchId}=await send('sync/start',{shop,autoId,batchSize:HEALTH_BATCH_SIZE},owner);
  const ticket={key,sequence,batchId};
  assert.deepEqual(await send('sync/status',ticket,owner),{sequence,saved:false});
  assert.equal((await send('sync/finish',{...ticket,snapshot},owner)).saved,false);
  assert.equal((await send('sync/finish',{...ticket,autoId,snapshot},owner)).saved,true);
  assert.deepEqual(await release(autoId,owner),{released:true,nextSyncAt:start+15*hour});
  assert.deepEqual(await send('sync/status',ticket,owner),{sequence,saved:true});
  assert.equal((await send('sync/status',ticket,other)).saved,false);
  assert.equal((await send('sync/status',{...ticket,batchId:'wrong'},owner)).saved,false);
  assert.deepEqual(await reserve(other),{skipped:'interval',nextSyncAt:start+15*hour});
  assert.doesNotMatch(JSON.stringify(await send('overview')),/autoId|auto_sync|deviceDigest|batchId/);
  advance(15*hour);
  const expired=await reserve(other);
  advance(hour);
  const replacement=await reserve(owner);
  assert.notEqual(expired.autoId,replacement.autoId);
  assert.equal((await release(expired.autoId,other)).released,false);
  assert.equal((await reserve(other)).skipped,'busy');
});

test('late health fragments cannot land after shelf, ignore, switch, sign-in, expiry or revoke',{skip},async t=>{
  const {a,b,device,send,reserve,release,health,shelf,advance}=await setup(t);
  await send('shops/bind',{shop});
  await health(true);
  const large={violations:{records:Array.from({length:201},(_,i)=>({record_id:String(i+1)})),total:201,complete:true},
    reviews:{records:[],total:0,review_count:0,complete:true,positive_review_count:0,neutral_review_count:0}};
  const [first,last]=healthSyncBatches(large);
  for(const change of ['shelf','ignore','toggle','timeout','relogin','revoke']){
    const {autoId}=await reserve(b);
    const {sequence,batchId}=await send('sync/start',{shop,autoId,batchSize:HEALTH_BATCH_SIZE},b);
    const ticket={key,autoId,sequence,batchId};
    assert.deepEqual(await send('sync/batch',{...ticket,...first},b),{saved:false,received:1});
    if(change==='shelf'){await shelf(true);await shelf(false);}
    if(change==='ignore')for(const ignored of [true,false])await send('shops/ignore',{keys:[key],ignored});
    if(change==='toggle'){await health(false);await health(true);}
    if(change==='timeout')advance(hour);
    if(change==='relogin'){
      // This device token is revoked even if the browser logs in again.
      await send('logout',{},b);
      await send('sync/batch',{...ticket,...last},b,401);
      Object.assign(b,await device());
    }
    if(change==='revoke'){
      const {bindingKey,revision}=(await send('overview')).bindings[0];
      await send('shops/unbind',{bindingKey,revision});
    }
    assert.equal((await send('sync/batch',{...ticket,...last},b)).saved,false,change);
    assert.equal((await send('sync/status',{key,sequence,batchId},b)).terminal,true,change);
    await release(autoId,b);
    advance(15*hour);
  }
  assert.equal((await reserve(a)).skipped,'unbound');
});

test('manual status reads distinguish completed, superseded and expired negotiated tickets',{skip},async t=>{
  const {a,b,browser,device,send,health,advance,reserve,release}=await setup(t);
  await send('shops/bind',{shop});
  await health(true);
  const manual=async()=>({key,...await send('sync/start',{shop,force:true,autoSyncVersion:1})});
  const ticket=await manual();
  assert.equal((await send('sync/finish',{...ticket,snapshot})).saved,true);
  assert.deepEqual(await send('sync/status',ticket),{saved:true,sequence:ticket.sequence});
  const next=await manual();
  assert.equal((await send('sync/status',ticket)).terminal,true);
  advance(hour);
  assert.equal((await send('sync/status',next)).terminal,true);
  assert.equal((await send('sync/finish',{...next,snapshot})).saved,false);
  advance(15*hour);
  const lease=await reserve();
  const newLogin=await device(browser);
  await send('auto/finish',{key,autoId:lease.autoId},a,401);
  const current=await reserve(newLogin);
  assert.ok(current.autoId&&current.autoId!==lease.autoId);
  assert.equal((await release(lease.autoId,newLogin)).released,false);
  assert.equal((await reserve(b)).skipped,'busy');
  await release(current.autoId,newLogin);
  const other=await reserve(b);
  assert.ok(other.autoId);
  assert.equal((await reserve(await device(browser))).skipped,'busy');
  assert.equal((await release(other.autoId,b)).released,true);
});

test('only verified automatic empty or oversized counts share a short preflight window',{skip},async t=>{
  const {b,send,product,reserve,release,advance,db}=await setup(t);
  await send('shops/bind',{shop});
  await product(true);
  let observedAt=start;
  const save=async(count,autoId)=>{
    const {sequence}=await send('summary/start',{shop,observedAt,autoId});
    assert.equal((await send('summary/finish',{key,sequence,observedAt,group:'count',value:{count}})).saved,true);
  };
  await save(0);
  for(const total of [0,10000]){
    const {autoId}=await reserve();
    assert.ok(autoId);
    await save(total,autoId);
    const nextSyncAt=observedAt+6*hour;
    assert.deepEqual(await release(autoId),{released:true,nextSyncAt});
    assert.deepEqual(await reserve(b),{skipped:'interval',nextSyncAt});
    advance(6*hour);
    observedAt=nextSyncAt;
  }
  assert.ok((await reserve()).productEnabled);
  assert.equal((await db.query('SELECT 1 FROM operations_product_runs')).rows.length,0);
});

test('automatic product authorization is separate from health and rechecked through summary and catalog writes',{skip},async t=>{
  const {b,send,reserve,release,product,health,shelf}=await setup(t);
  await send('shops/bind',{shop});
  await product(true);
  const {autoId,healthAllowed,healthEnabled,productEnabled}=await reserve();
  assert.deepEqual([healthAllowed,healthEnabled,productEnabled],[false,false,true]);
  const input={shop,autoId,observedAt:start,productVersion:1,financeVersion:1};
  assert.equal((await send('products/preflight',{...scope,autoId},b)).skip,'unbound');
  assert.equal((await send('products/preflight',{...scope,autoId})).run,true);
  assert.equal((await send('summary/start',input,b)).skipped,'disabled');
  const begin=await send('summary/start',input);
  assert.deepEqual([begin.autoId,begin.healthEnabled,begin.productVersion,begin.financeVersion],[autoId,false,1,1]);
  const sequence=begin.sequence;
  const finish=(group,value)=>send('summary/finish',{key,sequence,observedAt:start,group,value});
  assert.equal((await finish('count',{count:1})).saved,true);
  assert.equal((await finish('sps',{sps_score:3})).saved,true);
  assert.equal((await finish('health',{health_score:88})).saved,false);
  assert.equal((await finish('violations',{review_cases:[]})).saved,false);
  const ticket={...scope,sequence};
  assert.deepEqual((await send('summary/status',ticket)).groups,['count','sps']);
  assert.equal((await send('summary/status',ticket,b)).groups,null);
  await send('products/begin',{...ticket,total:1},undefined,409);
  const task={...ticket,silent:true,total:1};
  const {sync_key}=await send('products/begin',task);
  await send('products/upload',{...task,sync_key,batch_no:1,items:[{product_id:'22',title:'模拟商品'}]});
  await product(false);
  await product(true);
  assert.equal((await send('products/preflight',{...scope,autoId})).skip,'unbound');
  await send('products/complete',{...task,sync_key,product_ids:['22']},undefined,409);
  assert.equal((await finish('identity',{shop_name:'过期'})).saved,false);
  assert.equal((await release(autoId)).released,false);
  assert.deepEqual((await send('summary/status',ticket)).groups,['count','sps']);
  await health(true);
  const lease=await reserve();
  const active=await send('summary/start',{...input,autoId:lease.autoId});
  assert.equal(active.healthEnabled,true);
  const save=(group,value)=>send('summary/finish',{key,sequence:active.sequence,observedAt:start,group,value});
  assert.equal((await save('count',{count:1})).saved,true);
  await health(false);
  await health(true);
  assert.equal((await save('health',{health_score:120})).saved,false);
  assert.equal((await save('growth',{order_limit:55})).saved,true);
  await shelf(true);
  await shelf(false);
  assert.equal((await save('identity',{shop_name:'过期'})).saved,false);
  assert.equal((await reserve()).healthAllowed,true);
});
