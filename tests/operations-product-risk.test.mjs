import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import '../src/page-policy.js';
import {createProductRiskBridge,normalizeProductRisks,productRiskStale,summarizeProductRisks} from '../src/operations-product-risk.js';
import {operationsShopKey} from '../src/operations-model.js';
import {openOperationsWebsite} from '../src/operations-workspace.js';

const first=Date.UTC(2026,11,15),minute=60000;
const store={bindingKey:'9007199254740993012TH',sellerId:'9007199254740993013',region:'TH',origin:'https://seller-th.tiktok.com'};
const url=store.origin+'/product/manage';
const target={tab:{id:9,url},documentId:'first',frameId:0,id:'ext',url};
const account={origin:'https://ops.invalid',username:'fixture',credential:'private'};
const examples=[
  {product_id:'9007199254740993811',level:'HIGH',reasons:[' image ','',null],penalty_product_id:'9007199254740993966'},
  {product_id:'9007199254740993811',level:'medium',removed:true},
  {product_id:'915',level:'medium',removed:'1',reasons:'skip'},
  {product_id:13,removed:1,level:'other'},
  {product_id:'',level:'high'},null
];
const source=new URL('../../tk-aurora-3.3.2-audit/recovered/project/common/productRiskCache__background__ba1Sk.js',import.meta.url);
const reader=new URL('../../tk-aurora-3.3.2-audit/recovered/modules/5e7daeaaf4ec56ee6d22.js',import.meta.url);
function originalRiskModule(file,cache){
  const ref={},noop=()=>{};
  const factory=runInNewContext(readFileSync(file,'utf8'),{_0x503239:noop,_0x3814db:noop},{timeout:1000});
  const helpers={defineInteropFlag:noop,tenantStorageKey:s=>s,export(obj,key,get){Object.defineProperty(obj,key,{get});}};
  factory(name=>name==='~common/productRiskCache'?cache:helpers,{},ref);
  return ref;
}
test('159 risk normalization, first ID and date variants match the optional 3.3.2 reference',{skip:!existsSync(source)},()=>{
  const ref=originalRiskModule(source);
  for(const date of [null,first,first/1000,String(first/1000),new Date(first).toISOString(),'invalid']){
    const reply={products:examples,detected_at:date};
    const actual=normalizeProductRisks(reply,first);
    assert.deepEqual(actual,structuredClone(ref.normalizeProductRisks(reply,first)));
    assert.deepEqual(summarizeProductRisks(actual,first+3*86400000),structuredClone(ref.summarizeProductRisks(actual,first+3*86400000)));
    for(const time of [0,first,first-3600000,first-3600001,first+3599999,first+3600000])
      assert.equal(productRiskStale(actual,time),ref.isProductRiskCacheStale(actual,time));
  }
});
test('159 pending is stale 15 min after upload, otherwise one hour including the exact scan boundary',()=>{
  for(const [date,age] of [[null,15],[first-minute-1,15],[first-minute,60],[first,60]]){
    const result=normalizeProductRisks({detected_at:date,products:examples},first,{afterSync:true});
    assert.equal(productRiskStale(result,first+age*minute-1),false);
    assert.equal(productRiskStale(result,first+age*minute),true);
    assert.equal(result.products.length,3);
    assert.equal(summarizeProductRisks(result,first).on_sale,1);
  }
});
function fixture(session){
  const calls=[],sent=[],data={},events=[];
  const state={now:first,connection:account,site:store,frame:{url,documentId:'first'},detected_at:first,grant:true,
    flags:{risk_badges_enabled:true,product_auto_sync_enabled:false}};
  const request=async(session,path,body)=>{
    assert.equal(session.credential,state.connection.credential);
    calls.push([path,body]);
    if(path==='product-flags'){
      if(body)state.flags[body.name]=body.enabled;
      const result={...state.flags};
      if(!body&&state.deferFlags)await state.deferFlags.promise;
      return result;
    }
    if(path==='shops/status'){
      assert.deepEqual(body,{shop:state.site,productSite:true});
      return {bound:state.grant,revoked:!state.grant,...(state.legacy?{}:{productSite:state.grant&&!state.ambiguous})};
    }
    if(path==='products/risks'){
      if(state.defer)await state.defer.promise;
      if(state.fail)throw state.fail;
      state.now+=state.latency||0;
      return {enabled:state.grant&&!state.ambiguous,products:state.products??examples,detected_at:state.detected_at};
    }
    assert.fail(path);
  };
  const chrome={runtime:{id:'ext'},storage:{session,local:{
    async get(key){if(state.deferGet)await state.deferGet.promise;return {[key]:data[key]};},
    async set(values){
      if(state.deferSet)await state.deferSet.promise;
      if(state.quota)throw Error('QUOTA_BYTES');
      Object.assign(data,values);
    },
    async remove(key){delete data[key];}
  },onChanged:{addListener:fn=>events.push(fn)}},webNavigation:{getFrame:async()=>state.frame},
    tabs:{sendMessage:async(...args)=>sent.push(args)}};
  const bindSeller=async()=>({shop:state.site,assertPage:async()=>{},assertCurrent:async()=>{if(state.switched)throw Error('seller changed');}});
  const bridge=createProductRiskBridge({chrome,storedSession:async()=>state.connection,request,bindSeller,
    isMerchant:address=>TKPagePolicy.resolve(address).canReadProducts,now:()=>state.now});
  return {state,bridge,events,calls,sent,data,load:(sender=target,expected=state.site)=>bridge.load({contextEpoch:5,options:{expected}},sender),
    sync:async()=>bridge.refresh(state.connection,await bindSeller(),async()=>{}),
    reads:()=>calls.filter(([path])=>path==='products/risks')};
}
test('159: 3.3.2 measures days at lookup, stores at receipt and rechecks pending work from sync start',
  {skip:!existsSync(source)||!existsSync(reader)},async()=>{
  const ref=originalRiskModule(reader,originalRiskModule(source));
  const user={user_id:'fixture',seller_ids:[store.bindingKey]};
  const seller={seller_id:store.bindingKey,seller:{seller_id:store.sellerId,shop_region:store.region}};
  const scope=ref.resolveCurrentShopScope(user,seller);
  let clock=first,cache,detected=first-86400000+1;
  const deps={getAuth:async()=>user,getSellerInfo:async()=>seller,riskBadgesEnabled:async()=>true,
    now:()=>clock,storageGet:async()=>cache,storageSet:async(key,value)=>{cache=value;},
    fetchRisks:async()=>{clock+=2000;return {products:examples,detected_at:detected};}};
  const f=fixture();
  f.state.latency=2000;
  f.state.detected_at=detected;
  for(let i=0;i<2;i++){
    const original=await ref.getProductRiskStatusForCurrentShop(deps),local=await f.load();
    assert.equal(original.summary.days_ago,i);
    assert.deepEqual(local.summary,structuredClone(original.summary));
    assert.deepEqual(Object.values(f.data)[0],structuredClone(cache));
  }
  assert.equal(f.reads().length,1);
  for(const age of [minute,minute+1,null]){
    detected=f.state.detected_at=age===null?null:clock-age;
    assert.equal(await ref.refreshProductRisksAfterSync(scope,deps),true);
    await f.sync();
    assert.deepEqual(Object.values(f.data)[0],structuredClone(cache));
  }
});

test('159: legacy time fields use the original numeric cache age and missing detection has no summary date',async()=>{
  const f=fixture();
  await f.load();
  const entry=Object.values(f.data)[0];
  entry.fetched_at=String(first);
  delete entry.detected_at;
  f.state.now+=60*minute-1;
  const {summary}=await f.load();
  assert.equal(f.reads().length,1);
  assert.equal(summary.detected_at,null);
  assert.equal(summary.days_ago,null);
  f.state.now++;
  await f.load();
  assert.equal(f.reads().length,2);
});

test('159/160: the old warning cannot return on refresh if storing the new result fails',async()=>{
  const f=fixture();
  await f.load();
  f.state.site={...store,region:'SG'};
  await f.load();
  const other=Object.entries(f.data).find(([key])=>key.includes('"SG"'));
  f.state.site=store;
  f.state.products=[];
  f.state.detected_at=null;
  f.state.quota=true;
  assert.equal((await f.sync()).summary.total,0);
  assert.deepEqual(Object.entries(f.data),[other]);
  f.state.now+=15*minute-1;
  assert.deepEqual((await f.load()).risks,[]);
  assert.equal(f.reads().length,3);
  f.state.now++;
  f.state.quota=false;
  f.state.products=[examples[2]];
  assert.equal((await f.load()).summary.total,1);
  assert.equal(f.reads().length,4);
  assert.equal(Object.keys(f.data).length,2);
  f.state.site={...store,region:'SG'};
  assert.equal((await f.load()).summary.total,3);
});

test('155/159: unsaved badges require the original grant and cannot be reused across logout or disable',async()=>{
  for(const action of ['revoke','logout','disable','unbind']){
    const f=fixture();
    f.state.quota=true;
    await f.sync();
    assert.equal((await f.load()).summary.total,3);
    assert.equal(f.reads().length,1);
    if(action==='revoke'){
      f.state.grant=false;
      assert.equal((await f.load()).enabled,false);
      f.state.grant=true;
    }else if(action==='logout'){
      f.events[0]({operationsAccountSession:{}},'local');
      f.state.connection={...account,credential:'renewed'};
    }else if(action==='disable'){
      await f.bridge.flags(account,{name:'risk_badges_enabled',enabled:false});
      await f.bridge.flags(account,{name:'risk_badges_enabled',enabled:true});
    }else f.bridge.invalidate(store.bindingKey);
    f.state.products=[];
    assert.equal((await f.load()).summary.total,0);
    assert.equal(f.reads().length,2);
    assert.deepEqual(f.data,{});
  }
});

test('155/159: setting or session changes during storage cannot repopulate the cache or start a late read',async()=>{
  for(const phase of ['deferGet','deferSet']){
    for(const change of ['session','disable','site']){
      const f=fixture();
      const delay=f.state[phase]=Promise.withResolvers();
      const pending=f.load();
      await new Promise(resolve=>setImmediate(resolve));
      if(change==='session'){
        f.state.connection=null;
        f.events[0]({operationsAccountSession:{}},'local');
      }else if(change==='disable')await f.bridge.flags(account,{name:'risk_badges_enabled',enabled:false});
      else f.state.frame.documentId='other';
      delay.resolve();
      await assert.rejects(pending,{scopeChanged:true});
      assert.equal(f.reads().length,phase==='deferGet'?0:1);
      assert.deepEqual(f.data,{});
    }
  }
});

test('155/159/160 warm badge reads are scoped by account, grant, site and region and verify revocation',async()=>{
  const f=fixture(),{state}=f;
  const result=await f.load();
  assert.equal(result.enabled,true);
  assert.equal(result.centerUrl,'https://ops.invalid/tk/products');
  assert.deepEqual(f.reads()[0][1],{bindingKey:store.bindingKey,key:operationsShopKey(store)});
  assert.doesNotMatch(JSON.stringify([result,f.data]),/private/);
  state.now+=59*minute;
  await f.load();
  assert.equal(f.reads().length,1);
  state.now+=minute;
  await f.load();
  assert.equal(f.reads().length,2);
  for(const patch of [{region:'SG'},{sellerId:'98765'},{bindingKey:'9999TH'},{origin:'https://seller-us.tiktok.com'}]){
    state.site={...store,...patch};
    await f.load();
  }
  state.site=store;
  state.connection={...account,username:'second'};
  await f.load();
  assert.equal(f.reads().length,7);
  state.grant=false;
  assert.equal((await f.load()).enabled,false);
  assert.equal(f.reads().length,7);
  state.grant=true;
  await f.load();
  assert.equal(f.reads().length,8);
});
test('155/159/160 learning of a remote disable removes open badges across sites, even after a worker restart',async()=>{
  const saved={};
  const session={async get(){return {...saved};},async set(values){Object.assign(saved,values);},
    async remove(key){delete saved[key];}};
  const f=fixture(session);
  assert.equal((await f.load()).enabled,true);
  f.state.site={...store,region:'SG'};
  f.state.frame.documentId='second';
  assert.equal((await f.load({...target,tab:{...target.tab,id:10},documentId:'second'})).enabled,true);
  const next=fixture(session);
  next.state.flags.risk_badges_enabled=false;
  assert.equal((await next.bridge.flags(account)).risk_badges_enabled,false);
  assert.equal(next.reads().length,0);
  assert.deepEqual(next.sent.map(([id,msg,options])=>[id,msg.clearOnly,options.documentId]),
    [[9,true,'first'],[10,true,'second']]);
  await next.bridge.flags(account);
  assert.equal(next.sent.length,2,'a second disabled read must not resend the clear');
});

test('155/159 a remote disable invalidates an in-flight read and never stores its delayed result',async()=>{
  const f=fixture();
  f.state.defer=Promise.withResolvers();
  const pending=f.load();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.reads().length,1);
  f.state.flags.risk_badges_enabled=false;
  await f.bridge.flags(account);
  f.state.defer.resolve();
  await assert.rejects(pending,{scopeChanged:true});
  assert.deepEqual(f.data,{});
  assert.equal(f.sent[0][1].clearOnly,true);
});

test('155 a delayed disabled settings query cannot hide a more recent local enable',async()=>{
  const f=fixture();
  await f.load();
  f.state.flags.risk_badges_enabled=false;
  f.state.deferFlags=Promise.withResolvers();
  const read=f.bridge.flags(account);
  await new Promise(resolve=>setImmediate(resolve));
  const enable=f.bridge.flags(account,{name:'risk_badges_enabled',enabled:true});
  await new Promise(resolve=>setImmediate(resolve));
  f.state.deferFlags.resolve();
  await Promise.all([read,enable]);
  assert.equal(f.sent.at(-1)[1].clearOnly,false);
  assert.equal((await f.load()).enabled,true);
});

test('159 a known grant is insufficient for a cached badge when the site becomes ambiguous',async()=>{
  for(const stale of [false,true]){
    const f=fixture();
    assert.equal((await f.load()).enabled,true);
    f.state.ambiguous=true;
    if(stale){
      f.state.now+=61*minute;
      f.state.fail=Error('offline');
    }
    assert.equal((await f.load()).enabled,false);
    assert.equal(f.reads().length,stale?2:1);
    assert.equal(f.sent.at(-1)[1].clearOnly,true);
    assert.deepEqual(f.data,{});
  }
});
test('159 old grant-only status requires a fresh risk reply and never permits stale fallback',async()=>{
  const f=fixture();
  f.state.legacy=true;
  assert.equal((await f.load()).enabled,true);
  assert.equal((await f.load()).enabled,true);
  assert.equal(f.reads().length,2);
  f.state.ambiguous=true;
  assert.equal((await f.load()).enabled,false);
  assert.deepEqual(f.data,{});
  f.state.ambiguous=false;
  await f.load();
  f.state.now+=61*minute;
  f.state.fail=Error('offline');
  assert.equal((await f.load()).enabled,false);
  assert.deepEqual(f.data,{});
});
test('155/159 after-sync read fills cache, but a disabled badge, expired session or wrong document cannot read',async()=>{
  const f=fixture();
  const {state}=f;
  assert.equal((await f.load({...target,frameId:3})).enabled,false);
  await assert.rejects(f.load({...target,documentId:'other'}),{scopeChanged:true});
  await assert.rejects(f.load(target,{...store,region:'SG'}),{scopeChanged:true});
  await f.bridge.flags(account,{name:'risk_badges_enabled',enabled:false});
  assert.equal((await f.load()).enabled,false);
  await f.sync();
  assert.equal(f.reads().length,0);
  await f.bridge.flags(account,{name:'risk_badges_enabled',enabled:true});
  await f.load();
  state.detected_at=null;
  await f.sync();
  assert.equal(f.reads().length,2);
  assert.deepEqual(f.sent.at(-1),[9,{type:'NATIVE_PRODUCT_RISKS_CHANGED',contextEpoch:5,clearOnly:false},{documentId:'first'}]);
  state.now+=15*minute-1;
  await f.load();
  assert.equal(f.reads().length,2);
  state.now++;
  await f.load();
  assert.equal(f.reads().length,3);
  state.connection=null;
  f.events[0]({operationsAccountSession:{}},'local');
  assert.equal(f.sent.at(-1)[1].clearOnly,true);
  assert.equal((await f.load()).enabled,false);
  await assert.rejects(f.bridge.flags(account),{scopeChanged:true});
});
test('159 a delayed response cannot paint badges or populate storage after switching seller, page, account or the badge flag',async()=>{
  for(const change of [f=>{f.state.frame.documentId='other';},f=>{f.state.connection=null;},
    f=>f.bridge.flags(account,{name:'risk_badges_enabled',enabled:false}),f=>{f.state.switched=true;}]){
    const f=fixture();
    f.state.defer=Promise.withResolvers();
    const pending=f.load();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(f.reads().length,1);
    await change(f);
    f.state.defer.resolve();
    await assert.rejects(pending);
    assert.deepEqual(f.data,{});
  }
});
test('159 stale read retains only previously bound rows, and never masks an auth failure',async()=>{
  const f=fixture();
  await f.load();
  f.state.now+=61*minute;
  f.state.fail=Error('offline');
  assert.equal((await f.load()).summary.total,3);
  f.state.fail=Object.assign(Error('denied'),{status:403});
  await assert.rejects(f.load(),{status:403});
  f.state.fail=Error('offline');
  f.state.grant=false;
  assert.equal((await f.load()).enabled,false);
});
test('159/160 a replacement MV3 worker can invalidate a badge only on the original top document',async()=>{
  const store={};
  const session={async getKeys(){return Object.keys(store);},async get(keys){return Object.fromEntries(keys.map(k=>[k,store[k]]));},
    async set(data){Object.assign(store,data);},async remove(key){delete store[key];}};
  const firstWorker=fixture(session);
  await firstWorker.load();
  assert.doesNotMatch(JSON.stringify(store),/private|reasons|detected_at/);
  const next=fixture(session);
  await next.bridge.flags(account,{name:'risk_badges_enabled',enabled:false});
  assert.deepEqual(next.sent,[[9,{type:'NATIVE_PRODUCT_RISKS_CHANGED',contextEpoch:5,clearOnly:true},{documentId:'first'}]]);
});
test('160 the product entry only opens the configured center or local sign-in, never a caller URL',async t=>{
  const opened=[];
  let origin=account.origin;
  const original=globalThis.chrome;
  t.after(()=>{if(original)globalThis.chrome=original;else delete globalThis.chrome;});
  globalThis.chrome={runtime:{
    getURL:path=>'chrome-extension://self/'+path,
    sendMessage:async message=>{assert.deepEqual(message,{type:'OPERATIONS_CONNECTION'});return {ok:true,data:{origin}};}
  },tabs:{create:async({url})=>opened.push(url)}};
  await openOperationsWebsite('products');
  await openOperationsWebsite('https://untrusted.invalid');
  origin='';
  await openOperationsWebsite('products');
  origin='https://name:private@unexpected.invalid';
  await assert.rejects(openOperationsWebsite('products'));
  assert.deepEqual(opened,[account.origin+'/tk/products',account.origin+'/tk','chrome-extension://self/app.html?view=account']);
});
