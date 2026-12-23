import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createOperationsBridge} from '../src/operations-bridge.js';
import {createAutoSync} from '../src/operations-auto-sync.js';
import {createUnreadSync,unreadAlarm} from '../src/operations-unread-sync.js';
import {readCustomerUnread} from '../src/operations-unread-read.js';
import {operationsShopKey} from '../src/operations-model.js';

const now=Date.UTC(2026,11,15),minute=60000;
const shop={sellerId:'9007199254740993245',region:'TH',bindingKey:'9007199254740994234TH',
  origin:'https://api16-normal-sg.tiktokshopglobalselling.com',sellerType:1};
const pageOrigin='https://seller.tiktokshopglobalselling.com';
const connection={origin:'https://operations.invalid',username:'local-fixture',credential:'fixture-device',unreadVersion:1};
const area=state=>({
  get:async key=>structuredClone({[key]:state[key]}),
  set:async patch=>Object.assign(state,structuredClone(patch)),
  remove:async key=>{delete state[key];}
});
function localRun(){
  const state={},events=[];
  const f={events,state,time:now,allowed:true,active:true,
    read:async()=>({count:5,scope:'shop',delaySeconds:90,otherShop:'discard',agent:'private'}),
    request:async(route,body)=>{
      if(route==='auto/start')return {unreadVersion:1,autoId:'ticket',sequence:8,expiresAt:f.time+minute};
      if(route==='auto/finish')return {saved:true,sequence:body.sequence,nextSyncAt:f.time+90000};
      throw new Error(route);
    }};
  const check=async()=>{if(!f.active)throw Object.assign(Error('switched'),{scopeChanged:true});};
  const context={connection,bound:{shop,assertCurrent:check,assertPage:check},now:()=>f.time,recover:async()=>{}};
  f.restart=()=>{
    const task=createUnreadSync({chrome:{storage:{local:area(state)},permissions:{contains:async()=>f.allowed}},
      request:async(_,route,body)=>{events.push([route,body]);return f.request(route,body);},read:async()=>f.read()});
    f.run=(patch={})=>task({...context,...patch});
  };
  f.restart();
  return f;
}

test('short task uses only its verified shop, never persists counts or forwards extra response data',async()=>{
  const f=localRun();
  assert.deepEqual(await f.run(),{nextSyncAt:now+90000});
  assert.deepEqual(f.state,{});
  const [[start,grant],[finish,snapshot]]=f.events;
  assert.equal(start,'auto/start');
  assert.equal(grant.shop,undefined);
  assert.equal(grant.unreadShop.sellerId,shop.sellerId);
  assert.equal(finish,'auto/finish');
  assert.deepEqual(snapshot,{key:operationsShopKey(shop),bindingKey:shop.bindingKey,task:'customerUnread',
    unreadVersion:1,sequence:8,autoId:'ticket',observedAt:now,count:5,scope:'shop',delaySeconds:90});
});

test('lost upload reply and offline status survive restart without replaying the count',async()=>{
  const f=localRun(),respond=f.request;
  f.request=async(route,body)=>{if(route==='auto/start')return respond(route,body);throw new TypeError('offline');};
  await assert.rejects(f.run(),/offline/);
  assert.deepEqual(Object.values(f.state),[{autoId:'ticket',sequence:8}]);
  f.restart();
  f.request=async()=>({sequence:8,saved:true,nextSyncAt:now+minute});
  await f.run();
  assert.deepEqual(f.events.map(e=>e[0]),['auto/start','auto/finish','summary/status','summary/status']);
  assert.deepEqual(f.state,{});
});

test('a late response cannot erase a newer short receipt, even for the same binding',async()=>{
  const f=localRun(),respond=f.request;
  f.request=async(route,body)=>{
    if(route==='auto/finish')f.state[Object.keys(f.state)[0]]={autoId:'newer',sequence:9};
    return respond(route,body);
  };
  await assert.rejects(f.run(),/待核对/);
  assert.deepEqual(Object.values(f.state),[{autoId:'newer',sequence:9}]);
});

test('a retained .40 login negotiates support before requesting a short task',async()=>{
  const f=localRun(),old={connection:{...connection,unreadVersion:undefined}};
  f.request=async()=>({autoSyncVersion:1});
  await f.run(old);await f.run(old);
  assert.deepEqual(f.events.map(e=>e[0]),['health?unreadVersion=1']);
  const respond=localRun().request;
  f.restart();
  f.request=async(route,body)=>route.startsWith('health')?{unreadVersion:1}:respond(route,body);
  await f.run(old);
  assert.deepEqual(f.events.slice(-2).map(e=>e[0]),['auto/start','auto/finish']);
});

test('lost identity, withdrawn merchant permissions and an expired grant discard the number',async()=>{
  for(const patch of [{active:false},{allowed:false},{time:now+minute}]){
    const f=localRun();
    f.read=async()=>{Object.assign(f,patch);return {count:3,scope:'shop'};};
    await assert.rejects(f.run(),{scopeChanged:true});
    assert.deepEqual(f.events.map(e=>e[0]),['auto/start']);
    assert.deepEqual(f.state,{});
  }
});

test('merchant failures are reported without guessing zero or leaking a raw error',async()=>{
  for(const [flags,reason] of [[{merchantStatus:401},'login'],[{merchantStatus:403},'denied'],
      [{manualVerification:true},'blocked'],[{rateLimited:true},'limited'],[{},'failed']]){
    const f=localRun();
    f.read=async()=>{throw Object.assign(Error('raw private data'),flags);};
    await f.run();
    const body=f.events[1][1];
    assert.equal(body.error,reason);
    assert.ok(!('count' in body)&&!('scope' in body));
    assert.doesNotMatch(JSON.stringify(body),/private/);
  }
});

test('a challenge during a merchant resume cannot restart ordinary reads, but a messaging-only denial stays isolated',async()=>{
  for(const [flags,allowed] of [[{manualVerification:true},false],[{merchantStatus:401},false],
      [{rateLimited:true},false],[{merchantStatus:403},true]]){
    const alarms=new Map(),events=[],session={};
    const chrome={storage:{local:area({}),session:area(session)},permissions:{contains:async()=>true},
      alarms:{get:async key=>alarms.get(key),clear:async key=>alarms.delete(key),
        create:async(key,{when})=>alarms.set(key,{scheduledTime:when})}};
    const request=async(_,route,body)=>{
      events.push([route,body.task]);
      if(!body.task)return {skipped:'interval'};
      if(route==='auto/start')return {unreadVersion:1,autoId:'ticket',sequence:8,expiresAt:now+minute};
      return {saved:true,sequence:8,nextSyncAt:now+3600000};
    };
    const runShort=createUnreadSync({chrome,request,read:async()=>{throw Object.assign(Error(),flags);}});
    const sync=createAutoSync({chrome,storedSession:async()=>connection,request,now:()=>now,checkReceipt:async()=>{},
      runShort,shortAlarm:unreadAlarm,shortRecovery:'recovery'});
    const bound={shop,assertCurrent:async()=>{},assertPage:async()=>{},tabId:1,documentId:'doc'};
    await sync.scan(connection,{bound,resumeMetrics:true});
    assert.equal(events.length,allowed?3:2);
    assert.equal(alarms.has('recovery'),false);
    assert.equal(alarms.get(unreadAlarm).scheduledTime,now+3600000);
  }
});

const requireService=createRequire(new URL('../operations-service/package.json',import.meta.url));
let skip=false;
try{requireService.resolve('pg');requireService.resolve('@electric-sql/pglite');}
catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;skip='Requires operations-service dependencies';}

test('tabless plugin login → merchant metrics → authenticated website, 0 → 5 → 0 with ordinary modules off',{skip},async t=>{
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const {origin,username}=connection;
  let clock=now,unread=0,metrics=0;
  const f=await fixture(t,{fixtureMode:false,now:()=>clock});
  const web=await f.website();
  await f.request('device/shops/bind',await f.device(),{shop});
  const app={url:'chrome-extension://'+'a'.repeat(32)+'/app.html'};
  const local={operationsObservedSeller:{pageOrigin,account:JSON.stringify([origin,username]),shop}};
  const session={},alarms=new Map(),errors=[],events=[];
  let alarm;
  const chrome={runtime:{getURL:()=>app.url},permissions:{contains:async()=>true},storage:{local:area(local),session:area(session)},
    alarms:{get:async name=>alarms.get(name),clear:async name=>alarms.delete(name),
      create:async(name,spec)=>alarms.set(name,{scheduledTime:spec.when??clock+spec.delayInMinutes*minute}),
      onAlarm:{addListener:fn=>{alarm=fn;}}}};
  const locks=Object.getOwnPropertyDescriptor(navigator,'locks');
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:(_,fn)=>fn()}});
  t.after(()=>{if(locks)Object.defineProperty(navigator,'locks',locks);else delete navigator.locks;});
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const dest=new URL(url);
    try{
      if(dest.origin===origin){
        const route=url.split('/api/v1/')[1],body=options.body&&JSON.parse(options.body);
        events.push([route,body?.task]);
        if(route==='device/login'){
          assert.equal(body.unreadVersion,1);
          const headers=await f.device(body.browserId);
          return Response.json({username,credential:headers.authorization.slice(7),autoSyncVersion:1,unreadVersion:1});
        }
        return Response.json((await f.request(route,{authorization:options.headers.Authorization},body)).data);
      }
      assert.equal(dest.origin,shop.origin);
      assert.equal(options.credentials,'include');
      if(dest.pathname.endsWith('/get_shop_and_customer_service_info'))return Response.json({code:0,data:{
        oec_shop_id:shop.sellerId,shop_region:shop.region,im_shop_id:'31',is_main_account:true,is_single_customer_service_shop:true,
        customer_service_info:{im_shop_id:'31',im_customer_service_id:'51'}}});
      assert.ok(dest.pathname.endsWith('/get_shop_live_metrics'));
      metrics++;
      return Response.json({code:0,data:{delay_seconds:60,shop_live_metrics:[
        {oec_shop_id:'44',unread_count:23},{oec_shop_id:'45',unread_count:9},
        {oec_shop_id:shop.sellerId,unread_count:unread},{oec_shop_id:'46',unread_count:1}]}});
    }catch(error){errors.push(error);throw error;}
  });
  const ordinary=[];
  const bridge=createOperationsBridge({chrome,now:()=>clock,readUnread:readCustomerUnread,
    readMetric:async(_,group)=>{ordinary.push(group);throw new TypeError('offline');},
    discoverSellers:async()=>[],isMerchant:url=>url===pageOrigin,
    bindCachedSeller:async source=>({...source,shop,assertPage:source.assertCurrent})});
  await bridge({type:'OPERATIONS_LOGIN',origin,username,password:'simulated'},app);
  for(let i=0;i<500&&!session.operationsAutoStatus?.message.startsWith('最近检查');i++)
    await new Promise(resolve=>setTimeout(resolve,10));
  assert.deepEqual(errors,[]);
  const check=async expected=>{
    const data=(await f.request('overview?view=customerUnread',web)).data;
    assert.equal(data.shops.length,1);
    const item=data.shops[0].customerUnread;
    assert.equal(item.count,expected);
    assert.equal(item.status,'ok');
    assert.equal(item.observedAt,clock);
    assert.equal(alarms.get(unreadAlarm).scheduledTime,clock+minute);
  };
  await check(0);
  assert.deepEqual(ordinary,['identity','sps','growth','deposit','funds']);
  ordinary.length=0;
  const notice=structuredClone(session.operationsAutoStatus);
  for(const count of [5,0]){
    clock+=minute;
    unread=count;
    alarms.delete(unreadAlarm);
    await alarm({name:unreadAlarm});
    assert.deepEqual(errors,[]);
    await check(count);
    assert.deepEqual(session.operationsAutoStatus,notice);
  }
  assert.equal(metrics,3);
  assert.deepEqual(ordinary,[]);
  assert.equal(events.filter(([path,task])=>path==='device/auto/start'&&!task).length,1);
  assert.equal(events.filter(([path,task])=>path==='device/auto/finish'&&task==='customerUnread').length,3);
  await bridge({type:'OPERATIONS_LOGOUT',accountOrigin:origin,accountUsername:username},app);
  assert.equal(alarms.size,0);
  await alarm({name:unreadAlarm});
  assert.equal(metrics,3);
});
