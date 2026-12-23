import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const readerSource=(await fs.readFile(new URL('../src/product-adapter.js',import.meta.url),'utf8')).replace(/^export /gm,'');
const observerSource=await fs.readFile(new URL('../src/request-observer.js',import.meta.url),'utf8');
const marker='__TK_PERSONAL_REQUEST_CONTEXT_V1__';
const sellerId='9007199254740993123', productId='9007199254740993124';
const listPath='/api/v1/product/local/products/list', metricsPath='/api/v2/insights/seller/ttp/product/list';
const merchantPage='https://seller.tiktokshopglobalselling.com/product/manage';
const identityPath='/api/v3/seller/common/get';
const requestUrl=(id=sellerId,host='seller-us.tiktok.com')=>`https://${host}${listPath}?oec_seller_id=${id}&aid=6556&fp=private-fingerprint&msToken=private-token`;
const listText=`{"code":0,"data":{"total_product_count":101,"products":[{"product_id":${productId},"product_name":"name 9007199254740993125 \\\"test\\\"","total_available_stock":0,"price_range":{"min_sale_price":"1.25","max_sale_price":"2.75","min_sale_price_display":"USD 1.25","max_sale_price_display":"USD 2.75"}}]}}`;
const metricsText=`{"code":0,"data":{"items":[{"meta":{"product_id":${productId}},"stats":{"impression_cnt":42,"product_card_ctr":0.125,"pv":20,"unit_sold_cnt":0}}]}}`;
const plain=value=>JSON.parse(JSON.stringify(value));

test('progressive metrics read one original page and keep the explicit visible IDs precise',async()=>{
  const {read,calls}=setup({metricsText:JSON.stringify({code:0,data:{items:[{meta:{product_id:productId},stats:{impression_cnt:0}}],list_control:{next_pagination:{total_page:4}}}})});
  const result=await read({metricsOnly:true,metricsPage:2,metricsProductIds:[productId]});
  assert.equal(calls.length,1);const request=JSON.parse(calls[0].init.body).request;
  assert.deepEqual(request.filter,{product_ids:[productId]});assert.deepEqual(request.list_control.pagination,{size:100,page:2});
  assert.equal(result.totalPages,4);assert.equal(result.page,2);assert.equal(result.complete,false);assert.deepEqual(plain(result.stats),[[productId,{impression_cnt:0}]]);
  await assert.rejects(()=>read({metricsOnly:true,metricsPage:0,metricsProductIds:[123]}),/ID 无效/);
});

function setup(options={}){
  const calls=[];
  const entries=options.entries??[{name:requestUrl(),startTime:1}];
  const sandbox={URL,URLSearchParams,Headers,AbortController,setTimeout,clearTimeout,location:new URL(options.pageUrl??'https://seller-us.tiktok.com/product/manage'),performance:{getEntriesByType:()=>entries,now:()=>5}};
  sandbox.window=sandbox;
  sandbox.fetch=async(url,init)=>{
    calls.push({url,init});
    const response=await options.onFetch?.({url,init,entries});
    if(response instanceof Response)return response;
    const metrics=new URL(url).pathname===metricsPath;
    return {ok:true,headers:new Headers(),text:async()=>metrics?(options.metricsText??metricsText):(options.listText??listText)};
  };
  vm.createContext(sandbox);vm.runInContext(readerSource+';globalThis.reader=readProducts;',sandbox);
  return {sandbox,calls,entries,read:async (opts,merchantPage,pageContext)=>{
    const response=await sandbox.reader(opts,merchantPage,pageContext);
    if(!response.ok)throw new Error(response.error);
    return response.data;
  }};
}

function merchantIdentity(region, sellerType=1, id=sellerId) {
  return new Response(`{"code":0,"data":{"global_seller":{"global_seller_id":"99"},"seller":{"seller_id":${id},"shop_region":"${region}","seller_type":${sellerType}}}}`);
}

test('cross-border product reads use Aurora regional hosts without a native list request',async()=>{
  for(const [region,sellerType,hostname] of [
    ['US',1,'seller.us.tiktokshopglobalselling.com'],['DE',1,'api16-normal-no1a.tiktokshopglobalselling.com'],
    ['MX',1,'api16-normal-sg.tiktokshopglobalselling.com'],['GB',2,'seller-uk.tiktok.com'],['ID',1,'seller-id.tokopedia.com']
  ]) {
    const {calls,read}=setup({entries:[],onFetch:({url})=>new URL(url).pathname===identityPath?merchantIdentity(region,sellerType):undefined});
    const result=await read({includeMetrics:false},merchantPage);
    assert.equal(result.context.sellerId,sellerId);
    assert.equal(result.context.region,region);
    assert.equal(result.products[0].id,productId);
    assert.deepEqual(calls.map(call=>new URL(call.url).pathname),[identityPath,listPath,identityPath]);
    const request=new URL(calls[1].url);
    assert.equal(request.hostname,hostname);
    assert.equal(request.searchParams.get('oec_seller_id'),sellerId);
    assert.equal(request.searchParams.has('fp'),false);
    assert.equal(calls[1].init.headers['x-tt-oec-region'],region);
  }
});

test('a worker checks the global binding and seller type before and after an otherwise identical catalog page',async()=>{
  const opts={expectedBindingKey:'99-DEFT',expectedSellerType:1,expectedRegion:'ID',expectedSellerId:sellerId,
    expectedOrigin:'https://seller-id.tokopedia.com',includeMetrics:false,captureCatalog:true};
  for(const mode of ['changed','wrong','ok']){
    let checks=0;
    const {calls,sandbox}=setup({entries:[],onFetch:({url})=>{
      if(new URL(url).pathname===identityPath)return merchantIdentity('ID',mode==='changed'&&checks++?2:1);
    }});
    const result=await sandbox.reader({...opts,...(mode==='wrong'?{expectedBindingKey:'999-DEFT'}:{})},opts.expectedOrigin,null);
    assert.equal(result.ok,mode==='ok');
    assert.equal(calls.length,mode==='wrong'?1:3);
    if(!result.ok)assert.equal(result.scopeChanged,true);
    assert.doesNotMatch(JSON.stringify(result),/bindingKey|99-DEFT|global_seller/);
  }
});

test('cross-border reads stop on unavailable identities and discard a switched shop',async()=>{
  const denied=setup({entries:[],onFetch:()=>new Response(null,{status:403})});
  await assert.rejects(denied.read({},merchantPage),/店铺身份（HTTP 403）/);
  assert.equal(denied.calls.length,1);
  let identities=0;
  const switched=setup({entries:[],onFetch:({url})=>new URL(url).pathname===identityPath?merchantIdentity('US',1,identities++?'123':sellerId):undefined});
  await assert.rejects(switched.read({includeMetrics:false},merchantPage),/店铺正在切换/);
});

test('valid shop identity does not require author merchant-binding metadata',async()=>{
  const {read,calls}=setup({entries:[],onFetch:({url})=>new URL(url).pathname===identityPath?
    Response.json({code:0,data:{seller:{seller_id:sellerId,shop_region:'TH',seller_type:2}}}):undefined});
  const result=await read({includeMetrics:false},'https://seller-th.tiktok.com/homepage');
  assert.equal(result.context.sellerId,sellerId);
  assert.equal(result.context.region,'TH');
  assert.equal(new URL(calls[1].url).origin,'https://seller-th.tiktok.com');
});

test('merchant identity reads on an overview page with no native product-list request',async()=>{
  const overview='https://seller-us.tiktok.com/homepage';
  for(const contextId of [sellerId,'123']){
    const {calls,read}=setup({entries:[],onFetch:({url})=>new URL(url).pathname===identityPath?merchantIdentity('US',2):undefined});
    const result=await read({includeMetrics:false},overview,{sellerId:contextId,origin:'https://seller-us.tiktok.com',query:{fp:'fixture',msToken:'omit'}});
    assert.deepEqual(calls.map(call=>new URL(call.url).pathname),[identityPath,listPath,identityPath]);
    assert.equal(result.products[0].id,productId);
    const query=new URL(calls[1].url).searchParams;
    assert.equal(query.get('oec_seller_id'),sellerId);
    assert.equal(query.get('fp'),contextId===sellerId?'fixture':null);
    assert.equal(query.has('msToken'),false);
  }
});

test('single page retains exact IDs, zero inventory/sales, and decimal price units; joins GMV by exact ID',async()=>{
  const {read,calls}=setup();const result=await read({page:2,includeMetrics:true});
  assert.equal(result.pageSize,50);assert.equal(result.page,2);assert.equal(result.hasMore,true);assert.equal(calls.length,2);
  assert.equal(result.products[0].id,productId);assert.equal(result.products[0].stock,0);assert.equal(result.products[0].minPrice,'1.25');assert.equal(result.products[0].maxPrice,'2.75');
  assert.equal(result.products[0].title,'name 9007199254740993125 \\"test\\"'.replaceAll('\\"','"'));
  assert.deepEqual(plain(result.products[0].gmvInfos.stats),{impression_cnt:42,product_card_ctr:0.125,pv:20,unit_sold_cnt:0});
  const query=new URL(calls[0].url).searchParams;assert.equal(query.get('page_number'),'2');assert.equal(query.get('page_size'),'50');assert.equal(query.has('msToken'),false);
  assert.equal(result.context.sellerId,sellerId);assert.equal(JSON.stringify(result.context).includes('private-'),false);
});

test('product list leaves missing prices and stock unknown and trims exact IDs before joining exposure',async()=>{
  const {read}=setup({listText:JSON.stringify({code:0,data:{total_product_count:1,products:[{
    product_id:' '+productId+' ',product_name:'默认测试商品',categories:[{id:' 077 ',name:'类目',level:3}]
  }]}})});
  const {products:[item]}=await read();
  assert.deepEqual(plain(item),{
    id:productId,title:'默认测试商品',image:'',price:'',minPrice:null,maxPrice:null,promotionPrice:'',discount_ratio:'',
    display_promotion:'',stock:null,categoryId:'077',categoryName:'类目',create_time:0,update_time:0,product_status:0,
    gmvInfos:{stats:{impression_cnt:42,product_card_ctr:0.125,pv:20,unit_sold_cnt:0}}
  });
});

test('catalog preserves zero prices, inventory, effective promotions and exact decimals without inventing a discount',async()=>{
  const rows=[
    {price_range:{min_sale_price:'1.25',max_sale_price:'2.75'}},
    {total_available_stock:'0',price_range:{min_sale_price:1,max_sale_price:2,min_promotion_price:0,max_promotion_price:0,currency:'usd'},
      effective_promotions:[{promotion_id:21,promotion_name:'活动',private_data:'PRIVATE'},{promotion_id:productId}]},
    {price_range:{min_sale_price:0,max_sale_price:0,min_promotion_price:0,max_promotion_price:0},effective_promotions:[]},
    {price_range:{min_sale_price:'10',max_sale_price:'20',min_promotion_price:'7.50',max_promotion_price:'15'},total_available_stock:11},
    {price_range:{min_sale_price:'10',max_sale_price:'20',min_promotion_price:'7.50'},total_available_stock:-1},
    {price_range:{min_sale_price:'1.234567890123456789',max_sale_price:'2'},total_available_stock:'1e2'}
  ].map((item,i)=>({...item,product_id:String(i),product_name:'货品'}));
  const listText=JSON.stringify({code:0,data:{total_product_count:rows.length,products:rows}}).replace('"1.234567890123456789"','1.234567890123456789');
  const {read}=setup({listText});
  const {products}=await read({captureCatalog:true,includeMetrics:false});
  assert.deepEqual(plain(products.map(item=>item.discount_ratio)),['','折扣比例: 100%','','折扣比例: 25%','','']);
  assert.deepEqual(plain(products[0].offer),{});
  assert.equal(products[1].promotionPrice,'0');
  assert.deepEqual(plain(products[1].offer),{stock:0,min_promotion_price:'0',max_promotion_price:'0',currency:'USD',
    promotions:[{promotion_id:'21',promotion_name:'活动'},{promotion_id:productId}]});
  assert.equal(products[2].minPrice,'0');
  assert.equal(products[2].price,'0');
  assert.deepEqual(plain(products[2].offer.promotions),[]);
  assert.equal(products[3].offer.stock,11);
  assert.equal(products[4].stock,null);
  assert.equal(products[5].stock,null);
  assert.equal(products[5].minPrice,'1.234567890123456789');
  assert.doesNotMatch(JSON.stringify(products),/PRIVATE/);
  assert.equal((await read({includeMetrics:false})).products[1].offer,undefined);
});

const automatic={performanceVersion:1,metricsOnly:true,metricsPage:0,metricsProductIds:[productId],dateRange:['2026-02-23','2026-03-02']};
test('automatic performance refuses missing lists, duplicate IDs, foreign products and invalid pages',async()=>{
  const item={meta:{product_id:productId},stats:{order_cnt:0}};
  for(const data of [{},{items:null},{items:[item,item]},{items:[{...item,meta:{product_id:'123'}}]},
    {items:[],list_control:{next_pagination:{total_page:2}}},{items:[item],list_control:{next_pagination:{total_page:0}}}]){
    const {read}=setup({metricsText:JSON.stringify({code:0,data})});
    await assert.rejects(read(automatic),/格式无效|不完整/);
  }
  const {read}=setup({metricsText:'{"code":0,"data":{"items":[]}}'});
  assert.deepEqual(plain((await read(automatic)).stats),[]);
  const nestedFailure=setup({metricsText:'{"code":0,"data":{"code":500,"items":[]}}'});
  await assert.rejects(nestedFailure.read(automatic),/错误码 500/);
  await assert.rejects(read({...automatic,metricsPage:1}),/不完整/);
  await assert.rejects(read({...automatic,dateRange:['2026-02-29','2026-03-02']}),/时间范围/);
});

test('automatic performance preserves exact GMV tokens and classifies authentication, refusal and throttle without raw errors',async()=>{
  const metricsText='{"code":0,"data":{"items":[{"meta":{"product_id":'+productId+'},"stats":{"gmv":{"amount":1.234567890123456789,"currency":"USD"}}}]}}';
  assert.equal((await setup({metricsText}).read(automatic)).stats[0][1].gmv.amount,'1.234567890123456789');
  for(const [status,code,field,value] of [[200,10000,'manualVerification',true],[401,0,'merchantStatus',401],[403,0,'merchantStatus',403],
    [429,0,'rateLimited',true],[200,429,'rateLimited',true],[200,403,'merchantStatus',403]]){
    const {sandbox}=setup({onFetch:()=>Response.json({code,message:'PRIVATE'},{status})});
    const result=await sandbox.reader(automatic);
    assert.equal(result.ok,false);
    assert.equal(result[field],value);
    assert.doesNotMatch(JSON.stringify(result),/PRIVATE/);
  }
});

test('page size caps at original 100 and uses no more than one product page',async()=>{
  const {read,calls}=setup();const result=await read({pageSize:900,includeMetrics:false});
  assert.equal(result.pageSize,100);assert.equal(calls.length,1);assert.equal(new URL(calls[0].url).searchParams.get('page_size'),'100');
});

test('metrics request includes the inclusive end day and current product IDs',async()=>{
  const {read,calls}=setup();const result=await read({dateRange:['2026-11-01','2026-11-07']});
  const body=JSON.parse(calls[1].init.body);assert.deepEqual(body.request.time_descriptor,{start:'2026-11-01',end:'2026-11-08'});assert.deepEqual(body.request.filter.product_ids,[productId]);assert.equal(body.request.list_control.pagination.page,0);assert.deepEqual(plain(result.dateRange),['2026-11-01','2026-11-07']);
});

test('missing performance context and unsafe hosts reject before any fetch',async()=>{
  const missing=setup({entries:[]});await assert.rejects(missing.read({}),/上下文缺失/);assert.equal(missing.calls.length,0);
  for(const pageUrl of ['https://tiktok.com.evil.test/product/manage','http://seller-us.tiktok.com/product/manage','https://example.com/']){
    const current=setup({pageUrl});await assert.rejects(current.read({}),/已登录/);assert.equal(current.calls.length,0);
  }
  const external=setup({entries:[{name:requestUrl(sellerId,'evil.test'),startTime:1}]});await assert.rejects(external.read({}),/上下文缺失/);assert.equal(external.calls.length,0);
});

test('late native product list is detected before the first extension request',async()=>{
  const {read,entries,calls}=setup({entries:[]});
  const loading=read({includeMetrics:false,waitForList:true});
  assert.equal(calls.length,0);
  entries.push({name:requestUrl(),startTime:1});
  const result=await loading;
  assert.equal(result.products[0].id,productId);
  assert.equal(calls.length,1);
});

test('transport and malformed response errors survive the scripting boundary as safe data',async()=>{
  const offline=setup({onFetch:()=>{throw new Error('private request qualification');}});
  const malformed=setup({listText:'<!doctype html><p>private payload</p>'});
  assert.deepEqual(plain(await offline.sandbox.reader({})),{
    ok:false,error:'无法连接 TikTok Shop 商品接口。请确认商家后台仍处于登录状态，再点击重试。'
  });
  assert.match((await malformed.sandbox.reader({})).error,/返回的商品数据格式异常/);
  assert.equal((await malformed.sandbox.reader({})).error.includes('private'),false);
});

test('shop switch before request or while response is pending never returns another shop as current',async()=>{
  const initial=setup();await assert.rejects(initial.read({expectedSellerId:'123'}),/店铺正在切换/);assert.equal(initial.calls.length,0);
  const switched=setup({onFetch:({entries})=>entries.push({name:requestUrl('123'),startTime:2})});await assert.rejects(switched.read({includeMetrics:false}),/店铺正在切换/);assert.equal(switched.calls.length,1);
});

test('observed static headers are restricted to the corresponding origin and shop',async()=>{
  const {sandbox,read,calls}=setup();sandbox[marker]={list:{sellerId,origin:'https://seller-us.tiktok.com',headers:{'x-tt-oec-region':'US','agw-js-conv':'str',authorization:'never-copy'}},metrics:{sellerId:'different-shop',origin:'https://seller-us.tiktok.com',headers:{'x-tt-oec-region':'GB'}}};
  const result=await read({});assert.equal(calls[0].init.headers['x-tt-oec-region'],'US');assert.equal(calls[0].init.headers.authorization,undefined);assert.equal(calls[1].init.headers['x-tt-oec-region'],undefined);assert.equal(result.warnings.length,0);
  const missing=setup();const missingResult=await missing.read({includeMetrics:false});assert.match(missingResult.warnings.join(''),/地区请求头/);
});

test('metrics failure retains products and missing metrics instead of fabricated zero',async()=>{
  const {read}=setup({metricsText:'{"code":403,"message":"not authorized"}'});const result=await read({});assert.equal(result.products[0].id,productId);assert.deepEqual(plain(result.products[0].gmvInfos.stats),{});assert.equal(result.metricsLoaded,false);assert.match(result.warnings.join(''),/加载曝光数据失败/);
});

test('observer preserves fetch receiver, exact args, promise identity and synchronous error',()=>{
  const {sandbox}=setup();const calls=[];const promise=Promise.resolve('unchanged');let failure;
  sandbox.fetch=function(...args){calls.push({self:this,args});if(failure)throw failure;return promise;};
  vm.runInContext(observerSource,sandbox);const wrapped=sandbox.fetch;
  const receiver={};const init={method:'GET',headers:{'x-tt-oec-region':'US',Authorization:'private-auth',Cookie:'private-cookie','x-api-key':'private-key'}};
  assert.equal(wrapped.call(receiver,requestUrl(),init),promise);assert.equal(calls[0].self,receiver);assert.equal(calls[0].args[1],init);
  const cache=plain(sandbox[marker]);assert.deepEqual(cache.list.headers,{'x-tt-oec-region':'US'});assert.equal(JSON.stringify(cache).includes('private-'),false);
  failure=Error('original failure');assert.throws(()=>wrapped(requestUrl()),error=>error===failure);
  vm.runInContext(observerSource,sandbox);assert.equal(sandbox.fetch,wrapped);
});

test('observer preserves XHR open/header/send results without retaining auth, URL query or body',()=>{
  const {sandbox}=setup();const calls=[];
  class XHR {open(...args){calls.push(['open',...args]);return 'open-result';}setRequestHeader(...args){calls.push(['header',...args]);return 'header-result';}send(...args){calls.push(['send',...args]);return 'send-result';}}
  sandbox.XMLHttpRequest=XHR;vm.runInContext(observerSource,sandbox);
  const xhr=new XHR();assert.equal(xhr.open('POST',requestUrl().replace(listPath,metricsPath),true),'open-result');assert.equal(xhr.setRequestHeader('x-tt-oec-region','US'),'header-result');xhr.setRequestHeader('authorization','private-auth');const body={privateBody:true};assert.equal(xhr.send(body),'send-result');assert.equal(calls.at(-1)[1],body);
  const cache=plain(sandbox[marker]);assert.deepEqual(cache.metrics.headers,{'x-tt-oec-region':'US'});assert.equal(JSON.stringify(cache).includes('private'),false);
  xhr.open('GET','https://evil.test'+listPath+'?oec_seller_id=123');xhr.setRequestHeader('x-tt-oec-region','GB');xhr.send();assert.deepEqual(plain(sandbox[marker]),cache);
});

test('observer cache keeps one record per read endpoint and no extra product metadata',()=>{
  const {sandbox}=setup();sandbox.fetch=()=>Promise.resolve();vm.runInContext(observerSource,sandbox);
  for(let i=1;i<=30;i++)sandbox.fetch(requestUrl(String(i)),{headers:{'agw-js-conv':'str','x-tt-oec-region':'US'}});
  const cache=plain(sandbox[marker]);assert.equal(cache.list.sellerId,'30');assert.deepEqual(Object.keys(cache).sort(),['fastMossVideos','installed','list','metrics','opportunities','rankings','videos']);assert.deepEqual(Object.keys(cache.list).sort(),['at','headers','origin','sellerId']);for(const key of ['metrics','opportunities','rankings','videos','fastMossVideos'])assert.equal(cache[key],null);
});
