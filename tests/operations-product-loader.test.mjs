import assert from 'node:assert/strict';
import test from 'node:test';
import {operationsShopKey} from '../src/operations-model.js';
import {createProductLoader} from '../src/operations-product-loader.js';
import {uploadCatalog} from '../src/operations-product-sync.js';

const site={sellerId:'9007199254740993023',region:'TH',origin:'https://seller-th.tiktok.com',bindingKey:'9007199254740994000TH'};
const account={origin:'https://operations.invalid',username:'mock',credential:'never-saved'};
const now=()=>Date.UTC(2026,11,17,8);
const key=operationsShopKey(site);
const id=JSON.stringify([account.origin,account.username,site.bindingKey,key]);
const clock='operationsProductSync:'+id;
const source=site.origin+'/api/v1/product/local/products/list?page_number=1&tab_id=2&oec_seller_id='+site.sellerId;

function pageData(page,total,pageSize=2) {
  const offset=(page-1)*pageSize;
  const products=Array.from({length:Math.max(0,Math.min(total-offset,pageSize))},(_,i)=>({
    id:String(9007199254740995000n+BigInt(offset+i)),title:'商品 '+(offset+i),
    seller_sku:'A'+(offset+i),sku_count:2,buyer:'private',stock:40,gmvInfos:{private:true}
  }));
  return {page,pageSize,total,context:{...site},products,
    ...(page===1?{shopReceipt:{sourceUrl:source,rawCount:String(total)}}:{})};
}

function harness(total=5,size=2) {
  const abort=new AbortController(),storage={},session={...account},calls=[],reads=[],delays=[],cleared=[],saved=[];
  const state={active:true,mode:'vip',site:{...site},enabled:true};
  const local={get:async k=>({[k]:structuredClone(storage[k])}),set:async data=>Object.assign(storage,structuredClone(data))};
  const request=async (owner,path,body)=>{
    calls.push({path,body:structuredClone(body),session:owner.username});
    if(state.onRequest)await state.onRequest(path,body);
    switch(path){
      case 'products/preflight':return {run:true,shop_id:site.sellerId};
      case 'summary/start':return {sequence:9,productVersion:1};
      case 'summary/finish':return {saved:true};
      case 'products/begin':return {mode:'full',sync_key:'simulated',batch_size:200};
      case 'products/upload':return {written:body.items.length};
      case 'products/complete':return {status:'completed'};
      default:throw Error('unexpected '+path);
    }
  };
  const loader=createProductLoader({storedSession:async()=>session,local,request,now,pause:async ms=>{delays.push(ms);}});
  const opts={schedule:(run,ms)=>{assert.equal(ms,60000);return run();},signal:abort.signal,
    scope:async()=>state.site,mode:async()=>state.mode,isSellerPage:()=>state.active,
    enabled:()=>state.enabled,pageSize:50,cached:async()=>state.cached,
    clear:async shop=>cleared.push(shop),save:async(shop,data)=>saved.push({shop,data}),
    readPage:async options=>{
      reads.push(options);
      const data=pageData(options.page,total,size);
      if(state.change)await state.change(data,options);
      return {ok:true,data};
    }};
  return {local,calls,storage,reads,delays,saved,cleared,abort,state,session,loader,opts,
    run:overrides=>loader.schedule({...opts,...overrides}),paths:()=>calls.map(r=>r.path)};
}

test('156/157: the first receipt fixes the page size and identity. Two delayed readers can finish out of order',async()=>{
  const h=harness(11);
  let pending=0,peak=0;
  const order=[];
  const held=Promise.withResolvers();
  h.state.change=async({page})=>{
    if(page===1)return;
    pending++;peak=Math.max(pending,peak);
    if(page===2)await held.promise;
    order.push(page);
    if(page===4)held.resolve();
    pending--;
  };
  assert.equal((await h.run()).status,'completed');
  assert.equal(peak,2);
  assert.ok(order.indexOf(2)>order.indexOf(4));
  assert.equal(h.delays.length,5);
  assert.ok(h.delays.every(ms=>ms>=0&&ms<500));
  assert.deepEqual(h.reads.map(o=>[o.page,o.pageSize]),[[1,50],[2,2],[3,2],[4,2],[5,2],[6,2]]);
  assert.ok(h.reads.every(o=>o.captureCatalog&&o.storeList&&!o.includeMetrics&&o.reportShopCount===(o.page===1)&&
    o.expectedRegion===site.region&&o.expectedSellerId===site.sellerId&&o.expectedOrigin===site.origin));
  assert.deepEqual(h.paths(),['products/preflight','summary/start','summary/finish','products/begin','products/upload','products/complete']);
  assert.ok(h.calls.slice(3).every(c=>c.body.silent===true&&c.body.sequence===9&&c.body.key===key));
  assert.deepEqual(h.calls[2].body,{key,sequence:9,observedAt:now(),group:'count',value:{count:11}});
  assert.equal(h.saved.length,1);
  const {shop,data}=h.saved[0];
  assert.deepEqual(shop,site);
  assert.ok(data.complete&&data.updatedAt===now());
  assert.deepEqual(data.items.map(x=>x.title),Array.from({length:11},(_,i)=>'商品 '+i));
  assert.deepEqual(h.calls.at(-1).body.product_ids,data.items.map(x=>x.product_id));
  assert.doesNotMatch(JSON.stringify([h.storage,h.calls,h.saved]),/private|never-saved|sourceUrl|stock|gmvInfos/);
});

test('157: only confirmed empty clears local history. 9999 sends 50 batches and 10000 records only the count',async()=>{
  const empty=harness(0);
  assert.deepEqual(await empty.run(),{skip:'empty'});
  assert.deepEqual(empty.cleared,[site]);
  assert.deepEqual(empty.paths(),['products/preflight']);
  assert.equal(empty.saved.length,0);
  for(const total of [9999,10000]){
    const h=harness(total,100);
    const result=await h.run();
    assert.deepEqual(h.calls[2].body.value,{count:total});
    assert.equal(h.cleared.length,0);
    if(total===10000){
      assert.deepEqual(result,{skip:'too_many'});
      assert.equal(h.reads.length,1);
      assert.equal(h.saved.length,0);
      assert.deepEqual(h.paths(),['products/preflight','summary/start','summary/finish']);
      assert.equal(h.calls[1].body.productVersion,undefined);
    }else{
      assert.equal(result.status,'completed');
      assert.equal(h.reads.length,100);
      assert.equal(h.saved[0].data.items.length,total);
      const batches=h.calls.filter(c=>c.path==='products/upload');
      assert.equal(batches.length,50);
      assert.ok(batches.every(({body},i)=>body.batch_no===i+1&&body.items.length===(i===49?199:200)));
    }
  }
});

test('157: no stale, incomplete or inconsistent page may erase a complete snapshot or write the count',async()=>{
  const change={
    receipt:d=>delete d.shopReceipt,
    mismatch:d=>d.shopReceipt.rawCount='1',
    replay:d=>d.shopReceipt.sourceUrl+='&page_number=1',
    scope:d=>d.context.region='US',
    seller:d=>d.context.sellerId='2',
    context:d=>d.context.origin='https://seller-us.tiktok.com',
    empty:d=>d.products=[],
    short:d=>d.products.pop(),
    dup:d=>d.products[0].id=pageData(1,8).products[0].id,
    total:d=>d.total++,
    size:d=>d.pageSize++,
    number:d=>d.page--,
    item:d=>d.products[0].id='bad',
    failure:()=>{throw Error('late error');}
  };
  for(const [reason,edit] of Object.entries(change)){
    const h=harness(8);
    const target=['receipt','mismatch','replay'].includes(reason)?1:2;
    h.state.change=d=>{if(d.page===target)edit(d);};
    await h.run();
    assert.deepEqual(h.paths(),['products/preflight'],reason);
    assert.deepEqual([h.saved,h.cleared],[[],[]],reason);
  }
  for(const [n,edit] of [[0,d=>delete d.shopReceipt],[0,d=>d.products=[{}]],[10000,d=>d.products=[]]]){
    const h=harness(n);
    h.state.change=edit;
    await h.run();
    assert.deepEqual([h.saved,h.cleared,h.paths()],[[],[],['products/preflight']]);
  }
});

test('156: switching identity, permission, page or session during the first response stops all remaining reads',async()=>{
  for(const edit of [
    h=>h.state.active=false,h=>h.state.mode='basic',h=>h.state.enabled=false,h=>h.abort.abort(),
    h=>h.state.site.bindingKey+='new',h=>h.state.site.region='US',h=>h.state.site.origin+='x',
    h=>h.state.site.sellerId='1',h=>h.session.username='new',h=>h.session.credential='rotated',
    h=>h.storage[clock]={until:now()+1},h=>h.storage[clock]={pending:'old',until:1}
  ]){
    const h=harness();
    h.state.change=()=>edit(h);
    await h.run();
    assert.equal(h.reads.length,1);
    assert.deepEqual(h.paths(),['products/preflight']);
    assert.deepEqual([h.saved,h.cleared],[[],[]]);
  }
});

test('156: manual reads share a fresh job after both in-flight pages settle, even on failure. Other sites remain independent',async()=>{
  const h=harness(13);
  const first=Promise.withResolvers(),second=Promise.withResolvers(),release=Promise.withResolvers();
  const events=[];
  h.state.change=async d=>{
    if(d.page===2){first.resolve();await release.promise;events.push(2);throw Error('bad');}
    if(d.page===3){second.resolve();await release.promise;events.push(3);}
  };
  const pending=h.run();
  await Promise.all([first.promise,second.promise]);
  const manual=()=>h.loader.manual(site,async()=>{events.push('manual');return 'fresh';});
  const a=manual(),b=manual();
  const alt=await h.loader.manual({...site,region:'MY'},async()=>{events.push('other');return 'other';});
  assert.equal(alt,'other');
  assert.deepEqual(events,['other']);
  release.resolve();
  await pending;
  assert.deepEqual(await Promise.all([a,b]),['fresh','fresh']);
  assert.deepEqual(events,['other',2,3,'manual']);
  assert.equal(h.reads.length,3);
  assert.deepEqual(h.paths(),['products/preflight']);
  assert.deepEqual(h.saved,[]);
});

test('156/158: a lost manual receipt arriving after preflight remains untouched, including after the count',async()=>{
  const h=harness();
  const old={sequence:5,pending:'manual-old',until:now()-1};
  h.state.onRequest=path=>{if(path==='summary/finish')h.storage[clock]={...old};};
  await h.run();
  assert.deepEqual(h.paths(),['products/preflight','summary/start','summary/finish']);
  assert.deepEqual(h.saved,[]);
  const sent=[];
  const answer=await uploadCatalog({items:[{product_id:'3'}],total:1,scope:{bindingKey:site.bindingKey,key,sequence:9},
    account:[account.origin,account.username],local:h.local,now,silent:true,assertPage:async()=>{},
    request:async path=>sent.push(path)});
  assert.deepEqual(answer,{skip:'unconfirmed'});
  assert.deepEqual(sent,[]);
  assert.deepEqual(h.storage[clock],old);
});

test('158: a lost upload response retains its receipt without replay, even with a fresh preflight',async()=>{
  const h=harness();
  h.state.onRequest=path=>{if(path==='products/upload')throw Error('connection lost');};
  await h.run();
  assert.equal(h.storage[clock].pending,'simulated');
  const before=structuredClone(h.storage[clock]);
  delete h.storage['operationsProductPreflight:'+id];
  await h.run();
  assert.deepEqual(h.storage[clock],before);
  assert.deepEqual(h.paths(),['products/preflight','summary/start','summary/finish','products/begin','products/upload']);
  assert.deepEqual([h.saved,h.cleared],[[],[]]);
});
