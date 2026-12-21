import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createOperationsBridge} from '../src/operations-bridge.js';
import {createAutoSync,dueAlarm} from '../src/operations-auto-sync.js';
import {HEALTH_SYNC_INTERVAL,operationsShopKey} from '../src/operations-model.js';

const origin='https://operations.invalid',username='local-fixture';
const base=Date.UTC(2026,11,15);
const app={url:'chrome-extension://'+'a'.repeat(32)+'/app.html?view=account'};
const sg={sellerId:'9007199254740993234',bindingKey:'9007199254740994123SG',name:'甲',region:'SG',origin:'https://seller-sg.tiktok.com'};
const th={...sg,sellerId:'9007199254740993245',bindingKey:'9007199254740994234TH',name:'乙',region:'TH',origin:'https://seller-th.tiktok.com'};
const page=(id,shop)=>({sender:{tab:{id,url:shop.origin},frameId:0,url:shop.origin,documentId:'doc'+id},epoch:2,shop});
const store=values=>({
  get:async key=>structuredClone(key===null?values:{[key]:values[key]}),
  set:async patch=>Object.assign(values,structuredClone(patch)),
  remove:async key=>{delete values[key];}
});
function simulation(){
  const state={local:{},session:{},alarm:new Map(),pages:[page(1,sg),page(2,sg),page(3,th)],time:base,allowed:true,reads:[]};
  const event=key=>({addListener:fn=>{state[key]=fn;}});
  const chrome={
    runtime:{getURL:()=>app.url,onStartup:event('startup'),onInstalled:event('installed')},
    permissions:{contains:async ({origins})=>state.allowed&&origins[0]===origin+'/*'},
    alarms:{get:async name=>state.alarm.get(name),create:async (name,spec)=>state.alarm.set(name,{...spec,scheduledTime:spec.when??state.time+spec.delayInMinutes*60000}),
      clear:async name=>state.alarm.delete(name),onAlarm:event('onAlarm')},
    webNavigation:{getFrame:async({tabId})=>state.pages.find(p=>p.sender.tab.id===tabId)?.sender},
    storage:{local:store(state.local),session:store(state.session)}
  };
  const bindSeller=async(sender,epoch)=>{
    const p=state.pages.find(p=>p.sender.tab.id===sender.tab.id);
    if(!p||!p.shop||p.epoch!==epoch)throw new Error('missing');
    const shop=p.shop;
    const check=async()=>{if(p.shop!==shop)throw Object.assign(new Error('changed'),{scopeChanged:true});};
    return {tabId:sender.tab.id,documentId:sender.documentId,shop,url:sender.url,assertCurrent:check,assertPage:check};
  };
  const deps={chrome,bindSeller,discoverSellers:async()=>state.pages,now:()=>state.time,
    isMerchant:url=>[sg.origin,th.origin].includes(url),readHealth:async bound=>{
      state.reads.push(bound.shop);
      await state.inRead?.(bound);
      return {finishedAt:state.time,shop:{recent_records:[],recent_negative_reviews:[],health_score:238,
        negative_review_stats:{total_rate:0},review_count:0,neutral_review_count:0,positive_review_count:0},
        readStatus:{violations:{complete:true,total:0},reviews:{complete:true,total:0},score:true,stats:true}};
    }};
  const create=()=>createOperationsBridge(deps);
  return Object.assign(state,{deps,chrome,create});
}
function locks(t){
  const original=Object.getOwnPropertyDescriptor(navigator,'locks');
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:(_,fn)=>fn()}});
  t.after(()=>{if(original)Object.defineProperty(navigator,'locks',original);else delete navigator.locks;});
}
async function until(check){
  for(let i=0;i<500;i++){
    if(check())return;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  assert.fail('No completion notice');
}
const auth={accountOrigin:origin,accountUsername:username};
const auto={type:'OPERATIONS_AUTO',contextEpoch:2};
const key=operationsShopKey(sg);

test('one serial queue deduplicates pages, separates sites and never runs an unapproved module', async()=>{
  const f=simulation(),connection={origin,username,credential:'device'};
  const calls=[],active=new Set();
  const controller=createAutoSync({...f.deps,storedSession:async()=>connection,observeSeller:(_,sender,epoch)=>f.deps.bindSeller(sender,epoch),
    checkReceipt:async()=>{},request:async(_,route,input)=>{
      if(route==='auto/start'){
        assert.equal(active.size,0);
        active.add(input.shop);
        calls.push('start '+input.shop.name);
        return {autoId:'simulated',healthEnabled:input.shop===sg,productEnabled:input.shop===th,
          healthAllowed:input.shop===sg,expiresAt:base+3600000};
      }
      assert.equal(route,'auto/finish');
      active.clear();
      return {released:true,nextSyncAt:base+(input.key===key?800000:400000)};
    },collect:async(_,bound)=>{calls.push('health '+bound.shop.name);return {saved:true};},
    readProducts:async({bound,healthEnabled})=>{assert.equal(healthEnabled,false);calls.push('products '+bound.shop.name);return {status:'completed'};}});
  const result=await Promise.all([controller.scan(connection),controller.scan(connection,{page:f.pages[1]})]);
  assert.deepEqual(result,[{checked:2},{checked:1}]);
  assert.deepEqual(calls,['start 甲','health 甲','start 乙','products 乙']);
  assert.equal(f.alarm.get(dueAlarm).scheduledTime,base+400000);
  assert.doesNotMatch(JSON.stringify(f.session),/device|simulated/);
  f.allowed=false;
  assert.equal((await controller.scan(connection)).skipped,'permission');
  assert.equal(calls.length,4);
});

test('an expired reservation, verification request or revoked permission stops the next module and releases the site',async()=>{
  for(const stop of ['expiry','verification','permission','rate']){
    const f=simulation(),connection={origin,username,credential:'device'};
    const routes=[];
    const controller=createAutoSync({...f.deps,storedSession:async()=>connection,
      observeSeller:(_,sender,epoch)=>f.deps.bindSeller(sender,epoch),checkReceipt:async()=>{},
      request:async(_,route)=>{
        routes.push(route);
        return route==='auto/start'?{autoId:'grant',healthEnabled:true,healthAllowed:true,productEnabled:true,
          expiresAt:f.time+60000}:{released:true};
      },collect:async()=>{
        if(stop==='verification')throw Object.assign(new Error(),{manualVerification:true});
        if(stop==='rate')return {rateLimited:true};
        if(stop==='expiry')f.time+=60000;
        if(stop==='permission')f.allowed=false;
        return {saved:true};
      },readProducts:async()=>{routes.push('unexpected');}});
    await controller.scan(connection,{page:f.pages[0]});
    assert.deepEqual(routes,['auto/start','auto/finish'],stop);
    assert.match(f.session.operationsAutoStatus.message,/变化|验证|限流/);
  }
});

test('an explicit website handoff starts the same scan; a plain website or stale frame cannot start it',async t=>{
  locks(t);
  const f=simulation(),urls=[];
  const url=origin+'/?auth=login&from=tk-plugin';
  f.pages.push({sender:{tab:{id:9},frameId:0,documentId:'login',url}});
  f.session.operationsWebsiteLogin={origin,tabId:9,documentId:'login'};
  f.deps.discoverSellers=async()=>[f.pages[0]];
  t.mock.method(globalThis,'fetch',async address=>{
    const route=address.split('/device/')[1];
    urls.push(route);
    if(route==='handoff')return Response.json({username,credential:'opaque',autoSyncVersion:1});
    assert.equal(route,'auto/start');
    return Response.json({skipped:'unbound'});
  });
  const send=f.create(),sender=f.pages[3].sender;
  const login={type:'OPERATIONS_WEBSITE_HANDOFF',handoff:'A'.repeat(43)};
  await assert.rejects(send(login,{...sender,documentId:'stale'}));
  assert.equal((await send(auto,sender)).skipped,'page');
  assert.deepEqual(urls,[]);
  await send(login,sender);
  await until(()=>f.session.operationsAutoStatus?.message.includes('绑定'));
  assert.deepEqual(urls,['handoff','auto/start']);
  assert.equal(f.reads.length,0);
  assert.equal((await send(auto,{...f.pages[0].sender,url:origin})).skipped,'page');
  assert.equal((await send(auto,{...f.pages[0].sender,frameId:2})).skipped,'page');
  assert.equal((await send(auto,{...f.pages[0].sender,documentId:'other'})).skipped,'page');
});

const requireService=createRequire(new URL('../operations-service/package.json',import.meta.url));
let skip=false;
try{requireService.resolve('pg');requireService.resolve('@electric-sql/pglite');}
catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;skip='Requires operations-service dependencies';}
test('direct login to an in-memory service, first binding, lost receipt, restart, expiry and reconnect', {skip},async t=>{
  locks(t);
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const service=await fixture(t,{fixtureMode:false});
  const f=simulation(),routes=[],errors=[];
  const headers=await service.device();
  const request=async(route,input)=>(await service.request('device/'+route,headers,input)).data;
  await request('health',{enabled:true});
  await request('shops/bind',{shop:sg});
  let lose=true,statusOffline=false;
  t.mock.method(globalThis,'fetch',async(address,options)=>{
    assert.ok(address.startsWith(origin+'/api/v1/device/'));
    const route=address.split('/device/')[1];
    routes.push(route);
    if(route==='login')return Response.json({username,credential:headers.authorization.slice(7),autoSyncVersion:1});
    assert.equal(options.headers.Authorization,headers.authorization);
    if(route==='sync/status'&&statusOffline)throw new TypeError('Failed to fetch');
    let data;
    try{data=await request(route,options.body&&JSON.parse(options.body));}
    catch(error){errors.push(error);throw error;}
    if(route==='sync/finish'&&lose){lose=false;throw new TypeError('Failed to fetch');}
    return Response.json(data);
  });
  let send=f.create();
  const login=await send({type:'OPERATIONS_LOGIN',origin,username,password:'mock'},app);
  assert.deepEqual(login,{origin,username});
  await until(()=>f.session.operationsAutoStatus?.message.startsWith('最近检查'));
  assert.deepEqual(errors,[]);
  assert.deepEqual(f.reads,[sg]);
  assert.equal(routes.filter(r=>r==='auto/start').length,2);
  assert.equal(routes.filter(r=>r==='sync/finish').length,1);
  assert.equal(routes.filter(r=>r==='sync/status').length,1);
  assert.equal((await request('overview')).shops[0].snapshot.score.value,238);
  assert.equal(f.alarm.get(dueAlarm).scheduledTime,base+HEALTH_SYNC_INTERVAL);
  const bind=await send({type:'OPERATIONS_BIND',...auth,key:operationsShopKey(th),bindingKey:th.bindingKey,contextEpoch:2},
    {...app,tab:f.pages[2].sender.tab});
  assert.equal(bind.sync.saved,true);
  await until(()=>routes.filter(r=>r==='auto/start').length===3);
  await f.startup();
  assert.deepEqual(f.reads,[sg,th]);
  f.pages=f.pages.slice(0,1);
  f.time+=HEALTH_SYNC_INTERVAL;service.advance(HEALTH_SYNC_INTERVAL);
  lose=statusOffline=true;
  await f.onAlarm({name:dueAlarm});
  assert.match(f.session.operationsAutoStatus.message,/待核对/);
  assert.ok(Object.keys(f.local).some(k=>k.startsWith('operationsHealthReceipt:')));
  send=f.create();
  statusOffline=false;
  await f.startup();
  assert.equal(routes.filter(r=>r==='sync/status').length,3);
  assert.equal(routes.filter(r=>r==='sync/finish').length,3);
  assert.ok(!Object.keys(f.local).some(k=>k.startsWith('operationsHealthReceipt:')));
  assert.deepEqual(f.reads,[sg,th,sg]);
  assert.deepEqual(errors,[]);
  f.pages=[];
  await f.startup();
  assert.match(f.session.operationsAutoStatus.message,/等待已登录/);
  await send({type:'OPERATIONS_LOGOUT',...auth},app);
  assert.equal(f.local.operationsAccountSession,undefined);
  assert.equal(f.alarm.size,0);
  assert.equal(f.session.operationsAutoStatus,undefined);
});

test('opening a new session, seller switch and a revoked origin all stop the old upload',async t=>{
  const f=simulation();
  const routes=[];
  f.pages=f.pages.slice(0,1);
  f.local.operationsAccountSession={origin,username,credential:'first'};
  t.mock.method(globalThis,'fetch',async(address,options)=>{
    const route=address.split('/device/')[1];
    routes.push(route);
    const reply={'health':{autoSyncVersion:1,healthEnabled:true},
      'auto/start':{autoId:'ticket',healthEnabled:true,productEnabled:false,expiresAt:f.time+3600000},
      'sync/start':{sequence:1},'auto/finish':{released:true}};
    return Response.json(reply[route]??{});
  });
  const send=f.create();
  f.inRead=()=>{f.pages[0].shop=th;};
  await send(auto,f.pages[0].sender);
  assert.deepEqual(routes,['health','auto/start','sync/start','auto/finish']);
  assert.match(f.session.operationsAutoStatus.message,/变化/);
  f.inRead=()=>{f.local.operationsAccountSession.credential='second';};
  await send(auto,f.pages[0].sender);
  assert.equal(routes.includes('sync/finish'),false);
  f.allowed=false;
  f.local.operationsAccountSession.autoSyncVersion=1;
  assert.equal((await send(auto,f.pages[0].sender)).skipped,'permission');
  assert.equal(f.reads.length,2);
});
