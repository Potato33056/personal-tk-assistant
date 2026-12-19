import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {chromium,testChromeExecutable} from '../tests/browser-runtime.mjs';
import {createOperationsService} from './server.mjs';
import {fixture} from './acceptance-fixture.mjs';
import {exerciseAdBatch} from '../tests/operations-ad-change-flow.mjs';
import {exerciseCenters} from '../tests/operations-ad-center-flow.mjs';
import {exerciseStudio} from '../tests/operations-ad-studio-flow.mjs';
import {exercisePostLink} from '../tests/operations-ad-posts-flow.mjs';
import {exerciseRules} from '../tests/operations-ad-rules-flow.mjs';
import {exerciseConnections} from '../tests/operations-ad-connections-flow.mjs';

const origin='http://127.0.0.1:18441',base=origin+'/tk/ads';
const reports=fileURLToPath(new URL('../reports/',import.meta.url));
const api='/api/v1/advertising/';
const filter={period:'14',account:''};
test('183/186: explicit loopback sample requires a website login, never a device session',async t=>{
  for(const options of [{origin},{origin,fixtureMode:false,adsSamples:true},{adsSamples:true},{origin,adsSamples:true}]){
    const a=await fixture(t,options);
    const enabled=options.origin===origin&&options.fixtureMode!==false&&options.adsSamples===true;
    const web=await a.website(),device=await a.device();
    assert.equal((await a.request('overview',web)).data.advertisingSample,enabled?true:undefined);
    assert.equal((await a.request('device/overview',device)).data.advertisingSample,undefined);
    await a.request('advertising/report',web,filter,enabled?200:404);
    await a.request('advertising/report',{origin:web.origin},filter,401);
    await a.request('advertising/report',{...web,origin:'https://other.invalid'},filter,403);
    await a.request('device/advertising/report',device,filter,404);
    await a.request('advertising/report',web,undefined,404);
    await a.request('advertising/report',web,{...filter,account:'x'},enabled?400:404);
    await a.request('advertising/connect',web,{},404);
    await a.request('advertising/center',web,{center:'9101'},enabled?200:404);
    await a.request('advertising/center',web,{center:'9109'},404);
    await a.request('advertising/center',web,{center:'9102',isAdmin:true},enabled?400:404);
    await a.request('advertising/center',{origin:web.origin},{center:''},401);
    await a.request('device/advertising/center',device,{center:'9101'},404);
    await a.request('advertising/center/bind',web,{center:'9101'},404);
    for(const suffix of ['rules','rules-preview','rules-change','rules-receipt']){
      const route='advertising/'+suffix;
      await a.request(route,web,{},enabled?suffix==='rules'?200:400:404);
      await a.request(route,{origin:web.origin},{},401);
      await a.request(route,{...web,origin:'https://other.invalid'},{},403);
      await a.request('device/'+route,device,{},404);
      await a.request(route,web,undefined,404);
    }
    await a.request('advertising/rules-execute',web,{},404);
    for(const name of ['studio','submit','receipt']){
      const route='advertising/'+name;
      const body=name==='studio'?{}:name==='submit'?{id:randomUUID(),action:'authorize',rows:[{account:'8101',shop:'s1',code:'expired'}]}:{id:randomUUID()};
      await a.request(route,web,body,enabled?200:404);
      await a.request(route,{...web,origin:'https://other.invalid'},body,403);
      await a.request(route,{origin:web.origin},body,401);
      await a.request('device/'+route,device,body,404);
      await a.request(route,web,undefined,404);
      await a.request(route,web,{...body,extra:true},enabled?400:404);
    }
    const adjustment={id:randomUUID(),action:'budget',rows:[{account:'8101',id:'11001',value:170.31,revision:1}]};
    const history={account:'8101',before:0};
    await a.request('advertising/adjustments',web,history,enabled?200:404);
    await a.request('advertising/adjustments',{origin:web.origin},history,401);
    await a.request('advertising/adjustments',{...web,origin:'https://other.invalid'},history,403);
    await a.request('device/advertising/adjustments',device,history,404);
    await a.request('advertising/adjustments',web,undefined,404);
    for(const route of ['advertising/adjust','advertising/review']){
      const command=route.endsWith('/review')?{id:adjustment.id}:adjustment;
      await a.request(route,{...web,origin:'https://other.invalid'},command,403);
      await a.request(route,{origin:web.origin},command,401);
      await a.request('device/'+route,device,command,404);
      await a.request(route,web,undefined,404);
      const response=await a.request(route,web,command,enabled?200:404);
      if(enabled)assert.equal(response.data.rows[0].outcome,'changed');
    }
    if(enabled){
      const receipt=await a.request('advertising/adjust',web,adjustment);
      assert.equal(receipt.data.rows[0].outcome,'changed');
      await a.request('advertising/adjust',web,{...adjustment,rows:[{...adjustment.rows[0],value:101}]},409);
      await a.request('advertising/adjust',web,{...adjustment,action:'delete'},400);
      const result=await a.request('advertising/report',web,filter);
      assert.equal(result.data.plans[0].revision,2);
      assert.equal(result.data.plans[0].budget,170.31);
      const records=(await a.request('advertising/adjustments',web,history)).data;
      assert.deepEqual(records.rows.map(r=>[r.action,r.outcome,r.before,r.after,r.currency]),
        [['budget','changed',120,170.31,'USD'],['authorize','failed','','','USD']]);
      assert.match(records.rows[1].reason,/已过期/);
      assert.doesNotMatch(JSON.stringify(records),/expired|"code"/);
      assert.ok(!JSON.stringify(records).includes(adjustment.id));
    }
    await a.request('publishing/accounts',web,undefined,404);
    await a.request('publishing/records',web,undefined,404);
    await a.request('logout',web,{});
    await a.request('advertising/report',web,filter,401);
  }
});

test('183/186: signed-in mock advertiser workflow using the actual app and no external connections',async t=>{
  const directory=await mkdtemp(join(reports,'operations-advertising-'));
  console.log(directory);
  const db=new PGlite();
  t.after(()=>db.close());
  const account={username:'ads-fixture',password:randomUUID()};
  let sampleNow=Date.UTC(2026,11,15);
  const server=await createOperationsService({db,webOrigin:origin,...account,fixtureMode:true,adsSamples:true,publishSamples:true,
    now:()=>sampleNow});
  const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true,
    args:['--disable-extensions','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']});
  t.after(()=>browser.close());
  const context=await browser.newContext({locale:'zh-CN',serviceWorkers:'block',viewport:{width:1440,height:900}});
  const errors=[],calls=[];
  let hook,adjustHook,centerHook,studioHook,ruleHook,connectionHook;
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url()),method=request.method(),path=url.pathname;
    const read=method==='GET'&&(!path.startsWith('/api/')||path==='/api/v1/overview'||
      /^\/api\/v1\/publishing\/(accounts|times|records)$/.test(path));
    const write=method==='POST'&&['/api/v1/login','/api/v1/logout',api+'report',api+'adjust',api+'adjustments',api+'review',api+'center',
      api+'studio',api+'submit',api+'receipt',api+'rules',api+'rules-preview',api+'rules-change',api+'rules-receipt',api+'connection'].includes(path);
    if(url.origin!==origin||(!read&&!write)){errors.push(method+' '+path);return route.abort();}
    if(path==='/favicon.ico')return route.fulfill({status:204});
    if(path.startsWith('/api/'))calls.push(method+' '+path);
    const input=request.postDataBuffer();
    const req=Object.assign(Readable.from(input?[input]:[]),{headers:await request.allHeaders(),method,url:path+url.search});
    const reply=await new Promise(resolve=>{
      let status,headers;
      server.emit('request',req,{writeHead(code,h){status=code;headers=h;},end(body){resolve({status,headers,body});}});
    });
    if(path===api+'report'&&hook&&await hook(route,reply,JSON.parse(input)))return;
    if(path===api+'connection'&&connectionHook&&await connectionHook(route,reply,JSON.parse(input)))return;
    if(path===api+'center'&&centerHook&&await centerHook(route,reply,JSON.parse(input)))return;
    if(path.startsWith(api+'rules')&&ruleHook&&await ruleHook(route,reply,JSON.parse(input)))return;
    if([api+'adjust',api+'review'].includes(path)&&adjustHook&&await adjustHook(route,reply,JSON.parse(input)))return;
    if([api+'studio',api+'submit',api+'receipt'].includes(path)&&studioHook&&await studioHook(route,reply,JSON.parse(input)))return;
    await route.fulfill(reply);
  });
  if(context.routeWebSocket)await context.routeWebSocket('**/*',socket=>{errors.push('WebSocket');return socket.close();});
  context.on('page',page=>{page.on('pageerror',err=>errors.push(err.message));page.setDefaultTimeout(9000);});
  const page=await context.newPage(),at=sel=>page.locator(sel);
  const work=at('[data-advertising]');
  const ready=async()=>at('[data-advertising]:not([aria-busy]) .ad-content h3').first().waitFor();
  const rows=at('.ad-plans tbody tr'),daily=at('.ad-days tbody tr');
  const choose=async id=>{await at('[name=adAccount]').selectOption(id);await ready();};
  const metric=key=>at('[data-ad-value="'+key+'"] strong').textContent();
  const shot=async (name,fullPage=true)=>page.screenshot({path:join(directory,name+'.png'),fullPage});
  const fit=async()=>{
    const bad=await page.evaluate(()=>[document.documentElement,document.body,...document.querySelectorAll(
      '[data-advertising],.ad-content,.ad-section,.ad-cards,.ad-plot,.ad-filter,.ad-card,dialog[open],.web-content')]
      .filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>[n.tagName,n.className,n.scrollWidth,n.clientWidth]));
    assert.deepEqual(bad,[]);
  };
  await page.goto(base);
  await at('#guest-login').waitFor();
  assert.deepEqual(calls,['GET /api/v1/overview']);
  assert.equal(await work.count(),0);
  await at('#guest-login').click();
  await at('#login [name=username]').fill(account.username);
  await at('#login [name=password]').fill(account.password);
  await at('#login button').click();
  await ready();
  const connectionChecks=()=>exerciseConnections(t,{page,context,base,at,ready,choose,fit,shot,
    advance:ms=>{sampleNow+=ms;},intercept:f=>{connectionHook=f;}});
  if(process.argv.includes('--connections')){
    await connectionChecks();
    assert.deepEqual(errors,[]);
    return;
  }
  const search=at('[name=adQuery]');
  await t.test('Multi-currency order totals, non-GMV Max figures and plan filters stay separate',async()=>{
    await shot('all');
    assert.equal(await rows.count(),16);
    assert.equal(await metric('orders'),'1,001');
    assert.equal(await metric('cost'),'—');
    assert.equal(await metric('roi'),'—');
    assert.equal(await work.locator('svg .ad-line-cost').count(),0);
    await at('.ad-extra summary').click();
    assert.equal(await at('.ad-other tbody tr').count(),3);
    await at('.ad-extra summary').click();
    await search.fill(' 11001 ');
    assert.equal(await rows.count(),2);
    assert.equal(await metric('orders'),'1,001');
    await at('.ad-shops summary').click();
    await at('[data-ad-shop][value=s1]').check();
    assert.equal(await rows.count(),1);
    assert.equal(await rows.first().getAttribute('data-ad-plan'),'8101/11001');
    await at('.ad-shops summary').press('Escape');
    assert.equal(await at('.ad-shops[open]').count(),0);
    await search.fill('找不到的计划');
    await at('[data-ad-reset]').click();
    await at('[data-ad-status=moved]').click();
    assert.equal(await rows.count(),1);
    await at('[data-ad-status=all]').click();
    await at('[data-ad-old]').click();
    assert.equal(await rows.count(),18);
    await at('[name=adSize]').selectOption('10');
    assert.equal(await rows.count(),10);
    await at('[data-ad-page="2"]').click();
    assert.equal(await rows.count(),8);
    await at('[name=adSize]').selectOption('20');
    await at('[data-ad-old]').click();
    assert.equal(await rows.count(),16);
  });
  await t.test('West coast date boundaries, missing values, day grid and sorted columns',async()=>{
    await choose('8101');
    await shot('west');
    assert.equal(await rows.count(),8);
    assert.match(await work.innerText(),/2026-12-01 至 2026-12-14/);
    assert.equal(await metric('cost'),'1,722.97');
    assert.equal(await metric('orders'),'499');
    assert.equal(await metric('costPerOrder'),'3.45');
    assert.equal(await metric('revenue'),'6,805.15');
    assert.equal(await metric('roi'),'3.95');
    assert.match(await work.innerText(),/还没同步过/);
    assert.match(await work.innerText(),/部分计划/);
    await at('[data-ad-value=roi]').click();
    assert.equal(await at('.ad-plot g.ad-line-roi').count(),1);
    const scale=await at('.ad-plot').evaluate(node=>{
      const x=el=>el.getBoundingClientRect().left+el.getBoundingClientRect().width/2;
      return Math.abs(x(node.querySelector('.ad-ticks text:nth-child(2)'))-x(node.querySelectorAll('circle.ad-line-cost')[2]));
    });
    assert.ok(scale<1,'date label and data point share an x coordinate');
    await at('.ad-plot').press('Home');
    assert.match(await at('[data-ad-reading]').innerText(),/2026-12-01/);
    await at('.ad-plot').press('ArrowRight');
    assert.match(await at('[data-ad-reading]').innerText(),/2026-12-02/);
    await at('[data-ad-tab=daily]').click();
    assert.equal(await daily.count(),14);
    assert.deepEqual(await daily.filter({hasText:'2026-12-11'}).locator('td').allTextContents(),
      ['2026-12-11','0.00','0','—','0.00','—']);
    const sort=at('[data-table=daily][data-sort=date]');
    await sort.click();
    assert.match(await daily.first().innerText(),/^2026-12-14/);
    await sort.click();
    assert.match(await daily.first().innerText(),/^2026-12-01/);
    await sort.click();
    const costs=at('[data-table=plans][data-sort=cost]');
    for(let i=0;i<2;i++){
      await costs.click();
      assert.equal(await rows.last().getAttribute('data-ad-plan'),'8101/11009');
    }
    await costs.click();
    await at('[name=adPeriod]').selectOption('custom');
    await at('[data-ad-span="365"]').click();await ready();
    assert.equal(await daily.count(),365);
    await shot('year');
    await at('[name=start]').fill('2025-12-14');
    await at('[data-ad-range] button[type=submit]').click();
    assert.match(await at('[data-ad-error]').textContent(),/365/);
    await at('[name=start]').fill('2026-12-14');
    await at('[data-ad-range] button[type=submit]').click();await ready();
    assert.equal(await daily.count(),1);
    await at('[data-ad-tab=chart]').click();
    assert.equal(await at('.ad-plot circle').count(),3);
    await at('[name=adPeriod]').selectOption('14');await ready();
  });
  await t.test('Local account time, appearance changes, keyboard navigation and viewport isolation',async()=>{
    await choose('8103');
    assert.match(await work.innerText(),/2026-12-02 至 2026-12-15/);
    assert.equal(await metric('cost'),'7,173.72');
    assert.equal(await metric('orders'),'292');
    assert.equal(await rows.count(),4);
    await search.fill('花灯');
    const seen=calls.length;
    for(const [theme,density] of [['light','standard'],['dark','compact'],['system','standard']]){
      await at('#appearance [name=theme]').selectOption(theme);
      await at('#appearance [name=density]').selectOption(density);
      for(const width of [2560,1440,1280,1024,768,390,320]){
        await page.setViewportSize({width,height:820});
        await fit();
        const marker=await at('.ad-dots circle').first().boundingBox();
        assert.ok(marker.width>5&&Math.abs(marker.width-marker.height)<0.1);
        assert.equal(await search.inputValue(),'花灯');
        assert.equal(await rows.count(),1);
        if(width===390&&theme==='dark')await shot('mobile');
        if(width===1440&&theme==='dark')await shot('dark');
      }
    }
    assert.equal(calls.length,seen);
    await page.setViewportSize({width:1440,height:900});
    await choose('8104');
    assert.equal(await rows.count(),0);
    assert.match(await work.innerText(),/未独占授权/);
    await choose('8102');
    assert.equal(await rows.count(),4);
  });
  await exerciseAdBatch(t,{page,context,base,api,ready,at,calls,choose,fit,shot,intercept:f=>{adjustHook=f;}});
  await exerciseCenters(t,{page,base,at,ready,api,fit,shot,calls,intercept:f=>{centerHook=f;}});
  await t.test('Response order, invalid replies, retry and expired login',async()=>{
    let release;
    const lock=new Promise(resolve=>{release=resolve;});
    let intercepted;
    const hit=new Promise(resolve=>{intercepted=resolve;});
    hook=async(route,reply,input)=>{if(input.account==='8101'){intercepted();await lock;}};
    await at('[name=adAccount]').selectOption('8101');
    await hit;
    await choose('8103');
    const first=page.waitForResponse(r=>r.url().endsWith(api+'report'));
    release();await first;
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.equal(await metric('orders'),'292');
    hook=async route=>{await route.fulfill({status:200,json:{sample:true}});return true;};
    await at('[data-ad-reload]').click();
    await at('[data-ad-error]').filter({hasText:'报表不完整'}).waitFor();
    assert.equal(await rows.count(),0);
    hook=null;
    await at('[data-ad-reload]').click();await ready();
    assert.equal(await rows.count(),4);
  });
  await exerciseStudio(t,{page,context,base,api,ready,at,calls,choose,fit,shot,intercept:f=>{studioHook=f;},
    advance:ms=>{sampleNow+=ms;}});
  await exercisePostLink(t,{page,base,api,ready,at,calls,fit,shot});
  await exerciseRules(t,{page,base,api,ready,at,calls,choose,fit,shot,intercept:f=>{ruleHook=f;}});
  await connectionChecks();
  await t.test('Expired session discards sample views',async()=>{
    await context.clearCookies();
    await at('[data-ad-reload]').click();
    await at('#login').waitFor();
    assert.equal(await work.count(),0);
    assert.deepEqual(errors,[]);
  });
});
