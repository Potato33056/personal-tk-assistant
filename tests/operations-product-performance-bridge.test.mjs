import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {productPerformance} from '../src/operations-product-performance.js';
import {createAutoSync,dueAlarm} from '../src/operations-auto-sync.js';
import {operationsShopKey} from '../src/operations-model.js';
import {productMetricKeys,recentProductDates} from '../src/operations-product-values.js';

const shop={bindingKey:'789TH',sellerId:'9007199254740993234',region:'TH',origin:'https://seller-th.tiktok.com'};
const key=operationsShopKey(shop);
const connection={origin:'https://operations.invalid',username:'tester',credential:'opaque'};
const base=Date.UTC(2026,11,15);
const store=entries=>({
  get:async k=>({[k]:structuredClone(entries[k])}),
  set:async patch=>Object.assign(entries,structuredClone(patch)),
  remove:async k=>{delete entries[k];}
});
function setup(){
  const f={at:base,local:{},session:{},alarms:new Map(),active:true};
  const check=async()=>{if(!f.active)throw Object.assign(Error('changed'),{scopeChanged:true});};
  const bound={shop,tabId:1,documentId:'seller-doc',url:shop.origin+'/home',assertPage:check,assertCurrent:check};
  const chrome={permissions:{contains:async()=>true},
    alarms:{get:async k=>f.alarms.get(k),create:async(k,{when})=>f.alarms.set(k,{scheduledTime:when})},
    webNavigation:{getFrame:async()=>({documentId:bound.documentId,url:bound.url})},
    scripting:{executeScript:async()=>[{documentId:bound.documentId,frameId:0,result:null}]},
    storage:{local:store(f.local),session:store(f.session)}};
  return Object.assign(f,{bound,chrome,connection,now:()=>f.at,pace:async()=>{}});
}

function worker(){
  const f=setup();
  delete f.chrome.scripting;
  delete f.chrome.webNavigation;
  f.bound={shop:{...shop,sellerType:2},url:shop.origin,tabless:true,
    assertPage:f.bound.assertPage,assertCurrent:f.bound.assertCurrent};
  return f;
}

test('only an explicitly verified merchant origin permits a worker read without a document',()=>{
  const f=worker();
  for(const patch of [{tabless:false},{documentId:'lost'},{tabId:2},{tabId:2,documentId:'lost'},
    {url:shop.origin+'/home'},{url:'https://seller.invalid'},{shop:{...shop,bindingKey:''}}]){
    const job=productPerformance({...f,bound:{...f.bound,...patch}});
    assert.equal(job.run,undefined);
    assert.equal(typeof job.reconcile,'function');
  }
});

test('worker keeps verified dates and sparse stats across batches, then checks a lost receipt without a reread',async()=>{
  const f=worker(),ids=Array.from({length:101},(_,i)=>String(9007199254740993000n+BigInt(i)));
  const reads=[],writes=[];
  let offline=true;
  f.request=async(_,route,body)=>{
    if(route.endsWith('-ids'))return {sequence:7,product_ids:ids};
    writes.push([route,body]);
    if(offline)throw new TypeError('offline');
    return {saved:true,partial:true};
  };
  f.read=async(options,url,context)=>{
    const {metricsPage:page,metricsProductIds:batch}=options;
    reads.push([batch.length,page,options.dateRange,url,context,options.expectedBindingKey,options.expectedSellerType]);
    const pages=batch.length===1?1:2;
    const stats=batch.length===1?[]:batch.slice(page*50,page*50+50).map(id=>[id,{pv:0,other:'private'}]);
    return {ok:true,data:{page,complete:page+1===pages,totalPages:pages,stats}};
  };
  assert.equal((await productPerformance(f).run('round')).status,'unconfirmed');
  assert.deepEqual(reads,[[100,0],[100,1],[1,0]].map(pair=>[...pair,recentProductDates(7,base),shop.origin,null,shop.bindingKey,2]));
  assert.deepEqual(writes[0][1].items.map(row=>row.product_id),ids);
  assert.deepEqual(writes[0][1].items[0].stats,{pv:0});
  assert.deepEqual(writes[0][1].items.at(-1).stats,{});
  assert.deepEqual(Object.values(f.local),[{autoId:'round',sequence:7}]);
  offline=false;
  assert.deepEqual(await productPerformance(f).reconcile(),{saved:true,partial:true});
  assert.deepEqual(writes.map(([path])=>path),['products/performance','products/performance-status','products/performance-status']);
  assert.equal(reads.length,3);
  assert.deepEqual(f.local,{});
});

test('a seller ignoring the product filter is read once across the catalog, never once per batch',async t=>{
  for(const mode of ['sample','catalog','duplicate','drift','truncated','short','denied','noMatch']){
    await t.test(mode,async t=>{
      const f=worker(),writes=[],queries=[];
      const ids=Array.from({length:mode==='catalog'?101:5},(_,i)=>String(i+1));
      f.request=async(_,route,body)=>{
        if(route.endsWith('-ids'))return {sequence:4,product_ids:ids};
        writes.push(body);
        return {saved:true};
      };
      t.mock.method(globalThis,'fetch',async(address,init)=>{
        if(new URL(address).pathname.endsWith('/seller/common/get'))return Response.json({code:0,data:{
          seller:{seller_id:shop.sellerId,shop_region:shop.region,seller_type:2},
          global_seller:{global_seller_id:'789',base_region:'TH'}}});
        const {filter,list_control}=JSON.parse(init.body).request;
        const page=list_control.pagination.page;
        queries.push([filter.product_ids?.length??0,page]);
        if(mode==='truncated'&&!filter.product_ids)return Response.json({code:0,data:{
          items:[{meta:{product_id:'1'},stats:{pv:'12'}}]}});
        const pages=mode==='drift'&&page?20:21;
        if(mode==='denied'&&page===1)return new Response(null,{status:403});
        const size=page===20?38:mode==='short'&&page===1?99:100;
        const items=Array.from({length:size},(_,i)=>{
          let id=String(10001+page*100+i);
          if(mode!=='noMatch'){
            if(!page&&i<4)id=String(i+1);
            if(page===1&&i<96)id=String(i+6);
            if(page===20&&i===0)id='5';
            if(mode==='catalog'&&filter.product_ids)id=String(i+1);
          }
          if(mode==='duplicate'&&page===1&&i===99)id='10099';
          return {meta:{product_id:id},stats:{pv:Number(id),other:'private'}};
        });
        return Response.json({code:0,data:{items,list_control:{next_pagination:{total_page:pages}}}});
      });
      const {status}=await productPerformance(f).run('round');
      assert.equal(writes.length,1);
      if(mode==='sample'||mode==='catalog'){
        assert.equal(status,'performance');
        assert.deepEqual(queries,[[Math.min(100,ids.length),0],...Array.from({length:21},(_,i)=>[0,i])]);
        assert.deepEqual(writes[0].items,ids.map(product_id=>({product_id,stats:{pv:Number(product_id)}})));
      }else{
        assert.equal(status,mode==='denied'?'denied':'performanceFailed');
        assert.equal(writes[0].items,undefined);
        assert.equal(writes[0].failed,true);
        assert.equal(queries.length,mode==='noMatch'?22:mode==='truncated'?2:3);
      }
    });
  }
});

test('a worker discards mixed dates, a changed time zone and a midnight crossed before upload',async t=>{
  const real=Intl.DateTimeFormat.prototype.resolvedOptions;
  let switched=false;
  t.mock.method(Intl.DateTimeFormat.prototype,'resolvedOptions',function(){
    const current=real.call(this);
    return switched?{...current,timeZone:current.timeZone==='UTC'?'Asia/Bangkok':'UTC'}:current;
  });
  for(const mode of ['date','zone','upload']){
    switched=false;
    const f=worker(),writes=[],pages=[];
    f.request=async(_,route,body)=>{
      if(route.endsWith('-ids'))return {sequence:8,product_ids:['1','2']};
      writes.push(body);
      return {saved:true,nextSyncAt:f.at+300000};
    };
    f.read=async({metricsPage:page})=>{
      pages.push(page);
      if(mode==='zone')switched=true;
      if(mode==='date'||page===1)f.at+=86400000;
      return {ok:true,data:{page,complete:page===1,totalPages:2,stats:[[String(page+1),{pv:42}]]}};
    };
    assert.equal((await productPerformance(f).run('round')).status,'performanceFailed',mode);
    assert.deepEqual(pages,mode==='upload'?[0,1]:[0]);
    assert.equal(writes.length,1);
    assert.equal(writes[0].failed,true);
    assert.equal(writes[0].items,undefined);
  }
});

test('even the same seller cannot continue a tabless performance read under a different global binding',async t=>{
  const f=worker(),writes=[];
  let posts=0;
  f.request=async(_,route,body)=>{
    if(route.endsWith('-ids'))return {sequence:9,product_ids:['1','2']};
    writes.push(body);
    return {saved:true};
  };
  t.mock.method(globalThis,'fetch',async address=>{
    const url=new URL(address);
    if(url.pathname.endsWith('/seller/common/get'))return Response.json({code:0,data:{
      seller:{seller_id:shop.sellerId,shop_region:shop.region,seller_type:2},
      global_seller:{global_seller_id:posts?'790':'789',base_region:'TH'}}});
    posts++;
    return Response.json({code:0,data:{items:[{meta:{product_id:'1'},stats:{pv:23}}],
      list_control:{next_pagination:{total_page:2}}}});
  });
  await assert.rejects(productPerformance(f).run('round'),{scopeChanged:true});
  assert.equal(posts,1);
  assert.deepEqual(writes,[]);
  assert.deepEqual(f.local,{});
});

test('performance reads verified IDs in bounded batches and follows only consistent pages',async()=>{
  const f=setup(),ids=Array.from({length:101},(_,i)=>String(9007199254740993000n+BigInt(i)));
  const reads=[],writes=[];
  const job=productPerformance({...f,request:async(_,route,body)=>{
    if(route==='products/performance-ids')return {sequence:3,product_ids:ids};
    writes.push(body);
    return {saved:true,partial:true};
  },read:async options=>{
    const {metricsPage:page,metricsProductIds:batch}=options;
    reads.push([batch.length,page,options.dateRange]);
    const pages=batch.length===1?1:2;
    f.at+=86400000;
    return {ok:true,data:{page,totalPages:pages,complete:page===pages-1,stats:batch.slice(page*50,page*50+50)
      .map(id=>[id,{pv:0,order_cnt:'1',video_ctr:0,gmv:{amount:'1.0100',currency:'thb',other:'private'},buyer:'private'}])}};
  }});
  assert.equal((await job.run('ticket')).status,'performancePartial');
  const range=recentProductDates(7,base);
  assert.deepEqual(reads,[[100,0,range],[100,1,range],[1,0,range]]);
  assert.equal(writes.length,1);
  assert.equal(writes[0].observedAt,base);
  assert.deepEqual(writes[0].items.map(row=>row.product_id),ids);
  assert.deepEqual(writes[0].items[0].stats,{pv:0,order_cnt:1,video_ctr:0,gmv:{amount:'1.0100',currency:'THB'}});
  assert.doesNotMatch(JSON.stringify(writes),/private|opaque/);
  assert.deepEqual(f.local,{});
});

test('a bad page never publishes a subset and navigation discards the pending observation',async()=>{
  for(const [mode,expected] of [['duplicate','performanceFailed'],['foreign','performanceFailed'],['drift','performanceFailed'],
    ['empty','performanceFailed'],['switched',null],['429','limited'],['verification','blocked'],['403','denied'],['401','blocked']]){
    const f=setup(),writes=[];
    const job=productPerformance({...f,request:async(_,route,body)=>{
      if(route.endsWith('-ids'))return {sequence:42,product_ids:['1','2']};
      writes.push(body);
      return {saved:true};
    },read:async({metricsPage:page})=>{
      if(!page)return {ok:true,data:{page,complete:false,totalPages:2,stats:[['1',{pv:12}]]}};
      if(mode==='switched')f.active=false;
      if(mode==='429')return {ok:false,rateLimited:true};
      if(mode==='verification')return {ok:false,manualVerification:true};
      if(mode==='401'||mode==='403')return {ok:false,merchantStatus:Number(mode),readBlocked:true};
      const id=mode==='duplicate'?'1':mode==='foreign'?'3':'2';
      return {ok:true,data:{page,complete:mode!=='drift',totalPages:mode==='drift'?3:2,stats:mode==='empty'?[]:[[id,{pv:11}]]}};
    }});
    if(!expected){
      await assert.rejects(job.run('ticket'),{scopeChanged:true});
      assert.deepEqual(writes,[]);
    }else{
      assert.equal((await job.run('ticket')).status,expected,mode);
      assert.equal(writes.length,1);
      assert.equal(writes[0].failed,true);
      assert.equal(writes[0].items,undefined);
      assert.equal(writes[0].retry,expected==='performanceFailed'?undefined:expected);
    }
  }
});

test('a definite size rejection records only the failure, while ambiguous delivery only reads the receipt',async()=>{
  for(const code of [413,502]){
    const f=setup(),calls=[];
    const job=productPerformance({...f,request:async(_,route,body)=>{
      if(route.endsWith('-ids'))return {sequence:5,product_ids:['123']};
      calls.push([route,body]);
      if(body.items)throw Object.assign(Error('transport'),{status:code});
      return {saved:true};
    },read:async()=>({ok:true,data:{page:0,complete:true,totalPages:1,stats:[['123',{pv:0}]]}})});
    assert.equal((await job.run('round')).status,code===413?'performanceFailed':'performance');
    assert.equal(calls.length,2);
    assert.equal(calls[1][0],code===413?'products/performance':'products/performance-status');
    assert.equal(calls[1][1].failed,code===413?true:undefined);
    assert.equal(calls[1][1].items,undefined);
    assert.deepEqual(f.local,{});
  }
});

const requireService=createRequire(new URL('../operations-service/package.json',import.meta.url));
let skip=false;
try{for(const pkg of ['pg','@electric-sql/pglite'])requireService.resolve(pkg);}
catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;skip='Requires operations-service dependencies';}

test('authorized scheduler through merchant adapters and in-memory service to the website, retry and recover without rereading catalog',{skip},async t=>{
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const service=await fixture(t,{fixtureMode:false});
  const headers=await service.device(),web=await service.website();
  const f=setup(),calls=[],errors=[],routes=[];
  const advance=ms=>{service.advance(ms);f.at+=ms;};
  const request=async(_,route,input)=>{
    routes.push(route);
    if(route==='products/performance-status'&&offline)throw TypeError('offline');
    let answer;
    try{answer=(await service.request('device/'+route,headers,input)).data;}
    catch(error){errors.push(error.message);throw error;}
    if(route==='products/performance'&&input.items&&offline)throw TypeError('lost reply');
    return answer;
  };
  const readWebsite=async()=>(await service.request('products',web,{page:'products',tab:'all',shop:key})).data;
  const product_id='9007199254740993456';
  const stats=Object.fromEntries(productMetricKeys.map(k=>[k,k.endsWith('gmv')?{amount:'345.6700',currency:'THB'}:
    /_(ctr|cvr)$/.test(k)?0.25:0]));
  let offline=true;
  const send=(route,body)=>request(connection,route,body);
  await send('shops/bind',{shop});
  await send('product-flags',{name:'product_auto_sync_enabled',enabled:true});
  await send('health',{enabled:false});
  t.mock.method(globalThis,'fetch',async(address,init)=>{
    const url=new URL(address);
    calls.push(url.pathname);
    if(url.origin!==shop.origin){errors.push(url.origin);throw Error('unrecognized origin');}
    if(url.pathname.endsWith('/seller/common/get'))return Response.json({code:0,data:{seller:{
      seller_id:shop.sellerId,shop_region:shop.region,seller_type:2}}});
    if(url.pathname.endsWith('/product/local/products/list'))return Response.json({code:0,data:{
      total_product_count:1,page_size:50,products:[{product_id,product_name:'模拟商品',product_status:2,total_available_stock:0,
      price_range:{min_sale_price:'12.00',max_sale_price:'12.00',min_promotion_price:'9.00',max_promotion_price:'9.00',currency:'THB'},
      effective_promotions:[{promotion_name:'模拟促销',promotion_id:'52',private:'private'}]}]}});
    if(url.pathname.endsWith('/insights/seller/ttp/product/list')){
      if(f.at===base)return Response.json({code:0,data:{}});
      const query=JSON.parse(init.body).request;
      if(query.filter.product_ids.join()!==product_id)errors.push('filter');
      return Response.json({code:0,data:{items:[{meta:{product_id},stats:{...stats,extra:'private'}}]}});
    }
    errors.push(url.pathname);
    throw Error('unexpected');
  });
  const scan=()=>createAutoSync({...f,request,storedSession:async()=>connection,checkReceipt:async()=>{},
    readMetric:async(_,group)=>({identity:{shop_name:'测试店'},growth:{order_limit:0},sps:{sps_score:0},
      deposit:{deposit_account:{opened:false},deposit_balance:'0',deposit_flows:[],deposit_refunds:[]},
      funds:{funds:{payouts:[],payouts_since:base-1,statement:{currency:'THB',settled_amount:'1.0000',
        adjustment_amount:'0.0000',paid_amount:'1.0000',unsettled_amount:'0.0000'}}}})[group]
  }).scan(connection,{bound:f.bound});
  await scan();
  assert.deepEqual(errors,[]);
  assert.match(f.session.operationsAutoStatus.message,/商品经营读取失败/);
  assert.equal(f.alarms.get(dueAlarm).scheduledTime,base+300000);
  const before=await readWebsite();
  assert.equal(before.visible[0].offer.stock,0);
  assert.equal(before.visible[0].offer.promotions[0].promotion_name,'模拟促销');
  assert.equal(before.visible[0].performance,undefined);
  advance(240000);
  await scan();
  assert.equal(routes.filter(x=>x==='products/performance').length,1);
  advance(60000);
  f.alarms.delete(dueAlarm);
  await scan();
  assert.match(f.session.operationsAutoStatus.message,/待核对/);
  const pending=Object.keys(f.local).find(k=>k.startsWith('operationsPerformancePending:'));
  assert.deepEqual(Object.keys(f.local[pending]).sort(),['autoId','sequence']);
  offline=false;
  await scan();
  assert.deepEqual(errors,[]);
  assert.equal(f.local[pending],undefined);
  assert.equal(routes.filter(x=>x==='products/performance-status').length,2);
  assert.equal(routes.filter(x=>x==='products/performance').length,2);
  assert.equal(calls.filter(x=>x.endsWith('/product/local/products/list')).length,1);
  assert.equal(calls.filter(x=>x.endsWith('/insights/seller/ttp/product/list')).length,2);
  const page=await readWebsite();
  const row=page.visible[0];
  assert.equal(row.product_id,product_id);
  assert.deepEqual(row.performance.stats,stats);
  assert.deepEqual(row.performance.dateRange,recentProductDates(7,f.at));
  assert.equal(row.performance.observedAt,f.at);
  assert.equal(row.offerObservedAt,base);
  assert.doesNotMatch(JSON.stringify(page),/private|deviceDigest|opaque|autoId|sync_key/);
});
