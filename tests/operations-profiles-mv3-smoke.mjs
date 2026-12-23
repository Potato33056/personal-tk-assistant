// Two isolated MV3 profiles share a real in-memory service. No listener or live account.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {setTimeout as wait} from 'node:timers/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createOperationsService} from '../operations-service/server.mjs';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
import {openCommerceWebsite} from './operations-commerce-website.mjs';

const extension=path.resolve(process.argv[2]||'src');
const api='https://profiles.invalid',origin='https://seller-th.tiktok.com';
const account={username:'profile-test',password:randomUUID()};
const sellerId='9007199254740993128',globalId='9999999999999999999';
const shop={bindingKey:globalId+'TH',sellerId,region:'TH',origin};
const sg={bindingKey:'7777777777777777777SG',sellerId:'9007199254740993129',region:'SG',origin:'https://seller-sg.tiktok.com'};
const unreadPath='/api/v1/shop_im/shop/user/get_shop_live_metrics';
let unread=5;
const ids=['9007199254740993010','9007199254740993011'];
const serviceRequire=createRequire(new URL('../operations-service/package.json',import.meta.url));
const {PGlite}=serviceRequire('@electric-sql/pglite');
const db=new PGlite();
let offset=0;
const server=await createOperationsService({db,webOrigin:api,...account,now:()=>Date.now()+offset});
function dispatch(url,method,headers,body){
  const req=Readable.from(body?[body]:[]);
  Object.assign(req,{url,method,headers});
  return new Promise(resolve=>{
    let reply;
    server.emit('request',req,{writeHead(status,headers){reply={status,headers};},end(body){resolve({...reply,body});}});
  });
}
async function send(route,headers,input){
  const {status,body}=await dispatch('/api/v1/device/'+route,input===undefined?'GET':'POST',headers,
    input===undefined?null:Buffer.from(JSON.stringify(input)));
  return {status,data:JSON.parse(body)};
}

const errors=[],contexts=[],events=[],browsers=new Set();
const raced=Promise.withResolvers();
const count=name=>events.filter(e=>e.name===name).length;
let winner;
async function until(check){
  for(let i=0;i<600;i++){
    assert.deepEqual(errors,[]);
    if(await check())return;
    await wait(100);
  }
  assert.fail('Timed out: '+JSON.stringify(events.slice(-20)));
}
function merchant(url,input){
  const site=url.origin===sg.origin?sg:shop;
  const {sellerId,region}=site;
  const currency=site===sg?'SGD':'THB';
  if(url.searchParams.has('oec_seller_id'))assert.equal(url.searchParams.get('oec_seller_id'),sellerId);
  switch(url.pathname){
    case '/api/v3/seller/common/get':return {seller:{seller_id:sellerId,shop_region:region,seller_type:2,shop_code:region+'-S',shop_status:2,shop_name:site===sg?'新加坡店':'模拟店'},
      global_seller:{global_seller_id:site.bindingKey.slice(0,-2),base_region:region}};
    case '/api/v1/shop_im/shop/user/get_shop_and_customer_service_info':return {shop_region:region,oec_shop_id:sellerId,im_shop_id:'130',
      is_main_account:true,is_single_customer_service_shop:true,customer_service_info:{im_shop_id:'130',im_customer_service_id:'510'}};
    case unreadPath:return {shop_live_metrics:[{oec_shop_id:shop.sellerId,unread_count:unread},{oec_shop_id:sg.sellerId,unread_count:3}]};
    case '/api/v1/seller/experience-score/score-overview':return {overview:{score:0,version:{switchStage:2}}};
    case '/api/v1/seller/growth_center/novice/record/get':return {ShopNoviceModel:{ShopId:sellerId,CountryCode:region,NoviceStatus:2},OrderLimit:0};
    case '/api/v1/pay/statement/order/list':return {sum_settlement_amount:{amount:url.searchParams.get('tradeType')==='1'?'100':'-5',currency}};
    case '/api/v1/pay/statement/list/detail':return {sum_payable_amount:{amount:'70',currency}};
    case '/api/v1/pay/statement/stat/info':return count(url.pathname)===1?{}:{to_settle_amount_stat:{amount:'20',currency}};
    case '/api/v1/pay/payout/seller/payment/list':return {payment_records:[{payment_id:'9007199254740993333',payment_status:20,
      payment_start_time:Date.now()-60000,payment_success_time:Date.now(),payment_amount:{amount:'400.34',currency:'CNY'}}]};
    case '/api/v1/product/local/products/list':return site===sg?{total_product_count:0,products:[]}:{total_product_count:ids.length,page_size:2,
      products:ids.map((product_id,i)=>({product_id,product_name:'模拟商品'+i,total_available_stock:i,product_status:2,
        price_range:{min_sale_price:'0.10',max_sale_price:'15.50',currency:'THB'},edit_time:{create_time:111,update_time:222+i}}))};
    case '/api/v2/insights/seller/ttp/product/list':return {items:input.request.filter.product_ids.map((product_id,i)=>({
      meta:{product_id},stats:{pv:i,gmv:{amount:'10.5200',currency:'THB'}}}))};
    default:throw new Error('Unexpected merchant path '+url.pathname);
  }
}

async function profile(id){
  const ctx=await chromium.launchPersistentContext('',{executablePath:testChromeExecutable(path.resolve('reports')),
    headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--disable-extensions-except='+extension,'--load-extension='+extension,
      '--enable-unsafe-extension-debugging','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']});
  contexts.push(ctx);
  const worker=ctx.serviceWorkers()[0]??await ctx.waitForEvent('serviceworker',{timeout:15000});
  const app=await ctx.newPage(),seller=await ctx.newPage();
  const p={id,ctx,app,offline:false};
  function read(url,input){
    assert.ok(url.origin===origin||id==='B'&&url.origin===sg.origin);
    if(!url.pathname.endsWith('/common/get'))events.push({id,name:url.pathname,origin:url.origin});
    const data=merchant(url,input);
    // A can route the page, but only the scoped summary identifies the seller type.
    if(id==='A'&&data.seller&&!url.searchParams.has('oec_seller_id')){
      delete data.seller.seller_type;
      data.seller.region_code='TH';
    }
    return {code:0,data};
  }
  await ctx.route('https://**/*',async route=>{
    try{
      const req=route.request(),url=new URL(req.url());
      assert.ok(url.origin===origin||id==='B'&&url.origin===sg.origin);
      if(req.isNavigationRequest())return route.fulfill({contentType:'text/html',body:'<main>模拟店</main>'});
      if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
      return route.fulfill({json:read(url,req.postDataJSON())});
    }catch(error){errors.push(error.message);return route.abort();}
  });
  await app.goto(new URL('app.html?view=account',worker.url()).href);
  // Extension worker requests bypass page routing. Relay only these fixtures through the extension page.
  await app.exposeFunction('dispatchFixture',async({url,authorization,input})=>{
    try{
      const u=new URL(url);
      if(p.offline)return {drop:true};
      if(u.origin===origin||u.origin===sg.origin)return {data:read(u,input)};
      assert.equal(u.origin,api);
      assert.ok(u.pathname.startsWith('/api/v1/device/'));
      const route=u.pathname.split('/device/')[1];
      const name=input?.task==='customerUnread'?'unread/'+route:route;
      if(name==='login')browsers.add(input.browserId);
      if(name==='auto/start'&&id==='B'&&!winner)await until(()=>winner);
      const result=await send(route,{origin:'chrome-extension://'+new URL(worker.url()).host,authorization},input);
      const {data,status}=result;
      events.push({id,name,status,skip:data.skipped,region:input?.shop?.region});
      assert.equal(status,200,name+' HTTP '+status);
      if(name==='auto/start'){
        assert.equal(input.shop.sellerType,id==='A'?undefined:2);
        if(id==='A'&&!winner)assert.ok(data.metricDue.includes('deposit'));
        else assert.ok(!data.metricDue?.some(part=>part.startsWith('deposit')));
        if(data.skipped==='busy')raced.resolve();
        if(data.autoId)p.deadline=data.expiresAt;
        if(data.autoId&&!winner){
          winner=p;
          await Promise.race([raced.promise,wait(12000,undefined,{ref:false})]);
          assert.ok(events.some(e=>e.id!==id&&e.skip==='busy'),'other profile must see the same reservation');
        }
      }
      if(name==='summary/finish'&&!p.armed){
        const alarm=await app.evaluate(()=>chrome.alarms.get('operations-auto-recovery'));
        assert.equal(alarm?.scheduledTime,p.deadline);
        p.armed=true;
      }
      if(name==='products/performance'&&count(name)===1){
        assert.equal(data.saved,true);
        p.droppedAt=Date.now();
        p.offline=true;
        await ctx.setOffline(true);
        return {drop:true};
      }
      return result;
    }catch(error){errors.push(error.message);return {drop:true};}
  });
  await app.evaluate(()=>{
    const channel=self.fixtureChannel=new BroadcastChannel('operations-test');
    channel.onmessage=async({data})=>channel.postMessage({id:data.id,reply:await window.dispatchFixture(data)});
  });
  const intercept=target=>target.evaluate(api=>{
    const channel=new BroadcastChannel('operations-test'),pending=new Map();
    channel.onmessage=({data})=>{pending.get(data.id)?.(data.reply);pending.delete(data.id);};
    const contains=chrome.permissions.contains.bind(chrome.permissions);
    chrome.permissions.contains=async query=>query.origins?.[0]===api+'/*'||contains(query);
    const original=fetch;
    self.fetch=async (url,init={})=>{
      if(new URL(url).protocol==='chrome-extension:')return original(url,init);
      const id=crypto.randomUUID();
      const reply=await new Promise(resolve=>{
        pending.set(id,resolve);
        channel.postMessage({id,url:String(url),authorization:init.headers?.Authorization,input:init.body?JSON.parse(init.body):undefined});
      });
      if(reply.drop)throw new TypeError('Failed to fetch');
      return Response.json(reply.data,{status:reply.status??200});
    };
  },api);
  await intercept(worker);
  p.restart=async()=>{
    // Playwright can retain the same Worker object across a real MV3 stop.
    const client=await ctx.newCDPSession(app);
    await worker.evaluate(()=>{self.beforeStop=true;});
    await client.send('ServiceWorker.enable');
    await client.send('ServiceWorker.stopAllWorkers');
    const session=await app.evaluate(()=>chrome.runtime.sendMessage({type:'OPERATIONS_CONNECTION'}));
    assert.equal(session.data.authenticated,true);
    const current=ctx.serviceWorkers()[0]??await ctx.waitForEvent('serviceworker',{timeout:10000});
    assert.equal(await current.evaluate(()=>self.beforeStop),undefined);
    await intercept(current);
    await client.detach();
  };
  // Observe actual content-script messages before signing in. Profile A never
  // visits SG. Profile B must not read its data until the binding exists.
  for(const source of id==='A'?[origin]:[origin,sg.origin]){
    await seller.goto(source+'/home');
    await until(()=>app.evaluate(async o=>(await chrome.storage.session.get('operationsSellerTab')).operationsSellerTab?.sellerOrigins?.includes(o),source));
  }
  await seller.close();
  ctx.on('page',page=>page.on('framenavigated',frame=>{
    if([origin,sg.origin].some(o=>frame.url().startsWith(o+'/')))errors.push('unexpected merchant tab');
  }));
  p.pending=()=>app.evaluate(async()=>Object.keys(await chrome.storage.local.get(null)).filter(k=>k.startsWith('operationsPerformancePending:')).length);
  p.notice=()=>app.evaluate(async()=>(await chrome.storage.session.get('operationsAutoStatus')).operationsAutoStatus?.message||'');
  p.login=()=>app.evaluate(message=>chrome.runtime.sendMessage(message),{type:'OPERATIONS_LOGIN',origin:api,...account});
  return p;
}

try{
  const {data}=await send('login',{origin:'chrome-extension://'+'a'.repeat(32)},{...account,browserId:randomUUID()});
  const admin={authorization:'Bearer '+data.credential};
  assert.equal((await send('shops/bind',admin,{shop})).status,200);
  assert.equal((await send('product-flags',admin,{name:'product_auto_sync_enabled',enabled:true})).status,200);
  const profiles=await Promise.all(['A','B'].map(profile));
  for(const reply of await Promise.all(profiles.map(p=>p.login())))assert.equal(reply.ok,true,reply.error);
  assert.equal(browsers.size,2);
  await until(async()=>winner?.offline&&(await winner.notice()).includes('待核对'));
  assert.ok(winner.armed);
  assert.equal(await winner.pending(),1);
  assert.equal(await winner.app.evaluate(()=>navigator.onLine),false);
  assert.equal(count('auto/start'),3);
  assert.ok(events.some(e=>e.id==='B'&&e.name==='auto/start'&&e.region==='SG'&&e.skip==='unbound'));
  assert.equal(count('products/complete'),1);
  assert.equal(count('products/performance'),1);
  assert.equal(count(unreadPath),1);
  assert.ok(events.filter(e=>e.name.startsWith('/api/')&&!e.name.includes('/shop_im/')).every(e=>e.id===winner.id));
  const {rows:[site]}=await db.query('SELECT summary,metric_sync,auto_sync FROM operations_shops');
  assert.equal(site.metric_sync.sellerType,2,'the winning profile must report the type before the other retries');
  assert.equal(site.summary.deposit,undefined);
  assert.ok(!Object.keys(site.metric_sync.clocks).some(part=>part.startsWith('deposit')));
  assert.equal(site.summary.funds.value.funds.payouts[0].amount,'400.3400');
  assert.equal(site.summary.funds.value.funds.statement_issue,'unsettled_missing');
  assert.equal(site.summary.funds.value.funds.statement,undefined);
  assert.equal(site.summary.count.value.count,2);
  assert.equal(site.metric_sync.customerUnread.value.count,5);
  assert.ok(site.metric_sync.performance.sequence);
  assert.ok(site.auto_sync.expiresAt>Date.now());
  const {rows}=await db.query('SELECT product_id,performance FROM operations_products WHERE NOT removed ORDER BY product_id');
  assert.deepEqual(rows.map(row=>row.product_id),ids);
  assert.deepEqual(rows.map(row=>row.performance.stats.pv),[0,1]);
  // Open the same in-memory service in the second browser, before it retries the missing statement.
  const other=profiles.find(p=>p!==winner);
  await other.ctx.route(api+'/**',async route=>{
    const req=route.request();
    await route.fulfill(await dispatch(req.url().slice(api.length),req.method(),await req.allHeaders(),req.postDataBuffer()));
  });
  const web=await openCommerceWebsite({context:other.ctx,origin:api,account});
  assert.match(await web.el('[data-ops-pending="customer"]').innerText(),/5 条客户消息未读/);
  const money=web.el('.money-stores > table > tbody > tr:not(.money-inline)');
  await web.open('/deposits');
  assert.match(await money.innerText(),/本土店无需缴纳保证金/);
  assert.doesNotMatch(await money.innerText(),/读取失败|未同步|待核对|查看详情|标记已提取/);
  await web.open('/shops');
  assert.match(await web.el('tbody tr').filter({hasText:'模拟店'}).innerText(),/本土店无需缴纳保证金/);
  await web.open('/funds');
  assert.match(await money.innerText(),/未结算金额未返回/);
  assert.match(await money.innerText(),/400\.34 人民币/);
  assert.doesNotMatch(await money.innerText(),/45\.00 泰铢|摘要未读全|沿用/);
  await winner.restart();
  assert.equal(await winner.pending(),1);
  // A recreated worker can miss the online event. Verify the exact retry
  // window first, then pair a simulated online event with the real alarm.
  const due=await winner.app.evaluate(()=>chrome.alarms.get('operations-auto-due'));
  assert.ok(due.scheduledTime>=winner.droppedAt+300000&&due.scheduledTime<=Date.now()+300000);
  assert.ok(due.scheduledTime>Date.now());
  const current=winner.ctx.serviceWorkers()[0];
  await current.evaluate(()=>{
    chrome.alarms.onAlarm.addListener(function wake(alarm){
      if(alarm.name!=='operations-auto-due')return;
      chrome.alarms.onAlarm.removeListener(wake);
      self.testWake=true;
      self.dispatchEvent(new Event('online'));
    });
  });
  winner.offline=false;
  await winner.ctx.setOffline(false);
  await winner.app.evaluate(()=>chrome.alarms.create('operations-auto-due',{when:Date.now()+300}));
  await until(async()=>count('products/performance-status')>=1&&!await winner.pending()&&count('auto/start')>=4&&await current.evaluate(()=>self.testWake));
  assert.equal(count('products/performance-status'),1);
  assert.equal(events.filter(e=>e.id===winner.id&&e.name==='auto/start').at(-1).skip,'busy');
  // Accelerate the one-hour service clock and fire a real extension alarm without reloading the shop.
  offset+=3600001;
  unread=0;
  await other.ctx.serviceWorkers()[0].evaluate(delta=>{const now=Date.now;Date.now=()=>now()+delta;},offset);
  const alarm=await other.app.evaluate(()=>chrome.alarms.get('operations-auto-due'));
  assert.equal(alarm.scheduledTime,site.auto_sync.expiresAt);
  await other.app.evaluate(()=>chrome.alarms.create('operations-auto-due',{when:Date.now()+300}));
  await until(()=>count('auto/finish')===1);
  assert.equal(count('/api/v1/pay/statement/stat/info'),2);
  assert.equal(count('/api/v1/pay/payout/seller/payment/list'),1);
  const {rows:[recovered]}=await db.query('SELECT summary,metric_sync FROM operations_shops');
  assert.equal(recovered.metric_sync.customerUnread.value.count,0);
  assert.equal(recovered.metric_sync.performance.observedAt,site.metric_sync.performance.observedAt);
  assert.equal(recovered.summary.funds.fieldObservedAt.payouts,site.summary.funds.observedAt);
  assert.equal(recovered.summary.funds.value.funds.statement_issue,undefined);
  await web.open('/funds');
  assert.match(await money.innerText(),/45\.00 泰铢/);
  assert.match(await money.innerText(),/400\.34 人民币/);
  assert.doesNotMatch(await money.innerText(),/未结算金额未返回|摘要未读全/);
  await web.open('');
  assert.equal(await web.el('[data-ops-pending="customer"]').count(),0);
  assert.ok(!events.some(e=>e.origin===sg.origin));
  assert.equal((await send('shops/bind',admin,{shop:sg})).status,200);
  await other.app.evaluate(()=>chrome.alarms.create('operations-auto-due',{when:Date.now()+300}));
  await until(()=>count('auto/finish')===2&&events.some(e=>e.name==='auto/start'&&e.region==='TH'&&e.skip==='interval'));
  assert.ok(events.some(e=>e.id==='B'&&e.name==='auto/start'&&e.region==='SG'&&!e.skip));
  const {rows:stores}=await db.query('SELECT summary,metric_sync FROM operations_shops');
  assert.equal(stores.length,2);
  const singapore=stores.find(s=>s.summary.identity.value.shop_name==='新加坡店');
  assert.equal(singapore.summary.count.value.count,0);
  assert.equal(singapore.metric_sync.customerUnread.value.count,3);
  assert.equal(singapore.metric_sync.performance,undefined);
  assert.equal(count(unreadPath),3);
  await web.open('');
  assert.match(await web.el('[data-ops-pending="customer"]').innerText(),/3 条客户消息未读/);
  await web.open('/shops?tag=customer_unread');
  const visible=await web.el('tbody').allInnerTexts();
  assert.match(visible.join(' '),/新加坡店/);
  assert.doesNotMatch(visible.join(' '),/模拟店/);
  await web.page.close();
  assert.equal(count('products/performance'),1);
  assert.equal(count('products/complete'),1);
  assert.equal(count('products/performance-status'),1);
  assert.equal(count('products/upload'),1);
  assert.equal(count('login'),2);
  assert.ok(!events.some(({name})=>/passport|governance_margin|deposit_refund/.test(name)));
  assert.deepEqual(errors,[]);
  console.log('PASS two profiles without merchant tabs, one TH catalog, lost reply and worker restart, alarm recovery, retained payout, late SG binding, unread 5 → 0 → 3 and filtered website, no replay');
}catch(error){
  console.error(errors,events.slice(-32));
  throw error;
}finally{
  await Promise.all(contexts.map(ctx=>ctx.close()));
  await db.close();
}
