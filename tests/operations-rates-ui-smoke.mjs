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
let overview,offline=false,sourceAt=now-minute,cache;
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
        if(cache)return route.fulfill({status:cache.status??200,json:cache});
        const rates={MXN:sourceAt<now?'0.3319':'0.335590289896'},fetchedAt={MXN:sourceAt};
        if(requests.at(-1)==='MXN,THB'){rates.THB=sourceAt<now?'0.1940':'0.196541266788';fetchedAt.THB=sourceAt;}
        return route.fulfill({json:{rates,fetchedAt,stale:[]}});
      }
      if(p==='/favicon.ico')return route.fulfill({status:204});
      const file=['/tk','/tk/shops','/tk/deposits','/tk/funds'].includes(p)?'index.html':{'/app.js':'web.js','/app.css':'web.css'}[p];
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
  const open=async (data,route='/tk/funds')=>{
    overview=data&&{healthEnabled:true,...data};
    await page.goto(origin+route);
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
  const note=pattern=>el('.money-note').filter({hasText:pattern}).first().waitFor();
  await note(/网页未能读取运营中心的汇率.*沿用上次报价/);
  assert.equal(await cards.first().innerText(),'¥2,318.24');
  const retry=page.waitForResponse(r=>r.url().includes('/finance/rates?')&&r.status()===503);
  await page.clock.fastForward(31_000);
  await retry;
  await page.clock.fastForward(9*minute);
  await note(/网页未能读取运营中心的汇率，保留原币金额/);
  assert.equal(await cards.first().innerText(),'—');
  assert.match(await el('.money-stores').innerText(),/6,400\.25 墨西哥比索/);
  offline=false;
  sourceAt=now+12*minute;
  await page.clock.fastForward(minute+1000);
  await el('.money-note').filter({hasText:/1 MXN ≈ 0\.33559029 元（行情时间 2026-12-21 14:30）/}).first().waitFor();
  assert.deepEqual((await cards.allInnerTexts()).slice(0,3),['¥2,344.40','¥4,059.61','¥3,137.91']);
  assert.ok(requests.slice(1).every(key=>key==='MXN,THB'));

  // The service clock is ahead of this computer. An initially empty cache
  // must recover without a manual refresh, even when the response is 200.
  const server=now+2*3600000,empty={rates:{},fetchedAt:{},stale:[],nextCheckMs:5000};
  cache={...empty,asOf:server,issue:'missing_cache'};
  await open({shops:[mx,th],referenceRates:true});
  await note(/还没有汇率缓存.*保留原币金额.*自动重试/);
  const before=requests.length;
  assert.equal(await cards.first().innerText(),'—');
  cache={asOf:server+5000,nextCheckMs:5000,rates:{MXN:'0.33557474894'},fetchedAt:{MXN:server},stale:[]};
  await page.clock.fastForward(5100);
  await cards.first().filter({hasText:'¥2,147.76'}).waitFor();
  assert.equal(requests.length,before+1);
  await note(/1 MXN ≈ 0\.33557475 元.*1 家店铺缺少摘要/);
  assert.doesNotMatch(await el('.money-note').first().innerText(),/自动重试/);

  // A successful, empty HTTP response must not replace a still-valid rate.
  cache={...empty,asOf:server+14*minute,issue:'limited',nextCheckMs:5*minute};
  await page.clock.fastForward(5100);
  await note(/限制了请求频率.*沿用上次报价/);
  assert.equal(await cards.first().innerText(),'¥2,147.76');
  await page.clock.fastForward(minute+1000);
  await cards.first().filter({hasText:'—'}).waitFor();
  await note(/保留原币金额/);
  assert.equal(requests.length,before+2);
  // Fetch after expiry even though the last reply suggested five minutes.
  cache={...empty,asOf:server+16*minute,issue:'network'};
  await page.clock.fastForward(31000);
  await note(/无法连接 fxapi\.app.*自动重试/);
  assert.equal(requests.length,before+3);
  cache={...empty,asOf:server+16*minute+5000,issue:'expired'};
  await page.clock.fastForward(5100);
  await note(/参考汇率已过期/);
  assert.equal(await cards.first().innerText(),'—');

  // An ahead-of-server client must still show a valid retained quote.
  const earlier=now-2*3600000;
  cache={...empty,asOf:earlier,issue:'timeout',rates:{MXN:'0.3319'},fetchedAt:{MXN:earlier-minute},stale:['MXN']};
  await open({shops:[mx,th],referenceRates:true});
  await note(/行情超时.*沿用上次报价/);
  assert.equal(await cards.first().innerText(),'¥2,124.24');
  cache={status:401};
  await page.clock.fastForward(5100);
  await el('#login-error').filter({hasText:'网页登录已失效'}).waitFor();
  assert.equal(await cards.count(),0);
  const signedOut=requests.length;
  await page.clock.fastForward(6*minute);
  assert.equal(requests.length,signedOut);
  assert.deepEqual(errors,[]);
  console.log('PASS rates: guest, empty, legacy, partial, filters, theme, recovery, cache issues, retry, skew, stale, expired and sign-out');

  // Keep the region constant. Old local failures and top-up records must not
  // affect the cross-border balance, and local funds are still available.
  const due=amount=>({observedAt:now-minute,value:{deposit_balance:amount,deposit_currency:'CNY',withdrawals:[],
    deposit_account:{opened:true,enough:false,margin_payable_amount:'5'}}});
  const shop=(name,sellerId,sellerType,deposit)=>{
    const s={...mx,name,sellerId,sellerType,summary:{...mx.summary,identity:{observedAt:now,value:{shop_status:2}},deposit}};
    return {...s,key:operationsShopKey(s)};
  };
  const local=[shop('本土甲','1011',2,{failedAt:now}),shop('本土乙','1012',2,due('999'))];
  const mixed={shops:[...local,shop('跨境丙','1013',1,due('123'))]};
  const checkLocal=async list=>{
    assert.equal(await list.count(),3);
    for(const {name} of local){
      const row=list.filter({hasText:name}),text=await row.innerText();
      assert.match(text,/本土店无需缴纳保证金/);
      assert.doesNotMatch(text,/读取失败|待补缴|未开户|999\.00/);
      assert.equal(await row.locator('[data-money-detail],[data-money-mark]').count(),0);
    }
    assert.match(await list.filter({hasText:'跨境丙'}).innerText(),/123\.00 人民币/);
  };
  await open(mixed,'/tk/deposits');
  await checkLocal(rows);
  assert.deepEqual((await cards.allInnerTexts()).slice(0,2),['¥123.00','1']);
  assert.match(await el('.money-stats').innerText(),/已同步 1 家/);
  assert.equal(await el('.money-summary tbody tr').count(),1);
  assert.match(await el('.money-summary tbody tr').innerText(),/人民币\s+1\s+123\.00/);
  await open(mixed,'/tk/shops');
  await checkLocal(el('.web-records tbody tr'));
  await open(mixed,'/tk');
  assert.match(await el('.overview-tasks .money-due').innerText(),/1 家店保证金要补缴/);
  assert.match(await el('.money-home tbody tr').innerText(),/人民币\s+123\.00/);
  assert.doesNotMatch(await el('#workspace').innerText(),/保证金读取失败|最近读取失败或不完整|保证金 1 家/);
  await el('.overview-tasks .money-due').click();
  await rows.filter({hasText:'跨境丙'}).waitFor();
  assert.equal(await rows.count(),1);
  await open({shops:local},'/tk');
  assert.equal(await el('.overview-tasks .money-due').count(),0);
  assert.match(await el('.money-home').innerText(),/本土店无需缴纳保证金/);
  await open({shops:[...local,shop('跨境丁','1014',1,{failedAt:now})]},'/tk');
  assert.match(await el('.money-home').innerText(),/1 家保证金读取失败/);
  assert.match(await el('.overview-sync').innerText(),/1 家最近读取失败或不完整/);
  await open({shops:local},'/tk/deposits');
  assert.equal(await rows.filter({hasText:'本土店无需缴纳保证金'}).count(),2);
  assert.equal(await el('.money-summary tbody tr').count(),0);
  await open({shops:local});
  assert.equal(await rows.count(),2);
  assert.match(await rows.first().innerText(),/6,400\.25 墨西哥比索/);
  const pending={...shop('待定戊','1015',undefined,due('987')),depositIssue:'seller_type'};
  const issues={shops:[pending,{...shop('跨境己','1016',1,{failedAt:now}),depositIssue:'denied'},
    {...shop('跨境庚','1017',1,{failedAt:now}),depositIssue:'request'},
    {...shop('跨境辛','1018',1,{failedAt:now}),depositIssue:'subject'}]};
  for(const route of ['/tk/deposits','/tk/shops']){
    await open(issues,route);
    const list=route==='/tk/deposits'?rows:el('.web-records tbody tr');
    const unknown=list.filter({hasText:'待定戊'});
    assert.match(await unknown.innerText(),/店铺类型待确认/);
    assert.doesNotMatch(await unknown.innerText(),/无需缴纳|读取失败|待补缴|987\.00/);
    assert.equal(await unknown.locator('[data-money-detail],[data-money-mark]').count(),0);
    assert.match(await list.filter({hasText:'跨境己'}).innerText(),/保证金权限不足/);
    assert.match(await list.filter({hasText:'跨境庚'}).innerText(),/保证金请求失败/);
    assert.match(await list.filter({hasText:'跨境辛'}).innerText(),/保证金账户主体未确认/);
    if(route==='/tk/deposits'){
      assert.deepEqual((await cards.allInnerTexts()).slice(0,2),['—','3']);
      await list.filter({hasText:'跨境己'}).locator('[data-money-detail]').click();
      await page.getByText('保证金权限不足，暂无可查看的记录。',{exact:true}).waitFor();
    }
  }
  await open(issues,'/tk');
  assert.equal(await el('.overview-tasks .money-due').count(),0);
  assert.match(await el('.overview-sync').innerText(),/3 家最近读取失败或不完整/);
  for(const reason of ['店铺类型待确认','保证金权限不足','保证金请求失败','保证金账户主体未确认'])
    assert.ok((await el('.money-home').innerText()).includes('1 家'+reason));
  await open(issues);
  assert.equal(await rows.filter({hasText:'6,400.25 墨西哥比索'}).count(),4);
  assert.doesNotMatch(await el('.money-stores').innerText(),/店铺类型待确认|保证金权限不足|保证金请求失败|保证金账户主体未确认/);
  assert.deepEqual(errors,[]);
  console.log('PASS deposits: local, cross-border, unconfirmed, denied, failed, historical readings, totals, due alerts and unaffected funds');
}finally{
  first.resolve();
  await browser.close();
}
