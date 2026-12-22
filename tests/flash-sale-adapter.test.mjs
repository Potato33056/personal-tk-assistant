import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFlashSalePage,fetchFlashSaleProductsInPage,createFlashSaleBatch} from '../src/flash-sale-adapter.js';

const sellerId='9007199254740993123',productId='9007199254740993124',skuId='9007199254740993125';
const pageUrl='https://seller-de.tiktok.com/homepage';
const expected={sellerId,region:'DE',origin:'https://seller-de.tiktok.com',timeZone:'Europe/Berlin'};
const context={sellerId,origin:expected.origin,query:{timezone_name:expected.timeZone}};
const request=()=>({name:'模拟秒杀',start:Math.floor(Date.now()/1000)+600,end:Math.floor(Date.now()/1000)+4200,
  products:[{product_id:productId,skus:[{product_id:productId,sku_id:skuId,flash_sale_price:'35.00'}]}],expected});
const identity=(region='DE',local=true)=>Response.json({code:0,data:{global_seller:{global_seller_id:'17'},seller:{seller_id:sellerId,shop_region:region,seller_type:local?2:1}}});
const read=(input,url,context)=>readFlashSalePage(input,url,context,async()=>{},async(...args)=>{
  const previous=globalThis.location;
  globalThis.location={href:url};
  try{return await fetchFlashSaleProductsInPage(...args);}
  finally{if(previous===undefined)delete globalThis.location;else globalThis.location=previous;}
});

test('flash reads use original merchant routing without an author-menu country precondition',async t=>{
  for(const [region,local,origin] of [
    ['DE',true,'https://seller-de.tiktok.com'],['DE',false,'https://api16-normal-no1a.tiktokshopglobalselling.com'],
    ['GB',true,'https://seller-uk.tiktok.com'],['UK',false,'https://api16-normal-no1a.tiktokshopglobalselling.com'],
    ['TH',true,'https://seller-th.tiktok.com'],['TH',false,'https://api16-normal-sg.tiktokshopglobalselling.com'],
    ['US',true,'https://seller-us.tiktok.com'],['US',false,'https://seller.us.tiktokshopglobalselling.com'],
    ['MY',true,'https://seller-my.tiktok.com'],['ID',true,'https://seller-id.tokopedia.com']
  ]){
    const calls=[];
    const mock=t.mock.method(globalThis,'fetch',async(url,options)=>{
      if(new URL(url).pathname==='/api/v3/seller/common/get')return identity(region,local);
      calls.push({url:new URL(url),options});
      return Response.json({code:0,data:{total_count:0,products:[]}});
    });
    const result=await read({page:1},pageUrl,null);
    assert.equal(result.availability,'available',`${region}/${local}`);
    assert.equal(calls.length,1);
    assert.equal(calls[0].url.origin,origin);
    assert.deepEqual(calls[0].options.headers,{'content-type':'application/json'});
    assert.equal(calls[0].options.credentials,'include');
    mock.mock.restore();
  }
});

test('unknown merchant region remains rejected before any promotion request',async t=>{
  let calls=0;
  t.mock.method(globalThis,'fetch',async url=>{
    if(new URL(url).pathname==='/api/v3/seller/common/get')return identity('ZZ');
    calls++;throw new Error('Unexpected request');
  });
  await assert.rejects(read({page:1},pageUrl,null),/当前店铺地区尚不支持读取商品/);
  assert.equal(calls,0);
});

test('Thai local and cross-border identities can read and create with exact SKU, timezone and limits',async t=>{
  for(const local of [true,false]){
    const origin=local?'https://seller-th.tiktok.com':'https://api16-normal-sg.tiktokshopglobalselling.com';
    const shopPage=local?'https://seller-th.tiktok.com/homepage':'https://seller.tiktokshopglobalselling.com/homepage';
    const pageContext={sellerId,origin:new URL(shopPage).origin,query:{timezone_name:'Asia/Bangkok'}};
    const calls=[];
    const mock=t.mock.method(globalThis,'fetch',async(url,options)=>{
      if(new URL(url).pathname==='/api/v3/seller/common/get')return identity('TH',local);
      calls.push({url:new URL(url),options});
      return new URL(url).pathname.endsWith('/search_products')?
        Response.json({code:0,data:{total_count:1,products:[{product_id:productId,skus:[{sku_id:skuId}]}]}}):
        new Response('{"code":0,"data":{"promotion_id":9007199254740993999}}');
    });
    const data=await read({page:1},shopPage,pageContext);
    assert.deepEqual(data.context,{sellerId,region:'TH',origin,timeZone:'Asia/Bangkok'});
    const input={...request(),expected:data.context};
    input.products[0].skus[0].total_purchase_limit={limit_dimension:100,purchase_max_quantity:1};
    input.products[0].skus[0].user_purchase_limit={limit_dimension:1,purchase_max_quantity:2};
    const result=await createFlashSaleBatch(input,shopPage,pageContext,async()=>{},async()=>{});
    assert.deepEqual(result,{status:'created',id:'9007199254740993999'});
    assert.equal(calls.length,2);
    assert.ok(calls.every(call=>call.url.origin===origin&&
      call.url.searchParams.get('oec_seller_id')===sellerId&&call.url.searchParams.get('timezone_name')==='Asia/Bangkok'));
    assert.equal(calls[1].options.headers['x-tt-oec-region'],'TH');
    const body=JSON.parse(calls[1].options.body);
    assert.deepEqual(body.flash_sale_products,input.products.map(product=>({...product,flash_sale_price:'0'})));
    assert.equal(body.effective_time_type,1);assert.equal(body.pre_launch_day,0);
    assert.equal(Object.hasOwn(body,'check_strikethrough_price'),false);
    mock.mock.restore();
  }
});

test('Thai reads distinguish the original challenge signals from normal headers, HTTP errors and denial',async t=>{
  const unrelatedHeaders={'x-tt-verify-id':'unrelated','x-ware-csrf-token':'required','bdturing-verify':''};
  for(const [payload,init,error] of [
    [{code:0,data:{total_count:'0',products:null}},{headers:unrelatedHeaders},null],
    [{code:1},{status:403,headers:unrelatedHeaders},/HTTP 403/],
    [{code:0,data:{code:17003134}},{headers:unrelatedHeaders},/17003134/],
    [{code:17003134,data:{code:10000}},undefined,/17003134/],
    [{code:10000},undefined,/完成人工验证/],
    [{code:0,data:{code:'10000'}},undefined,/完成人工验证/],
    [{code:0,base_resp:{code:'10000'}},undefined,/完成人工验证/],
    [{code:1},{headers:{'x-vc-bdturing-parameters':'challenge'}},/完成人工验证/]
  ]){
    const mock=t.mock.method(globalThis,'fetch',async url=>new URL(url).pathname==='/api/v3/seller/common/get'?
      identity('TH'):Response.json(payload,init));
    const promise=read({page:1},'https://seller-th.tiktok.com/homepage',null);
    if(error)await assert.rejects(promise,error);
    else assert.deepEqual((await promise).products,[]);
    mock.mock.restore();
  }
});

test('create failure normalizes failed_message and exact long IDs for recovery',async t=>{
  let marked=0,body;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(new URL(url).pathname==='/api/v3/seller/common/get')return identity();
    body=JSON.parse(options.body);
    return new Response(`{"code":17003000,"message":"outer error","data":{"failed_message":"product abnormal","failed_products":[{"product":{"product_id":${productId}},"failed_skus":[{"failed_detail":"低于历史价格"},{"failed_detail":"SKU 不符合条件"}]}]}}`);
  });
  const result=await createFlashSaleBatch(request(),pageUrl,context,async()=>{},async()=>{marked++;});
  assert.equal(marked,1);
  assert.deepEqual([result.status,result.message,result.stop],['failed','product abnormal',false]);
  assert.deepEqual(result.details,[{id:productId,message:'低于历史价格；SKU 不符合条件'}]);
  assert.equal(body.flash_sale_products[0].skus[0].sku_id,skuId);
});

test('create extracts nested business message with top-level failed products',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new URL(url).pathname==='/api/v3/seller/common/get'?identity():
    Response.json({code:'17003212',data:{message:'已在所选时段内报名参加其他促销活动'},failed_products:[{product_id:productId}]}));
  const result=await createFlashSaleBatch(request(),pageUrl,context,async()=>{},async()=>{});
  assert.equal(result.code,17003212);
  assert.equal(result.message,'已在所选时段内报名参加其他促销活动');
  assert.deepEqual(result.details,[{id:productId,message:''}]);
});

test('ambiguous create responses remain unknown, verification/permission stop explicitly',async t=>{
  for(const [response,status,stop] of [
    [()=>new Response('{"code":17003212}',{status:502}),'unknown',true],
    [()=>new Response('not JSON'),'unknown',true],
    [()=>{throw new Error('network lost');},'unknown',true],
    [()=>Response.json({code:10000}),'failed',true],
    [()=>Response.json({code:0,base_resp:{code:10000}}),'failed',true],
    [()=>Response.json({code:0,data:{promotion_id:'123'}},{headers:{'x-tt-verify-id':'fixture','x-ware-csrf-token':'required','bdturing-verify':'retained'}}),'created',undefined],
    [()=>Response.json({code:17003134,message:'无创建新活动的权限'}),'failed',true]
  ]){
    const mock=t.mock.method(globalThis,'fetch',async url=>new URL(url).pathname==='/api/v3/seller/common/get'?identity():response());
    const result=await createFlashSaleBatch(request(),pageUrl,context,async()=>{},async()=>{});
    assert.deepEqual([result.status,result.stop],[status,stop]);
    mock.mock.restore();
  }
});

test('scope change rejects a retry before recording or sending another write',async t=>{
  let writes=0,marked=false;
  t.mock.method(globalThis,'fetch',async url=>{
    if(new URL(url).pathname==='/api/v3/seller/common/get')return identity('TH');
    writes++;return Response.json({code:0});
  });
  await assert.rejects(createFlashSaleBatch(request(),pageUrl,context,async()=>{},async()=>{marked=true;}),/店铺或地区已切换/);
  assert.equal(writes,0);assert.equal(marked,false);
});
