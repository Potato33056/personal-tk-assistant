// In-memory responses only. No listener, external quotes or seller sessions.
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
import {operationsShopKey} from '../src/operations-model.js';

const root=fileURLToPath(new URL('../',import.meta.url)),origin='http://127.0.0.1:18456';
const now=Date.parse('2026-12-21T06:18:00Z'),minute=60000;
const payment=(amount,currency,paid_at)=>({amount,currency,paid_at});
function site(region,funds){
  const shop={name:'模拟店 '+region,region,sellerId:region==='MX'?'1001':'1002',origin:'https://seller.invalid'};
  return {...shop,key:operationsShopKey(shop),summary:{funds:{observedAt:now-15*minute,
    value:{funds:{payouts_since:Date.UTC(2026,9,20),...funds}}}}};
}
const mx=site('MX',{statement:{currency:'MXN',settled_amount:'400.12',adjustment_amount:'0',paid_amount:'0',
  unsettled_amount:'6000.13'},payouts:[payment('12000.23','MXN',now-20*minute),payment('9350.42','MXN',Date.UTC(2026,10,12))]});
const th=site('TH',{statement_error:'incomplete',statement_issue:'unsettled_missing',
  payouts:[payment('32.45','CNY',Date.UTC(2026,9,23))]});
const errors=[],requests=[],first=Promise.withResolvers();
let overview,offline=false,sourceAt=now-minute;
const browser=await chromium.launch({executablePath:testChromeExecutable(path.join(root,'reports')),headless:true,
  args:['--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']});
try{
  const context=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'Asia/Shanghai',
    locale:'zh-CN',serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname;
    if(url.origin===origin&&req.method()==='GET'){
      if(p==='/api/v1/overview')return overview?route.fulfill({json:overview}):route.fulfill({status:401,json:{}});
      if(p==='/api/v1/finance/rates'){
        requests.push(url.searchParams.get('currencies'));
        if(requests.length===1)await first.promise;
        if(offline)return route.fulfill({status:503,json:{error:'模拟报价源暂不可用'}});
        const rates={MXN:sourceAt<now?'0.3319':'0.335590289896'},fetchedAt={MXN:sourceAt};
        if(requests.at(-1)==='MXN,THB'){rates.THB=sourceAt<now?'0.1940':'0.196541266788';fetchedAt.THB=sourceAt;}
        return route.fulfill({json:{rates,fetchedAt,stale:[]}});
      }
      if(p==='/favicon.ico')return route.fulfill({status:204});
      const file={'/tk/funds':'index.html','/app.js':'web.js','/app.css':'web.css'}[p];
      if(file||/^\/web-[\w-]+\.(css|js)$/.test(p))return route.fulfill({path:path.join(root,'operations-service',file||p)});
      if(/^\/(src\/|operations-|ui-)[\w-]+\.(css|js)$/.test(p))
        return route.fulfill({path:path.join(root,'src',path.basename(p))});
    }
    errors.push(req.method()+' '+url.href);
    return route.abort();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(7000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.clock.install({time:new Date(now)});
  const el=s=>page.locator(s),rows=el('.money-stores tbody tr'),cards=el('.money-stats strong');
  const open=async data=>{
    overview=data&&{healthEnabled:true,...data};
    await page.goto(origin+'/tk/funds');
    assert.deepEqual(errors,[]);
    await el('#workspace:not([aria-busy]) .web-title').waitFor({state:'attached'});
  };
  await open();
  await el('#guest-login').waitFor();
  await open({shops:[],referenceRates:true});
  await page.getByText('还没有绑定店铺',{exact:true}).waitFor();
  await open({shops:[mx,th]});
  assert.match(await el('.money-summary').innerText(),/没有汇率/);
  assert.deepEqual(requests,[]);

  await open({shops:[mx,th],referenceRates:true});
  await page.getByText(/正在读取 fxapi\.app/).first().waitFor();
  assert.equal(await cards.first().innerText(),'—');
  assert.match(await rows.filter({hasText:'模拟店 TH'}).innerText(),/32\.45 人民币.*未结算金额未返回/s);
  const currency=el('[data-money-filters] [name=currency]');
  await currency.selectOption('MXN');
  await el('#appearance [name=theme]').selectOption('dark');
  first.resolve();
  await el('.money-note').filter({hasText:/fxapi\.app.*1 MXN ≈ 0\.3319 元（行情时间 2026-12-21 14:17）/}).first().waitFor();
  assert.deepEqual((await cards.allInnerTexts()).slice(0,3),['¥2,124.24','¥3,982.88','¥3,103.40']);
  assert.match(await el('.money-stats').innerText(),/1 \/ 2 家店已同步/);
  assert.equal(await currency.inputValue(),'MXN');
  assert.equal(await rows.count(),1);
  assert.match(await rows.innerText(),/6,400\.25 墨西哥比索/);
  assert.equal(await el('html').getAttribute('data-xg-theme'),'dark');
  assert.deepEqual(requests,['MXN']);

  const recovered=site('TH',{statement:{currency:'THB',settled_amount:'1000',adjustment_amount:'0',paid_amount:'0',
    unsettled_amount:'0'},payouts:[payment('32.45','CNY',now-20*minute)]});
  await open({shops:[mx,recovered],referenceRates:true});
  await cards.first().filter({hasText:'¥2,318.24'}).waitFor();
  assert.equal(await cards.nth(1).innerText(),'¥4,015.33');
  assert.doesNotMatch(await el('.money-stores').innerText(),/未结算金额未返回/);
  assert.deepEqual(requests,['MXN','MXN,THB']);
  offline=true;
  // The source quote was already a minute old when the page received it.
  await page.clock.fastForward(4*minute+1000);
  await page.getByText(/沿用上次报价/).first().waitFor();
  assert.equal(requests.length,2);
  const failed=page.waitForResponse(r=>r.url().includes('/finance/rates?')&&r.status()===503);
  await page.clock.fastForward(minute+1000);
  await failed;
  assert.equal(await cards.first().innerText(),'¥2,318.24');
  const retry=page.waitForResponse(r=>r.url().includes('/finance/rates?')&&r.status()===503);
  await page.clock.fastForward(5*minute+1000);
  await retry;
  await page.clock.fastForward(4*minute);
  await page.getByText(/fxapi\.app 暂无可用参考汇率/).first().waitFor();
  assert.equal(requests.length,4);
  assert.equal(await cards.first().innerText(),'—');
  assert.match(await el('.money-stores').innerText(),/6,400\.25 墨西哥比索/);
  offline=false;
  sourceAt=now+12*minute;
  await page.clock.fastForward(minute+1000);
  await el('.money-note').filter({hasText:/1 MXN ≈ 0\.33559029 元（行情时间 2026-12-21 14:30）/}).first().waitFor();
  assert.deepEqual((await cards.allInnerTexts()).slice(0,3),['¥2,344.40','¥4,059.61','¥3,137.91']);
  assert.deepEqual(requests,['MXN',...Array(4).fill('MXN,THB')]);
  assert.deepEqual(errors,[]);
  console.log('PASS rates: guest, empty, legacy, partial, filters, theme, recovery, refresh, stale and expired');
}finally{
  first.resolve();
  await browser.close();
}
