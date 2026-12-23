import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createAutoSync,dueAlarm,recoveryAlarm} from '../src/operations-auto-sync.js';
import {operationsShopKey} from '../src/operations-model.js';
import {uploadCatalog} from '../src/operations-product-sync.js';

const hour=3600000,start=Date.UTC(2026,11,15);
const shop={bindingKey:'735300001TH',sellerId:'9007199254740993111',region:'TH',origin:'https://seller-th.tiktok.com'};
const bound={shop,tabId:1,assertPage:async()=>{},assertCurrent:async()=>{}};
const connection={origin:'https://operations.invalid',username:'local-fixture',credential:'fixture'};
const reservation={autoId:'lease',expiresAt:start+hour,healthEnabled:false,productEnabled:true};

function profile(){
  const data={},alarms={};
  const local={get:async key=>({[key]:data[key]}),set:async patch=>Object.assign(data,patch),remove:async key=>{delete data[key];}};
  const chrome={storage:{local,session:{set:async()=>{}}},permissions:{contains:async()=>true},
    alarms:{get:async key=>alarms[key],create:async(key,{when})=>{alarms[key]={scheduledTime:when};},
      clear:async key=>delete alarms[key]}};
  const worker=(request,readProducts,now=()=>start,current=connection)=>{
    const sync=createAutoSync({chrome,request,readProducts,now,storedSession:async()=>current,checkReceipt:async()=>{}});
    return (source=bound)=>sync.scan(current,{bound:source});
  };
  return {data,local,worker,wake:(key=dueAlarm)=>alarms[key]?.scheduledTime};
}

test('a verified short job precedes ordinary work and can run again during a long catalog read',async()=>{
  const events=[],catalog=Promise.withResolvers(),started=Promise.withResolvers();
  const later=Promise.withResolvers(),release=Promise.withResolvers();
  let wake,checks=0;
  const chrome={storage:{local:profile().local,session:{set:async()=>{}}},permissions:{contains:async()=>true},
    alarms:{get:async key=>key===dueAlarm&&wake?{scheduledTime:wake}:undefined,
      create:async(key,{when})=>{if(key===dueAlarm)wake=when;},clear:async()=>{}}};
  const sync=createAutoSync({chrome,now:()=>start,storedSession:async()=>connection,checkReceipt:async()=>{},
    request:async(_,route)=>{
      events.push(route);
      return route==='auto/start'?reservation:{released:true,nextSyncAt:start+hour};
    },
    readProducts:async()=>{events.push('catalog');started.resolve();return catalog.promise;},
    runShort:async({bound})=>{
      await bound.assertCurrent();
      events.push('short');
      if(++checks===2){later.resolve();await release.promise;}
      return {nextSyncAt:start+(checks===1?120000:60000)};
    }});
  const scan=()=>sync.scan(connection,{bound});
  const first=scan();
  await started.promise;
  const second=scan(),third=scan();
  await later.promise;
  assert.deepEqual(events,['short','auto/start','catalog','short']);
  release.resolve();
  catalog.resolve({status:'completed'});
  await Promise.all([first,second,third]);
  assert.deepEqual(events,['short','auto/start','catalog','short','auto/finish']);
  assert.equal(wake,start+60000);
});

test('an unresolved metric receipt is reconciled without a document before requesting fresh work',async()=>{
  const f=profile(),calls=[];
  const id=JSON.stringify([connection.origin,connection.username,shop.bindingKey,operationsShopKey(shop)]);
  const key='operationsMetricPending:'+id;
  f.data[key]={sequence:45,group:'funds'};
  const scan=f.worker(async(_,route,body)=>{
    calls.push(route);
    if(route==='summary/status'){
      assert.equal(body.sequence,45);
      return {groups:['funds']};
    }
    assert.equal(body.metricVersion,undefined);
    return {skipped:'interval'};
  });
  await scan({...bound,tabId:undefined});
  assert.deepEqual(calls,['summary/status','auto/start']);
  assert.equal(f.data[key],undefined);
});

test('a worker interrupted during its first read leaves a wakeup by the lease deadline',async()=>{
  const p=profile(),entered=Promise.withResolvers(),resume=Promise.withResolvers();
  const scan=p.worker(async(_,route)=>route==='auto/start'?reservation:{released:true},
    async()=>{entered.resolve();return resume.promise;});
  const pending=scan();
  await entered.promise;
  const when=Math.min(p.wake()??Infinity,p.wake(recoveryAlarm)??Infinity);
  resume.resolve({status:'completed'});
  await pending;
  assert.ok(when>start&&when<=reservation.expiresAt,'missing alarm while the first merchant read was pending');
  assert.equal(p.wake(recoveryAlarm),undefined);
});

test('offline before auto/start schedules another attempt without a page reload',async()=>{
  const p=profile(),calls=[];
  let online=false;
  let time=start;
  const scan=p.worker(async(_,route)=>{
    calls.push(route);
    if(!online)throw new TypeError('Failed to fetch');
    return route==='auto/start'?reservation:{released:true};
  },async()=>{calls.push('catalog');return {status:'completed'};},()=>time);
  await scan();
  assert.deepEqual(calls,['auto/start']);
  assert.ok(p.wake()>=start+60000&&p.wake()<=start+300000,'missing short retry after disconnect');
  time=p.wake();
  online=true;
  await scan();
  assert.deepEqual(calls,['auto/start','auto/start','catalog','auto/finish']);
});

test('a rotated login preserves an unreadable receipt and can sync a new catalog once due',async t=>{
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs').catch(error=>{
    if(error.code!=='ERR_MODULE_NOT_FOUND'||!/(?:'pg'|'@electric-sql\/pglite')/.test(error.message))throw error;
    return {};
  });
  if(!fixture)return t.skip('requires operations-service dependencies');
  let time=start;
  const now=()=>time,f=await fixture(t,{fixtureMode:false,now}),p=profile();
  const browser=randomUUID(),scope={key:operationsShopKey(shop),bindingKey:shop.bindingKey};
  const account=[connection.origin,connection.username],receipts=[],uploads=[];
  let device=await f.device(browser);
  const send=async(route,input)=>{
    const {data,status}=await f.request('device/'+route,device,input,route==='products/status'?[200,409]:200);
    if(route==='products/status')receipts.push(status);
    if(status===409)throw Object.assign(Error('receipt unavailable'),{status});
    if(route==='products/complete'){
      uploads.push(input.sync_key);
      if(uploads.length===1)throw new TypeError('completion reply lost');
    }
    return data;
  };
  await send('shops/bind',{shop});
  await send('product-flags',{name:'product_auto_sync_enabled',enabled:true});
  const login=()=>p.worker((_,route,input)=>send(route,input),async({autoId})=>{
    const {sequence}=await send('summary/start',{shop,autoId,observedAt:time,productVersion:1});
    await send('summary/finish',{...scope,sequence,observedAt:time,group:'count',value:{count:1}});
    return uploadCatalog({items:[{product_id:'1234',title:'模拟商品'}],total:1,scope:{...scope,sequence},
      account,local:p.local,now,assertPage:bound.assertPage,request:send,silent:true});
  },now,{...connection,credential:device.authorization});

  const first=login();
  await first();
  assert.equal(uploads.length,1);
  const key='operationsProductSync:'+JSON.stringify([...account,shop.bindingKey,scope.key]);
  const pending=p.data[key];
  assert.equal(pending.pending,uploads[0]);
  device=await f.device(browser);
  const scan=login();
  await scan();
  assert.deepEqual(receipts,[409]);
  assert.deepEqual(p.data[key],pending);
  assert.equal(uploads.length,1);
  time+=20*hour+1;
  let switched=false;
  await scan({...bound,assertCurrent:async()=>{
    if(switched)throw Object.assign(Error('shop changed'),{scopeChanged:true});
    switched=true;
  }});
  assert.deepEqual(p.data[key],pending);
  assert.equal(uploads.length,1);
  await scan();
  assert.deepEqual(receipts,[409,409,409]);
  assert.equal(uploads.length,2,'new login must be able to publish a fresh sequence');
  assert.notEqual(uploads[1],uploads[0]);
  assert.deepEqual(p.data[key+':unconfirmed:'+uploads[0]],pending);
  assert.equal(p.data[key].pending,undefined);
});
