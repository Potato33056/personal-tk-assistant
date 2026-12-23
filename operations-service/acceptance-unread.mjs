import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {fileURLToPath} from 'node:url';
import {fixture} from './acceptance-fixture.mjs';
import {operationsShopKey} from '../src/operations-model.js';
import {chromium,testChromeExecutable} from '../tests/browser-runtime.mjs';

// All requests are intercepted in memory, including the actual signed-in shell.
test('customer messages update the dashboard and filtered shops without reloading the full account',async t=>{
  const origin='https://unread.invalid';
  let now=Date.UTC(2026,11,23,5),offline=false;
  const f=await fixture(t,{origin,fixtureMode:false,now:()=>now});
  const device=await f.device(),web=await f.website();
  const first={sellerId:'9007199254740993245',bindingKey:'737TH',name:'模拟甲',region:'TH',origin:'https://seller-th.tiktok.com'};
  const second={...first,sellerId:'9007199254740993246',bindingKey:'738TH',name:'模拟乙'};
  const task={unreadVersion:1,task:'customerUnread'};
  const send=async(route,body)=>(await f.request('device/'+route,device,body)).data;
  async function publish(shop,count){
    const {sequence,autoId}=await send('auto/start',{...task,unreadShop:shop});
    assert.ok(autoId);
    const result=await send('auto/finish',{...task,sequence,autoId,key:operationsShopKey(shop),
      bindingKey:shop.bindingKey,observedAt:now,scope:'shop',count});
    assert.equal(result.saved,true);
  }
  for(const shop of [first,second]){
    await send('shops/bind',{shop});
    await publish(shop,0);
  }
  // Keep a real catalog lease while short snapshots and the website advance.
  await send('product-flags',{name:'product_auto_sync_enabled',enabled:true});
  const catalog=await send('auto/start',{shop:first});
  assert.equal(catalog.productEnabled,true);
  const browser=await chromium.launch({
    executablePath:testChromeExecutable(fileURLToPath(new URL('../reports/',import.meta.url))),
    headless:true,args:['--disable-extensions','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']
  });
  t.after(()=>browser.close());
  const context=await browser.newContext({serviceWorkers:'block',locale:'zh-CN',viewport:{width:1440,height:900}});
  const unexpected=[],requests=[];
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==origin||request.method()!=='GET'||(url.pathname.startsWith('/api/')&&url.pathname!=='/api/v1/overview')){
      unexpected.push(request.method()+' '+url.pathname);
      return route.abort();
    }
    if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
    if(url.pathname==='/api/v1/overview'){
      requests.push(url.searchParams.get('view')||'full');
      if(offline)return route.abort();
    }
    const req=Object.assign(Readable.from([]),{method:'GET',url:url.pathname+url.search,headers:await request.allHeaders()});
    const response=await new Promise(resolve=>{
      let status,headers;
      f.dispatch(req,{writeHead(code,fields){status=code;headers=fields;},end(body){resolve({status,headers,body});}});
    });
    return route.fulfill(response);
  });
  const [name,value]=web.cookie.split('=');
  await context.addCookies([{name,value,url:origin,httpOnly:true,secure:true}]);
  const page=await context.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror',error=>unexpected.push(error.message));
  await page.clock.install({time:new Date(now)});
  await page.goto(origin+'/tk');
  const region=page.locator('[data-customer-reminder]');
  const link=region.locator('[data-ops-pending="customer"]');
  const cells=page.locator('[data-customer-site]');
  await region.waitFor({state:'attached'});
  assert.equal(await link.count(),0);
  async function tick(){
    const request=page.waitForRequest(r=>new URL(r.url()).searchParams.get('view')==='customerUnread');
    await page.clock.fastForward(61000);
    await request;
  }
  now+=61000;
  await publish(first,5);
  await tick();
  await link.waitFor();
  assert.match(await link.innerText(),/5.*客户消息/);
  for(const [theme,width] of [['dark',390],['light',1440]]){
    await page.locator('#appearance [name=theme]').selectOption(theme);
    await page.setViewportSize({width,height:900});
    await link.waitFor();
    assert.ok(await region.evaluate(element=>element.scrollWidth<=element.clientWidth+1));
  }
  assert.equal(requests.filter(r=>r==='full').length,1);
  assert.equal(await page.locator('[data-ops-pending="reviews"]').count(),0);
  await link.click();
  await cells.first().waitFor();
  assert.equal(new URL(page.url()).searchParams.get('tag'),'customer_unread');
  assert.equal(await cells.count(),1);
  assert.match(await cells.first().innerText(),/^5/);
  assert.equal(await cells.first().getAttribute('data-customer-site'),operationsShopKey(first));
  const prior=requests.filter(r=>r==='full').length;
  now+=61000;
  await publish(first,0);
  await tick();
  await cells.first().waitFor({state:'detached'});
  assert.equal(requests.filter(r=>r==='full').length,prior);
  await page.goto(origin+'/tk');
  await region.waitFor({state:'attached'});
  now+=61000;
  await publish(first,4);
  await tick();
  await link.waitFor();
  offline=true;
  now+=61000;
  await tick();
  await region.getByText(/更新中断/).waitFor();
  assert.equal(await link.count(),0);
  offline=false;
  now+=61000;
  await tick();
  await link.waitFor();
  now+=61000;
  await tick();
  await link.waitFor({state:'detached'});
  assert.equal((await send('auto/start',{shop:first})).skipped,'busy');
  assert.equal((await send('auto/finish',{key:operationsShopKey(first),autoId:catalog.autoId})).released,true);

  // Simulate visibility events without relying on the OS window manager.
  const visible=show=>page.evaluate(show=>{
    Object.defineProperty(document,'hidden',{value:!show,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  },show);
  await visible(false);
  const before=requests.length;
  now+=122000;
  await page.clock.fastForward(122000);
  assert.equal(requests.length,before);
  await publish(first,2);
  await publish(second,5);
  await visible(true);
  await link.waitFor();
  assert.match(await link.innerText(),/7.*客户消息/);
  assert.deepEqual(requests.slice(before),['customerUnread']);

  // A restricted device must neither add its count nor erase another
  // profile's still-fresh whole-shop number.
  now+=61000;
  const limited=await f.device();
  const {autoId,sequence}=(await f.request('device/auto/start',limited,{...task,unreadShop:second})).data;
  assert.ok(autoId);
  const snapshot={...task,key:operationsShopKey(second),bindingKey:second.bindingKey,
    autoId,sequence,observedAt:now,scope:'unknown',count:99};
  assert.equal((await f.request('device/auto/finish',limited,snapshot)).data.saved,true);
  await publish(first,3);
  await tick();
  await link.filter({hasText:/8.*客户消息/}).waitFor();
  await link.click();
  await cells.nth(1).waitFor();
  assert.deepEqual((await cells.allInnerTexts()).map(text=>parseInt(text,10)).sort(),[3,5]);

  // The same owner signs into a different web session. Discard the preceding
  // view and check all bindings again before displaying the new count.
  const replacement=await f.website();
  await context.addCookies([{name,value:replacement.cookie.split('=')[1],url:origin,httpOnly:true,secure:true}]);
  const boundary=requests.length;
  now+=61000;
  await publish(first,0);
  await publish(second,6);
  await tick();
  await cells.filter({hasText:/^6/}).waitFor();
  assert.deepEqual(requests.slice(boundary),['customerUnread','full']);
  assert.equal(await cells.count(),1);
  assert.equal(await cells.first().getAttribute('data-customer-site'),operationsShopKey(second));
  await f.request('logout',replacement,{});
  now+=61000;
  await tick();
  await cells.first().waitFor({state:'detached'});
  const stopped=requests.length;
  await page.clock.fastForward(122000);
  assert.equal(requests.length,stopped);
  assert.deepEqual(unexpected,[]);
});
