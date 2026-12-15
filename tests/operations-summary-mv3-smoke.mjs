// Use a separate profile with every API stubbed. Never open an existing profile.
import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium, testChromeExecutable} from './browser-runtime.mjs';
import {setTimeout as wait} from 'node:timers/promises';

const extension = path.resolve(process.argv[2] || 'src');
const reports = path.resolve('reports');
const api = 'https://summary.invalid';
const pageOrigin = 'https://seller-th.tiktok.com';
const sellerId = '9007199254740993128';
const seller = {seller_id:sellerId, shop_region:'TH', seller_type:2, shop_code:'TH-S', shop_status:2, shop_name:'模拟测试店'};
const identity = {code:0,data:{seller, global_seller:{global_seller_id:'9999999999999999999',base_region:'TH'},
  ubo_region:'PRIVATE',base_region:'PRIVATE'}};
const list = {code:0,data:{total_product_count:1, products:[{product_id:'9007199254740993010',product_name:'本地模拟商品'}]}};
const context = await chromium.launchPersistentContext(path.join(reports,'ops-1215-summary','chrome-'+Date.now()), {
  executablePath:testChromeExecutable(reports), headless:true, ignoreDefaultArgs:['--disable-extensions'],
  args:['--disable-extensions-except='+extension,'--load-extension='+extension,'--enable-unsafe-extension-debugging',
    '--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']
});
try {
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker',{timeout:8000});
  const apiRequests = [];
  const errors = [];
  await worker.evaluate(async ({api,pageOrigin,identity,list})=>{
    const localFetch=fetch;
    self.fixture={uploads:[],unknown:[],messages:[],sequence:0};
    chrome.runtime.onMessage.addListener(message=>{
      if (message.type==='READ_PRODUCTS') fixture.messages.push(message.options);
    });
    self.fetch = async (address,init={})=>{
      const url=new URL(address);
      if(url.origin===chrome.runtime.getURL('').slice(0,-1))return localFetch(address,init);
      if(url.origin===pageOrigin){
        if(url.pathname==='/api/v3/seller/common/get')return Response.json(identity);
        if(url.pathname==='/api/v1/product/local/products/list')return Response.json(list);
        if(url.pathname.includes('insights/seller/ttp/product/list'))return Response.json({code:0,data:{items:[]}});
      }
      if(url.origin===api){
        if(url.pathname==='/api/v1/device/health')return Response.json({healthEnabled:false});
        if(url.pathname==='/api/v1/device/overview')return Response.json({healthEnabled:false,shops:[]});
        if(url.pathname.startsWith('/api/v1/device/summary/') && init.headers?.Authorization==='Bearer fixture'){
          fixture.uploads.push(JSON.parse(init.body));
          return Response.json(url.pathname.endsWith('/start') ? {sequence:++fixture.sequence,financeVersion:1} : {saved:true});
        }
      }
      fixture.unknown.push(url.pathname);
      throw Error('Unexpected fixture request');
    };
    await chrome.storage.local.set({operationsAccountSession:{origin:api,username:'test',credential:'fixture'}});
  },{api,pageOrigin,identity,list});
  await context.route('https://**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==pageOrigin){errors.push(url.origin);return route.abort();}
    if(route.request().isNavigationRequest())return route.fulfill({contentType:'text/html',body:'<main>Local seller fixture</main>'});
    const reply=data=>route.fulfill({json:{code:0,data}});
    apiRequests.push(url.pathname);
    switch(url.pathname){
      case '/favicon.ico':return route.fulfill({status:204});
      case '/api/v1/product/local/products/list':return reply(list.data);
      case '/api/v2/insights/seller/ttp/product/list':return reply({items:[]});
      case '/api/v3/seller/common/get':return reply(identity.data);
      case '/api/v1/seller/experience-score/score-overview':return reply({overview:{score:0,version:{switchStage:2}}});
      case '/api/v1/seller/growth_center/novice/record/get':return reply({ShopNoviceModel:{ShopId:sellerId,CountryCode:'TH',NoviceStatus:2},OrderLimit:0});
      case '/passport/account/info/v2/':return reply({user_id_str:'9007199254740996888',email:'PRIVATE'});
      case '/api/v1/seller/governance_margin/account/get':
        if(url.searchParams.get('shop_id')!=='9007199254740996888')errors.push('wrong account');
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
        payment_amount:{amount:'400.34',currency:'CNY'},payer:'PRIVATE'}]});
      case '/api/v1/account/ahr/score':return reply({score:204});
      case '/api/v1/seller/growth_center/shop/violation/records/list':return reply({total:0,records:[]});
      default:errors.push(url.pathname);return route.abort();
    }
  });
  const page=await context.newPage();
  page.on('pageerror', error=>errors.push(error.message));
  page.setDefaultTimeout(9000);
  await page.goto(pageOrigin+'/product/manage');
  await page.evaluate(async id=>{
    await fetch('/api/v1/product/local/products/list?oec_seller_id='+id+'&aid=6556&fp=PRIVATE',
      {headers:{'x-tt-oec-region':'TH','agw-js-conv':'str'}});
  },sellerId);
  await page.locator('#tk-personal-page-root [data-open-main]').click();
  await page.frameLocator('#tk-personal-page-root iframe').locator('main').waitFor();
  const read = () => worker.evaluate(()=>self.fixture);
  const deadline = Date.now()+45000;
  let state;
  do {
    await wait(250);
    state=await read();
  } while (state.uploads.length<9 && Date.now()<deadline);
  assert.deepEqual({unknown:state.unknown,errors},{unknown:[],errors:[]});
  assert.deepEqual(state.uploads.map(x=>x.group || 'start'), ['start','count','identity','sps','growth','deposit','funds','health','violations'],
    JSON.stringify({state,apiRequests}));
  assert.equal(state.uploads[0].financeVersion,1);
  assert.deepEqual(state.uploads.slice(1).filter(x=>!['deposit','funds'].includes(x.group)).map(x=>x.value), [{count:1},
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
  assert.deepEqual({unknown:state.unknown,errors},{unknown:[],errors:[]});
  console.log('MV3 模拟商品首屏、关闭健康开关、7 项摘要含保证金、退款与回款、来源隐私、二次计数和翻页隔离通过。');
} finally {
  await context.close();
}
