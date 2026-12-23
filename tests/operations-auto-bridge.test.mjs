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
const statement={currency:'USD',settled_amount:'80.0000',adjustment_amount:'5.0000',paid_amount:'0.0000',unsettled_amount:'20.0000'};
const metricValue=async({shop},group,{parts})=>({
  identity:{shop_name:shop.name,shop_status:2},sps:{sps_score:4},growth:{order_limit:0,novice_status:2},
  deposit:{deposit_account:{opened:false},deposit_balance:'0',deposit_flows:[],deposit_refunds:[]},
  funds:{funds:{...(parts?.includes('statement')?{statement}:{}),payouts:[],payouts_since:base-1}},
  health:{health_score:238},violations:{review_cases:[]}
})[group];
function simulation(){
  const state={local:{},session:{},alarm:new Map(),pages:[page(1,sg),page(2,sg),page(3,th)],time:base,allowed:true,reads:[]};
  const event=key=>({addListener:fn=>{state[key]=fn;}});
  const chrome={
    runtime:{getURL:()=>app.url,onStartup:event('startup'),onInstalled:event('installed')},
    permissions:{contains:async ({origins})=>state.allowed&&origins[0]===origin+'/*'},
    alarms:{get:async name=>state.alarm.get(name),create:async (name,spec)=>state.alarm.set(name,{...spec,scheduledTime:spec.when??state.time+spec.delayInMinutes*60000}),
      clear:async name=>state.alarm.delete(name),onAlarm:event('onAlarm')},
    webNavigation:{getFrame:async({tabId})=>state.pages.find(p=>p.sender.tab.id===tabId)?.sender},
    scripting:{executeScript:async({target})=>[{frameId:0,documentId:'doc'+target.tabId,result:null}]},
    storage:{local:store(state.local),session:store(state.session)}
  };
  const bindSeller=async(sender,epoch)=>{
    const p=state.pages.find(p=>p.sender.tab.id===sender.tab.id);
    if(!p||!p.shop||p.epoch!==epoch)throw new Error('missing');
    const shop=p.shop;
    const check=async()=>{if(p.shop!==shop)throw Object.assign(new Error('changed'),{scopeChanged:true});};
    return {tabId:sender.tab.id,documentId:p.sender.documentId,shop,url:p.sender.url,assertCurrent:check,assertPage:check};
  };
  const deps={chrome,bindSeller,discoverSellers:async()=>state.pages,now:()=>state.time,readMetric:metricValue,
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

test('a late unbound reply cannot consume the post-bind scan, even when a page event follows it',async()=>{
  const f=simulation(),connection={origin,username,credential:'device'};
  const waiting=Promise.withResolvers(),reply=Promise.withResolvers(),calls=[];
  const source=await f.deps.bindSeller(f.pages[0].sender,2);
  const controller=createAutoSync({...f.deps,storedSession:async()=>connection,checkReceipt:async()=>{},
    request:async(_,route,input)=>{
      calls.push(route);
      if(calls.length===1){waiting.resolve();return reply.promise;}
      if(route==='auto/start'){
        assert.equal(input.resumeMetrics,true);
        return {autoId:'grant',expiresAt:base+3600000,healthEnabled:false,productEnabled:false,
          metricVersion:1,financeVersion:1,metricSequence:1,metricDue:['statement','payouts']};
      }
      if(route==='summary/finish')assert.deepEqual(input.value.funds.statement,statement);
      return {saved:true,released:true};
    }});
  const first=controller.scan(connection,{bound:source});
  await waiting.promise;
  const binding=controller.scan(connection,{bound:source,resumeMetrics:true,afterHealth:true});
  const tab=controller.scan(connection,{bound:source});
  await new Promise(resolve=>setImmediate(resolve));
  reply.resolve({skipped:'unbound'});
  await Promise.all([first,binding,tab]);
  assert.deepEqual(calls,['auto/start','auto/start','summary/finish','auto/finish']);
  assert.match(f.session.operationsAutoStatus.message,/资金/);
});

test('same-site scans keep a verified seller type across tab deduplication and overlapping triggers',async()=>{
  for(const mode of ['tabs','overlap','blocked']){
    const f=simulation(),connection={origin,username,credential:'device'},starts=[];
    f.pages=[page(1,{...sg}),page(2,{...sg,sellerType:2})];
    const waiting=Promise.withResolvers(),reply=Promise.withResolvers();
    const controller=createAutoSync({...f.deps,storedSession:async()=>connection,checkReceipt:async()=>{},
      observeSeller:(_,sender,epoch)=>f.deps.bindSeller(sender,epoch),
      request:async(_,route,input)=>{
        if(route!=='auto/start')return {saved:true,released:true};
        starts.push(input.shop.sellerType);
        if(input.shop.sellerType===2)return {skipped:'interval'};
        waiting.resolve();
        return reply.promise;
      },readMetric:async()=>{throw Object.assign(Error(),{depositIssue:'seller_type'});}});
    if(mode==='tabs')await controller.scan(connection);
    else{
      const first=controller.scan(connection,{page:f.pages[0]});
      await waiting.promise;
      const later=controller.scan(connection,{page:f.pages[1]});
      const duplicate=controller.scan(connection,{page:f.pages[0]});
      await new Promise(resolve=>setImmediate(resolve));
      reply.resolve(mode==='blocked'?{skipped:'blocked'}:{autoId:'ticket',healthEnabled:false,productEnabled:false,
        expiresAt:base+3600000,metricVersion:1,financeVersion:1,metricSequence:5,metricDue:['deposit']});
      await Promise.all([first,later,duplicate]);
    }
    assert.deepEqual(starts,mode==='tabs'?[2]:mode==='blocked'?[undefined]:[undefined,2]);
  }
});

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
test('a denied health endpoint is not retried by the summary in the same round',async()=>{
  const f=simulation(),connection={origin,username,credential:'device'},patches=[],reads=[];
  const controller=createAutoSync({...f.deps,storedSession:async()=>connection,checkReceipt:async()=>{},
    request:async(_,route,input)=>{
      if(route==='auto/start')return {autoId:'grant',healthEnabled:true,healthAllowed:true,productEnabled:false,
        metricVersion:1,metricSequence:1,metricDue:['growth','health','violations'],expiresAt:base+3600000};
      if(route==='summary/finish')patches.push(input);
      return {saved:true,released:true};
    },collect:async(_,__,{onSnapshot})=>{
      onSnapshot({deniedParts:['score','violations'],score:{complete:false},violations:{complete:false}});
      return {saved:true,problems:['违规记录','健康分']};
    },readMetric:async(bound,group,options)=>{reads.push(group);return metricValue(bound,group,options);}});
  await controller.scan(connection,{bound:await f.deps.bindSeller(f.pages[0].sender,2)});
  assert.deepEqual(reads,['growth']);
  assert.deepEqual(patches.map(p=>[p.group,p.failed,p.retry]),[
    ['growth',undefined,undefined],['health',true,'denied'],['violations',true,'denied']]);
});

test('direct login to an in-memory service, first binding, lost receipt, restart, expiry and reconnect', {skip},async t=>{
  locks(t);
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const service=await fixture(t,{fixtureMode:false});
  const f=simulation(),routes=[],errors=[];
  const metricReads=[];
  f.deps.readMetric=async(bound,group,options)=>{
    metricReads.push(group);
    return metricValue(bound,group,options);
  };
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
  assert.deepEqual(metricReads,['identity','sps','growth','deposit','funds']);
  assert.deepEqual((await service.db.query('SELECT summary FROM operations_shops WHERE shop_key=$1',[key])).rows[0].summary.violations.value,{review_cases:[]});
  assert.equal(routes.filter(r=>r==='auto/start').length,2);
  assert.equal(routes.filter(r=>r==='sync/finish').length,1);
  assert.equal(routes.filter(r=>r==='sync/status').length,1);
  assert.equal((await request('overview')).shops[0].snapshot.score.value,238);
  assert.equal(f.alarm.get(dueAlarm).scheduledTime,base+HEALTH_SYNC_INTERVAL);
  const bind=await send({type:'OPERATIONS_BIND',...auth,key:operationsShopKey(th),bindingKey:th.bindingKey,contextEpoch:2},
    {...app,tab:f.pages[2].sender.tab});
  assert.equal(bind.sync.saved,true);
  await until(()=>routes.filter(r=>r==='auto/finish').length===2);
  const {rows:[newShop]}=await service.db.query('SELECT summary FROM operations_shops WHERE shop_key=$1',[operationsShopKey(th)]);
  assert.deepEqual(newShop.summary.funds.value.funds.statement,statement);
  assert.equal(newShop.summary.deposit.value.deposit_balance,'0');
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

for(const interruption of ['no document','identity lookup','worker stop']){
  test('binding survives '+interruption+' between health and the first metrics grant',{skip},async t=>{
    locks(t);
    const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
    const service=await fixture(t,{fixtureMode:false}),headers=await service.device();
    const f=simulation(),routes=[],reads=[];
    f.pages=f.pages.slice(0,1);
    f.local.operationsAccountSession={origin,username,credential:headers.authorization.slice(7),autoSyncVersion:1};
    await service.request('device/health',headers,{enabled:true});
    const status=async()=>(await service.db.query('SELECT snapshot,summary FROM operations_shops WHERE shop_key=$1',[key])).rows[0];
    const bind=f.deps.bindSeller;
    const gate=Promise.withResolvers();
    f.deps.bindSeller=async(sender,epoch)=>{
      const source=await bind(sender,epoch);
      if(sender.frameId===0)return source;
      if(interruption==='no document')return {...source,documentId:undefined};
      return {...source,assertCurrent:async()=>{
        await source.assertCurrent();
        if(!routes.includes('sync/finish'))return;
        if(interruption==='worker stop')return gate.promise;
        throw new TypeError('temporary identity read error');
      }};
    };
    f.deps.readMetric=async(...args)=>{reads.push(args[1]);return metricValue(...args);};
    t.mock.method(globalThis,'fetch',async(address,options)=>{
      assert.ok(address.startsWith(origin+'/api/v1/device/'));
      const route=address.split('/device/')[1];
      routes.push(route);
      const response=await service.request('device/'+route,headers,options.body&&JSON.parse(options.body));
      return Response.json(response.data);
    });
    const send=f.create();
    const result=await send({type:'OPERATIONS_BIND',...auth,key,bindingKey:sg.bindingKey,contextEpoch:2},
      {...app,frameId:3,tab:f.pages[0].sender.tab});
    assert.equal(result.sync.saved,true);
    if(interruption!=='worker stop')await until(()=>f.session.operationsAutoStatus?.message.startsWith('最近检查'));
    const first=await status();
    assert.equal(first.snapshot.score.value,238);
    assert.equal(first.summary,null);
    const delay=f.alarm.get(dueAlarm)?.scheduledTime-base;
    assert.ok(delay>0&&delay<=300000,'no short wakeup after '+interruption+': '+delay);
    if(interruption==='no document')assert.match(f.session.operationsAutoStatus.message,/商家后台/);
    f.alarm.delete(dueAlarm);
    f.time+=delay;service.advance(delay);
    f.create();
    await f.onAlarm({name:dueAlarm});
    const recovered=await status();
    assert.deepEqual(recovered.summary.funds.value.funds.statement,statement);
    assert.deepEqual(recovered.summary.funds.value.funds.payouts,[]);
    assert.equal(recovered.summary.funds.value.funds.payouts_since,base-1);
    assert.equal(recovered.summary.funds.observedAt,f.time);
    assert.ok(recovered.summary.deposit.observedAt);
    assert.equal(routes.filter(route=>route==='sync/finish').length,1);
    assert.equal(f.reads.length,1);
    assert.equal(reads.filter(group=>group==='funds').length,1);
    assert.equal(reads.filter(group=>group==='deposit').length,1);
    assert.match(f.session.operationsAutoStatus.message,/资金/);
    await f.onAlarm({name:dueAlarm});
    assert.equal(f.reads.length,1);
    assert.equal(reads.filter(group=>group==='funds').length,1);
    assert.equal(reads.filter(group=>group==='deposit').length,1);
    assert.equal(f.alarm.get(dueAlarm).scheduledTime,base+HEALTH_SYNC_INTERVAL);
  });
}

test('login reads metrics without a product page, reconciles a lost receipt and retries just growth and payouts', {skip},async t=>{
  locks(t);
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const service=await fixture(t,{fixtureMode:false}),headers=await service.device();
  const f=simulation(),calls=[],uploads=[],routes=[],errors=[];
  f.pages=f.pages.slice(0,2);
  const request=async(route,body)=>(await service.request('device/'+route,headers,body)).data;
  await request('shops/bind',{shop:sg});
  await request('health',{enabled:false});
  const readSummary=async()=>(await service.db.query('SELECT summary FROM operations_shops WHERE shop_key=$1',[key])).rows[0].summary;
  f.deps.readMetric=async(bound,group,options)=>{
    calls.push([group,options.parts,bound.independent,bound.sourceUrl]);
    if(group==='growth'&&f.time===base)throw Error('failed growth');
    if(group==='funds'&&f.time===base)return {funds:{statement,payouts_error:'failed'}};
    return metricValue(bound,group,options);
  };
  let lost=false,offline=true;
  t.mock.method(globalThis,'fetch',async(address,options)=>{
    assert.ok(address.startsWith(origin+'/api/v1/device/'));
    const route=address.split('/device/')[1],input=options.body&&JSON.parse(options.body);
    routes.push(route);
    if(route==='login')return Response.json({username,credential:headers.authorization.slice(7),autoSyncVersion:1});
    if(route==='summary/status'&&offline)throw new TypeError('offline');
    if(route==='summary/finish')uploads.push(input);
    let reply;
    try{reply=await request(route,input);}catch(error){errors.push(error);throw error;}
    if(input?.group==='funds'&&!lost){lost=true;throw new TypeError('reply lost');}
    return Response.json(reply);
  });
  const send=f.create();
  await send({type:'OPERATIONS_LOGIN',origin,username,password:'mock'},app);
  await until(()=>f.session.operationsAutoStatus?.message.startsWith('最近检查'));
  assert.deepEqual(errors,[]);
  assert.deepEqual(calls.map(([group])=>group),['identity','sps','growth','deposit','funds']);
  assert.deepEqual(calls[3][1],['deposit','deposit_flows','deposit_refunds']);
  assert.deepEqual(calls[4][1],['statement','payouts']);
  assert.equal(f.alarm.get(dueAlarm).scheduledTime,base+300000);
  const pending=Object.keys(f.local).find(k=>k.startsWith('operationsMetricPending:'));
  assert.deepEqual(Object.keys(f.local[pending]).sort(),['group','sequence']);
  assert.match(f.session.operationsAutoStatus.message,/待核对/);
  const first=await readSummary();
  assert.equal(first.count,undefined);
  assert.equal(first.growth.failedAt,base);
  assert.deepEqual(first.funds.value.funds,{statement,payouts_error:'failed'});
  const advance=ms=>{f.time+=ms;service.advance(ms);};
  advance(240000);
  f.create();
  await f.startup();
  assert.equal(routes.filter(r=>r==='auto/start').length,1);
  offline=false;
  await f.startup();
  assert.equal(f.local[pending],undefined);
  assert.equal(calls.length,5);
  advance(60000);
  f.alarm.delete(dueAlarm);
  await f.onAlarm({name:dueAlarm});
  assert.deepEqual(errors,[]);
  assert.deepEqual(calls.slice(5).map(x=>x.slice(0,2)),[['growth',undefined],['funds',['payouts']]]);
  assert.ok(calls.every(([, ,independent,sourceUrl])=>independent&&sourceUrl===undefined));
  assert.equal(uploads.length,7);
  assert.ok(!routes.some(route=>route.startsWith('products/')||route.startsWith('sync/')||route==='summary/start'));
  const last=await readSummary();
  assert.deepEqual(last.funds.value.funds,{statement,payouts:[],payouts_since:base-1});
  assert.equal(last.funds.fieldObservedAt.statement,base);
  assert.equal(last.growth.value.order_limit,0);
  assert.equal(last.growth.observedAt,f.time);
  assert.equal(f.alarm.get(dueAlarm).scheduledTime,base+15*3600000);
});

test('a legacy grant cannot cause a local seller to read or report a deposit failure',async()=>{
  const f=simulation(),connection={origin,username,credential:'device'},reads=[],uploads=[];
  const controller=createAutoSync({...f.deps,storedSession:async()=>connection,checkReceipt:async()=>{},
    request:async(_,route,input)=>{
      if(route==='auto/start')return {autoId:'ticket',expiresAt:base+3600000,healthEnabled:false,productEnabled:false,
        metricVersion:1,financeVersion:1,metricSequence:5,metricDue:['deposit','deposit_flows','deposit_refunds','statement']};
      if(route==='summary/finish'){uploads.push(input.group);return {saved:true};}
      return {released:true};
    },readMetric:async(_,group)=>{reads.push(group);return {funds:{statement}};}});
  const bound=await f.deps.bindSeller(f.pages[0].sender,2);
  await controller.scan(connection,{bound:{...bound,shop:{...bound.shop,sellerType:2}}});
  assert.deepEqual(reads,['funds']);
  assert.deepEqual(uploads,['funds']);
  assert.match(f.session.operationsAutoStatus.message,/资金数据已更新/);
  assert.doesNotMatch(f.session.operationsAutoStatus.message,/保证金|未读全/);
});

async function depositScan(readMetric,metricDue=['deposit_flows','statement']){
  const f=simulation(),connection={origin,username,credential:'device'},uploads=[];
  const controller=createAutoSync({...f.deps,storedSession:async()=>connection,checkReceipt:async()=>{},readMetric,
    request:async(_,route,input)=>{
      if(route==='auto/start')return {autoId:'ticket',expiresAt:base+3600000,healthEnabled:false,productEnabled:false,
        metricVersion:1,financeVersion:1,metricSequence:5,metricDue};
      if(route==='summary/finish'){uploads.push(structuredClone(input));return {saved:true};}
      return {released:true};
    }});
  f.pages=[page(1,{...sg})];
  await controller.scan(connection,{bound:await f.deps.bindSeller(f.pages[0].sender,2)});
  return {uploads,message:f.session.operationsAutoStatus.message};
}

test('a late local classification reaches the current lease exactly once before funds continue',async()=>{
  for(const first of ['identity','deposit','funds']){
    const reads=[];
    const {uploads,message}=await depositScan(async(source,group,options)=>{
      reads.push(group);
      if(group===first)source.onSellerType(2);
      if(group==='deposit'){
        if(first==='funds')throw Object.assign(Error(),{depositIssue:'seller_type'});
        return null;
      }
      return metricValue(source,group,options);
    },['identity','deposit_refunds','statement']);
    assert.deepEqual(uploads.filter(x=>x.sellerType).map(x=>[x.group,x.sellerType]),[[first,2]]);
    assert.equal(reads.includes('deposit'),first!=='identity');
    if(first==='deposit')assert.deepEqual(uploads[1],{key,sequence:5,autoId:'ticket',group:'deposit',observedAt:base,sellerType:2});
    assert.deepEqual(uploads.at(-1).value.funds.statement,statement);
    assert.match(message,/本土店无需缴纳保证金/);
    assert.doesNotMatch(message,/待确认|未读全|失败/);
  }
});

test('funds can resolve an earlier deposit error without hiding a separate permission problem',async()=>{
  for(const flags of [{merchantStatus:403},{},{depositIssue:'seller_type'}]){
    const {message}=await depositScan(async(source,group,options)=>{
      if(group==='identity')throw Object.assign(Error(),{merchantStatus:403});
      if(group==='deposit')throw Object.assign(Error(),flags);
      source.onSellerType(2);
      return metricValue(source,group,options);
    },['identity','deposit','statement']);
    assert.match(message,/本土店无需缴纳保证金/);
    assert.match(message,/部分数据暂无读取权限/);
    assert.doesNotMatch(message,/店铺类型待确认|保证金读取权限不足|保证金请求失败|本轮指标已同步/);
  }
});

test('unconfirmed seller, deposit access denial and request errors have distinct bounded receipts',async()=>{
  for(const [flags,issue,label] of [[{depositIssue:'seller_type'},'seller_type',/店铺类型待确认/],
    // A prior service only understands request failures. Keep the precise reason in the extension.
    [{depositIssue:'subject'},'request',/未确认保证金账户主体/],
    [{merchantStatus:403},'denied',/保证金.*权限不足/],[{},'request',/保证金请求失败/]]){
    const {uploads,message}=await depositScan(async(source,group,options)=>{
      if(group==='deposit')throw Object.assign(Error('private payload'),flags);
      return metricValue(source,group,options);
    });
    assert.deepEqual(uploads[0],{key,sequence:5,autoId:'ticket',group:'deposit',observedAt:base,depositIssue:issue,
      ...(issue==='seller_type'?{}:{failed:true}),...(issue==='denied'?{retry:'denied'}:{})});
    assert.equal(uploads[1].group,'funds');
    assert.match(message,label);
    assert.doesNotMatch(message,/private|保证金数据已更新|本土店/);
  }
});

test('recovered financial receipts do not turn incomplete uploads into successful reads',async()=>{
  const f=simulation(),connection={origin,username,credential:'device'},uploads=[];
  const controller=createAutoSync({...f.deps,storedSession:async()=>connection,checkReceipt:async()=>{},
    request:async(_,route,input)=>{
      if(route==='auto/start')return {autoId:'ticket',expiresAt:base+3600000,healthEnabled:false,productEnabled:false,
        metricVersion:1,financeVersion:1,metricSequence:5,metricDue:['deposit','deposit_flows','statement','payouts']};
      if(route==='summary/finish'){uploads.push(input.group);throw new TypeError('lost reply');}
      if(route==='summary/status')return {groups:[...uploads]};
      return {released:true,nextSyncAt:base+300000};
    },readMetric:async(_,group)=>group==='deposit'?
      {deposit_account:{opened:true},deposit_flows:[],flows_capped:true}:
      {funds:{statement,payouts_error:'failed'}}});
  await controller.scan(connection,{bound:await f.deps.bindSeller(f.pages[0].sender,2)});
  assert.deepEqual(uploads,['deposit','funds']);
  assert.match(f.session.operationsAutoStatus.message,/甲 · SG.*保证金未读全.*资金未读全/);
  assert.doesNotMatch(f.session.operationsAutoStatus.message,/已更新|已同步/);
});

test('a disabled health read still schedules a page check without bypassing seller verification',async()=>{
  const f=simulation(),connection={origin,username,credential:'device'},requests=[];
  const controller=createAutoSync({...f.deps,storedSession:async()=>connection,checkReceipt:async()=>{},
    observeSeller:(_,sender,epoch)=>f.deps.bindSeller(sender,epoch),
    request:async(_,route,input)=>{requests.push([route,input.resumeMetrics]);return {skipped:'blocked'};}});
  f.pages=f.pages.slice(0,1);
  const source=await f.deps.bindSeller(f.pages[0].sender,2);
  await controller.scan(connection,{bound:{...source,documentId:undefined},afterHealth:true,resumeMetrics:true});
  assert.deepEqual(requests,[]);
  assert.equal(f.alarm.get(dueAlarm).scheduledTime,base+300000);
  f.time+=300000;
  f.alarm.delete(dueAlarm);
  await controller.scan(connection,{alarm:true});
  assert.deepEqual(requests,[['auto/start',undefined]]);
  assert.match(f.session.operationsAutoStatus.message,/完成验证/);
  assert.equal(f.alarm.size,0);
});

test('per-item denial continues, authentication or throttling stops the remaining work without losing a confirmed statement',async()=>{
  for(const [flags,retry] of [[{merchantStatus:403,productReadMessage:'denied'},'denied'],[{manualVerification:true},'blocked'],
    [{merchantStatus:401,productReadMessage:'login'},'blocked'],[{rateLimited:true},'limited']]){
    const f=simulation(),connection={origin,username,credential:'device'},calls=[],updates=[];
    const controller=createAutoSync({...f.deps,storedSession:async()=>connection,
      observeSeller:(_,sender,epoch)=>f.deps.bindSeller(sender,epoch),checkReceipt:async()=>{},
      request:async(_,route,input)=>{
        if(route==='auto/start')return {autoId:'grant',healthEnabled:false,healthAllowed:true,productEnabled:true,
          metricVersion:1,financeVersion:1,metricSequence:1,metricDue:['statement','payouts','health'],expiresAt:base+3600000};
        updates.push(input);
        return {saved:true};
      },readMetric:async(_,group)=>{
        calls.push(group);
        if(group==='funds')throw Object.assign(Error('partial'),flags,{partialValue:{funds:{statement,payouts_error:'failed'}}});
        return {health_score:110};
      },readProducts:async()=>{calls.push('products');return {status:'completed'};}});
    await controller.scan(connection,{page:f.pages[0]});
    assert.deepEqual(calls,retry==='denied'?['funds','health','products']:['funds']);
    assert.deepEqual(updates[0].value.funds.statement,statement);
    assert.equal(updates[0].retry,retry);
    assert.equal(updates.at(-1).retry,retry==='denied'?undefined:retry);
  }
});

test('a retained .35 login checks permission before probing the upgraded service',async t=>{
  const f=simulation(),routes=[];
  f.local.operationsAccountSession={origin,username,credential:'legacy'};
  f.allowed=false;
  t.mock.method(globalThis,'fetch',async url=>{
    routes.push(url.split('/device/')[1]);
    return Response.json({autoSyncVersion:1});
  });
  f.create();
  await f.installed();
  assert.deepEqual(routes,[]);
  assert.equal(f.alarm.has(dueAlarm),false);
});

test('an offline .35 upgrade retries negotiation on an alarm without requiring a fresh login',async t=>{
  const f=simulation(),routes=[];
  f.pages=f.pages.slice(0,1);
  const session={origin,username,credential:'legacy'};
  f.local.operationsAccountSession={...session};
  t.mock.method(globalThis,'fetch',async url=>{
    const route=url.split('/device/')[1];
    routes.push(route);
    if(routes.length===1)throw new TypeError('Failed to fetch');
    return Response.json(route==='health'?{autoSyncVersion:1}:{skipped:'interval'});
  });
  f.create();
  await f.installed();
  assert.deepEqual(routes,['health']);
  assert.equal(f.alarm.get(dueAlarm)?.scheduledTime,base+300000);
  f.time+=300000;
  f.alarm.delete(dueAlarm);
  await f.onAlarm({name:dueAlarm});
  assert.deepEqual(routes,['health','health','auto/start']);
  assert.deepEqual(f.local.operationsAccountSession,session);
});

test('a running worker rechecks a legacy negative response on a later trigger after a service upgrade',async t=>{
  const f=simulation(),routes=[];
  f.pages=f.pages.slice(0,1);
  f.local.operationsAccountSession={origin,username,credential:'legacy'};
  t.mock.method(globalThis,'fetch',async url=>{
    const route=url.split('/device/')[1];
    routes.push(route);
    if(routes.length===1)return Response.json({healthEnabled:false});
    return Response.json(route==='health'?{autoSyncVersion:1}:{skipped:'interval'});
  });
  f.create();
  await f.installed();
  await f.startup();
  assert.deepEqual(routes,['health']);
  f.time+=300000;
  await f.onAlarm({name:dueAlarm});
  assert.deepEqual(routes,['health','health','auto/start']);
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
