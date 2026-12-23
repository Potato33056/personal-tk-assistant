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

test('only a current website session can request public quotes and receive the result',{skip},async t=>{
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const calls=[],route='finance/rates?currencies=MXN,THB';
  const response={rates:{MXN:'0.3319'},fetchedAt:{MXN:start},stale:[]};
  const referenceRates=codes=>{
    calls.push(codes);
    if(calls.length===2)f.advance(86400001);
    return response;
  };
  const f=await fixture(t,{fixtureMode:false,referenceRates});
  const web=await f.website(),device=await f.device();
  await f.request(route,{},undefined,401);
  await f.request(route,device,undefined,401);
  await f.request(route+'&amount=999',web,undefined,400);
  await f.request('finance/rates?currencies=https://example.invalid',web,undefined,400);
  assert.equal((await f.request('overview',web)).data.referenceRates,undefined);
  await f.request('device/shops/bind',device,{shop});
  assert.equal((await f.request('overview',web)).data.referenceRates,true);
  assert.equal((await f.request('device/overview',device)).data.referenceRates,undefined);
  assert.deepEqual((await f.request(route,web)).data,response);
  await f.request(route,web,undefined,401);
  assert.deepEqual(calls,[['MXN','THB'],['MXN','THB']]);
});

test('signed-in finance reads only published quotes and never initiates an external request',{skip},async t=>{
  const {mkdtemp,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {cachedQuotes}=await import('../operations-service/fxapi.mjs');
  const {updateRates}=await import('../operations-service/fx-worker.mjs');
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const dir=await mkdtemp(join(tmpdir(),'xinggui-quote-service-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const file=join(dir,'rates.json'),now=()=>start;
  const f=await fixture(t,{fixtureMode:false,referenceRates:cachedQuotes(file,now)});
  const web=await f.website(),path='finance/rates?currencies=MXN';
  const blocked=t.mock.method(globalThis,'fetch',async()=>{throw Error('external fetch disabled');});
  const read=async()=>(await f.request(path,web)).data;
  await f.request(path,{},undefined,401);
  assert.equal((await read()).issue,'missing_cache');
  await updateRates(file,async()=>Response.json({base:'CNY',timestamp:new Date(start).toISOString(),rates:{MXN:2,THB:5}}),now);
  assert.deepEqual((await read()).rates,{MXN:'0.5'});
  assert.equal(blocked.mock.callCount(),0);
});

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

const basic=['identity','sps','growth'];
const metrics=[...basic,'deposit','deposit_flows','deposit_refunds','statement','payouts'];
const identity={shop_name:'模拟店'},sps={sps_score:null},growth={order_limit:0};
const statement={currency:'THB',settled_amount:'1.0000',adjustment_amount:'0.0000',
  paid_amount:'1.0000',unsettled_amount:'0.0000'};
const deposit={deposit_currency:'THB',deposit_balance:'1.0000',deposit_account:{opened:true}};
const minute=60000;
async function independent(t){
  const f=await setup(t);
  let at=start;
  const advance=ms=>{f.advance(ms);at+=ms;};
  const begin=(input={},device)=>f.send('auto/start',{shop,metricVersion:1,financeVersion:1,...input},device);
  const finish=(lease,group,value,extra={},device)=>f.send('summary/finish',{
    key,autoId:lease.autoId,sequence:lease.metricSequence,group,observedAt:at,
    ...(value?{value}:{failed:true}),...extra},device);
  const status=(lease,device)=>f.send('summary/status',{...scope,sequence:lease.metricSequence},device);
  const summary=async()=>(await f.db.query('SELECT summary FROM operations_shops WHERE shop_key=$1',[key])).rows[0].summary;
  return {...f,begin,finish,status,summary,advance};
}

test('verified local site keeps funds but has no deposit task, stale failure or detail access',{skip},async t=>{
  const {send,request,web,b,begin,finish,release,summary,advance,restart}=await independent(t);
  const local={...shop,sellerType:2};
  const current=async()=>(await request('overview',web)).data.shops[0];
  await send('shops/bind',{shop:local});
  assert.equal((await current()).sellerType,2);
  const lease=await begin({},b);
  assert.deepEqual(lease.metricDue,[...basic,'statement','payouts']);
  const submit=(group,value)=>finish(lease,group,value,{},b);
  assert.equal((await submit('deposit',deposit)).saved,false);
  for(const [group,value] of Object.entries({identity,sps,growth,funds:{funds:{statement,payouts:[],payouts_since:start}}})){
    assert.equal((await submit(group,value)).saved,true);
  }
  assert.equal((await release(lease.autoId,b)).nextSyncAt,start+15*hour);
  assert.equal((await summary()).deposit,undefined);
  assert.deepEqual((await current()).summary.funds.value.funds.statement,statement);
  await restart();
  const cross=await begin({shop:{...shop,sellerType:1}});
  assert.deepEqual(cross.metricDue,['deposit','deposit_flows','deposit_refunds']);
  assert.equal((await finish(cross,'deposit',{...deposit,deposit_flows:[],deposit_refunds:[]})).saved,true);
  await release(cross.autoId);
  const old=await current();
  assert.equal(old.sellerType,1);
  assert.ok(old.depositMark);
  advance(15*hour);
  const retry=await begin();
  assert.equal((await finish(retry,'deposit')).partial,true);
  await release(retry.autoId);
  assert.ok((await current()).summary.deposit.failedAt);
  const upgraded=await begin({shop:local});
  assert.deepEqual(upgraded.metricDue,[...basic,'statement','payouts']);
  const row=await current();
  assert.equal(row.sellerType,2);
  assert.equal(row.summary.deposit,undefined);
  assert.equal(row.depositMark,undefined);
  assert.ok((await summary()).deposit.failedAt);
  await request('finance/details',web,{key,group:'deposit',observedAt:start},409);
  const {bindingKey,bindingRevision,revision}=old.depositMark;
  await request('finance/mark',web,{key,bindingKey,bindingRevision,revision,observedAt:start,marked:true},409);
  await request('finance/details',web,{key,group:'funds',observedAt:start});
});

test('a local type discovered at finance time replaces a prior cross-border classification without writing a deposit',{skip},async t=>{
  const {send,request,web,b,begin,finish,release,summary,advance,status,db}=await independent(t);
  const current=async()=>(await request('overview',web)).data.shops[0];
  await send('shops/bind',{shop:{...shop,sellerType:1}});
  const prior=await begin();
  await finish(prior,'deposit',undefined,{depositIssue:'request'});
  const history=(await summary()).deposit;
  assert.equal(history.failedAt,start);
  assert.equal((await current()).depositIssue,'request');
  await release(prior.autoId);
  advance(5*minute);
  const lease=await begin();
  const body={key,autoId:lease.autoId,sequence:lease.metricSequence,group:'deposit',observedAt:start+5*minute,sellerType:2};
  const confirm=(extra={},device,status)=>send('summary/finish',{...body,...extra},device,status);
  for(const bad of [{sellerType:'2'},{sellerType:0},{sellerType:true},{failed:true},{failed:false},{value:deposit},
    {retry:'limited'},{depositIssue:'seller_type'},{autoId:undefined},{group:'funds'}])await confirm(bad,undefined,400);
  for(const bad of [{observedAt:start-1},{sequence:prior.metricSequence},{autoId:prior.autoId}]){
    assert.equal((await confirm(bad)).saved,false);
  }
  assert.equal((await confirm({},b)).saved,false);
  assert.equal((await current()).sellerType,1);
  assert.deepEqual(await confirm(),{saved:true});
  assert.deepEqual(await confirm(),{saved:true});
  assert.equal((await confirm({observedAt:start+1})).saved,false);
  assert.deepEqual((await status(lease)).groups,['deposit']);
  const row=await current();
  assert.equal(row.sellerType,2);
  assert.equal(row.depositIssue,undefined);
  assert.equal(row.summary.deposit,undefined);
  assert.deepEqual((await summary()).deposit,history);
  const {rows:[{metric_sync:state}]}=await db.query('SELECT metric_sync FROM operations_shops WHERE shop_key=$1',[key]);
  for(const part of ['deposit','deposit_flows','deposit_refunds'])assert.equal(state.clocks[part],undefined);
  assert.equal((await finish(lease,'identity',identity,{sellerType:1})).saved,false);
  assert.equal((await finish(lease,'identity',identity,{sellerType:2})).saved,true);
  await release(lease.autoId);
  assert.equal((await confirm()).saved,false);
  assert.equal((await begin()).metricDue.includes('deposit'),false);
});

test('unknown type hides stored deposits and actions, retries identity and clears on verified data',{skip},async t=>{
  const {send,request,web,begin,finish,release,summary,advance}=await independent(t);
  const current=async()=>(await request('overview',web)).data.shops[0];
  await send('shops/bind',{shop});
  const prior=await begin();
  const amount={...deposit,deposit_flows:[],deposit_refunds:[]};
  await finish(prior,'deposit',amount);
  await finish(prior,'funds',{funds:{statement,payouts:[],payouts_since:start}});
  await release(prior.autoId);
  const {bindingKey,bindingRevision,revision}=(await current()).depositMark;
  const history=(await summary()).deposit;
  advance(15*hour);
  const lease=await begin();
  const body={key,autoId:lease.autoId,sequence:lease.metricSequence,group:'deposit',observedAt:start+15*hour,depositIssue:'seller_type'};
  const pending=(extra={},status)=>send('summary/finish',{...body,...extra},undefined,status);
  for(const bad of [{failed:true},{sellerType:1},{retry:'denied'},{depositIssue:'denied'},
    {depositIssue:'invalid',failed:true},{group:'sps',failed:true,depositIssue:'request'}])await pending(bad,400);
  const result=await pending();
  assert.deepEqual(result,{saved:true,partial:true,nextSyncAt:start+15*hour+5*minute});
  assert.deepEqual(await pending(),result);
  assert.equal((await pending({failed:true,depositIssue:'request'})).saved,false);
  const row=await current();
  assert.equal(row.depositIssue,'seller_type');
  assert.equal(row.summary.deposit,undefined);
  assert.equal(row.depositMark,undefined);
  assert.equal((await send('overview')).shops[0].depositIssue,undefined);
  assert.deepEqual((await summary()).deposit,history);
  await request('finance/details',web,{key,group:'deposit',observedAt:start},409);
  await request('finance/mark',web,{key,bindingKey,bindingRevision,revision,observedAt:start,marked:true},409);
  await request('finance/details',web,{key,group:'funds',observedAt:start});
  await release(lease.autoId);
  advance(5*minute);
  const retry=await begin();
  assert.ok(retry.metricDue.includes('deposit'));
  assert.equal((await finish(retry,'deposit',amount)).saved,true);
  assert.equal((await current()).depositIssue,undefined);
  assert.ok((await current()).depositMark);
});

test('other authorized metric receipts can resolve identity and cannot override a type in the same round',{skip},async t=>{
  const {send,request,web,begin,finish,release,summary,advance}=await independent(t);
  const current=async()=>(await request('overview',web)).data.shops[0];
  await send('shops/bind',{shop});
  const lease=await begin();
  await finish(lease,'deposit',undefined,{failed:undefined,depositIssue:'seller_type'});
  assert.equal((await summary()).deposit,undefined);
  assert.equal((await finish(lease,'identity',identity,{sellerType:1})).saved,true);
  assert.equal((await current()).depositIssue,undefined);
  assert.equal((await finish(lease,'identity',identity,{sellerType:2})).saved,false);
  assert.equal((await finish(lease,'growth',growth,{sellerType:2})).saved,false);
  await release(lease.autoId);
  advance(5*minute);
  const retry=await begin();
  const result=await finish(retry,'deposit',undefined,{failed:true,depositIssue:'denied',retry:'denied'});
  assert.equal(result.nextSyncAt,start+5*minute+15*hour);
  assert.equal((await current()).depositIssue,'denied');
  assert.equal((await current()).summary.deposit.failedAt,start+5*minute);
  assert.equal((await finish(retry,'deposit',undefined,{depositIssue:'request',retry:'denied'})).saved,false);
  await release(retry.autoId);
  const later=await begin();
  assert.equal(later.metricDue.includes('deposit'),false);
  const funds={funds:{statement,payouts:[],payouts_since:start}};
  assert.equal((await finish(later,'funds',funds,{sellerType:2})).saved,true);
  const row=await current();
  assert.equal(row.sellerType,2);
  assert.equal(row.depositIssue,undefined);
  assert.equal(row.summary.deposit,undefined);
  assert.deepEqual(row.summary.funds.value.funds.statement,statement);
});

test('independent tickets require the exact grant, negotiated parts and active owner, isolated from catalog receipts',{skip},async t=>{
  const {b,send,begin,finish,status,shelf,product,health,release}=await independent(t);
  assert.equal((await begin()).skipped,'unbound');
  await send('shops/bind',{shop});
  assert.equal((await begin({shop:{...shop,region:'VN'}})).skipped,'unbound');
  await shelf(true);
  assert.equal((await begin()).skipped,'shelved');
  await shelf(false);
  const lease=await begin({financeVersion:undefined});
  assert.deepEqual(lease.metricDue,basic);
  assert.equal(lease.financeVersion,undefined);
  assert.equal((await begin({},b)).skipped,'busy');
  assert.equal((await finish(lease,'identity',identity,{},b)).saved,false);
  assert.equal((await finish(lease,'deposit',deposit)).saved,false);
  assert.equal((await finish(lease,'funds',{funds:{statement}})).saved,false);
  assert.equal((await finish(lease,'health',{health_score:200})).saved,false);
  assert.equal((await finish(lease,'count',{count:0})).saved,false);
  assert.equal((await finish(lease,'identity',identity)).saved,true);
  const ticket=await send('summary/start',{shop,observedAt:start,metricVersion:1,productVersion:1});
  assert.equal(ticket.metricVersion,1);
  const count={key,observedAt:start,sequence:ticket.sequence,group:'count',value:{count:0}};
  assert.equal((await send('summary/finish',count)).saved,true);
  assert.equal((await send('summary/finish',{...count,group:'sps',value:sps})).saved,false);
  assert.deepEqual((await status(lease)).groups,['identity']);
  assert.equal((await status(lease,b)).groups,null);
  assert.deepEqual((await send('summary/status',{...scope,sequence:count.sequence})).groups,['count']);
  assert.equal((await release(lease.autoId)).nextSyncAt,start+5*minute);
  assert.equal((await finish(lease,'growth',growth)).saved,false);
  await health(true);
  await product(true);
  const fresh=await begin();
  assert.deepEqual(fresh.metricDue,[...metrics.slice(1),'health','violations']);
  assert.equal((await status(lease)).groups,null);
  await health(false);
  await health(true);
  await product(false);
  assert.equal((await finish(fresh,'health',{health_score:200})).saved,false);
  assert.equal((await finish(fresh,'violations',{review_cases:[]})).saved,false);
  assert.equal((await finish(fresh,'growth',growth)).saved,true);
  await shelf(true);
  await shelf(false);
  assert.equal((await finish(fresh,'sps',sps)).saved,false);
  await send('shops/ignore',{keys:[key],ignored:true});
  const ignored=await begin();
  assert.deepEqual(ignored.metricDue,metrics.filter(part=>!['identity','growth'].includes(part)));
  const {bindingKey,revision}=(await send('overview')).bindings[0];
  await send('shops/unbind',{bindingKey,revision});
  assert.equal((await finish(ignored,'sps',sps)).saved,false);
  assert.equal((await status(ignored)).groups,null);
});

test('independent failures retry only due parts, keeping successful data and clocks without any count',{skip},async t=>{
  const {b,begin,finish,release,send,summary,advance,restart}=await independent(t);
  await send('shops/bind',{shop});
  const lease=await begin();
  assert.deepEqual(lease.metricDue,metrics);
  assert.deepEqual([lease.financeVersion,lease.payoutRateChars,lease.healthAllowed,lease.productEnabled],[1,32,false,false]);
  const success=await finish(lease,'identity',identity);
  assert.deepEqual(success,{saved:true,nextSyncAt:start+15*hour});
  assert.deepEqual(await finish(lease,'identity',identity),success);
  assert.equal((await finish(lease,'identity',{shop_name:'冲突'})).saved,false);
  assert.equal((await finish(lease,'sps',sps)).saved,true);
  assert.equal((await finish(lease,'growth')).partial,true);
  const funds={funds:{statement,payouts_error:'failed'}};
  assert.deepEqual(await finish(lease,'funds',funds),{saved:true,partial:true,nextSyncAt:start+5*minute});
  advance(1000);
  const partial={...deposit,deposit_account:{opened:true,flows_error:'failed'},deposit_refunds:[]};
  assert.equal((await finish(lease,'deposit',partial)).partial,true);
  assert.equal((await release(lease.autoId)).nextSyncAt,start+5*minute);
  await restart();
  advance(4*minute);
  assert.deepEqual((await begin({},b)).metricDue,[]);
  advance(minute);
  const retry=await begin({},b);
  assert.deepEqual(retry.metricDue,['growth','deposit_flows','payouts']);
  const submit=(group,value)=>finish(retry,group,value,{},b);
  assert.equal((await submit('funds',funds)).saved,false);
  assert.equal((await submit('deposit',{...deposit,deposit_flows:[],deposit_refunds:[]})).saved,false);
  assert.equal((await submit('growth',growth)).saved,true);
  assert.equal((await submit('deposit',{...deposit,deposit_flows:[]})).saved,true);
  assert.equal((await submit('funds')).partial,true);
  assert.equal((await release(retry.autoId,b)).nextSyncAt,start+20*minute+1000);
  const row=await summary();
  assert.equal(row.count,undefined);
  assert.deepEqual(row.deposit.fieldObservedAt,{deposit_refunds:start+1000});
  assert.deepEqual(row.deposit.value,{...deposit,deposit_flows:[],deposit_refunds:[]});
  assert.equal(row.funds.observedAt,start);
  assert.deepEqual(row.funds.value.funds,{statement,payouts_error:'failed'});
  assert.doesNotMatch(JSON.stringify(await send('overview')),/payouts|statement|deposit_account|metric_sync|deviceDigest/);
  for(const delay of [15,30,60,60]){
    advance(delay*minute);
    const next=await begin();
    assert.deepEqual(next.metricDue,['payouts']);
    const done=await finish(next,'funds');
    assert.equal(done.nextSyncAt,(await release(next.autoId)).nextSyncAt);
  }
  advance(60*minute);
  const next=await begin();
  assert.deepEqual(next.metricDue,['payouts']);
  const done=await finish(next,'funds',{funds:{payouts:[],payouts_since:start}});
  assert.equal(done.partial,undefined);
  assert.equal((await release(next.autoId)).nextSyncAt,start+15*hour);
  assert.equal((await begin()).skipped,'interval');
  const last=await summary();
  assert.deepEqual(last.funds.value.funds,{statement,payouts:[],payouts_since:start});
  assert.equal(last.funds.fieldObservedAt.statement,start);
});

test('statement-only retries retain payment and statement clocks, replace diagnostics and clear on recovery',{skip},async t=>{
  const {begin,finish,release,send,summary,request,web,advance,restart}=await independent(t);
  await send('shops/bind',{shop});
  const first=await begin();
  const payouts={payouts:[],payouts_since:start};
  await finish(first,'funds',{funds:{statement,...payouts}});
  await release(first.autoId);
  advance(15*hour);
  const refresh=await begin(),at=start+15*hour;
  for(const [group,value] of Object.entries({identity,sps,growth,deposit:{...deposit,deposit_flows:[],deposit_refunds:[]}}))
    assert.equal((await finish(refresh,group,value)).saved,true);
  const problem={statement_error:'incomplete',statement_issue:'adjustment_missing'};
  assert.equal((await finish(refresh,'funds',{funds:{...payouts,...problem}})).partial,true);
  await release(refresh.autoId);
  await restart();
  advance(5*minute);
  const retry=await begin();
  assert.deepEqual(retry.metricDue,['statement']);
  const limited={statement_error:'limited',statement_issue:'unsettled_limited'};
  const receipt=await finish(retry,'funds',{funds:limited},{retry:'limited'});
  assert.deepEqual(receipt,{saved:true,partial:true,nextSyncAt:at+5*minute+hour});
  assert.deepEqual(await finish(retry,'funds',{funds:limited},{retry:'limited'}),receipt);
  const row=(await summary()).funds;
  assert.deepEqual(row,{observedAt:at,fieldObservedAt:{statement:start},readRevision:1,
    value:{funds:{...payouts,statement,...limited}}});
  const read=await request('finance/details',web,{key,group:'funds',observedAt:at,readRevision:1});
  assert.deepEqual(read.data.entry,row);
  assert.doesNotMatch(JSON.stringify(await send('overview')),/statement_issue|unsettled_limited/);
  await release(retry.autoId);
  assert.equal((await begin()).skipped,'limited');
  advance(hour);
  const legacy=await begin();
  assert.deepEqual(legacy.metricDue,['statement']);
  await finish(legacy,'funds');
  assert.deepEqual((await summary()).funds.value.funds,{...payouts,statement,statement_error:'failed'});
  await release(legacy.autoId);
  advance(30*minute);
  const recovery=await begin();
  const fresh={...statement,unsettled_amount:'7.0000'};
  assert.equal((await finish(recovery,'funds',{funds:{statement:fresh}})).partial,undefined);
  assert.deepEqual((await summary()).funds,{observedAt:at+35*minute+hour,fieldObservedAt:{payouts:at},
    value:{funds:{...payouts,statement:fresh}}});
});

test('merchant denial affects one group, rate limits pause the site and verification requires an explicit resume',{skip},async t=>{
  const {b,begin,finish,release,send,advance,restart}=await independent(t);
  await send('shops/bind',{shop});
  const lease=await begin();
  const denied=await finish(lease,'identity',undefined,{retry:'denied'});
  assert.deepEqual(denied,{saved:true,partial:true,nextSyncAt:start+15*hour});
  assert.equal((await finish(lease,'sps',sps)).saved,true);
  const half={funds:{statement,payouts_error:'limited'}};
  const limited=await finish(lease,'funds',half,{retry:'limited'});
  assert.equal(limited.nextSyncAt,start+hour);
  await send('auto/finish',{key,autoId:lease.autoId,retry:'limited'});
  await restart();
  advance(59*minute);
  assert.deepEqual(await begin({resumeMetrics:true},b),{skipped:'limited',nextSyncAt:start+hour});
  advance(minute);
  const retry=await begin();
  assert.deepEqual(retry.metricDue,['growth','deposit','deposit_flows','deposit_refunds','payouts']);
  const partial={...deposit,deposit_flows:[],deposit_account:{opened:true,refunds_error:'failed'}};
  assert.equal((await finish(retry,'deposit',partial,{retry:'blocked'})).partial,true);
  assert.deepEqual(await release(retry.autoId),{released:true,blocked:true});
  advance(2*hour);
  assert.equal((await begin({},b)).skipped,'blocked');
  const resumed=await begin({resumeMetrics:true});
  assert.deepEqual(resumed.metricDue,['growth','deposit_refunds','payouts']);
  assert.equal((await finish(resumed,'deposit',{...deposit,deposit_refunds:[]})).saved,true);
  assert.equal((await finish(resumed,'growth',growth)).saved,true);
  const payout={funds:{payouts:[],payouts_since:start,payouts_capped:true}};
  assert.equal((await finish(resumed,'funds',payout)).partial,true);
  assert.equal((await release(resumed.autoId)).nextSyncAt,start+15*hour);
  advance(5*minute);
  assert.deepEqual((await begin()).metricDue,[]);
});

test('a currency change invalidates old lists while an unopened account resolves both without querying them',{skip},async t=>{
  const {begin,finish,release,send,summary,advance}=await independent(t);
  await send('shops/bind',{shop});
  const lease=await begin();
  for(const [group,value] of Object.entries({identity,sps,growth,funds:{funds:{statement,payouts:[],payouts_since:start}}}))
    assert.equal((await finish(lease,group,value)).saved,true);
  const half={...deposit,deposit_account:{opened:true,flows_error:'failed'},deposit_refunds:[{refund_id:'old'}]};
  assert.equal((await finish(lease,'deposit',half)).partial,true);
  await release(lease.autoId);
  advance(5*minute);
  const retry=await begin();
  assert.deepEqual(retry.metricDue,['deposit_flows']);
  const other={...deposit,deposit_currency:'USD',deposit_flows:[]};
  assert.equal((await finish(retry,'deposit',other)).partial,true);
  assert.deepEqual((await summary()).deposit.value,other);
  assert.equal((await release(retry.autoId)).nextSyncAt,start+10*minute);
  advance(5*minute);
  const next=await begin();
  assert.deepEqual(next.metricDue,['deposit_refunds']);
  const closed={deposit_account:{opened:false},deposit_balance:'0',deposit_flows:[],deposit_refunds:[]};
  assert.equal((await finish(next,'deposit',closed)).partial,undefined);
  await release(next.autoId);
  assert.deepEqual((await summary()).deposit.value,closed);
  assert.deepEqual((await begin()).metricDue,[]);
});

test('the 20-hour catalog window never suppresses metrics or lets an older product ticket overwrite them',{skip},async t=>{
  const {b,begin,finish,release,send,product,summary,advance}=await independent(t);
  await send('shops/bind',{shop});
  await product(true);
  const {sequence}=await send('summary/start',{shop,observedAt:start,productVersion:1,financeVersion:1},b);
  const patch={key,sequence,observedAt:start};
  await send('summary/finish',{...patch,group:'count',value:{count:1}},b);
  const base={...scope,sequence,total:1};
  const task={...base,...await send('products/begin',base,b)};
  await send('products/upload',{...task,batch_no:1,items:[{product_id:'22',title:'模拟商品'}]},b);
  await send('products/complete',{...task,product_ids:['22']},b);
  const lease=await begin();
  assert.deepEqual(lease.metricDue,metrics);
  assert.equal(lease.productEnabled,false);
  assert.equal(lease.nextSyncAt,start+20*hour);
  assert.equal((await finish(lease,'identity',identity)).saved,true);
  await release(lease.autoId);
  assert.equal((await send('summary/finish',{...patch,group:'identity',value:{shop_name:'旧页'}},b)).saved,false);
  const legacy=await send('summary/start',{shop,observedAt:start},b);
  const later={...patch,sequence:legacy.sequence};
  assert.equal((await send('summary/finish',{...later,group:'count',value:{count:1}},b)).saved,true);
  assert.equal((await send('summary/finish',{...later,group:'identity',value:{shop_name:'旧版'}},b)).saved,false);
  assert.deepEqual((await summary()).identity,{observedAt:start,value:identity});
  advance(15*hour);
  const next=await begin();
  assert.deepEqual(next.metricDue,metrics);
  assert.equal(next.productEnabled,false);
  advance(hour);
  assert.equal((await finish(next,'sps',sps)).saved,false);
  assert.equal((await release(next.autoId)).released,false);
});

test('a denied financial part waits for the normal window while a failed sibling retries without a fake success timestamp',{skip},async t=>{
  const {b,begin,finish,release,send,summary,advance}=await independent(t);
  await send('shops/bind',{shop});
  const lease=await begin();
  for(const [group,value] of Object.entries({identity,sps,growth}))
    assert.equal((await finish(lease,group,value)).saved,true);
  const half={...deposit,deposit_account:{opened:true,flows_error:'denied',refunds_error:'incomplete'}};
  assert.equal((await finish(lease,'deposit',half)).partial,true);
  const errors={funds:{statement_error:'denied',statement_issue:'settled_denied',payouts_error:'failed'}};
  assert.deepEqual(await finish(lease,'funds',errors),{saved:true,partial:true,nextSyncAt:start+5*minute});
  await release(lease.autoId);
  assert.deepEqual((await summary()).funds,{failedAt:start,value:errors});
  const {sequence}=await send('summary/start',{shop,observedAt:start,financeVersion:1},b);
  const patch={key,sequence,observedAt:start};
  assert.equal((await send('summary/finish',{...patch,group:'count',value:{count:1}},b)).saved,true);
  assert.equal((await send('summary/finish',{...patch,group:'funds',value:{funds:{statement}}},b)).saved,false);
  advance(5*minute);
  const retry=await begin();
  assert.deepEqual(retry.metricDue,['deposit_refunds','payouts']);
  assert.equal((await finish(retry,'deposit',{...deposit,deposit_refunds:[]})).partial,true);
  assert.equal((await finish(retry,'funds',{funds:{payouts:[],payouts_since:start}})).partial,true);
  assert.equal((await release(retry.autoId)).nextSyncAt,start+15*hour);
  const result=await summary();
  assert.deepEqual(result.funds,{observedAt:start+5*minute,
    value:{funds:{payouts:[],payouts_since:start,statement_error:'denied',statement_issue:'settled_denied'}}});
  assert.deepEqual(result.deposit.value.deposit_account,{opened:true,flows_error:'denied'});
});
