import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
import {createOperationsBridge} from '../src/operations-bridge.js';
import {autoStatusKey,dueAlarm} from '../src/operations-auto-sync.js';
import {readShopMetric} from '../src/operations-summary-read.js';
import {readShopHealth,fetchShopHealthRequestInPage} from '../src/shop-health-adapter.js';
import {operationsShopKey} from '../src/operations-model.js';
import {productMetricKeys,recentProductDates} from '../src/operations-product-values.js';
import {readCustomerUnread} from '../src/operations-unread-read.js';
import {unreadAlarm} from '../src/operations-unread-sync.js';

const origin='https://operations.invalid', username='local-fixture', now=Date.UTC(2026,11,15);
const app={url:'chrome-extension://'+'a'.repeat(32)+'/app.html'};
const login={type:'OPERATIONS_LOGIN',origin,username,password:'simulated'};
const logout={type:'OPERATIONS_LOGOUT',accountOrigin:origin,accountUsername:username};
const th={sellerId:'9007199254740993245',bindingKey:'9007199254740994234TH',name:'甲',region:'TH',origin:'https://seller-th.tiktok.com'};
const sg={sellerId:'9007199254740993234',bindingKey:'9007199254740994123SG',name:'乙',region:'SG',origin:'https://seller-sg.tiktok.com'};
const page=(id,shop)=>({sender:{tab:{id,url:shop.origin},frameId:0,url:shop.origin,documentId:'doc'+id},epoch:1,shop});
const storage=data=>({
  get:async key=>structuredClone(key===null?data:{[key]:data[key]}),
  set:async patch=>Object.assign(data,structuredClone(patch)),
  remove:async key=>{delete data[key];}
});

function profile(t){
  const locks=Object.getOwnPropertyDescriptor(navigator,'locks');
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:(_,fn)=>fn()}});
  t.after(()=>{if(locks)Object.defineProperty(navigator,'locks',locks);else delete navigator.locks;});
  const local={operationsObservedSeller:{account:JSON.stringify([origin,username]),pageOrigin:th.origin,shop:th}};
  const session={},alarms=new Map(),calls=[],probes=[],reads=[];
  const f={local,session,alarms,calls,probes,reads,allowed:true,pages:[],actual:new Map([[th.origin,th],[sg.origin,sg]]),
    reply:async route=>['login','handoff'].includes(route)?{username,credential:'first-device',autoSyncVersion:1}:{skipped:'unbound'}};
  const event=name=>({addListener:listener=>{f[name]=listener;}});
  const chrome={
    runtime:{getURL:()=>app.url,onStartup:event('startup'),onInstalled:event('installed')},
    webNavigation:{getFrame:async({tabId})=>f.pages.find(p=>p.sender.tab.id===tabId)?.sender??f.handoff},
    permissions:{contains:async({origins})=>f.allowed&&!origins.includes(f.revoked+'/*')},
    storage:{local:storage(local),session:storage(session)},
    alarms:{get:async name=>alarms.get(name),clear:async name=>alarms.delete(name),onAlarm:event('alarm'),
      create:async(name,spec)=>alarms.set(name,{...spec,scheduledTime:spec.when??now+spec.delayInMinutes*60000})}
  };
  const changed=()=>Object.assign(Error('changed'),{scopeChanged:true});
  const verify=async source=>{
    const shop=f.actual.get(source.url);
    if(!shop)throw changed();
    await source.assertCurrent();
    return {...source,shop,assertPage:source.assertCurrent,assertCurrent:async()=>{
      await source.assertCurrent();
      if(f.actual.get(source.url)!==shop)throw changed();
    }};
  };
  f.time=now;
  f.restart=()=>createOperationsBridge({chrome,now:()=>f.time,isMerchant:url=>f.actual.has(url)||[th.origin,sg.origin].includes(url),
    discoverSellers:async()=>f.pages,readUnread:f.readUnread,
    bindSeller:async sender=>{
      const p=f.pages.find(item=>item.sender===sender);
      if(!p?.shop)throw changed();
      return verify({tabId:sender.tab.id,documentId:sender.documentId,url:sender.url,
        assertCurrent:async()=>{if(!f.pages.includes(p))throw changed();}});
    },
    bindCachedSeller:async source=>{probes.push(source.url);return verify(source);},
    readMetric:f.readMetric??(async({shop},group)=>({
      identity:{shop_name:shop.name,shop_status:2},sps:{sps_score:4},growth:{order_limit:0,novice_status:2},
      deposit:{deposit_account:{opened:false},deposit_balance:'0',deposit_flows:[],deposit_refunds:[]},
      funds:{funds:{statement:{currency:'THB',settled_amount:'80.0000',adjustment_amount:'5.0000',
        paid_amount:'0.0000',unsettled_amount:'20.0000'},payouts:[],payouts_since:now-1}}
    })[group]),
    readHealth:f.readHealth??(async bound=>{
      reads.push(bound.shop.sellerId);
      await f.duringRead?.();
      return {finishedAt:now,shop:{recent_records:[],recent_negative_reviews:[],health_score:238,
        negative_review_stats:{total_rate:0},review_count:0,neutral_review_count:0,positive_review_count:0},
        readStatus:{violations:{complete:true,total:0},reviews:{complete:true,total:0},score:true,stats:true}};
    })
  });
  t.mock.method(globalThis,'fetch',async(address,options)=>{
    if(f.merchant&&new URL(address).origin!==origin)return f.merchant(new URL(address),options);
    const route=address.split('/device/')[1],body=options.body&&JSON.parse(options.body);
    calls.push({route,body});
    assert.equal(address,origin+'/api/v1/device/'+route);
    return Response.json(await f.reply(route,body,options.headers.Authorization));
  });
  f.send=f.restart();
  f.starts=()=>calls.filter(call=>call.route==='auto/start').map(call=>call.body);
  f.done=async()=>{
    for(let i=0;i<500;i++){
      const notice=session[autoStatusKey]?.message;
      if(notice&&!notice.startsWith('正在'))return notice;
      await delay(10);
    }
    assert.fail('Missing final status for '+calls.map(c=>c.route));
  };
  return f;
}

test('login migrates a .40 seller hint and checks the current merchant without an open tab',async t=>{
  const f=profile(t);
  assert.deepEqual(await f.send(login,app),{origin,username});
  assert.match(await f.done(),/绑定/);
  assert.deepEqual(f.probes,[th.origin]);
  assert.deepEqual(f.calls.map(c=>c.route),['login','auto/start']);
  assert.equal(f.starts()[0].shop.sellerId,th.sellerId);
  assert.equal(f.starts()[0].loginRefresh,true);
  assert.equal(f.starts()[0].metricVersion,1);
  assert.equal(f.starts()[0].financeVersion,1);
  assert.deepEqual(f.reads,[]);
  assert.doesNotMatch(JSON.stringify(f.session),/first-device|simulated/);
});

test('only a verified website handoff can trigger a tabless login refresh',async t=>{
  const f=profile(t);
  const sender=f.handoff={tab:{id:4},frameId:0,documentId:'app',url:origin+'/?auth=login&from=tk-plugin'};
  const message={type:'OPERATIONS_WEBSITE_HANDOFF',handoff:'T'.repeat(43)};
  await assert.rejects(f.send(message,sender));
  f.session.operationsWebsiteLogin={origin,tabId:4,documentId:'app'};
  await assert.rejects(f.send(message,{...sender,documentId:'another'}));
  assert.deepEqual(f.calls,[]);
  await f.send(message,sender);
  await f.done();
  await assert.rejects(f.send(message,sender));
  assert.deepEqual(f.calls.map(c=>c.route),['handoff','auto/start']);
  assert.equal(f.starts()[0].loginRefresh,true);
});

test('a retained session rediscovers each site once across startup, update and alarms with mixed open and closed pages',async t=>{
  const f=profile(t);
  delete f.local.operationsObservedSeller;
  f.pages=[page(1,th),page(2,th),page(3,sg)];
  await f.send(login,app);
  await f.done();
  assert.deepEqual(f.starts().map(c=>c.shop.region).sort(),['SG','TH']);
  f.alarms.clear();
  f.restart();
  for(const [pages,wake] of [[[page(4,th)],f.startup],[[],f.installed],[[],()=>f.alarm({name:dueAlarm})]]){
    f.pages=pages;
    f.probes.length=f.calls.length=0;
    await wake();
    assert.deepEqual(f.starts().map(c=>c.shop.region).sort(),['SG','TH']);
    assert.ok(f.starts().every(c=>!c.loginRefresh));
    assert.deepEqual(f.probes.sort(),pages.length?[sg.origin]:[sg.origin,th.origin].sort());
    assert.ok(f.alarms.has('operations-health-sync'));
  }
  await f.send(logout,app);
  f.probes.length=f.calls.length=0;
  await f.startup();
  await f.alarm({name:dueAlarm});
  assert.deepEqual(f.probes,[]);
  assert.deepEqual(f.calls,[]);
});

test('a failed page check cannot borrow a cached identity, or hide a valid different site',async t=>{
  const f=profile(t);
  f.pages=[page(1,th),page(2,sg)];
  await f.send(login,app);
  await f.done();
  f.pages=[{...page(3,th),shop:null}];
  f.probes.length=f.calls.length=0;
  await f.startup();
  assert.deepEqual(f.probes,[sg.origin]);
  assert.deepEqual(f.starts().map(c=>c.shop.sellerId),[sg.sellerId]);
});

test('a missing, unrelated or untrusted hint and a revoked origin do not permit seller discovery',async t=>{
  const f=profile(t);
  f.local.operationsAccountSession={origin,username,credential:'retained',autoSyncVersion:1};
  const hint=f.local.operationsObservedSeller;
  for(const entry of [undefined,{...hint,account:JSON.stringify([origin,'other'])},
    {...hint,account:JSON.stringify(['https://other.invalid',username])},{...hint,pageOrigin:'https://other.invalid'}]){
    f.local.operationsObservedSeller=entry;
    await f.startup();
  }
  f.local.operationsObservedSeller=hint;
  f.allowed=false;
  await f.startup();
  assert.deepEqual(f.probes,[]);
  assert.deepEqual(f.calls,[]);
});

test('a trusted top-frame merchant event before plugin login permits rechecking that origin alone',async t=>{
  const f=profile(t);
  delete f.local.operationsObservedSeller;
  f.pages=[page(1,th)];
  assert.equal((await f.send({type:'OPERATIONS_AUTO',contextEpoch:1},f.pages[0].sender)).skipped,'login');
  f.pages=[];
  await f.send(login,app);
  await f.done();
  assert.deepEqual(f.probes,[th.origin]);
  assert.deepEqual(f.starts().map(c=>[c.shop.sellerId,c.loginRefresh]),[[th.sellerId,true]]);
  await f.send(logout,app);
  f.probes.length=f.calls.length=0;
  f.reply=async()=>({username:'other-account',credential:'new-device',autoSyncVersion:1});
  await f.send({...login,username:'other-account'},app);
  await f.done();
  await f.startup();
  assert.deepEqual(f.probes,[]);
  assert.deepEqual(f.calls.map(c=>c.route),['login']);
});

test('multiple trusted origins seen before login survive closed tabs and stay in the same profile',async t=>{
  const f=profile(t);
  delete f.local.operationsObservedSeller;
  f.pages=[page(1,th),page(2,sg)];
  for(const item of f.pages)await f.send({type:'OPERATIONS_AUTO',contextEpoch:1},item.sender);
  f.pages=[];
  await f.send(login,app);
  await f.done();
  assert.deepEqual(f.probes.sort(),[sg.origin,th.origin]);
  assert.equal(f.starts().length,2);
  assert.equal(f.local.operationsAccountSession.sellerOrigins,undefined);
  assert.equal(f.session.operationsSellerTab.sellerOrigins,undefined);
});

test('a repeated login credential does not reset the site clock or clear a merchant challenge',async t=>{
  const f=profile(t),normal=f.reply;
  f.pages=[page(1,th)];
  f.reply=async(route,...args)=>route==='auto/start'?{skipped:'interval'}:normal(route,...args);
  await f.send(login,app);
  await f.done();
  delete f.session[autoStatusKey];
  await f.send(login,app);
  await f.done();
  assert.deepEqual(f.starts().map(item=>[!!item.loginRefresh,!!item.resumeMetrics]),[[true,false],[false,false]]);
});

test('a cached A → B → A change invalidates the old health read and retries the latest verified identity once',async t=>{
  const f=profile(t),other={...th,sellerId:'9007199254740993250'};
  const hold=Promise.withResolvers(),entered=Promise.withResolvers();
  let seq=0;
  f.reply=async route=>{
    if(route==='login')return {username,credential:'first-device',autoSyncVersion:1};
    if(route==='auto/start')return {autoId:'lease'+(++seq),loginRefresh:true,expiresAt:now+60000,healthEnabled:true,productEnabled:false};
    if(route==='sync/start')return {sequence:seq};
    if(route==='sync/finish')return {saved:true};
    if(route==='auto/finish')return {released:true};
    throw Error(route);
  };
  f.duringRead=async()=>{entered.resolve();await hold.promise;};
  await f.send(login,app);
  await entered.promise;
  f.actual.set(th.origin,other);
  await f.startup();
  f.actual.set(th.origin,th);
  const latest=f.startup();
  await delay(0);
  hold.resolve();
  await latest;
  assert.deepEqual(f.starts().map(r=>r.shop.sellerId),[th.sellerId,th.sellerId]);
  assert.deepEqual(f.calls.filter(c=>c.route==='sync/finish').map(c=>c.body.sequence),[2]);
});

test('revoking merchant access blocks both cached discovery and a delayed health upload',async t=>{
  const f=profile(t);
  f.local.operationsAccountSession={origin,username,credential:'retained',autoSyncVersion:1};
  f.revoked=th.origin;
  await f.startup();
  assert.deepEqual(f.probes,[]);
  assert.deepEqual(f.calls,[]);
  f.revoked=undefined;
  f.reply=async route=>({
    'auto/start':{autoId:'lease',expiresAt:now+60000,healthEnabled:true,productEnabled:false},
    'sync/start':{sequence:1},'auto/finish':{released:true}
  })[route];
  f.duringRead=()=>{f.revoked=th.origin;};
  await f.startup();
  assert.deepEqual(f.reads,[th.sellerId]);
  assert.deepEqual(f.calls.map(c=>c.route),['auto/start','sync/start','auto/finish']);
});

test('a worker restart after a lost start reply retries the pending login request, not every later scan',async t=>{
  const f=profile(t),normal=f.reply;
  f.reply=async(route,...args)=>{
    if(route==='auto/start')throw new TypeError('offline');
    return normal(route,...args);
  };
  await f.send(login,app);
  await f.done();
  assert.ok(f.alarms.get(dueAlarm)?.scheduledTime<=now+300000);
  f.restart();
  f.reply=async(route,...args)=>route==='auto/start'?{skipped:'interval'}:normal(route,...args);
  await f.alarm({name:dueAlarm});
  await f.startup();
  assert.deepEqual(f.starts().map(c=>!!c.loginRefresh),[true,true,false]);
});

test('an overlapping startup and alarm share the in-flight tabless login check',async t=>{
  const f=profile(t),normal=f.reply,gate=Promise.withResolvers();
  f.reply=async(route,...args)=>route==='auto/start'?gate.promise:normal(route,...args);
  await f.send(login,app);
  await delay(0);
  assert.equal(f.starts().length,1);
  const startup=f.startup(),alarm=f.alarm({name:dueAlarm});
  await delay(0);
  gate.resolve({skipped:'interval'});
  await Promise.all([startup,alarm]);
  assert.equal(f.starts().length,1);
  assert.equal(f.starts()[0].loginRefresh,true);
  assert.deepEqual(f.reads,[]);
});

for(const change of [{sellerId:'9007199254740993246'},{bindingKey:sg.bindingKey},{region:'SG'},{origin:sg.origin}]){
  test('a cached shop with a different '+Object.keys(change)[0]+' cannot request work',async t=>{
    const f=profile(t);
    f.actual.set(th.origin,{...th,...change});
    await f.send(login,app);
    await f.done();
    assert.deepEqual(f.probes,[th.origin]);
    assert.deepEqual(f.calls.map(c=>c.route),['login']);
  });
}

const requireService=createRequire(new URL('../operations-service/package.json',import.meta.url));
let skip=false;
try{requireService.resolve('pg');requireService.resolve('@electric-sql/pglite');}
catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;skip='Requires operations-service dependencies';}
test('in-memory service refreshes after tabless logout and re-login while duplicate events keep the healthy interval',{skip},async t=>{
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const service=await fixture(t,{fixtureMode:false,now:()=>now}),owner=await service.device();
  await service.request('device/health',owner,{enabled:true});
  await service.request('device/shops/bind',owner,{shop:th});
  const f=profile(t),errors=[];
  f.reply=async(route,body,authorization)=>{
    try{
      if(route==='login'){
        const headers=await service.device(body.browserId);
        return {username,credential:headers.authorization.slice(7),autoSyncVersion:1};
      }
      return (await service.request('device/'+route,{authorization},body)).data;
    }catch(error){errors.push(error);throw error;}
  };
  for(let i=1;i<=2;i++){
    if(i===2)await f.send(logout,app);
    await f.send(login,app);
    await f.done();
    await f.startup();
    await f.alarm({name:dueAlarm});
    assert.deepEqual(errors,[]);
    assert.equal(f.reads.length,i);
    assert.equal(f.calls.filter(c=>c.route==='sync/finish').length,i);
    assert.equal(f.starts().filter(c=>c.loginRefresh).length,i);
  }
  assert.equal((await service.request('device/overview',owner)).data.shops[0].snapshot.score.value,238);
});

test('no seller tabs: login reads healthy parts, then retries only missing deposit and statement', {skip},async t=>{
  // The real health transport only accepts an absent page in a service worker.
  globalThis.ServiceWorkerGlobalScope=class {static [Symbol.hasInstance](scope){return scope===globalThis;}};
  t.after(()=>{delete globalThis.ServiceWorkerGlobalScope;});
  const f=profile(t),pageOrigin='https://seller.tiktokshopglobalselling.com';
  const shop={...th,bindingKey:'781TH',origin:'https://api16-normal-sg.tiktokshopglobalselling.com',sellerType:1};
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const service=await fixture(t,{fixtureMode:false,now:()=>f.time});
  const owner=await service.device(),web=await service.website(),errors=[],requests=[];
  const current=async()=>(await service.request('overview',web)).data.shops[0];
  await service.request('device/health',owner,{enabled:true});
  await service.request('device/shops/bind',owner,{shop});
  f.local.operationsObservedSeller={account:JSON.stringify([origin,username]),pageOrigin,shop};
  f.actual.set(pageOrigin,shop);
  f.reply=async(route,body,authorization)=>{
    try{
      if(route==='login')return {username,credential:owner.authorization.slice(7),autoSyncVersion:1};
      return (await service.request('device/'+route,{authorization},body)).data;
    }catch(error){errors.push(error);throw error;}
  };
  f.readMetric=(bound,group,options)=>readShopMetric(bound,group,{...options,pace:async()=>{}});
  f.readHealth=(bound,options,accountScope)=>readShopHealth(options,bound.url,null,bound.assertPage,
    (_,spec)=>fetchShopHealthRequestInPage('',spec),{accountScope,tabless:bound.tabless,now:()=>f.time,pace:async()=>{}});
  const money=amount=>({amount,currency:'THB'}),subject='9007199254740993312';
  let complete=false;
  f.merchant=(url,options)=>{
    const {origin:host,pathname:path,searchParams:params}=url;
    const ok=data=>Response.json({code:0,data});
    try{
      requests.push(path);
      assert.equal(options.credentials,'include');
      if(path.endsWith('/common/get')){
        assert.ok([pageOrigin,shop.origin].includes(host));
        return ok({seller:{seller_id:shop.sellerId,shop_region:'TH',seller_type:1,shop_name:shop.name,shop_status:2},
          global_seller:{global_seller_id:'781',base_region:'TH'}});
      }
      if(path==='/passport/account/info/v2/'){
        assert.equal(host,pageOrigin);
        return ok(complete?{user_id_str:subject,email:'not-for-upload'}:{});
      }
      assert.equal(host,shop.origin);
      if(path.endsWith('/violation/records/list'))return new Response('denied',{status:403});
      if(path.endsWith('/ahr/score'))return ok({score:231});
      if(path.endsWith('/biz_backend/list'))return ok({total:0,list:[]});
      if(path.endsWith('/negative/review/stats'))return ok({segments:[{timed_stats:[{stats:{negative_review_core_total_rate:0}}]}]});
      if(path.endsWith('/score-overview'))return ok({overview:{score:4,version:{switchStage:1}}});
      if(path.endsWith('/novice/record/get'))return ok({ShopNoviceModel:{ShopId:shop.sellerId,CountryCode:'TH',NoviceStatus:1},OrderLimit:0});
      if(path.endsWith('/governance_margin/account/get')){
        assert.equal(params.get('shop_id'),subject);
        return ok({opened:false});
      }
      if(path.endsWith('/statement/order/list')){
        if(params.get('tradeType')==='1')return ok({sum_settlement_amount:money('53')});
        return ok(complete?{sum_settlement_amount:money('-2')}:{});
      }
      if(path.endsWith('/statement/list/detail'))return ok({sum_payable_amount:money('31')});
      if(path.endsWith('/statement/stat/info'))return ok({to_settle_amount_stat:{amount:money('6')}});
      if(path.endsWith('/payout/seller/payment/list'))return ok({payment_records:[]});
      assert.fail(path);
    }catch(error){errors.push(error);throw error;}
  };
  f.send=f.restart();
  await f.send(login,app);
  const message=await f.done();
  assert.deepEqual(errors,[]);
  assert.match(message,/保证金账户主体/);
  assert.match(message,/资金未读全/);
  assert.equal(requests.filter(path=>path.endsWith('/violation/records/list')).length,1);
  assert.ok(!requests.some(path=>path.endsWith('/governance_margin/account/get')));
  const first=await current();
  assert.equal(first.snapshot.score.value,231);
  assert.equal(first.snapshot.reviews.attempt,'complete');
  assert.equal(first.snapshot.violations.attempt,'failed');
  assert.equal(first.depositIssue,'subject');
  assert.equal(first.summary.growth.value.order_limit,0);
  assert.equal(first.summary.sps.value.sps_score,4);
  assert.equal(first.summary.funds.value.funds.statement_issue,'adjustment_missing');
  assert.deepEqual(first.summary.funds.value.funds.payouts,[]);
  assert.equal(f.alarms.get(dueAlarm).scheduledTime,now+300000);
  complete=true;
  f.time+=300000;
  f.alarms.delete(dueAlarm);
  requests.length=0;
  await f.alarm({name:dueAlarm});
  assert.deepEqual(errors,[]);
  assert.equal(requests.filter(path=>path.endsWith('/statement/order/list')).length,2);
  assert.equal(requests.filter(path=>path.endsWith('/governance_margin/account/get')).length,1);
  assert.ok(!requests.some(path=>/payout|violation|novice|score|reviews?/.test(path)));
  const last=await current();
  assert.equal(last.depositIssue,undefined);
  assert.equal(last.summary.deposit.value.deposit_account.opened,false);
  assert.equal(last.summary.funds.value.funds.statement.adjustment_amount,'-2.0000');
  assert.equal(last.summary.growth.observedAt,first.summary.growth.observedAt);
  assert.doesNotMatch(JSON.stringify([f.calls,f.local,last]),new RegExp(subject+'|not-for-upload|deniedParts'));
  f.revoked=shop.origin;
  requests.length=0;
  const starts=f.starts().length;
  await f.alarm({name:dueAlarm});
  assert.equal(f.starts().length,starts);
  assert.deepEqual(requests,[]);
  assert.match(f.session[autoStatusKey].message,/商家站点访问权限/);
});

test('a count-only recheck may supersede a prior catalog success but never a retry or a pending upload',async t=>{
  const f=profile(t);
  f.local.operationsAccountSession={origin,username,credential:'retained',autoSyncVersion:1};
  const id=JSON.stringify([origin,username,th.bindingKey,operationsShopKey(th)]);
  const clock='operationsProductSync:'+id;
  let refresh=false;
  f.reply=async route=>({
    'auto/start':{autoId:'lease',catalogRefresh:refresh,expiresAt:now+60000,healthEnabled:false,productEnabled:true},
    'products/preflight':{skip:'recent'},
    'products/status':{status:'incomplete'},
    'auto/finish':{released:true}
  })[route];
  for(const [grant,prior,expected] of [[false,{},0],[true,{retry:true},0],[true,{pending:'old'},0],[true,{},1]]){
    f.calls.length=0;
    refresh=grant;
    f.local[clock]={until:now+14*3600000,...prior};
    await f.startup();
    assert.equal(f.starts()[0].loginRefresh,undefined);
    assert.equal(f.calls.filter(c=>c.route==='products/preflight').length,expected);
    if(prior.pending)assert.equal(f.local[clock].pending,'old');
  }
});

test('no seller tabs: a lost catalog receipt is confirmed before analytics, without uploading twice',{skip},async t=>{
  const f=profile(t),shop={...th,sellerType:2};
  f.actual.set(shop.origin,shop);
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const service=await fixture(t,{fixtureMode:false,now:()=>f.time});
  const owner=await service.device(),web=await service.website(),errors=[];
  await service.request('device/shops/bind',owner,{shop});
  await service.request('device/product-flags',owner,{name:'product_auto_sync_enabled',enabled:true});
  const website=async()=>(await service.request('products',web,{page:'products',tab:'all',shop:operationsShopKey(shop)})).data;
  const ids=Array.from({length:51},(_,i)=>String(9007199254740995000n+BigInt(i)));
  const stats=Object.fromEntries(productMetricKeys.map(k=>[k,k.endsWith('gmv')?{amount:'12.3100',currency:'THB'}:0]));
  const pages=[],batches=[];
  let offline=true;
  f.reply=async(route,body,authorization)=>{
    if(route==='login')return {username,credential:owner.authorization.slice(7),autoSyncVersion:1};
    if(route==='products/status'&&offline)throw new TypeError('offline');
    let reply;
    try{reply=(await service.request('device/'+route,{authorization},body)).data;}
    catch(error){errors.push(error);throw error;}
    if(route==='products/complete'&&offline)throw new TypeError('reply lost');
    return reply;
  };
  f.merchant=(url,options)=>{
    const ok=data=>Response.json({code:0,data});
    try{
      assert.equal(url.origin,shop.origin);
      assert.equal(options.credentials,'include');
      if(url.pathname.endsWith('/common/get'))return ok({seller:{
        seller_id:shop.sellerId,shop_region:shop.region,seller_type:2},
        global_seller:{global_seller_id:shop.bindingKey.slice(0,-2),base_region:shop.region}});
      assert.equal(url.searchParams.get('oec_seller_id'),shop.sellerId);
      assert.equal(url.searchParams.has('fp'),false);
      if(url.pathname.endsWith('/product/local/products/list')){
        const page=Number(url.searchParams.get('page_number'));
        pages.push(page);
        return ok({page_size:50,total_product_count:ids.length,
          products:ids.slice((page-1)*50,page*50).map(product_id=>({product_id,product_name:'模拟商品',
            total_available_stock:0,product_status:2,private:'not-for-upload',
            effective_promotions:[{promotion_id:'53',promotion_name:'模拟促销'}]}))});
      }
      assert.ok(url.pathname.endsWith('/ttp/product/list'));
      const batch=JSON.parse(options.body).request.filter.product_ids;
      batches.push(batch);
      return ok({items:batch.map(product_id=>({meta:{product_id},stats:{...stats,buyer:'not-for-upload'}}))});
    }catch(error){errors.push(error);throw error;}
  };
  await f.send(login,app);
  const first=await f.done();
  assert.deepEqual(errors,[]);
  assert.match(first,/待核对/);
  assert.equal(f.starts()[0].performanceVersion,1);
  assert.deepEqual(pages,[1,2]);
  assert.deepEqual(batches,[]);
  const key=Object.keys(f.local).find(k=>k.startsWith('operationsProductSync:'));
  assert.ok(f.local[key].pending);
  assert.equal((await website()).visible[0].performance,undefined);
  offline=false;
  f.time+=300000;
  const cut=f.calls.length;
  f.send=f.restart();
  await f.startup();
  assert.deepEqual(errors,[]);
  assert.equal(f.calls[cut].route,'products/status');
  assert.equal(f.local[key].pending,undefined);
  assert.deepEqual(pages,[1,2]);
  assert.deepEqual(batches,[ids]);
  assert.equal(f.calls.filter(c=>c.route==='products/complete').length,1);
  assert.equal(f.calls.filter(c=>c.route==='products/upload').length,1);
  const row=(await website()).visible[0];
  assert.equal(row.offer.stock,0);
  assert.equal(row.offer.promotions[0].promotion_name,'模拟促销');
  assert.deepEqual(row.performance.stats,stats);
  assert.deepEqual(row.performance.dateRange,recentProductDates(7,f.time));
  assert.doesNotMatch(JSON.stringify([f.local,f.calls,row]),/not-for-upload/);
  await f.alarm({name:dueAlarm});
  assert.deepEqual(batches,[ids]);
});

test('closed multi-site login isolates a throttle while unread refreshes during a catalog upload',{skip},async t=>{
  const f=profile(t),minute=60000,sites=[th,sg].map(shop=>({...shop,sellerType:2}));
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const service=await fixture(t,{fixtureMode:false,now:()=>f.time});
  const owner=await service.device(),web={...await service.website(),'x-xinggui-unread':'1'};
  const overview=async()=> (await service.request('overview',web)).data.shops;
  for(const shop of sites){
    f.actual.set(shop.origin,shop);
    await service.request('device/shops/bind',owner,{shop});
  }
  await service.request('device/health',owner,{enabled:true});
  await service.request('device/product-flags',owner,{name:'product_auto_sync_enabled',enabled:true});
  f.local.operationsObservedSeller=sites.map(shop=>({account:JSON.stringify([origin,username]),pageOrigin:shop.origin,shop}));
  const held=Promise.withResolvers(),resume=Promise.withResolvers(),errors=[],reads=[];
  let count=5;
  f.reply=async(route,body,authorization)=>{
    try{
      if(route==='login')return {username,credential:owner.authorization.slice(7),autoSyncVersion:1,unreadVersion:1};
      if(route==='products/upload'){
        held.resolve();
        await resume.promise;
      }
      return (await service.request('device/'+route,{authorization},body)).data;
    }catch(error){errors.push(error);throw error;}
  };
  f.readUnread=readCustomerUnread;
  f.merchant=url=>{
    const shop=f.actual.get(url.origin),path=url.pathname;
    const ok=data=>Response.json({code:0,data});
    reads.push([shop.region,path]);
    if(path.endsWith('/get_shop_and_customer_service_info')){
      if(shop.region==='TH')return new Response('',{status:429});
      return ok({oec_shop_id:shop.sellerId,shop_region:shop.region,im_shop_id:'31',
        is_main_account:true,is_single_customer_service_shop:true,
        customer_service_info:{im_shop_id:'31',im_customer_service_id:'51'}});
    }
    if(path.endsWith('/get_shop_live_metrics'))return ok({delay_seconds:60,shop_live_metrics:[
      {oec_shop_id:th.sellerId,unread_count:89},{oec_shop_id:sg.sellerId,unread_count:count}]});
    if(path.endsWith('/common/get'))return ok({seller:{seller_id:shop.sellerId,shop_region:shop.region,seller_type:2},
      global_seller:{global_seller_id:shop.bindingKey.slice(0,-2),base_region:shop.region}});
    if(path.endsWith('/product/local/products/list'))return ok({page_size:50,total_product_count:1,
      products:[{product_id:'123',product_name:'模拟商品',product_status:2,total_available_stock:0}]});
    if(path.endsWith('/ttp/product/list'))return ok({items:[{meta:{product_id:'123'},stats:{pv:23}}]});
    errors.push(path);
    throw Error('Unexpected request');
  };
  f.send=f.restart();
  await f.send(login,app);
  try{
    await Promise.race([held.promise,f.done().then(message=>assert.fail(message))]);
    const one=await overview();
    const current=one.find(s=>s.key===operationsShopKey(sg));
    assert.equal(current.customerUnread.count,5);
    const paused=one.find(s=>s.key===operationsShopKey(th));
    assert.equal(paused.customerUnread.status,'limited');
    assert.equal(paused.customerUnread.count,undefined);
    assert.equal(current.snapshot.score.value,238);
    assert.equal(current.summary.funds.value.funds.statement.settled_amount,'80.0000');
    assert.equal(f.alarms.get(unreadAlarm).scheduledTime,f.time+minute);
    f.time+=minute;
    count=0;
    f.alarms.delete(unreadAlarm);
    await f.alarm({name:unreadAlarm});
    const updated=(await overview()).find(s=>s.key===current.key);
    assert.equal(updated.customerUnread.count,0);
    assert.equal(updated.customerUnread.observedAt,f.time);
    assert.equal(updated.summary.funds.observedAt,current.summary.funds.observedAt);
    assert.equal(f.calls.some(c=>c.route==='products/complete'),false);
  }finally{resume.resolve();}
  assert.match(await f.done(),/限流/);
  assert.deepEqual(errors,[]);
  assert.deepEqual(f.reads,[sg.sellerId]);
  assert.equal(reads.filter(([region])=>region==='TH').length,1);
  assert.equal(f.calls.filter(c=>c.route==='products/upload').length,1);
  assert.equal(f.calls.filter(c=>c.route==='products/performance').length,1);
  const data=(await service.request('products',web,{page:'products',tab:'all',shop:operationsShopKey(sg)})).data;
  assert.equal(data.visible[0].performance.stats.pv,23);
  assert.equal(data.visible[0].offer.stock,0);
});
