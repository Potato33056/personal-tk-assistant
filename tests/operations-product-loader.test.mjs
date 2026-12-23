import assert from 'node:assert/strict';
import test from 'node:test';
import {operationsShopKey} from '../src/operations-model.js';
import {createProductLoader,runAutomaticProducts,checkAutomaticReceipts} from '../src/operations-product-loader.js';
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
  const state={active:true,authorized:true,site:{...site},enabled:true};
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
    scope:async()=>state.site,authorized:async()=>state.authorized,isSellerPage:()=>state.active,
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
    h=>h.state.active=false,h=>h.state.authorized=false,h=>h.state.enabled=false,h=>h.abort.abort(),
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

function automatic(t) {
  const h=harness(1), data=h.storage;
  const url=site.origin+'/home',documentId='merchant-doc';
  const bound={shop:{...site},tabId:5,url,documentId,assertPage:async()=>{},assertCurrent:async()=>{}};
  const payload={total_product_count:'1',products:[{product_id:'1234',product_name:'模拟商品'}]};
  const state={documentId,enabled:true,stored:h.session,calls:[],reads:[],lists:[],payload};
  h.local.remove=async key=>{delete data[key];};
  const chrome={
    storage:{local:h.local},webNavigation:{getFrame:async()=>({documentId:state.documentId,url})},
    scripting:{executeScript:async spec=>{
      assert.deepEqual(spec.target,{tabId:5,documentIds:[documentId]});
      assert.equal(spec.func.name,'readSellerPageQuery');
      return [{documentId,frameId:0,result:{sellerId:site.sellerId,origin:site.origin,query:{fp:'private-query'}}}];
    }}
  };
  t.mock.method(globalThis,'fetch',async address=>{
    const request=new URL(address);
    assert.equal(request.origin,site.origin);
    if(request.pathname==='/api/v3/seller/common/get')return Response.json({code:0,data:{global_seller:state.globalSeller,seller:{
      seller_id:site.sellerId,shop_region:'TH',seller_type:2
    }}});
    assert.equal(request.pathname,'/api/v1/product/local/products/list');
    state.lists.push(request.searchParams.get('page_number'));
    const reply=await state.onList?.(request);
    if(reply instanceof Response)return reply;
    return Response.json({code:state.challenge?10000:0,data:payload});
  });
  const request=async (session,path,body)=>{
    assert.deepEqual(session,account);
    state.calls.push({path,body});
    const override=await state.onRequest?.(path,body);
    if(override!==undefined)return override;
    switch(path){
      case 'products/preflight':return {run:true,shop_id:site.sellerId};
      case 'summary/start':return {autoId:body.autoId,healthEnabled:state.enabled,financeVersion:1,productVersion:1,sequence:3};
      case 'summary/finish':return {saved:true};
      case 'products/begin':return {sync_key:'upload-key'};
      case 'products/upload':return {written:body.items.length};
      case 'products/complete':return {status:'completed'};
      default:throw Error('unexpected '+path);
    }
  };
  const run=opts=>runAutomaticProducts({connection:account,chrome,request,storedSession:async()=>state.stored,
    now,bound,autoId:'lease',healthEnabled:true,read:async (scope,group)=>{
      assert.equal(scope.documentId,documentId);
      assert.ok(scope.sourceUrl.includes('fp=private-query'));
      state.reads.push(group);
      return {[group]:true};
    },...opts});
  return Object.assign(state,{run,bound,data,chrome,request,paths:()=>state.calls.map(c=>c.path)});
}

function backgroundCatalog(t,total){
  const s=automatic(t);
  delete s.chrome.scripting;
  delete s.chrome.webNavigation;
  delete s.bound.tabId;
  delete s.bound.documentId;
  Object.assign(s.bound,{tabless:true,url:site.origin});
  s.bound.shop.sellerType=2;
  s.globalSeller={global_seller_id:'9007199254740994000',base_region:'TH'};
  s.onList=url=>{
    const page=Number(url.searchParams.get('page_number'));
    const size=Number(url.searchParams.get('page_size'));
    assert.equal(size,50);
    assert.equal(url.searchParams.has('fp'),false);
    s.payload.total_product_count=String(total);
    if(total>=10000)delete s.payload.products;
    else s.payload.products=pageData(page,total,size).products.map(row=>({product_id:row.id,product_name:row.title}));
    s.edit?.(page);
  };
  return s;
}

test('verified background catalogs read 1 to 9999 items without tabs and report only the count outside that range',async t=>{
  t.mock.method(Math,'random',()=>0);
  for(const total of [0,1,9999,10000]){
    const s=backgroundCatalog(t,total);
    let refreshed=false;
    const result=await s.run({refreshRisks:async()=>{refreshed=true;}});
    assert.equal(refreshed,false);
    assert.deepEqual(s.reads,[]);
    assert.deepEqual(s.calls[2].body.value,{count:total});
    if(!total||total===10000){
      assert.equal(result.status,total?'too_many':'empty');
      assert.equal(result.nextSyncAt,now()+6*3600000);
      assert.deepEqual(s.lists,['1']);
      assert.deepEqual(s.paths(),['products/preflight','summary/start','summary/finish']);
    }else{
      assert.equal(result.status,'completed');
      assert.equal(new Set(s.lists).size,Math.ceil(total/50));
      assert.equal(s.calls.filter(c=>c.path==='products/upload').length,Math.ceil(total/200));
      assert.equal(s.calls.at(-1).path,'products/complete');
      assert.deepEqual(s.calls.at(-1).body.product_ids,
        Array.from({length:total},(_,i)=>String(9007199254740995000n+BigInt(i))));
    }
  }
});

test('a missing tab cannot turn into a background grant, and a partial or foreign catalog cannot publish',async t=>{
  t.mock.method(Math,'random',()=>0);
  for(const patch of [{tabless:false},{tabId:5},{documentId:'old'},{url:site.origin+'/home'},{url:'https://other.invalid'}]){
    const s=backgroundCatalog(t,1);
    Object.assign(s.bound,patch);
    assert.equal((await s.run()).status,'disabled');
    assert.deepEqual(s.calls,[]);
    assert.deepEqual(s.lists,[]);
  }
  for(const failure of ['duplicate','missing','count','binding','session']){
    const s=backgroundCatalog(t,51);
    s.edit=page=>{
      if(page!==2)return;
      if(failure==='duplicate')s.payload.products[0].product_id='9007199254740995000';
      if(failure==='missing')s.payload.products=[];
      if(failure==='count')s.payload.total_product_count='52';
      if(failure==='binding')s.globalSeller.global_seller_id='22';
      if(failure==='session')s.stored={...account,credential:'changed'};
    };
    const result=await s.run().catch(error=>{
      assert.equal(error.scopeChanged,true);
      return {status:'changed'};
    });
    assert.ok(['failed','changed'].includes(result.status),failure);
    assert.deepEqual(s.paths(),['products/preflight'],failure);
    assert.equal(s.data[clock],undefined);
  }
});

test('background uploads revalidate after preparation and before publication, preserving the existing receipt',async t=>{
  for(const stopAfter of ['products/begin','products/upload']){
    const s=backgroundCatalog(t,1);
    s.onRequest=path=>{
      if(path===stopAfter)s.bound.assertCurrent=async()=>{throw Object.assign(Error('switched'),{scopeChanged:true});};
    };
    await assert.rejects(s.run(),{scopeChanged:true});
    assert.equal(s.paths().at(-1),stopAfter);
    assert.equal(s.data[clock].pending,'upload-key');
    assert.equal(s.paths().includes('products/complete'),false);
  }
});

test('a concurrent page failure must not hide a merchant throttle or expired login',async t=>{
  t.mock.method(Math,'random',()=>0);
  for(const [status,expected] of [[429,'limited'],[401,'blocked']]){
    const s=backgroundCatalog(t,101),first=s.onList,entered=Promise.withResolvers();
    s.onList=async url=>{
      const page=url.searchParams.get('page_number');
      if(page==='1')return first(url);
      if(page==='2'){
        await entered.promise;
        return new Response('',{status:503});
      }
      entered.resolve();
      return new Response('',{status});
    };
    assert.equal((await s.run()).status,expected);
    assert.deepEqual(s.paths(),['products/preflight']);
  }
});

test('lost background catalog receipt is checked on restart without reading or writing the list twice',async t=>{
  const s=backgroundCatalog(t,1);
  s.onRequest=path=>{
    if(path==='products/complete'||path==='products/status')throw TypeError('offline');
  };
  assert.equal((await s.run()).status,'unconfirmed');
  assert.equal(s.data[clock].pending,'upload-key');
  s.onRequest=path=>path==='products/status'?{status:'completed',next_sync_at:now()+3600000}:undefined;
  const previous=s.calls.length;
  assert.equal((await s.run()).status,'completed');
  assert.deepEqual(s.paths().slice(previous),['products/status']);
  assert.deepEqual(s.lists,['1']);
  assert.equal(s.data[clock].pending,undefined);
});

test('scheduled catalog uses a verified first page, count and grant, never a product-only cache or page input',async t=>{
  const s=automatic(t);
  assert.equal((await s.run({autoId:null})).status,'disabled');
  assert.deepEqual(s.calls,[]);
  assert.deepEqual(await s.run(),{status:'completed',nextSyncAt:now()+20*3600000});
  assert.deepEqual(s.lists,['1']);
  assert.deepEqual(s.reads,['identity','sps','growth','deposit','funds','health','violations']);
  assert.deepEqual(s.paths().slice(0,3),['products/preflight','summary/start','summary/finish']);
  assert.equal(s.calls[0].body.autoId,'lease');
  assert.equal(s.calls[1].body.autoId,'lease');
  assert.equal(s.calls[2].body.value.count,1);
  assert.deepEqual(s.paths().slice(-3),['products/begin','products/upload','products/complete']);
  assert.ok(s.calls.slice(-3).every(row=>row.body.silent===true&&row.body.sequence===3));
  assert.doesNotMatch(JSON.stringify([s.calls,s.data]),/private-query|never-saved|sourceUrl/);
  const done=s.calls.length;
  assert.equal((await s.run()).status,'interval');
  assert.equal(s.calls.length,done);
});

test('zero products and large stores report counts, never replace the catalog or read disabled health groups',async t=>{
  for(const total of [0,10000]){
    const s=automatic(t);
    if(!total)s.payload.products=[];
    s.payload.total_product_count=String(total);
    s.enabled=!!total;
    assert.equal((await s.run({healthEnabled:!total})).status,total?'too_many':'empty');
    assert.equal(s.calls[2].body.value.count,total);
    assert.deepEqual(s.reads,['identity','sps','growth','deposit','funds']);
    assert.ok(!s.paths().includes('products/begin'));
  }
});

test('stale document, changed account, stale grant, denied preflight and merchant challenge stop scheduled writes',async t=>{
  for(const kind of ['document','account','grant','disabled','verification','auth']){
    const s=automatic(t);
    if(kind==='document')s.onList=()=>{s.documentId='new-tab';};
    if(kind==='account')s.onList=()=>{s.stored={...account,credential:'other'};};
    if(kind==='grant')s.onRequest=path=>path==='summary/start'?{sequence:99,autoId:'old'}:undefined;
    if(kind==='disabled')s.onRequest=()=>({skip:'disabled'});
    if(kind==='verification')s.challenge=true;
    if(kind==='auth')s.onRequest=()=>{throw Object.assign(Error(),{status:403});};
    if(['document','account','auth'].includes(kind))await assert.rejects(s.run(),kind==='auth'?{status:403}:{scopeChanged:true});
    else assert.equal((await s.run()).status,kind==='grant'?'unconfirmed':kind==='verification'?'blocked':'disabled');
    assert.ok(!s.paths().includes('summary/finish'));
    assert.deepEqual(s.reads,[]);
    if(['auth','disabled'].includes(kind))assert.deepEqual(s.lists,[]);
  }
});

test('lost count and catalog responses are queried by their original IDs with no duplicate write',async t=>{
  const s=automatic(t);
  s.onRequest=(path,body)=>{
    if(path==='summary/finish'&&body.group==='count'||path==='products/complete')throw Error('lost');
    if(path==='summary/status')return {groups:['count']};
    if(path==='products/status')return {status:'completed',next_sync_at:now()+20*3600000};
  };
  assert.equal((await s.run()).status,'completed');
  assert.equal(s.paths().filter(p=>p==='products/complete').length,1);
  assert.equal(s.calls.filter(c=>c.path==='summary/finish'&&c.body.group==='count').length,1);
  assert.deepEqual(s.calls[3],{path:'summary/status',body:{key,bindingKey:site.bindingKey,sequence:3}});
  assert.equal(s.calls.at(-1).body.sync_key,'upload-key');
  assert.equal(s.data[clock].pending,undefined);
});

test('worker recovery checks pending receipts before preflight and does not assume success or replay uploads',async t=>{
  const s=automatic(t);
  const pending='operationsSummaryPending:'+id;
  s.data[pending]={sequence:4,group:'growth'};
  s.data[clock]={pending:'lost-key',sequence:4,until:now()+500};
  s.onRequest=()=>{throw Error('offline');};
  assert.equal((await s.run()).status,'unconfirmed');
  assert.deepEqual(s.paths(),['summary/status']);
  assert.equal(s.data[pending].group,'growth');
  s.onRequest=path=>path==='summary/status'?{groups:['growth']}:{status:'incomplete'};
  assert.equal((await s.run()).status,'unconfirmed');
  assert.equal(s.data[pending],undefined);
  assert.equal(s.data[clock].pending,'lost-key');
  assert.deepEqual(s.paths().slice(1),['summary/status','products/status']);
  assert.deepEqual(s.lists,[]);
  s.onRequest=()=>{throw Object.assign(Error('previous login'),{status:409});};
  const options={chrome:s.chrome,request:s.request,connection:account,now,bound:s.bound};
  assert.equal((await checkAutomaticReceipts(options)).status,'unconfirmed');
  assert.equal(s.data[clock].pending,'lost-key');
  s.onRequest=()=>{throw Object.assign(Error('different shop'),{scopeChanged:true,status:409});};
  await assert.rejects(checkAutomaticReceipts(options),{scopeChanged:true});
  s.onRequest=()=>({status:'completed',next_sync_at:now()+4000});
  const recovery=await checkAutomaticReceipts({chrome:s.chrome,request:s.request,connection:account,now,
    bound:{shop:site,assertPage:async()=>{}}});
  assert.equal(recovery.status,'completed');
  assert.deepEqual(s.data[clock],{until:now()+4000});
  assert.deepEqual(s.lists,[]);
});

test('automatic first page, grant, count, summary and catalog receipts work together in the in-memory service',async t=>{
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs').catch(error=>{
    if(error.code!=='ERR_MODULE_NOT_FOUND'||!/(?:'pg'|'@electric-sql\/pglite')/.test(error.message))throw error;
    return {};
  });
  if(!fixture)return t.skip('requires operations-service dependencies');
  const f=await fixture(t,{fixtureMode:false,now});
  const device=await f.device(),web=await f.website(),send=async(route,input)=>(await f.request('device/'+route,device,input)).data;
  const s=automatic(t),routes=[];
  await send('shops/bind',{shop:site});
  assert.equal((await send('auto/start',{shop:site})).skipped,'disabled');
  await send('product-flags',{name:'product_auto_sync_enabled',enabled:true});
  const grant=await send('auto/start',{shop:site});
  assert.equal(grant.productEnabled,true);
  assert.equal(grant.healthAllowed,false);
  const values={identity:{shop_name:'模拟店'},sps:{sps_score:4},growth:{novice_status:2,order_limit:100},
    deposit:{deposit_balance:'0',deposit_account:{opened:false}},funds:{funds:{payouts:[],payouts_since:now()-10000}}};
  const result=await s.run({autoId:grant.autoId,read:async(_,group)=>values[group],
    request:async (_,route,input)=>{
      routes.push(route);
      const reply=await send(route,input);
      if(route==='summary/finish'&&input.group==='count'||route==='products/complete')throw Error('lost response');
      return reply;
    }});
  assert.deepEqual(result,{status:'completed',nextSyncAt:now()+20*3600000});
  assert.deepEqual(s.lists,['1']);
  assert.equal(routes.filter(r=>r==='summary/status').length,1);
  assert.equal(routes.filter(r=>r==='products/status').length,1);
  assert.equal(routes.filter(r=>r==='products/complete').length,1);
  const deviceSummary=(await send('overview')).shops[0].summary;
  assert.deepEqual(Object.keys(deviceSummary).sort(),['count','growth','identity','sps']);
  const {summary}=(await f.request('overview',web)).data.shops[0];
  assert.deepEqual(Object.keys(summary).sort(),['count',...Object.keys(values)].sort());
  assert.equal(summary.count.value.count,1);
  assert.equal(summary.sps.value.sps_score,4);
  assert.equal(summary.growth.value.order_limit,100);
  assert.deepEqual((await f.db.query('SELECT product_id FROM operations_products WHERE NOT removed')).rows,[{product_id:'1234'}]);
  assert.equal((await send('auto/finish',{key,autoId:grant.autoId})).released,true);
  assert.deepEqual(await send('auto/start',{shop:site}),{skipped:'interval',nextSyncAt:result.nextSyncAt});
});

test('a completed health read avoids a second score fetch, preserving the separate L2 check',async t=>{
  const s=automatic(t);
  assert.equal((await s.run({healthSynced:true})).status,'completed');
  assert.deepEqual(s.reads,['identity','sps','growth','deposit','funds','violations']);
});
