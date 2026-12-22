import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {operationsShopKey} from '../src/operations-model.js';
import * as products from '../src/operations-product-sync.js';

const hour=3600000;
const shop={bindingKey:'735300001TH',sellerId:'9007199254740993111',region:'TH',origin:'https://seller-th.tiktok.com'};
const other={...shop,region:'MY',origin:'https://seller-my.tiktok.com'};
const owner={origin:'https://example.invalid',username:'local',credential:'only-in-memory'};
const identity=(site=shop,user=owner)=>JSON.stringify([user.origin,user.username,site.bindingKey,operationsShopKey(site)]);
const clock='operationsProductSync:'+identity();

function harness(initial={run:true,shop_id:shop.sellerId}) {
  const state={time:1700000000000,records:{},calls:[],user:{...owner},reply:initial};
  state.local={
    get:async name=>({[name]:structuredClone(state.records[name])}),
    set:async values=>Object.assign(state.records,structuredClone(values))
  };
  state.check=(site=shop,opts={})=>products.checkProductPreflight({
    shop:site,storedSession:async()=>state.user,local:state.local,now:()=>state.time,
    request:async(user,path,body)=>{
      state.calls.push({username:user.username,path,body});
      return typeof state.reply==='function'?state.reply():state.reply;
    },...opts
  });
  return state;
}

const modulePath=id=>new URL('../../tk-aurora-3.3.2-audit/recovered/modules/'+id+'.js',import.meta.url);
const gate=modulePath('c4028dd37307f5893aa3'),risk=modulePath('5e7daeaaf4ec56ee6d22');
function reference(file,scope){
  const ref={},noop=()=>{};
  const factory=runInNewContext(readFileSync(file,'utf8'),{
    _0x503239:noop,_0x3814db:noop,a14_0x4ab8:noop,a0_0x3997:noop
  },{timeout:1000});
  const helpers={defineInteropFlag:noop,export(obj,key,get){Object.defineProperty(obj,key,{get});}};
  factory(name=>name==='./pluginProductRisks'?scope:helpers,{},ref);
  return ref;
}

test('156: compare the 3.3.2 gate with the local worker including empty replies and failed requests',
  {skip:!existsSync(gate)||!existsSync(risk)},async()=>{
  const ref=reference(gate,reference(risk));
  const at=1700000000000;
  const cases=[
    {allowed:true,next_sync_at:at+1234},{allowed:false,reason:'recent'},
    {allowed:false,reason:'owned_by_other'},{allowed:false,reason:'unbound'},
    {allowed:false,reason:'disabled',next_sync_at:at+4321},
    {allowed:false,reason:'recent',next_sync_at:at-1},
    {allowed:false,next_sync_at:String(at+1234)},new Error('unavailable'),null,{},undefined
  ];
  for(const reply of cases){
    let until;
    const read=async()=>{if(reply instanceof Error)throw reply;return reply;};
    const expected=await ref.checkProductAutoSync({
      getAuth:async()=>({user_id:'fixture',seller_ids:[shop.bindingKey]}),enabled:async()=>true,
      getSellerInfo:async()=>({seller_id:shop.bindingKey,seller:{seller_id:shop.sellerId,shop_region:shop.region}}),
      now:()=>at,storageGet:async()=>undefined,storageSet:async(key,entry)=>{until=entry.next_at;},
      syncInFlight:()=>false,preflight:read
    });
    // Map the two explicit contracts only in this fixture. Real preflight
    // requests continue to require a confirmed matching seller from our server.
    const h=harness(async()=>{
      const data=await read();
      if(!data)return data;
      return data.allowed?{run:true,shop_id:shop.sellerId}:{skip:data.reason,next_sync_at:data.next_sync_at};
    });
    const actual=await h.check();
    assert.equal(Object.values(h.records)[0].until,until,JSON.stringify(reply));
    assert.deepEqual(actual,expected.run?{run:true,shop_id:shop.sellerId}:{skip:expected.reason});
    h.time=until-1;
    assert.equal((await h.check()).skip,'local_recent');
    h.time=until;
    await h.check();
    assert.equal(h.calls.length,2);
  }
});

test('156: a switch while reading manual state blocks the former seller before the request, save and release',async()=>{
  for(const change of ['user','binding','region']){
    for(const stage of [1,2,3]){
      const site={...shop},h=harness(),get=h.local.get;
      let reads=0;
      h.local.get=async key=>{
        const data=await get(key);
        if(key===clock&&++reads===stage){
          if(change==='user')h.user={...owner,credential:'renewed'};
          if(change==='binding')site.bindingKey='different';
          if(change==='region')site.region='MY';
        }
        return data;
      };
      const result=await h.check(site);
      assert.equal(h.calls.length,stage===1?0:1,change+' at '+stage);
      assert.equal(result.skip,change==='user'?'account_changed':'scope_changed');
      if(stage<3)assert.deepEqual(h.records,{});
      assert.equal(h.records[clock],undefined);
    }
  }
});

test('156: denying preflight still returns its reason on quota errors and cannot release a load',async()=>{
  for(const [response,reason] of [[null,'disabled'],[{skip:'owned_by_other'},'owned_by_other'],[()=>{throw Error('offline');},'preflight_failed']]){
    const h=harness(response);
    h.local.set=async()=>{throw Error('quota');};
    assert.deepEqual(await h.check(),{skip:reason});
    assert.deepEqual(h.records,{});
  }
});

test('156: recheck the seller, authorization, binding, feature and manual cache after a slow preflight',async()=>{
  for(const field of ['seller','binding','region','origin','page','disabled','manual','authorization','aborted','none']){
    const site={...shop},reads=[],abort=new AbortController();
    let active=true,enabled=true,authorized=true,cache;
    await products.scheduleProductSync({
      schedule:(run,ms)=>{assert.equal(ms,60000);return run();},
      signal:abort.signal,isSellerPage:async()=>active,authorized:async()=>authorized,scope:async()=>site,
      cached:async()=>cache,enabled:async()=>enabled,
      preflight:async()=>{
        if(field==='seller')site.sellerId='222';
        if(field==='binding')site.bindingKey='other';
        if(field==='region')site.region='MY';
        if(field==='origin')site.origin=other.origin;
        if(field==='page')active=false;
        if(field==='disabled')enabled=false;
        if(field==='manual')cache={complete:true,updatedAt:Date.now()};
        if(field==='authorization')authorized=false;
        if(field==='aborted')abort.abort();
        return {run:true,shop_id:shop.sellerId};
      },
      load:async(...args)=>reads.push(args)
    });
    assert.deepEqual(reads,field==='none'?[[shop,{silent:true}]]:[],field);
  }
});

test('156: a second tab cannot start the same check, while a different site or user remains independent',async()=>{
  const h=harness();
  let resume,started;
  const wait=new Promise(resolve=>resume=resolve);
  const entered=new Promise(resolve=>started=resolve);
  h.reply=async()=>{started();await wait;return {run:true,shop_id:shop.sellerId};};
  const first=h.check();await entered;
  h.reply={run:true,shop_id:shop.sellerId};
  assert.equal((await h.check()).skip,'checking');
  assert.equal((await h.check(other)).run,true);
  const b={...owner,username:'other'};
  assert.equal((await h.check(shop,{storedSession:async()=>b})).run,true);
  resume();
  assert.equal((await first).run,true);
  assert.equal((await h.check()).skip,'local_recent');
  assert.deepEqual(h.calls.map(c=>c.body),[shop,other,shop].map(site=>({key:operationsShopKey(site),bindingKey:site.bindingKey})));
  assert.ok(h.calls.every(c=>c.path==='products/preflight'));
  assert.equal(Object.keys(h.records).length,3);
  assert.equal(Object.keys(h.records).some(k=>k.startsWith('operationsProductSync:')),false);
  assert.ok(!JSON.stringify([h.records,h.calls]).includes(owner.credential));
});

test('156: replayed checks respect 6 h, 20 h, 7 d, future server hints and exact boundaries',async()=>{
  for(const [reply,delay] of [
    [{run:true,shop_id:shop.sellerId},6*hour],
    [()=>{throw Error('unavailable');},6*hour],
    [{skip:'recent'},6*hour],
    [{skip:'owned_by_other'},7*24*hour],
    [{skip:'unbound'},20*hour],
    [{skip:'disabled'},20*hour],
    [{skip:'recent',next_sync_at:1700000123456},123456]
  ]) {
    const h=harness(reply);
    await h.check();
    h.time+=delay-1;
    assert.equal((await h.check()).skip,'local_recent');
    assert.equal(h.calls.length,1);
    h.time++;
    h.reply={run:true,shop_id:shop.sellerId};
    assert.equal((await h.check()).run,true);
    assert.equal(h.calls.length,2);
  }
});

test('156,158: a background check yields to a manual upload and never spends a pending receipt',async()=>{
  const h=harness();
  let resume,started;
  const wait=new Promise(resolve=>resume=resolve);
  const entered=new Promise(resolve=>started=resolve);
  const syncing=products.uploadCatalog({
    total:1,items:[{product_id:'200',title:'模拟'}],account:[owner.origin,owner.username],
    scope:{key:operationsShopKey(shop),bindingKey:shop.bindingKey,sequence:1},
    assertPage:async()=>{},now:()=>h.time,local:h.local,
    request:async path=>{
      if(path==='products/begin'){started();await wait;return {sync_key:'current',mode:'full'};}
      if(path==='products/upload')return {written:1};
      return {status:'completed'};
    }
  });
  await entered;
  assert.equal((await h.check()).skip,'syncing');
  resume();await syncing;
  assert.equal((await h.check()).skip,'synced_recently');
  h.time+=20*hour;
  const pending={pending:'old',until:h.time-hour,sequence:77};
  h.records[clock]=structuredClone(pending);
  assert.equal((await h.check()).skip,'unconfirmed');
  assert.deepEqual(h.records,{[clock]:pending});
  assert.equal(h.calls.length,0);
});

test('156: no grant, lost login, wrong seller, failed local save or a manual read taking over never releases the old check',async()=>{
  for(const what of ['signed-out','rotated','owner','wrong-shop','manual','unavailable','save']){
    const h=harness();
    if(what==='signed-out')h.user=null;
    if(what==='save')h.local.set=async()=>{throw Error('quota');};
    if(what==='unavailable')h.local.get=async()=>{throw Error('read');};
    h.reply=()=>{
      if(what==='rotated')h.user.credential='other-token';
      if(what==='owner')h.user.username='different';
      if(what==='manual')h.records[clock]={until:h.time+20*hour};
      return {run:true,shop_id:what==='wrong-shop'?'other':shop.sellerId};
    };
    const answer=await h.check();
    assert.ok(!answer?.run,what);
    assert.equal(h.calls.length,['signed-out','unavailable'].includes(what)?0:1);
    assert.deepEqual(h.records,what==='manual'?{[clock]:{until:h.time+20*hour}}:{});
  }
});

test('156: a changed login or unfinished manual operation during local persistence blocks the load',async()=>{
  for(const event of ['login','manual']){
    const h=harness();
    const save=h.local.set;
    h.local.set=async values=>{
      await save(values);
      if(event==='login')h.user={...owner,credential:'rotated'};
      else h.records[clock]={pending:'manual-keep',until:h.time+hour};
    };
    const result=await h.check();
    assert.equal(result.skip,event==='login'?'account_changed':'unconfirmed');
    if(event==='manual')assert.equal(h.records[clock].pending,'manual-keep');
    assert.equal(h.calls.length,1);
  }
});

test('156: service origin and binding isolate durable check times, no automatic retry for a missing identity',async()=>{
  const h=harness();
  for(const k of ['origin','sellerId','region','bindingKey']) {
    assert.equal((await h.check({...shop,[k]:''})).skip,'no_shop');
  }
  assert.equal(h.calls.length,0);
  assert.equal((await h.check()).run,true);
  h.user.origin='https://separate.invalid';
  assert.equal((await h.check()).run,true);
  assert.equal((await h.check({...shop,bindingKey:'other-grant'})).run,true);
  h.user={...owner};
  assert.equal((await h.check()).skip,'local_recent');
  assert.equal(h.calls.length,3);
});
