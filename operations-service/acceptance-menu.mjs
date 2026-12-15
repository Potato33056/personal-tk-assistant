import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {chromium, testChromeExecutable} from '../tests/browser-runtime.mjs';
import {createOperationsService} from './server.mjs';
import {operationsShopKey} from '../src/operations-model.js';

// This is the Xinggui first-phase menu, independent of the application's route
// registry. A website session proves no third-party role or edition rights.
const menu = [
  ['/tk','数据大盘'], ['/tk/intro','功能介绍'], ['/tk/shops','店铺管理'],
  ['/tk/health','健康与评价'], ['/tk/deposits','保证金管理'], ['/tk/funds','在途资金'], ['/tk/violations','违规记录'],
  ['/tk/products','侵权商品'], ['/tk/keywords','侵权词库'], ['/tk/penalty-library','判罚库与品牌词'],
  ['/tk/selection','TK截流选品'],['/tk/ads','TikTok 广告'],['/tk/ads/rules','自动规则']
];
const origin = 'https://menu.invalid';
const overview = origin + '/api/v1/overview';

test('95: first-phase navigation and website login visibility', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  let now = Date.now();
  const account = {username:'menu-fixture',password:randomUUID()};
  const server = await createOperationsService({db, webOrigin:origin, ...account, now:()=>now});
  const browser = await chromium.launch({
    executablePath:testChromeExecutable(fileURLToPath(new URL('../reports/',import.meta.url))),
    headless:true,
    args:['--disable-extensions','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']
  });
  t.after(() => browser.close());
  const context = await browser.newContext({serviceWorkers:'block',locale:'zh-CN'});
  const errors = [];
  let detailReads = 0;
  // Run the actual shell, scripts and authenticated API in memory. No listener,
  // persistent profile, remote requests, or mock copy of the server's route list.
  await context.route('**/*',async route => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const read = method === 'GET' && (!url.pathname.startsWith('/api/') || request.url() === overview);
    if (url.origin !== origin || !(read || method === 'POST' && ['/api/v1/login','/api/v1/finance/details',
      '/api/v1/products','/api/v1/keywords/add','/api/v1/keywords/remove'].includes(url.pathname))) {
      errors.push(method + ' ' + url.pathname);
      return route.abort();
    }
    if (url.pathname === '/favicon.ico') return route.fulfill({status:204});
    if (url.pathname === '/api/v1/finance/details') detailReads++;
    const body = request.postDataBuffer();
    const req = Object.assign(Readable.from(body ? [body] : []), {
      method, url:url.pathname + url.search, headers:await request.allHeaders()
    });
    const response = await new Promise(resolve => {
      let status, headers;
      server.emit('request',req,{
        writeHead(code,values) { status = code; headers = values; },
        end(data) { resolve({status,headers,body:data}); }
      });
    });
    await route.fulfill(response);
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror',error => errors.push(error.message));
  const nav = page.getByRole('navigation',{name:'TK运营中心'});
  const login = page.locator('#login');
  const workspace = page.locator('#workspace');
  async function direct(path,status) {
    const [result, document] = await Promise.all([page.waitForResponse(overview),page.goto(origin+path)]);
    assert.equal(document.status(),200,path);
    assert.equal(result.status(),status,path);
  }
  async function signedOut() {
    await login.waitFor();
    assert.equal(await workspace.isVisible(),false);
    assert.equal(await workspace.innerHTML(),'');
    assert.equal(await page.locator('nav,dialog,[data-demo-guide],#session:visible').count(),0);
  }
  async function checkMenu(path) {
    await nav.waitFor();
    const links = await nav.locator('a:not([target])').evaluateAll(nodes => nodes.map(a=>[a.getAttribute('href'),a.textContent.trim()]));
    assert.deepEqual(links,menu);
    const external=nav.locator('a[target="_blank"]');
    assert.equal(await external.getAttribute('href'),'https://huopan.91jiguang.com/');
    assert.equal(await external.getAttribute('rel'),'noopener noreferrer');
    assert.deepEqual(await nav.locator('summary').allTextContents(),['店铺','风控','选品与货源','广告']);
    assert.equal(await nav.locator('[aria-current="page"]').getAttribute('href'),path);
    assert.equal(await nav.locator('[data-rail-fold]').count(),1);
    assert.equal(await workspace.locator('.web-title h2').innerText(),new Map(menu).get(path));
    assert.equal(await login.isVisible(),false);
  }

  await t.test('all public demo entries show isolated examples before a session exists',async () => {
    for (const [path] of menu) {
      await direct(path,401);
      await checkMenu(path);
      if(['/tk/ads','/tk/ads/rules','/tk/selection'].includes(path)) {
        await workspace.getByRole('button',{name:'立即登录'}).waitFor();
        assert.equal(await workspace.locator('[data-demo-guide],table,iframe').count(),0);
      } else await page.locator('[data-demo-guide]').waitFor();
      assert.equal(await page.locator('[data-shelf-site],#session:visible,[data-demo-refresh],[data-demo-toggle]').count(),0);
    }
    await page.locator('#guest-login').click();
    await signedOut();
  });
  await t.test('sign-in retains the deep link and each direct page marks only its own menu entry',async () => {
    await login.locator('[name=username]').fill(account.username);
    await login.locator('[name=password]').fill(account.password);
    await login.getByRole('button').click();
    await checkMenu('/tk/ads/rules');
    for (const [path] of menu) {
      await direct(path,200);
      await checkMenu(path);
      if(['/tk/ads','/tk/ads/rules','/tk/selection'].includes(path)){
        assert.match(await workspace.innerText(),/待接入|暂未接入/);
        assert.equal(await workspace.locator('table,iframe,button').count(),0);
      } else if(['/tk/keywords','/tk/penalty-library'].includes(path)){
        await page.locator('.catalog-empty').waitFor();
        assert.equal(await page.locator('[data-demo-toggle]').count(),0);
      } else await page.locator('[data-demo-toggle]').click();
      await checkMenu(path);
      assert.equal(await page.locator('[data-ops-shop]').count(),0);
    }
  });
  await t.test('169–171 personal terms use authenticated requests and never modify global terms',async()=>{
    await direct('/tk/keywords',200);
    await page.locator('[data-product=import]').click();
    const dialog=page.getByRole('dialog');
    await dialog.locator('textarea').fill('演示商标,测试理由\n演示商标,忽略重复\nTestWord\ntestword');
    await dialog.locator('[name=reason]').fill('临时测试');
    await dialog.locator('[type=submit]').click();
    await page.getByText('已新增 2 条。',{exact:true}).waitFor();
    await page.getByText('测试理由').waitFor();
    assert.equal(await page.locator('tbody tr').count(),2);
    await page.locator('[data-product=remove]').first().click();
    await dialog.locator('[type=submit]').click();
    await page.getByText('已删除 1 条。',{exact:true}).waitFor();
    await page.locator('[data-product=remove]').first().waitFor();
    assert.equal(await page.locator('tbody tr').count(),1);
  });
  await t.test('the shop menu scopes every link and disappears on a session expiry response',async () => {
    await direct('/tk/shops',200);
    const shop = page.locator('[data-ops-shop]').first();
    const key = await shop.getAttribute('data-ops-shop');
    await shop.click();
    const dialog = page.getByRole('dialog');
    const links = await dialog.locator('a').evaluateAll(nodes=>nodes.map(a=>[a.textContent.trim(),a.getAttribute('href')]));
    const query = '?' + new URLSearchParams({shop:key});
    assert.deepEqual(links,[['违规记录','/tk/violations'+query],['健康分与差评','/tk/health'+query],
      ['保证金管理','/tk/deposits'+query+'&withdraw=all'],['在途资金','/tk/funds'+query],['侵权商品','/tk/products'+query],['店铺管理','/tk/shops'+query]]);
    await dialog.getByRole('link',{name:'健康分与差评'}).click();
    await checkMenu('/tk/health');
    assert.equal(page.url(),origin+'/tk/health'+query);
    now += 86_400_000;
    const [expired] = await Promise.all([page.waitForResponse(overview),page.locator('#session [data-action=refresh]').click()]);
    assert.equal(expired.status(),401);
    await signedOut();
    assert.equal(page.url(),origin+'/tk/health');
    await page.goBack();
    await signedOut();
  });
  await t.test('130–154: the paired service returns private financial rows only on demand, never after expiry',async()=>{
    let credential;
    async function device(route, body) {
      const req=Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]),{
        method:'POST',url:'/api/v1/device/'+route,headers:credential?{authorization:'Bearer '+credential}:{}
      });
      return new Promise((resolve,reject)=>{
        let status;
        server.emit('request',req,{writeHead(code){status=code;},end(data){
          if(status!==200)reject(new Error(route+' status '+status));
          else resolve(JSON.parse(data));
        }});
      });
    }
    credential=(await device('login',{...account,browserId:randomUUID()})).credential;
    const shop={name:'模拟月结店',region:'TH',bindingKey:'123TH',sellerId:'9007199254740992999',origin:'https://seller-th.tiktok.com'};
    const key=operationsShopKey(shop);
    await device('shops/bind',{shop});
    const {sequence}=await device('summary/start',{shop,observedAt:now,financeVersion:1});
    const save=(group,value)=>device('summary/finish',{sequence,key,observedAt:now,group,value});
    await save('count',{count:0});
    await save('deposit',{deposit_balance:'51.2300',deposit_currency:'USD',
      deposit_account:{opened:true,margin_payable_amount:'100.0000',enough:false},
      deposit_flows:[{flow_id:'FL-9007199254740999999',flow_type:4,status:23,currency:'USD',quote_amount:'-99.0000'}],
      deposit_refunds:[{refund_id:'RF-9007199254740993888',currency:'USD',amount:'90.0000',create_time:now}]});
    await save('funds',{funds:{statement:{currency:'USD',settled_amount:'100.0000',adjustment_amount:'-5.0000',
      paid_amount:'70.0000',unsettled_amount:'20.0000'},payouts_since:now-70*86400000,
      payouts:[{payment_id:'P-9007199254740995555',currency:'CNY',amount:'76.9900',paid_at:now-2*86400000}]}});
    await direct('/tk/deposits?issue=due',401);
    await login.locator('[name=username]').fill(account.username);
    await login.locator('[name=password]').fill(account.password);
    await login.getByRole('button').click();
    const detail=page.locator('[data-money-detail]');
    await detail.waitFor();
    assert.match(await workspace.innerText(),/48\.77 美金/);
    assert.doesNotMatch(await workspace.innerText(),/演示汇率|RF-9|FL-9/);
    assert.equal(detailReads,0);
    await detail.click();
    const dialog=page.getByRole('dialog');
    await dialog.getByText('RF-9007199254740993888').waitFor();
    assert.match(await dialog.innerText(),/FL-9007199254740999999/);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    await direct('/tk/funds',200);
    await detail.waitFor();
    assert.match(await workspace.innerText(),/45\.00 美金/);
    assert.doesNotMatch(await workspace.innerText(),/P-9|演示汇率/);
    await detail.click();
    await page.getByText('P-9007199254740995555').waitFor();
    await detail.click();
    assert.equal(detailReads,2);
    now+=86400000;
    await detail.click();
    await signedOut();
    assert.equal(detailReads,3);
  });
  assert.deepEqual(errors,[]);
});
