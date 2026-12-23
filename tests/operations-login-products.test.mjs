import assert from 'node:assert/strict';
import test from 'node:test';
import {operationsShopKey} from '../src/operations-model.js';
import {runAutomaticProducts} from '../src/operations-product-loader.js';
import {productPerformance} from '../src/operations-product-performance.js';

const hour=3600000;
const shop={sellerId:'9007199254740993023',region:'TH',origin:'https://seller-th.tiktok.com',bindingKey:'9007199254740994000TH'};
const connection={origin:'https://operations.invalid',username:'tester',credential:'in-memory'};
const key=operationsShopKey(shop);
const id=JSON.stringify([connection.origin,connection.username,shop.bindingKey,key]);
const sync='operationsProductSync:'+id,check='operationsProductPreflight:'+id;
const now=()=>Date.UTC(2026,11,23);

function setup(t) {
  const state={calls:[],total:1,lists:0};
  const data={[sync]:{until:now()+19*hour},[check]:{until:now()+5*hour}};
  const local={get:async k=>({[k]:structuredClone(data[k])}),set:async obj=>Object.assign(data,obj),remove:async k=>{delete data[k];}};
  const documentId='merchant',url=shop.origin+'/home';
  const bound={shop,tabId:4,documentId,url,assertPage:async()=>{},assertCurrent:async()=>{}};
  const chrome={storage:{local},webNavigation:{getFrame:async()=>({documentId,url})},
    scripting:{executeScript:async()=>[{documentId,frameId:0,result:{sellerId:shop.sellerId,origin:shop.origin,query:{}}}]}};
  t.mock.method(globalThis,'fetch',async address=>{
    const request=new URL(address);
    assert.equal(request.origin,shop.origin);
    if(request.pathname==='/api/v3/seller/common/get')return Response.json({code:0,data:{seller:{
      seller_id:shop.sellerId,shop_region:'TH',seller_type:2
    }}});
    assert.equal(request.pathname,'/api/v1/product/local/products/list');
    state.lists++;
    return Response.json({code:0,data:{total_product_count:String(state.total),
      products:state.total?[{product_id:'123',product_name:'商品'}]:[]}});
  });
  const request=async(_,route,body)=>{
    state.calls.push(route);
    const override=state.onRequest?.(route,body);
    if(override)return override;
    if(route==='products/preflight')return {run:true,shop_id:shop.sellerId};
    if(route==='summary/start')return {autoId:body.autoId,productVersion:1,sequence:4};
    if(route==='summary/finish')return {saved:true};
    if(route==='products/begin')return {sync_key:'job'};
    if(route==='products/upload')return {written:body.items.length};
    if(route==='products/complete')return {status:'completed'};
    assert.fail(route);
  };
  const run=(loginRefresh,options)=>runAutomaticProducts({connection,chrome,request,storedSession:async()=>connection,now,
    bound,autoId:'authorized',metricVersion:1,loginRefresh,...options});
  return Object.assign(state,{data,run,chrome,request});
}

test('only an approved login refresh can supersede both previous success clocks',async t=>{
  const f=setup(t);
  for(const grant of [undefined,false,'true'])assert.equal((await f.run(grant)).status,'interval');
  assert.deepEqual(f.calls,[]);
  assert.deepEqual(await f.run(true),{status:'completed',nextSyncAt:now()+20*hour});
  assert.equal((await f.run()).status,'interval');
  assert.equal(f.lists,1);
  assert.deepEqual(f.calls,['products/preflight','summary/start','summary/finish','products/begin','products/upload','products/complete']);
});

test('a new login cannot bypass preflight backoff or a newer manual receipt',async t=>{
  const f=setup(t);
  f.onRequest=()=>{throw TypeError('offline');};
  assert.deepEqual(await f.run(true),{status:'failed',nextSyncAt:now()+6*hour});
  assert.equal((await f.run(true)).status,'interval');
  assert.deepEqual(f.calls,['products/preflight']);
  delete f.data[check];
  f.onRequest=()=>{f.data[sync]={until:now()+20*hour};};
  assert.equal((await f.run(true)).status,'interval');
  assert.equal(f.lists,0);
  f.data[sync]={pending:'lost',until:now()+hour};
  f.onRequest=()=>({status:'incomplete'});
  assert.equal((await f.run(true)).status,'unconfirmed');
  assert.equal(f.calls.at(-1),'products/status');
  assert.equal(f.data[sync].pending,'lost');
});

test('a refreshed count of zero or 10,000 keeps its six-hour preflight window and the old catalog',async t=>{
  for(const total of [0,10000]){
    const f=setup(t);
    f.total=total;
    assert.deepEqual(await f.run(true),{status:total?'too_many':'empty',nextSyncAt:now()+6*hour});
    assert.equal((await f.run(true)).status,'interval');
    assert.deepEqual(f.calls,['products/preflight','summary/start','summary/finish']);
    assert.equal(f.data[sync].until,now()+19*hour);
    assert.equal(f.lists,1);
  }
});

test('without a seller tab only the original performance receipt is checked',async t=>{
  const f=setup(t),ticket={autoId:'old',sequence:3};
  const pending='operationsPerformancePending:'+id;
  f.data[pending]=ticket;
  f.onRequest=(route,body)=>{
    assert.equal(route,'products/performance-status');
    assert.deepEqual(body,{...ticket,key,bindingKey:shop.bindingKey});
    return {saved:true};
  };
  const job=productPerformance({...f,connection,now,bound:{shop,assertPage:async()=>{}}});
  assert.equal(job.run,undefined);
  assert.deepEqual(await job.reconcile(),{saved:true});
  assert.equal(f.data[pending],undefined);
  assert.deepEqual(f.calls,['products/performance-status']);
  assert.equal(f.lists,0);
});

test('a rotated device can republish once through the real preflight and receipt handlers',async t=>{
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs').catch(error=>{
    if(error.code!=='ERR_MODULE_NOT_FOUND'||!/(?:'pg'|'@electric-sql\/pglite')/.test(error.message))throw error;
    return {};
  });
  if(!fixture)return t.skip('requires operations-service dependencies');
  const service=await fixture(t,{fixtureMode:false,now});
  const profile=crypto.randomUUID(),f=setup(t);
  delete f.data[sync];
  delete f.data[check];
  for(let round=1;round<=2;round++){
    const headers=await service.device(profile);
    const send=async(route,body)=>(await service.request('device/'+route,headers,body)).data;
    if(round===1){
      await send('shops/bind',{shop});
      await send('product-flags',{name:'product_auto_sync_enabled',enabled:true});
    }
    const start=()=>send('auto/start',{shop,loginRefresh:true});
    const {autoId,loginRefresh,productEnabled}=await start();
    assert.ok(autoId&&loginRefresh&&productEnabled);
    const session={...connection,credential:headers.authorization};
    const result=await f.run(loginRefresh,{autoId,connection:session,storedSession:async()=>session,
      request:(_,route,body)=>send(route,body)});
    assert.equal(result.status,'completed');
    assert.equal((await send('auto/finish',{key,autoId})).released,true);
    assert.equal((await start()).skipped,'interval');
    assert.equal(f.lists,round);
    assert.equal(f.data[sync].until,now()+20*hour);
    assert.equal(JSON.stringify(f.data).includes(headers.authorization),false);
  }
});
