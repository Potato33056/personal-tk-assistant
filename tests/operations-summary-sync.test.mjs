import assert from 'node:assert/strict';
import test from 'node:test';
import {createShopSummarySync, syncDueShopMetrics} from '../src/operations-summary-sync.js';
import {operationsShopKey} from '../src/operations-model.js';
import {readProducts} from '../src/product-adapter.js';

const minute = 60000;
const hour = 60 * minute;
const origin = 'https://seller-th.tiktok.com';
const seller = {sellerId:'9456709000000000000', bindingKey:'9111111111111111111TH', region:'TH', origin};
const fields = {identity:{shop_code:'TH-S'}, sps:{sps_score:0}, growth:{order_limit:0},
  health:{health_score:202}, violations:{review_cases:[]}};
const metrics = Object.keys(fields);

function setup() {
  const state = {
    time:Date.UTC(2026,11,15), shop:{...seller}, account:{username:'owner',origin:'https://test.invalid',credential:'private'},
    frame:{documentId:'seller-page', url:origin+'/product/manage'}, storage:{}, writes:[], reads:[], starts:[], sequence:0
  };
  const local = {
    get:async key => ({[key]:structuredClone(state.storage[key])}),
    set:async value => Object.assign(state.storage, structuredClone(value))
  };
  const chrome = {storage:{local}, runtime:{id:'test'}, webNavigation:{getFrame:async () => ({...state.frame})}};
  const sender = id => ({id:'test',url:'chrome-extension://test/app.html',tab:{id,url:state.frame.url}});
  const begin = createShopSummarySync({
    chrome, now:()=>state.time, storedSession:async()=>structuredClone(state.account),
    fromApp:app=>app.url===sender(1).url,
    bindSeller:async (app, epoch) => {
      const shop = {...state.shop};
      const url = app.tab.url;
      await state.bindHook?.(app.tab.id);
      const check = () => {
        if (epoch!==1 || state.frame.url!==url || JSON.stringify(state.shop)!==JSON.stringify(shop))
          throw Object.assign(new Error('切换'), {scopeChanged:true});
      };
      return {shop, url, tabId:app.tab.id, assertCurrent:check, assertPage:check};
    },
    request:async (connection, path, body) => {
      assert.deepEqual(connection,state.account);
      if (path==='summary/start') {
        assert.ok(Number.isSafeInteger(body.observedAt));
        state.starts.push(body);
        return state.unbound ? {skipped:'unbound'} : {sequence:++state.sequence,healthEnabled:state.enabled};
      }
      assert.equal(path,'summary/finish');
      state.writes.push(body);
      if (state.saveHook) return state.saveHook(body);
      return {saved:true};
    },
    read:async (bound, group, {accountScope})=>{
      assert.equal(accountScope,state.account.credential);
      assert.equal(bound.documentId,state.frame.documentId);
      state.reads.push(group);
      await state.readHook?.(group);
      return fields[group];
    }
  });
  const args = (total=0) => {
    const {origin,sellerId,region}=state.shop;
    const sourceUrl=origin+'/api/v1/product/local/products/list?oec_seller_id='+sellerId+'&page_number=1&tab_id=2&fp=do-not-share';
    return [{sourceUrl,rawCount:String(total)}, {origin,sellerId,region}, total];
  };
  const start = (id=5)=>begin(sender(id),1);
  const run = async total => (await start())(...args(total));
  return Object.assign(state, {begin,start,sender,run,args});
}

test('118/127: a real list response carries only its original count and source for an opted-in first page', async t=>{
  let total_product_count='60001';
  t.mock.method(globalThis,'fetch',async url=>{
    const path=new URL(url).pathname;
    if (path==='/api/v3/seller/common/get') return Response.json({code:0,data:{seller:{
      seller_id:seller.sellerId, shop_region:'TH', seller_type:2
    }}});
    assert.equal(path,'/api/v1/product/local/products/list');
    return Response.json({code:0,data:{total_product_count, products:total_product_count==='0' ? [] :
      [{product_id:'900719925474099309',product_name:'模拟商品'}]}});
  });
  const read = async opts => (await readProducts({includeMetrics:false,storeList:true,page:1,...opts}, origin + '/product/manage')).data;
  const f=setup();
  const first=await read({reportShopCount:true});
  assert.equal(first.products.length,1);
  assert.equal(first.shopReceipt.rawCount,'60001');
  await (await f.start())(first.shopReceipt,first.context,first.total);
  assert.deepEqual(f.writes[0].value,{count:60001});
  for (const opt of [{}, {reportShopCount:true,page:2},{reportShopCount:true,countOnly:true},{reportShopCount:true,scopeOnly:true}])
    assert.equal((await read(opt)).shopReceipt,undefined);
  total_product_count='0';
  const empty=await read({reportShopCount:true});
  await (await f.start())(empty.shopReceipt,empty.context,empty.total);
  assert.deepEqual(f.writes.at(-1).value,{count:0});
});

test('local seller on a legacy product-linked session skips deposit clocks and continues funds',async()=>{
  const writes=[],reads=[],state={};
  const result=await syncDueShopMetrics({bound:{shop:{sellerType:2},assertPage(){}},clockKey:'clock',
    local:{get:async()=>state,set:patch=>Object.assign(state,patch)},now:()=>hour,financeVersion:1,
    read:async(_,group)=>{reads.push(group);return fields[group]??{funds:{}};},
    save:async input=>{writes.push(input.group);return {saved:true};}});
  assert.equal(result,'completed');
  assert.deepEqual(reads,['identity','sps','growth','funds','health','violations']);
  assert.deepEqual(writes,reads);
  assert.equal(state.clock.deposit,undefined);
});

test('127: a receipt is single-use and source URL, page, region, seller and raw count must agree', async ()=>{
  const f=setup();
  const [receipt, context]=f.args(10);
  for (const sourceUrl of ['bad', ...[['page_number=1','page_number=2'],['tab_id=2','tab_id=1'],[seller.sellerId,'999'],
    ['products/list','products/export'],['seller-th','seller-sg'],['do-not-share','x&oec_seller_id=99']]
    .map(([a,b])=>receipt.sourceUrl.replace(a,b))]) {
    await (await f.start())({...receipt, sourceUrl},context,10);
  }
  for (const rawCount of [11, '1e1', '10.0', null, -1, Number.MAX_SAFE_INTEGER+1]) {
    await (await f.start())({...receipt, rawCount},context,10);
  }
  for (const patch of [{region:'SG'},{origin:'https://seller-sg.tiktok.com'},{sellerId:'1'}]) {
    await (await f.start())(receipt,{...context,...patch},10);
  }
  assert.equal(f.starts.length,0);
  const report=await f.start();
  await Promise.all([report(...f.args(10)),report(...f.args(11))]);
  assert.equal(f.starts.length,1);
  assert.deepEqual(f.writes.map(x=>x.group),['count',...metrics]);
  assert.equal(f.writes[0].key,operationsShopKey(seller));
  assert.doesNotMatch(JSON.stringify([f.storage,f.starts,f.writes]),/do-not-share|private|products\/list|ubo_region|base_region/);
});

test('127: neither missing grant, stale count nor absent session starts metric reads', async ()=>{
  const f=setup();
  f.unbound=true;
  await f.run(8);
  assert.deepEqual(f.writes,[]);
  f.unbound=false;
  f.saveHook=()=>({saved:false});
  await f.run(9);
  assert.deepEqual(f.reads,[]);
  assert.deepEqual(f.storage,{});
  assert.equal(await f.begin({...f.sender(1),url:origin},1),undefined);
  f.account=null;
  assert.equal(await f.start(),undefined);
});

test('manual first pages also respect the health switch and ignored grants when negotiated', async ()=>{
  const s=setup();
  s.enabled=false;
  await s.run();
  assert.equal(s.starts[0].autoSyncVersion,1);
  assert.deepEqual(s.reads,['identity','sps','growth']);
  s.enabled=true;
  s.reads=[];
  await s.run();
  assert.deepEqual(s.reads,['health','violations']);
});

test('127: two windows resolve identity out of order, and late replies after document, seller or user change are discarded', async ()=>{
  const f=setup();
  const waiting=Promise.withResolvers(), release=Promise.withResolvers();
  f.bindHook=id=>{if(id===1) {waiting.resolve();return release.promise;}};
  const older=f.start(1);
  await waiting.promise;
  await f.run(300);
  release.resolve();
  assert.equal(await older,undefined);
  const late=await f.start(1);
  await f.run(0);
  await assert.rejects(late(...f.args(9)),{scopeChanged:true});
  assert.deepEqual(f.writes.filter(x=>x.group==='count').map(x=>x.value.count),[300,0]);
  for (const change of [s=>s.frame.documentId='new',s=>s.shop.sellerId='81',s=>s.shop.bindingKey='2TH',
    s=>s.account.credential='rotated',s=>s.account=null]) {
    const session=setup();
    const send=await session.start();
    const original=session.args();
    change(session);
    await assert.rejects(send(...original),{scopeChanged:true});
    assert.equal(session.starts.length,0);
  }
});

test('127/128: overlapping refresh stops old observations and a new site round completes without cross-writing', async ()=>{
  const f=setup();
  const started=Promise.withResolvers(), release=Promise.withResolvers();
  f.readHook=async group=>{
    if (group==='identity') {started.resolve();await release.promise;}
  };
  const old=f.run(5);
  await started.promise;
  const later=await f.start(7);
  const updated=later(...f.args(6));
  release.resolve();
  await assert.rejects(old,{scopeChanged:true});
  await updated;
  assert.deepEqual(f.writes.filter(x=>x.sequence===1).map(x=>x.group),['count']);
  assert.deepEqual(f.writes.filter(x=>x.sequence===2).map(x=>x.group),['count',...metrics]);
});

test('128: 15-hour success clocks are isolated by origin, user, grant and site, not by the health switch', async ()=>{
  const f=setup();
  await f.run();
  f.time+=15*hour-1;
  await f.run();
  assert.deepEqual(f.reads,metrics);
  f.time++;
  await f.run();
  assert.deepEqual(f.reads,[...metrics,...metrics]);
  for (const change of [()=>f.account.origin='https://other.invalid',()=>f.account.username='two',
    ()=>f.shop.bindingKey='920TH',()=>f.shop.sellerId='992',()=>Object.assign(f.shop,{origin:'https://seller-sg.tiktok.com',region:'SG'})]) {
    f.reads=[];
    change();
    await f.run();
    assert.deepEqual(f.reads,metrics);
  }
  assert.equal(Object.keys(f.storage).length,6);
});

test('128/129: failed groups back off independently, reset on success and keep a common observation time', async ()=>{
  const f=setup();
  f.readHook=group=>{if(group==='sps') throw new Error('异常样本');};
  for (const minutes of [5,15,30,60,60]) {
    await f.run();
    assert.equal(f.writes.at(-1).group,minutes===5?'violations':'sps');
    assert.equal(f.writes.findLast(x=>x.group==='sps').failed,true);
    f.time+=minutes*minute-1;
    f.reads=[];
    await f.run();
    assert.deepEqual(f.reads,[]);
    f.time++;
  }
  f.readHook=null;
  await f.run();
  assert.deepEqual(f.reads,['sps']);
  assert.deepEqual(Object.values(f.storage)[0].sps,{successAt:f.time});
  f.time+=15*hour;
  f.readHook=()=>{f.time+=minute;};
  const start=f.time;
  await f.run();
  assert.deepEqual(f.writes.slice(-5).map(x=>x.observedAt),metrics.map(()=>start));
  assert.equal(Object.values(f.storage)[0].violations.successAt,start+5*minute);
});

test('128: a throttled group defers only remaining due groups for one hour, including the two fixture groups', async ()=>{
  const state={clock:{growth:{successAt:hour}}}, reads=[];
  let time=hour;
  const run=()=>syncDueShopMetrics({bound:{assertPage(){}},clockKey:'clock',local:{get:async()=>structuredClone(state),set:patch=>Object.assign(state,patch)},
    now:()=>time,financeVersion:1,save:async()=>({saved:true}),read:async (_,group)=>{
      reads.push(group);
      if(group==='sps' && time===hour) throw new Error('Too many requests');
      return {[group]:true};
    }});
  await run();
  assert.deepEqual(reads,['identity','sps']);
  assert.equal(state.clock.sps.fails,1);
  assert.deepEqual(state.clock.deposit,{retryAt:2*hour});
  assert.deepEqual(state.clock.growth,{successAt:hour});
  time+=hour-1;
  await run();
  assert.equal(reads.length,2);
  time++;
  await run();
  assert.deepEqual(reads.slice(2),['sps','deposit','funds','health','violations']);
});

test('128/129: a rejected or missing receipt keeps a real platform throttle without repeating the write', async ()=>{
  for (const status of [undefined, false, 401, 403, 409]) {
    const f=setup();
    f.readHook=group=>{if(group==='sps') throw Object.assign(Error('限流'),{status:429});};
    f.saveHook=({group})=>{
      if(group!=='sps')return {saved:true};
      if(status)throw Object.assign(Error('本轮已失效'),{status});
      return status===false ? {saved:false} : undefined;
    };
    if(status)await assert.rejects(f.run(),{status});
    else await f.run();
    assert.deepEqual(f.writes.map(x=>x.group),['count','identity','sps']);
    assert.equal(f.writes.at(-1).failed,true);
    f.readHook=f.saveHook=null;
    f.time+=hour-1;
    await f.run();
    assert.deepEqual(f.reads,['identity','sps']);
    assert.deepEqual(f.writes.slice(3).map(x=>x.group),['count']);
    f.time++;
    await f.run();
    assert.deepEqual(f.reads.slice(2),metrics.slice(1));
  }
});

test('128: a stale observation delays only the group that actually failed, never an unconfirmed success', async ()=>{
  for(const failed of [true,false]) {
    const f=setup();
    f.readHook=group=>{if(failed && group==='sps')throw Error('读取失败');};
    f.saveHook=({group})=>({saved:group!=='sps'});
    await f.run();
    f.readHook=f.saveHook=null;
    f.time+=5*minute-1;
    await f.run();
    assert.deepEqual(f.reads.slice(2),metrics.slice(failed?2:1));
    f.reads=[];
    f.time++;
    await f.run();
    assert.deepEqual(f.reads,failed?['sps']:[]);
  }
});

test('128: a superseded page keeps the throttle on its original shop and sends no stale observation', async ()=>{
  const f=setup();
  let replacement;
  f.readHook=async ()=>{
    f.readHook=null;
    const report=await f.start(7);
    replacement=report(...f.args(6));
    throw Object.assign(Error('限流'),{status:429});
  };
  await assert.rejects(f.run(5),{scopeChanged:true});
  await replacement;
  assert.deepEqual(f.writes.map(x=>[x.group,x.value.count]),[['count',5],['count',6]]);
  assert.deepEqual(f.reads,['identity']);
  f.shop.bindingKey='920TH';
  await f.run();
  assert.deepEqual(f.reads.slice(1),metrics);
  f.shop.bindingKey=seller.bindingKey;
  f.time+=hour-1;
  f.reads=[];
  await f.run();
  assert.deepEqual(f.reads,[]);
  f.time++;
  await f.run();
  assert.deepEqual(f.reads,metrics);
});

test('128: unknown write outcomes do not overwrite data with a second request, and platform verification stops the round', async ()=>{
  const f=setup();
  f.saveHook=({group})=>{if(group==='identity') throw Error('超时');return {saved:true};};
  f.readHook=group=>{if(group==='growth') throw Object.assign(new Error('验证'),{manualVerification:true});};
  await f.run();
  assert.deepEqual(f.writes.map(x=>x.group),['count','identity','sps','growth']);
  assert.equal(f.writes[1].failed,undefined);
  assert.equal(Object.values(f.storage)[0].identity.retryAt,f.time+5*minute);
  assert.equal(f.writes.at(-1).failed,true);
});

test('128: a lost or throttled failure receipt never dismisses a merchant verification challenge', async ()=>{
  for(const status of [503,429]) {
    const reads=[],writes=[],data={};
    const at=23*hour;
    await syncDueShopMetrics({
      bound:{assertPage(){}},clockKey:'clock',now:()=>at,financeVersion:1,
      local:{get:async()=>data,set:async patch=>Object.assign(data,patch)},
      read:async (_,group)=>{
        reads.push(group);
        if(group==='deposit')throw Object.assign(Error('验证'),{manualVerification:true});
        return {[group]:true};
      },
      save:async input=>{
        writes.push(input);
        if(input.group==='deposit')throw Object.assign(Error('回执丢失'),{status});
        return {saved:true};
      }
    });
    assert.deepEqual(reads,['identity','sps','growth','deposit']);
    assert.deepEqual(writes.map(p=>p.group),reads);
    assert.deepEqual(writes.at(-1),{group:'deposit',observedAt:at,failed:true});
    assert.equal(data.clock.deposit.retryAt,at+(status===429?hour:5*minute));
    for (const key of ['funds','health','violations']) {
      assert.deepEqual(data.clock[key],status===429?{retryAt:at+hour}:undefined);
    }
  }
});
