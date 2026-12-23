// Use a separate profile with every API stubbed. Never open an existing profile.
import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium, testChromeExecutable} from './browser-runtime.mjs';
import {setTimeout as wait} from 'node:timers/promises';

const extension = path.resolve(process.argv[2] || 'src');
const reports = path.resolve('reports');
const api = 'https://summary.invalid';
const pageOrigin = 'https://seller-th.tiktok.com';
const merchantOrigin = 'https://api16-normal-sg.tiktokshopglobalselling.com';
const sellerId = '9007199254740993128';
const seller = {seller_id:sellerId, shop_region:'TH', seller_type:1, shop_code:'TH-S', shop_status:2, shop_name:'模拟测试店'};
const identity = {code:0,data:{seller, global_seller:{global_seller_id:'9999999999999999999',base_region:'TH'},
  ubo_region:'PRIVATE',base_region:'PRIVATE'}};
const products = Array.from({length:5},(_,i)=>({
  product_id:String(9007199254740993010n+BigInt(i)),product_name:'本地模拟商品 '+(i+1),
  categories:[{level:3,id:'9007199254740993901',name:'模拟类目'}],
  total_sku_count:2,skus:[{seller_sku:'fixture-'+i},{seller_sku:'PRIVATE'}],
  price_range:{min_sale_price:'0.10',max_sale_price:'15.50',currency:'THB',min_promotion_price:'0.08',max_promotion_price:'12.40'},product_status:2,
  total_available_stock:i,effective_promotions:[{promotion_name:'模拟活动',promotion_id:'901',note:'PRIVATE'}],
  edit_time:{create_time:111,update_time:222+i},buyer:'PRIVATE'
}));
const listings=Array.from({length:3},(_,i)=>({code:0,data:{total_product_count:products.length,page_size:2,
  products:products.slice(i*2,i*2+2)}}));
const context = await chromium.launchPersistentContext(path.join(reports,'ops-1215-products','chrome-'+Date.now()), {
  executablePath:testChromeExecutable(reports), headless:true, ignoreDefaultArgs:['--disable-extensions'],
  args:['--disable-extensions-except='+extension,'--load-extension='+extension,'--enable-unsafe-extension-debugging',
    '--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']
});
try {
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker',{timeout:8000});
  const apiRequests = [];
  const errors = [];
  let challengeDeposit=false;
  await worker.evaluate(async ({api,pageOrigin,merchantOrigin,identity,listings})=>{
    const localFetch=fetch;
    self.fixture={uploads:[],unknown:[],messages:[],sequence:0,catalog:[],paired:true,badges:false,riskReads:[]};
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area!=='local')return;
      for(const [key,value] of Object.entries(changes)){
        if(key.startsWith('operationsProductRisks:'))fixture.cachedRisk=value.newValue;
      }
    });
    chrome.runtime.onMessage.addListener(message=>{
      if (message.type==='READ_PRODUCTS') fixture.messages.push(message.options);
    });
    self.fetch = async (address,init={})=>{
      const url=new URL(address);
      if(url.origin===chrome.runtime.getURL('').slice(0,-1))return localFetch(address,init);
      if(url.origin===pageOrigin||url.origin===merchantOrigin){
        if(url.pathname==='/api/v3/seller/common/get')return Response.json(identity);
        if(url.pathname==='/api/v1/product/local/products/list'){
          if(fixture.automatic)fixture.productRequests++;
          return Response.json(listings[Number(url.searchParams.get('page_number')||1)-1]);
        }
        if(url.pathname.includes('insights/seller/ttp/product/list')){
          if(!fixture.automatic)return Response.json({code:0,data:{items:[]}});
          const query=JSON.parse(init.body).request;
          fixture.queries.push(query);
          const items=query.filter.product_ids.map((product_id,index)=>({meta:{product_id},
            stats:{pv:index,gmv:{amount:'10.5200',currency:'THB',private:'PRIVATE'},ignored:'PRIVATE'}}));
          return Response.json({code:0,data:{items}});
        }
      }
      if(url.origin===api){
        if(fixture.automatic){
          const route=url.pathname.split('/device/')[1];
          if(route==='login')return Response.json({autoSyncVersion:1,username:'test',credential:'fixture'});
          if(route==='auto/start'){
            fixture.starts++;
            fixture.start=JSON.parse(init.body);
            return Response.json({autoId:'ticket',expiresAt:Date.now()+3600000,
              performanceVersion:1,performanceEnabled:!fixture.onlyMetrics,
              metricVersion:1,metricSequence:987,financeVersion:1,payoutRateChars:32,
              metricDue:fixture.onlyProducts?[]:['identity','sps','growth','deposit','deposit_flows','deposit_refunds','statement','payouts'],
              productEnabled:!fixture.onlyMetrics,healthEnabled:false,healthAllowed:false});
          }
          if(route==='products/preflight')return Response.json({run:true,shop_id:identity.data.seller.seller_id});
          if(route==='products/performance-ids'){
            const completed=fixture.catalog.at(-1);
            if(completed?.action!=='complete')throw Error('analytics before catalog');
            return Response.json({sequence:completed.body.sequence,product_ids:completed.body.product_ids});
          }
          if(route==='products/performance'){
            fixture.performance=JSON.parse(init.body);
            return Response.json({saved:true});
          }
          if(route==='auto/finish'){
            fixture.released=JSON.parse(init.body);
            return Response.json({released:true,nextSyncAt:Date.now()+72000000});
          }
        }
        if(url.pathname==='/api/v1/device/health')return Response.json({healthEnabled:false});
        if(url.pathname==='/api/v1/device/overview')return Response.json({healthEnabled:false,shops:[]});
        if(url.pathname==='/api/v1/device/product-flags')return Response.json({risk_badges_enabled:fixture.badges,product_auto_sync_enabled:false});
        if(url.pathname==='/api/v1/device/shops/status' && fixture.badges)return Response.json({bound:true,revoked:false,productSite:true});
        if(url.pathname.startsWith('/api/v1/device/summary/') && init.headers?.Authorization==='Bearer fixture'){
          const patch=JSON.parse(init.body);
          fixture.uploads.push(patch);
          if(fixture.loseFailure && patch.group==='deposit' && patch.failed)throw Error('simulated lost failure receipt');
          return Response.json(url.pathname.endsWith('/start') ? {sequence:++fixture.sequence,financeVersion:1,payoutRateChars:32,
            ...(fixture.automatic?{autoId:patch.autoId,healthEnabled:false,metricVersion:1}:{}),
            ...(fixture.paired?{productVersion:1}:{})} : {saved:true});
        }
        if(url.pathname.startsWith('/api/v1/device/products/') && init.headers?.Authorization==='Bearer fixture'
            && init.credentials==='omit' && init.redirect==='error' && init.method==='POST'){
          const action=url.pathname.split('/').at(-1),body=JSON.parse(init.body);
          if(action==='risks' && fixture.badges){
            fixture.riskReads.push(body);
            return Response.json({enabled:true,detected_at:null,products:[{
              product_id:listings[0].data.products[0].product_id,level:'high',reasons:['图片相似'],seller:'PRIVATE'
            }]});
          }
          fixture.catalog.push({action,body});
          if(action==='begin')return Response.json({mode:'full',batch_size:2,sync_key:'fixture-'+body.sequence});
          if(action==='upload')return Response.json({written:body.items.length});
          if(action==='complete' && fixture.loseReply)throw Error('simulated lost confirmation');
          if(action==='status' && fixture.due)return Response.json({status:'completed',next_sync_at:Date.now()});
          if(action==='complete'||action==='status')return Response.json({status:'completed'});
        }
      }
      fixture.unknown.push(url.pathname);
      throw Error('Unexpected fixture request');
    };
    await chrome.storage.local.set({operationsAccountSession:{origin:api,username:'test',credential:'fixture'}});
  },{api,pageOrigin,merchantOrigin,identity,listings});
  await context.route('https://**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==pageOrigin&&url.origin!==merchantOrigin){errors.push(url.origin);return route.abort();}
    if(route.request().isNavigationRequest())return route.fulfill({contentType:'text/html',body:'<main>Local seller fixture</main>'});
    const headers={'access-control-allow-origin':pageOrigin,'access-control-allow-credentials':'true'};
    const reply=data=>route.fulfill({headers,json:{code:0,data}});
    apiRequests.push(url.pathname);
    switch(url.pathname){
      case '/favicon.ico':return route.fulfill({status:204});
      case '/api/v1/product/local/products/list':return reply(listings[Number(url.searchParams.get('page_number')||1)-1].data);
      case '/api/v2/insights/seller/ttp/product/list':return reply({items:[]});
      case '/api/v3/seller/common/get':return reply(identity.data);
      case '/api/v1/seller/experience-score/score-overview':return reply({overview:{score:0,version:{switchStage:2}}});
      case '/api/v1/seller/growth_center/novice/record/get':return reply({ShopNoviceModel:{ShopId:sellerId,CountryCode:'TH',NoviceStatus:2},OrderLimit:0});
      case '/passport/account/info/v2/':return reply({user_id_str:'9007199254740996888',email:'PRIVATE'});
      case '/api/v1/seller/governance_margin/account/get':
        if(url.searchParams.get('shop_id')!=='9007199254740996888')errors.push('wrong account');
        if(url.origin!==merchantOrigin||url.searchParams.get('sale_type')!=='1')errors.push('wrong cross-border endpoint');
        if(challengeDeposit)return route.fulfill({headers,json:{code:10000}});
        return reply({opened:true,currency:'USD',available_balance:'$205.01',margin_payable_amount:'250',enough:false});
      case '/api/v1/seller/governance_margin/flow/list':
        return reply({count:1,records:[{flow_id:'fl-'+url.searchParams.get('flow_type'),quote_display:'-14.00',buyer:'PRIVATE'}]});
      case '/api/v1/finance/acquiring/security_deposit_refund/order/list':
        if(route.request().method()!=='POST'||route.request().postDataJSON().biz_scenario!==2)errors.push('refund lookup');
        return reply({total:1,records:[{refund_id:'rf-1',amount:'2.00',bank:'PRIVATE'}]});
      case '/api/v1/pay/statement/order/list':
        return reply({sum_settlement_amount:{amount:url.searchParams.get('tradeType')==='1'?'100':'-5',currency:'USD'}});
      case '/api/v1/pay/statement/list/detail':return reply({sum_payable_amount:{amount:'70',currency:'USD'}});
      case '/api/v1/pay/statement/stat/info':return reply({to_settle_amount_stat:{amount:{amount:'20',currency:'USD'}}});
      case '/api/v1/pay/payout/seller/payment/list':return reply({payment_records:[{
        payment_id:'9007199254740993333',payment_start_time:Date.now()-60000,payment_success_time:Date.now(),
        payment_amount:{amount:'400.34',currency:'CNY'},payment_exchange_rate:' 0.00336778123456789012 ',payer:'PRIVATE'}]});
      case '/api/v1/account/ahr/score':return reply({score:204});
      case '/api/v1/seller/growth_center/shop/violation/records/list':return reply({total:0,records:[]});
      default:errors.push(url.pathname);return route.abort();
    }
  });
  const page=await context.newPage();
  page.on('pageerror', error=>errors.push(error.message));
  page.setDefaultTimeout(9000);
  await page.goto(pageOrigin+'/product/manage');
  await page.evaluate(async ({merchantOrigin,sellerId})=>{
    await fetch(merchantOrigin+'/api/v1/product/local/products/list?oec_seller_id='+sellerId+'&aid=6556&fp=PRIVATE',
      {headers:{'x-tt-oec-region':'TH','agw-js-conv':'str'}});
  },{merchantOrigin,sellerId});
  await page.locator('#tk-personal-page-root [data-open-main]').click();
  await page.frameLocator('#tk-personal-page-root iframe').locator('main').waitFor();
  const read = () => worker.evaluate(()=>self.fixture);
  const until=async (match,ms=9000)=>{
    const deadline=Date.now()+ms;
    let next;
    do {
      await wait(150);
      next=await read();
    } while (!match(next) && Date.now()<deadline && !next.unknown.length);
    return next;
  };
  let state=await until(s=>s.uploads.length>=9 && s.catalog.length>=5,45000);
  assert.deepEqual({unknown:state.unknown,errors},{unknown:[],errors:[]});
  assert.deepEqual(state.uploads.map(x=>x.group || 'start'), ['start','count','identity','sps','growth','deposit','funds','health','violations'],
    JSON.stringify({state,apiRequests}));
  assert.equal(state.uploads[0].financeVersion,1);
  assert.equal(state.uploads[0].productVersion,1);
  assert.deepEqual(state.uploads.slice(1).filter(x=>!['deposit','funds'].includes(x.group)).map(x=>x.value), [{count:products.length},
    {shop_name:seller.shop_name,shop_code:'TH-S',shop_status:2},{sps_score:0},{novice_status:2,order_limit:0},
    {health_score:204},{review_cases:[]}]);
  assert.equal(new Set(state.uploads.slice(2).map(x=>x.observedAt)).size,1);
  assert.doesNotMatch(JSON.stringify(state.uploads),/PRIVATE|sourceUrl|product_name|product_id|ubo_region|base_region|9007199254740996888/);
  const deposit=state.uploads[5].value;
  assert.equal(deposit.deposit_balance,'205.0100');
  assert.deepEqual(deposit.deposit_flows.map(x=>x.flow_id),['fl-5','fl-2']);
  assert.equal(deposit.deposit_refunds[0].refund_id,'rf-1');
  const {funds}=state.uploads[6].value;
  assert.equal(funds.statement.adjustment_amount,'-5.0000');
  assert.equal(funds.payouts[0].amount,'400.3400');
  assert.equal(funds.payouts[0].exchange_rate,'0.00336778123456789012');
  const order=values=>values.map(x=>x.action);
  const fullRun=['begin','upload','upload','upload','complete'];
  assert.deepEqual(order(state.catalog),fullRun,JSON.stringify(state.messages));
  const first=state.catalog[0].body;
  assert.equal(first.total,products.length);
  assert.equal(first.supports_incremental,true);
  assert.equal(first.key,state.uploads[1].key);
  assert.equal(first.bindingKey,state.uploads[0].shop.bindingKey);
  assert.equal(first.sequence,state.uploads[1].sequence);
  const batches=state.catalog.slice(1,4).map(x=>x.body);
  assert.deepEqual(batches.map(x=>[x.batch_no,x.items.length]),[[1,2],[2,2],[3,1]]);
  for (const {body} of state.catalog.slice(1)) {
    assert.equal(body.sync_key,'fixture-'+first.sequence);
    assert.equal(body.key,first.key);
    assert.equal(body.sequence,first.sequence);
  }
  assert.deepEqual(batches.flatMap(x=>x.items),products.map(p=>({
    product_id:p.product_id,title:p.product_name,category_id:p.categories[0].id,category_name:'模拟类目',
    image_url:null,sku_count:2,seller_sku:p.skus[0].seller_sku,product_status:2,
    min_price:'0.10',max_price:'15.50',create_time:111,update_time:p.edit_time.update_time,
    offer:{stock:p.total_available_stock,min_promotion_price:'0.08',max_promotion_price:'12.40',currency:'THB',
      promotions:[{promotion_name:'模拟活动',promotion_id:'901'}]}
  })));
  assert.deepEqual(state.catalog.at(-1).body.product_ids,products.map(p=>p.product_id));
  assert.doesNotMatch(JSON.stringify(state.catalog),/PRIVATE|sourceUrl|shopReceipt|buyer|operationsAccountSession|productReportToken/);
  const continuations=state.messages.filter(x=>x.productReportToken);
  assert.deepEqual(continuations.map(x=>x.page).sort(),[2,3]);
  assert.equal(new Set(continuations.map(x=>x.productReportToken)).size,1);
  const app=page.frames().find(frame=>frame.url().startsWith('chrome-extension://'));
  const epoch=state.messages.find(x=>x.reportShopCount)?.contextEpoch;
  const checks=await app.evaluate(async contextEpoch=>{
    const results=[];
    for(const opts of [{page:1},{page:2,reportShopCount:true},{page:1,countOnly:true,reportShopCount:true},{page:1,reportShopCount:true}]){
      const response=await chrome.runtime.sendMessage({type:'READ_PRODUCTS',options:{contextEpoch,storeList:true,includeMetrics:false,...opts}});
      results.push([response.ok,Object.hasOwn(response.data||{},'shopReceipt')]);
    }
    return results;
  },epoch);
  assert.deepEqual(checks,Array(4).fill([true,false]));
  await wait(1300);
  state=await read();
  assert.deepEqual(state.uploads.slice(9).map(x=>x.group || 'start'), ['start','count']);
  assert.deepEqual(order(state.catalog),fullRun);
  const clearClock=async paired=>worker.evaluate(async paired=>{
    fixture.paired=paired;
    fixture.catalog=[];
    fixture.uploads=[];
    const keys=Object.keys(await chrome.storage.local.get(null)).filter(key=>key.startsWith('operationsProductSync:'));
    if(keys.length)await chrome.storage.local.remove(keys);
  },paired);
  const source=async (page,token)=>app.evaluate(async ({contextEpoch,page,token})=>{
    const response=await chrome.runtime.sendMessage({type:'READ_PRODUCTS',options:{
      contextEpoch,page,storeList:true,reportShopCount:page===1,includeMetrics:false,pageSize:2,
      productReportToken:token,products:[{id:'101',title:'PRIVATE'}]
    }});
    if(!response.ok)throw Error(response.error);
    if(response.data.shopReceipt || response.data.products.some(p=>'seller_sku' in p || 'sku_count' in p))
      throw Error('worker-only fields exposed to the application');
    return response.data.productReportToken;
  },{contextEpoch:epoch,page,token});
  await clearClock(false);
  const legacy=await source(1);
  await source(2,legacy);await source(3,legacy);
  state=await until(s=>s.uploads.length>=2);
  assert.deepEqual(state.uploads.map(x=>x.group||'start'),['start','count']);
  assert.deepEqual(state.catalog,[]);
  await clearClock(true);
  const cancelled=await source(1);
  await source(2,cancelled);
  const current=await source(1);
  assert.ok(cancelled&&current&&cancelled!==current);
  await source(3,cancelled);
  await source(2,'not-the-current-generation');
  await source(3,current);
  state=await until(s=>s.uploads.at(-1)?.group==='count');
  assert.deepEqual(state.catalog,[]);
  await worker.evaluate(()=>{fixture.loseReply=true;});
  await source(2,current);
  state=await until(s=>s.catalog.length>=5);
  assert.deepEqual(order(state.catalog),fullRun);
  const id=state.catalog.at(-1).body.sync_key;
  assert.deepEqual(state.catalog.at(-1).body.product_ids,products.map(p=>p.product_id));
  assert.deepEqual(state.riskReads,[]);
  await worker.evaluate(()=>{fixture.badges=true;});
  const recovered=await source(1);
  await source(3,recovered);
  await source(2,recovered);
  state=await until(s=>s.catalog.length>=6 && s.cachedRisk);
  assert.deepEqual(order(state.catalog),[...fullRun,'status']);
  assert.equal(state.catalog.at(-1).body.sync_key,id);
  assert.deepEqual(state.riskReads,[{key:first.key,bindingKey:first.bindingKey}]);
  assert.deepEqual(state.cachedRisk.products,[{product_id:products[0].product_id,level:'high',reasons:['图片相似'],removed:false}]);
  assert.equal(state.cachedRisk.detected_at,null);
  const remaining=state.cachedRisk.fetched_at+3600000-Date.now();
  assert.ok(remaining>840000 && remaining<=900000,'pending detector should be rechecked in about 15 minutes');
  // This is an isolated mocked response, independent of the natural clock test.
  await clearClock(true);
  const loadAll=async()=>{
    const token=await source(1);
    await source(2,token);
    await source(3,token);
  };
  await loadAll();
  state=await until(s=>s.catalog.length>=5);
  assert.deepEqual(order(state.catalog),fullRun);
  const lost=state.catalog.at(-1).body;
  await worker.evaluate(()=>{fixture.loseReply=false;fixture.due=true;});
  await loadAll();
  state=await until(s=>s.catalog.length>=11 && s.riskReads.length>=2);
  assert.deepEqual(order(state.catalog),[...fullRun,'status',...fullRun]);
  assert.equal(state.catalog[5].body.sync_key,lost.sync_key);
  assert.equal(state.catalog[5].body.includeNext,true);
  assert.ok(state.catalog[6].body.sequence>lost.sequence);
  assert.notEqual(state.catalog.at(-1).body.sync_key,lost.sync_key);
  assert.equal(state.riskReads.length,2);

  // Repeat just the due groups in this isolated profile. A missing failure
  // response must not let the reader proceed past a seller challenge.
  await worker.evaluate(async()=>{
    fixture.uploads=[];
    fixture.loseFailure=true;
    const store=await chrome.storage.local.get(null);
    const key=Object.keys(store).find(k=>k.startsWith('operationsShopMetrics:'));
    const clocks=store[key];
    for(const group of ['deposit','funds','health','violations'])delete clocks[group];
    await chrome.storage.local.set({[key]:clocks});
    chrome.storage.onChanged.addListener(changes=>{
      if(changes[key]?.newValue?.deposit?.retryAt)fixture.afterChallenge=changes[key].newValue;
    });
  });
  challengeDeposit=true;
  apiRequests.length=0;
  await source(1);
  state=await until(s=>s.afterChallenge);
  assert.equal(state.afterChallenge?.deposit.fails,1);
  await wait(1300);
  state=await read();
  assert.deepEqual(state.uploads.map(x=>x.group||'start'),['start','count','deposit']);
  assert.equal(state.uploads.at(-1).failed,true);
  assert.deepEqual(apiRequests.filter(path=>/governance_margin|\/pay\/|finance\/|\/ahr\/|\/violation\//.test(path)),
    ['/api/v1/seller/governance_margin/account/get']);
  assert.deepEqual({unknown:state.unknown,errors},{unknown:[],errors:[]});
  console.log('MV3 商品首屏、关闭健康开关、7 项摘要含保证金退款回款、来源隔离及二次计数通过。');
  console.log('MV3 商品管理 3 页 5 件、2+2+1 分批、旧服务与过期令牌隔离、乱序翻页、丢回执只读核验及待检测缓存通过。');
  console.log('MV3 模拟服务确认到期后新一轮完整读取、旧回执只查一次、保证金人工验证叠加回执中断时停止后续分项通过。');

  // A fresh login with two already-open seller tabs. No product page click or
  // workbench message supplies the automatic reader with a page or a count.
  await page.close();
  await worker.evaluate(async api=>{
    await chrome.storage.local.clear();
    await chrome.storage.session.clear();
    Object.assign(fixture,{automatic:true,starts:0,uploads:[],catalog:[],messages:[],badges:false,productRequests:0,queries:[],
      paired:true,loseReply:false,loseFailure:false,due:false});
    const contains=chrome.permissions.contains.bind(chrome.permissions);
    chrome.permissions.contains=async details=>details.origins?.[0]===api+'/*'||contains(details);
  },api);
  challengeDeposit=false;
  const tabs=await Promise.all([context.newPage(),context.newPage()]);
  await Promise.all(tabs.map(p=>p.goto(pageOrigin+'/home')));
  const account=await context.newPage();
  await account.goto(new URL('app.html?view=account',worker.url()).href);
  const login=()=>account.evaluate(origin=>chrome.runtime.sendMessage({
    type:'OPERATIONS_LOGIN',origin,username:'test',password:'mock-only'
  }),api);
  const response=await login();
  assert.equal(response.ok,true,JSON.stringify(response));
  state=await until(s=>s.released,40000);
  assert.deepEqual({unknown:state.unknown,errors},{unknown:[],errors:[]});
  assert.equal(state.starts,1);
  assert.equal(state.released?.autoId,'ticket');
  assert.equal(state.uploads[0]?.autoId,'ticket');
  const metricGroups=['identity','sps','growth','deposit','funds'];
  assert.deepEqual(state.uploads.map(x=>x.group),[...metricGroups,undefined,'count']);
  assert.ok(state.uploads.slice(0,5).every(x=>x.sequence===987&&x.autoId==='ticket'&&x.value));
  assert.equal(state.uploads[5].metricVersion,1);
  assert.deepEqual(order(state.catalog),fullRun);
  assert.equal(state.start.performanceVersion,1);
  assert.equal(state.start.shop.sellerType,1);
  assert.equal(state.start.shop.origin,merchantOrigin);
  assert.equal(state.queries.length,1);
  assert.deepEqual(state.queries[0].filter.product_ids,products.map(p=>p.product_id));
  assert.equal(state.performance.sequence,state.catalog.at(-1).body.sequence);
  assert.equal(state.performance.autoId,'ticket');
  assert.equal(state.performance.items.length,5);
  assert.deepEqual(state.performance.items[0].stats,{pv:0,gmv:{amount:'10.5200',currency:'THB'}});
  assert.doesNotMatch(JSON.stringify(state.performance),/PRIVATE|credential|product_name/);
  const [from,to]=state.performance.dateRange;
  assert.equal(Date.parse(to)-Date.parse(from),7*86400000);
  assert.deepEqual(state.queries[0].time_descriptor,{start:from,end:new Date(Date.parse(to)+86400000).toISOString().slice(0,10)});
  assert.equal(state.messages.length,0);
  for(const tab of tabs)assert.equal(await tab.locator('#tk-personal-page-root iframe').count(),0);
  console.log('MV3 登录后双标签同店仅自动同步一轮，商品目录、默认日期的经营指标和获准摘要已确认，未打开工作台。');
  await worker.evaluate(async ()=>{
    await chrome.storage.local.clear();
    await chrome.storage.session.clear();
    Object.assign(fixture,{onlyMetrics:true,starts:0,uploads:[],catalog:[],released:null,productRequests:0,queries:[],performance:null});
  });
  apiRequests.length=0;
  assert.equal((await login()).ok,true);
  state=await until(s=>s.released,40000);
  assert.deepEqual({unknown:state.unknown,errors},{unknown:[],errors:[]});
  assert.equal(state.starts,1);
  assert.equal(state.start.metricVersion,1);
  assert.equal(state.start.loginRefresh,true);
  assert.equal(state.start.resumeMetrics,undefined);
  assert.equal(state.productRequests,0);
  assert.deepEqual(state.queries,[]);
  assert.equal(state.performance,null);
  assert.deepEqual(state.catalog,[]);
  assert.ok(!apiRequests.some(path=>path.includes('/product/')));
  assert.deepEqual(state.uploads.map(x=>x.group),metricGroups);
  assert.equal(state.uploads[2].value.order_limit,0);
  assert.equal(state.uploads[3].value.deposit_balance,'205.0100');
  assert.equal(state.uploads[4].value.funds.payouts[0].amount,'400.3400');
  assert.doesNotMatch(JSON.stringify(state.uploads),/PRIVATE|9007199254740996888/);
  console.log('MV3 仅有普通商家后台首页，商品与健康同步关闭，登录后自动读取经营、保证金、账单及回款，商品请求为零。');

  // Keep only the verified origin from the previous login. The worker must
  // discover the same seller and read both datasets without creating a tab.
  await Promise.all(tabs.map(tab=>tab.close()));
  await worker.evaluate(async()=>{
    const hint=await chrome.storage.local.get('operationsObservedSeller');
    await chrome.storage.local.clear();
    await chrome.storage.local.set(hint);
    await chrome.storage.session.clear();
    Object.assign(fixture,{onlyMetrics:false,onlyProducts:true,starts:0,uploads:[],catalog:[],released:null,
      productRequests:0,queries:[],performance:null,created:0});
    chrome.tabs.onCreated.addListener(()=>fixture.created++);
  });
  apiRequests.length=0;
  assert.equal((await login()).ok,true);
  state=await until(s=>s.released,20000);
  assert.deepEqual({unknown:state.unknown,errors,apiRequests},{unknown:[],errors:[],apiRequests:[]});
  assert.equal(state.created,0);
  assert.equal(state.starts,1);
  assert.equal(state.start.loginRefresh,true);
  assert.equal(state.released?.autoId,'ticket');
  assert.equal(state.start.shop.origin,merchantOrigin);
  assert.deepEqual(state.uploads.map(x=>x.group),[undefined,'count']);
  assert.equal(state.productRequests,3);
  assert.deepEqual(order(state.catalog),fullRun);
  assert.deepEqual(state.queries.map(q=>q.filter.product_ids),[products.map(p=>p.product_id)]);
  assert.equal(state.performance.sequence,state.catalog.at(-1).body.sequence);
  assert.equal(state.performance.items.length,5);
  console.log('MV3 关闭全部商家页后登录，后台确认同店 3 页目录与 5 件商品经营数据，未创建标签页。');
} finally {
  await context.close();
}
