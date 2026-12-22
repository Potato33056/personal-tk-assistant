import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {chromium, testChromeExecutable} from '../tests/browser-runtime.mjs';
import {createOperationsService} from './server.mjs';
import {operationsShopKey} from '../src/operations-model.js';
import {infringementKey} from '../src/operations-infringement-result.js';
import {previewLocalFiles} from '../tests/operations-publishing-music.mjs';

// Keep both menus independent of the application's route registry.
// A website session proves no third-party account or edition rights.
const guestMenu = [
  ['/tk','数据大盘'], ['/tk/intro','功能介绍'], ['/tk/shops','店铺管理'],
  ['/tk/health','健康与评价'], ['/tk/deposits','保证金管理'], ['/tk/funds','在途资金'], ['/tk/violations','违规记录'],
  ['/tk/products','侵权商品'], ['/tk/keywords','侵权词库'], ['/tk/penalty-library','判罚库与品牌词'],
  ['/tk/selection','星轨选品'],['/tk/ads','TikTok 广告'],['/tk/ads/rules','自动规则']
];
const signedInOnly = [['/tk/ads/publish','发布到 TikTok'],['/tk/ads/bc','商务中心']];
const menu = [...guestMenu,...signedInOnly];
const gated = path => path === '/tk/selection' || path.startsWith('/tk/ads');
const origin = 'https://menu.invalid';
const overview = origin + '/api/v1/overview';

test('95: website navigation before and after sign-in, with no third-party authorization', async t => {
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
  const errors = [], apiCalls = [], keywordImports = [];
  let detailReads = 0;
  // Run the actual shell, scripts and authenticated API in memory. No listener,
  // persistent profile, remote requests, or mock copy of the server's route list.
  const dispatch=async (route,service)=>{
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    if(url.protocol==='blob:'&&url.origin===origin)return route.continue();
    if (url.pathname.startsWith('/api/') || ['fetch','xhr'].includes(request.resourceType())) {
      apiCalls.push(method + ' ' + url.pathname);
    }
    const read = method === 'GET' && (!url.pathname.startsWith('/api/') || request.url() === overview);
    if (url.origin !== origin || !(read || method === 'POST' && ['/api/v1/login','/api/v1/finance/details',
      '/api/v1/products','/api/v1/keywords/add','/api/v1/keywords/remove','/api/v1/keywords/import'].includes(url.pathname))) {
      errors.push(method + ' ' + url.pathname);
      return route.abort();
    }
    if (url.pathname === '/favicon.ico') return route.fulfill({status:204});
    if (url.pathname === '/api/v1/finance/details') detailReads++;
    if (url.pathname === '/api/v1/keywords/import') keywordImports.push(request.postDataJSON());
    const body = request.postDataBuffer();
    const req = Object.assign(Readable.from(body ? [body] : []), {
      method, url:url.pathname + url.search, headers:await request.allHeaders()
    });
    const response = await new Promise(resolve => {
      let status, headers;
      service.emit('request',req,{
        writeHead(code,values) { status = code; headers = values; },
        end(data) { resolve({status,headers,body:data}); }
      });
    });
    await route.fulfill(response);
  };
  await context.route('**/*',route=>dispatch(route,server));
  if (context.routeWebSocket) await context.routeWebSocket('**/*', socket => {
    errors.push('Unexpected WebSocket');
    return socket.close();
  });
  const page = await context.newPage();
  context.on('page', opened => {if (opened !== page) errors.push('Unexpected new page');});
  page.setDefaultTimeout(8000);
  page.on('pageerror',error => errors.push(error.message));
  const nav = page.getByRole('navigation',{name:'TK运营中心'});
  const login = page.locator('#login');
  const workspace = page.locator('#workspace');
  const ads = workspace.locator('[data-ads-access]');
  const selection = workspace.locator('[data-selection]');
  async function direct(path,status) {
    // The expiry tests advance the service clock. Keep new readings current in the browser too.
    await page.clock.setFixedTime(new Date(now));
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
  async function signIn() {
    await login.locator('[name=username]').fill(account.username);
    await login.locator('[name=password]').fill(account.password);
    await login.getByRole('button').click();
    await nav.waitFor();
  }
  async function checkMenu(path,guest=false) {
    if(path==='/tk/intro'){
      const toggle=page.locator('[data-intro-menu]');
      await toggle.waitFor();
      if(await toggle.getAttribute('aria-expanded')==='false'){
        assert.equal(await nav.isVisible(),false);
        await toggle.click();
      }
    }
    await nav.waitFor();
    const expected = guest ? guestMenu : menu;
    const links = await nav.locator('a:not([target])').evaluateAll(nodes => nodes.map(a=>[a.getAttribute('href'),a.textContent.trim()]));
    assert.deepEqual(links,expected);
    assert.equal(await nav.locator('a[target]').count(),0);
    assert.deepEqual(await page.locator('#site-tools a').evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href'))),['/tk/intro']);
    assert.deepEqual(await nav.locator('summary').allTextContents(),['店铺','风控','选品与货源',guest?'广告':'广告与视频']);
    const adLinks = await nav.locator('details').last().locator('a').evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href')));
    assert.deepEqual(adLinks,expected.filter(([href])=>href.startsWith('/tk/ads')).map(([href])=>href));
    assert.equal(await nav.locator('a[href="/tk/ads"]').getAttribute('data-nav-badge'),guest?null:'内测');
    const active = await nav.locator('[aria-current="page"]').evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href')));
    assert.deepEqual(active,expected.some(([href])=>href===path) ? [path] : []);
    assert.equal(new URL(page.url()).pathname,path);
    assert.equal(await nav.locator('[data-rail-fold]').count(),1);
    assert.equal(await workspace.locator('.web-title h2').innerText(),new Map(menu).get(path));
    assert.equal(await login.isVisible(),false);
  }
  async function follow(path) {
    const link = nav.locator('a[href="' + path + '"]');
    if (!await link.isVisible()) {
      await nav.locator('details').filter({has:page.locator('a[href="' + path + '"]')}).locator('summary').click();
    }
    await link.click();
    await checkMenu(path);
  }
  async function guestGate() {
    await workspace.getByRole('button',{name:'立即登录',exact:true}).waitFor();
    assert.match(await workspace.innerText(),/登录星轨/);
    assert.equal(await workspace.locator('[data-demo-guide],table,iframe,input,form,a,button:not([data-login]),[data-selection],[data-ads-access]').count(),0);
    assert.equal(await page.locator('a[href^="/tk/ads/publish"],a[href^="/tk/ads/bc"]').count(),0);
  }
  async function emptyShops(tab) {
    const content=tab.locator('#workspace:not([aria-busy])');
    const guide=content.locator('[data-demo-guide]');
    await guide.getByText('还没有绑定店铺',{exact:true}).waitFor();
    assert.match(await guide.locator('p').innerText(),/首次.*同步当前店铺.*确认绑定.*自动同步/);
    assert.equal(await guide.locator('[data-demo-refresh]').isVisible(),true);
    assert.equal(await guide.locator('a[href="/tk/intro"]').innerText(),'看功能介绍');
    assert.doesNotMatch(await content.innerText(),/演示数据|查看我的店铺|演示汇率/);
    assert.equal(await content.locator('table,.overview-tile,[data-demo-toggle],[data-ops-shop],[data-ops-pending],[data-catalog-query]').count(),0);
    assert.equal(await content.locator('[data-money-export],[data-violation-export],[data-read-csv],[data-shelf-site]').count(),0);
  }
  async function noAdData() {
    await ads.waitFor();
    assert.equal(await workspace.locator('iframe,table,video,input[type=file],[data-ops-shop],[data-demo-guide]').count(),0);
    assert.equal(await page.locator('dialog[open],#plugin-login:visible').count(),0);
    assert.match(await ads.innerText(),/待接入/);
  }
  const publishPath = '/tk/ads/publish';
  const publishViews = [['发视频',''],['视频数据','?tab=data'],['账号','?tab=accounts']];
  async function checkPublish(tab) {
    await noAdData();
    const [title,suffix] = publishViews[tab];
    assert.equal(page.url(),origin+publishPath+suffix);
    const buttons = ads.locator('button[data-publish-tab]');
    assert.deepEqual(await buttons.evaluateAll(nodes=>nodes.map(b=>b.textContent.trim())),publishViews.map(([label])=>label));
    assert.equal(await ads.locator('[data-publish-tab][aria-pressed=true]').innerText(),title);
    assert.match(await ads.innerText(),tab===2 ? /还没有连 TikTok 账号/ : /先连接你的 TikTok 账号/);
    assert.equal(await ads.getByRole('button',{name:'连接 TikTok 账号',exact:true}).isDisabled(),true);
  }
  async function checkAdAccount() {
    await noAdData();
    assert.match(await ads.innerText(),/还没有连接广告账户/);
    assert.equal(await ads.getByRole('button',{name:'连接广告账户',exact:true}).isDisabled(),true);
  }

  await t.test('86: explicit installation site opens only on request in a separate tab, before and after sign-in',async()=>{
    const pluginSite='https://install.invalid/browser/setup&guide';
    const configured=await createOperationsService({db,webOrigin:origin,now:()=>now,pluginSite});
    const isolated=await browser.newContext({serviceWorkers:'block',locale:'zh-CN',acceptDownloads:false,
      viewport:{width:390,height:760},hasTouch:true});
    const visits=[];
    try {
      await isolated.route('**/*',async route=>{
        const request=route.request();
        if(request.url()!==pluginSite)return dispatch(route,configured);
        const headers=await request.allHeaders();
        visits.push([request.method(),request.resourceType(),headers.cookie,headers.authorization,headers.referer]);
        await route.fulfill({status:200,contentType:'text/html',body:'<h1>Local installation fixture</h1>'});
      });
      const home=await isolated.newPage();
      home.setDefaultTimeout(8000);
      home.on('pageerror',error=>errors.push(error.message));
      await home.addInitScript(()=>localStorage.setItem('pluginSite','https://other.invalid/'));
      await home.goto(origin+'/tk/deposits?closed=no&pluginSite=https://other.invalid/');
      const download=home.getByRole('button',{name:'下载插件',exact:true});
      const visit=async(action,expected)=>{
        await download.waitFor();
        assert.equal(await download.isEnabled(),true);
        assert.equal(visits.length,expected-1);
        const before=apiCalls.length,entry=home.url();
        const [opened]=await Promise.all([isolated.waitForEvent('page',{timeout:8000}),action()]);
        await opened.getByRole('heading',{name:'Local installation fixture'}).waitFor({timeout:8000});
        assert.equal(opened.url(),pluginSite);
        assert.deepEqual(await opened.evaluate(()=>[window.opener===null,document.referrer]),[true,'']);
        assert.equal(visits.length,expected);
        assert.deepEqual(visits.at(-1),['GET','document',undefined,undefined,undefined]);
        assert.equal(apiCalls.length,before);
        assert.equal(home.url(),entry);
        assert.equal(isolated.pages().length,2);
        await opened.close();
      };
      await visit(()=>download.tap(),1);
      await home.locator('#guest-login').click();
      await home.locator('#login [name=username]').fill(account.username);
      await home.locator('#login [name=password]').fill(account.password);
      await home.locator('#login button').click();
      await emptyShops(home);
      await home.setViewportSize({width:1440,height:900});
      await home.locator('#appearance [name=theme]').selectOption('dark');
      await home.locator('#appearance [name=density]').selectOption('compact');
      await visit(()=>download.press('Enter'),2);
      await home.reload();
      await emptyShops(home);
      await visit(()=>download.click(),3);
      await home.goto(origin+'/tk/ads');
      await home.locator('[data-ads-access]').waitFor();
      assert.equal(await download.count(),0);
      assert.equal(visits.length,3);
    }finally{await isolated.close();}
  });
  await t.test('all public demo entries show isolated examples before a session exists',async () => {
    for (const [path] of guestMenu) {
      const before = apiCalls.length;
      await direct(path,401);
      await checkMenu(path,true);
      if(gated(path)) await guestGate();
      else {
        await page.locator('[data-demo-guide]').waitFor();
        await workspace.getByText('这是演示数据',{exact:true}).waitFor();
        if(path==='/tk/products') await workspace.locator('.catalog-table').waitFor();
        if(path==='/tk/intro') await workspace.locator('.intro-world').waitFor();
        assert.equal(await page.getByRole('button',{name:'下载插件',exact:true}).isDisabled(),true);
      }
      assert.equal(await page.locator('[data-shelf-site],#session:visible,[data-demo-refresh],[data-demo-toggle]').count(),0);
      assert.deepEqual(apiCalls.slice(before),['GET /api/v1/overview'],path);
    }
    await page.locator('#guest-login').click();
    await signedOut();
  });
  await t.test('sign-in retains the deep link and each direct page marks only its own menu entry',async () => {
    await signIn();
    await checkMenu('/tk/ads/rules');
    for (const [path] of menu) {
      const before = apiCalls.length;
      await direct(path,200);
      await checkMenu(path);
      if(gated(path)){
        await (path==='/tk/selection'?selection:ads).waitFor();
        assert.equal(await workspace.locator('[data-demo-guide],[data-login],iframe').count(),0);
        assert.deepEqual(apiCalls.slice(before),['GET /api/v1/overview'],path);
      } else if(['/tk/keywords','/tk/penalty-library'].includes(path)){
        await page.locator('.catalog-empty').waitFor();
        assert.equal(await page.locator('[data-demo-toggle]').count(),0);
      } else if(path==='/tk/intro'){
        assert.equal(await workspace.locator('.web-intro ol li').count(),3);
        assert.equal(await workspace.locator('.web-intro a[href="/tk/health"],.web-intro a[href="/tk/violations"]').count(),2);
        assert.equal(await workspace.locator('.intro-world,[data-example],[data-demo-toggle]').count(),0);
        assert.doesNotMatch(await workspace.innerText(),/演示数据|数据大盘示例/);
      } else await emptyShops(page);
      await checkMenu(path);
      assert.equal(await page.locator('[data-ops-shop]').count(),0);
    }
  });
  await t.test('86: the unbound products page keeps binding guidance after refresh without querying a catalog',async()=>{
    const before=apiCalls.length;
    await direct('/tk/products',200);
    await emptyShops(page);
    await Promise.all([page.waitForResponse(overview),workspace.locator('[data-demo-refresh]').press('Enter')]);
    await emptyShops(page);
    assert.deepEqual(apiCalls.slice(before),['GET /api/v1/overview','GET /api/v1/overview']);
  });
  await t.test('93/142/153: guest CSV guides keep filters and sign-in removes sample data and exports',async()=>{
    const isolated=await browser.newContext({serviceWorkers:'block',locale:'zh-CN',acceptDownloads:false,
      viewport:{width:320,height:610},hasTouch:true});
    try {
      await isolated.route('**/*',route=>dispatch(route,server));
      const sample=await isolated.newPage();
      sample.setDefaultTimeout(8000);
      sample.on('pageerror',error=>errors.push(error.message));
      sample.on('download',()=>errors.push('Unexpected export from demo'));
      const paths=['/tk/violations?kind=severe','/tk/deposits?withdraw=part','/tk/funds?shop=demo-TH'];
      const csv=sample.getByRole('button',{name:'导出 CSV',exact:true});
      const guide=sample.getByRole('dialog',{name:'导出 CSV'});
      for(const touch of [true,false]){
        if(!touch){
          await sample.setViewportSize({width:1440,height:900});
          await sample.locator('#appearance [name=theme]').selectOption('dark');
          await sample.locator('#appearance [name=density]').selectOption('compact');
        }
        for(const path of paths) {
          await sample.goto(origin+path);
          await csv.waitFor();
          const rows=sample.locator('.web-records tbody,.money-stores tbody');
          const before=apiCalls.length, applied=await rows.innerText();
          if(touch)await csv.tap(); else await csv.press('Enter');
          await guide.waitFor();
          assert.match(await guide.innerText(),/演示数据仅供查看，未生成文件/);
          assert.equal(await guide.locator('[data-login]').count(),1);
          assert.equal(await guide.locator('[data-plugin-site]').count(),0);
          assert.ok(await guide.evaluate(d=>[d,d.querySelector('.web-content')].every(el=>el.scrollWidth<=el.clientWidth+1)));
          if(touch)await guide.getByText('先看看').tap();else await sample.keyboard.press('Escape');
          await guide.waitFor({state:'hidden'});
          await sample.locator('.web-pages button[aria-haspopup=dialog]:focus').waitFor();
          assert.equal(sample.url(),origin+path);
          assert.equal(await rows.innerText(),applied);
          assert.equal(apiCalls.length,before);
        }
      }
      await csv.click();
      await guide.getByRole('button',{name:'登录星轨'}).click();
      await sample.locator('#login [name=username]:focus').waitFor();
      await sample.locator('#login [name=username]').fill(account.username);
      await sample.locator('#login [name=password]').fill(account.password);
      await sample.locator('#login button').click();
      await emptyShops(sample);
      assert.equal(sample.url(),origin+'/tk/funds');
      await sample.setViewportSize({width:320,height:610});
      for(const path of paths) {
        const before=apiCalls.length;
        await sample.goto(origin+path);
        await emptyShops(sample);
        assert.equal(await csv.count(),0);
        assert.equal(await sample.locator('[data-plugin-site]').isDisabled(),true);
        assert.ok(await sample.locator('[data-demo-guide]').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        assert.deepEqual(apiCalls.slice(before),['GET /api/v1/overview']);
      }
      assert.equal(isolated.pages().length,1);
    }finally{await isolated.close();}
  });
  await t.test('205: direct links to signed-in pages keep the guest menu and survive website sign-in',async()=>{
    for (const [path] of signedInOnly) {
      await context.clearCookies();
      const target = path===publishPath ? path+'?tab=data' : path;
      const before = apiCalls.length;
      await direct(target,401);
      await checkMenu(path,true);
      await guestGate();
      await workspace.getByRole('button',{name:'立即登录'}).click();
      await signedOut();
      assert.equal(page.url(),origin+target);
      await signIn();
      await checkMenu(path);
      assert.equal(page.url(),origin+target);
      await noAdData();
      if (path===publishPath) await checkPublish(1);
      assert.deepEqual(apiCalls.slice(before),['GET /api/v1/overview','POST /api/v1/login','GET /api/v1/overview']);
    }
  });
  await t.test('182/185/190/194: switching ad, rule, publishing and business pages never connects third-party accounts',async()=>{
    const before = apiCalls.length;
    await follow('/tk/ads');
    await checkAdAccount();
    await follow('/tk/ads/rules');
    await noAdData();
    assert.match(await ads.innerText(),/还没有连接广告账户/);
    const connect = ads.getByRole('link',{name:'去连接广告账户',exact:true});
    assert.equal(await connect.getAttribute('href'),'/tk/ads');
    assert.equal(await connect.getAttribute('target'),null);
    await connect.click();
    await checkMenu('/tk/ads');
    await checkAdAccount();
    await follow(publishPath);
    await checkPublish(0);
    await previewLocalFiles(page);
    for (const tab of [1,2,0]) {
      await ads.locator('button[data-publish-tab]').nth(tab).click();
      await checkPublish(tab);
    }
    await page.goBack();
    await checkPublish(2);
    await page.goForward();
    await checkPublish(0);
    await follow('/tk/ads/bc');
    await noAdData();
    assert.match(await ads.innerText(),/先在「TikTok 广告」里连接广告户/);
    await ads.getByRole('button',{name:'刷新',exact:true}).click();
    await noAdData();
    assert.match(await ads.locator('[data-bc-status]').innerText(),/尚未连接广告户/);
    await ads.getByRole('button',{name:'去连接广告户',exact:true}).click();
    await checkMenu('/tk/ads');
    await checkAdAccount();
    assert.deepEqual(apiCalls.slice(before),[]);
    assert.deepEqual(errors,[]);
    await direct(publishPath+'?tab=accounts',200);
    await checkMenu(publishPath);
    await checkPublish(2);
    assert.deepEqual(apiCalls.slice(before),['GET /api/v1/overview']);
  });
  await t.test('175–179: site, local filters, appearance, sort and reset leave the empty ranking offline',async()=>{
    const before = apiCalls.length;
    await follow('/tk/selection');
    await selection.waitFor();
    const sites = selection.locator('input[name=country]');
    assert.deepEqual(await sites.evaluateAll(nodes=>nodes.map(node=>node.value)),['US','JP','TH','SG','MY','PH','VN','MX','GB']);
    const fields = {keyword:'手机壳',shop:'选品模拟店',minPrice:'3.5',maxPrice:'18',minSales:'20',maxSales:'100'};
    const input = name => selection.locator('[name="'+name+'"]');
    const category = input('category');
    const pageSize = input('pageSize');
    const switches = selection.locator('input[role=switch]');
    assert.deepEqual(await switches.evaluateAll(nodes=>nodes.map(node=>node.name)),['favorite','whiteLabel','inStock']);
    const state = async () => ({
      country:await selection.locator('input[name=country]:checked').inputValue(),
      pageSize:await pageSize.inputValue(),
      fields:await selection.evaluate((form,names)=>Object.fromEntries(names.map(name=>[name,form.elements[name].value])),Object.keys(fields)),
      switches:await switches.evaluateAll(nodes=>nodes.map(node=>node.checked)),
      sort:await selection.locator('th[aria-sort]').evaluateAll(nodes=>nodes.map(th=>[
        th.querySelector('[data-selection-sort]').dataset.selectionSort,th.getAttribute('aria-sort')]))
    });
    const initial = {country:'TH',pageSize:'10',fields:Object.fromEntries(Object.keys(fields).map(key=>[key,''])),
      switches:[false,false,false],sort:[['sales','descending']]};
    assert.deepEqual(await state(),initial);
    assert.deepEqual(await pageSize.locator('option').evaluateAll(nodes=>nodes.map(node=>node.value)),['10','20']);
    await category.click();
    const choices = selection.locator('[data-selection-categories]');
    await choices.waitFor();
    const labels = choices.locator('input[type=checkbox][name=categoryLabel]');
    assert.equal(await labels.count(),28);
    const search = choices.locator('[data-selection-category-search]');
    const choice=name=>choices.getByRole('checkbox',{name,exact:true});
    const toggle=name=>choices.getByRole('button',{name,exact:true}).click();
    await toggle('展开家居用品');
    await toggle('展开家居收纳');
    await choice('家居收纳').check();
    assert.equal(await choice('家居用品').evaluate(n=>n.indeterminate),true);
    assert.equal(await choice('收纳篮').isChecked(),true);
    assert.equal(await category.innerText(),'收纳盒 + 6');
    await search.fill('收纳盒');
    assert.equal(await labels.count(),6);
    await choice('收纳盒').uncheck();
    assert.equal(await search.inputValue(),'');
    assert.equal(await choice('家居收纳').evaluate(n=>n.indeterminate),true);
    assert.equal(await category.innerText(),'收纳篮 + 5');
    assert.ok(await choice('收纳盒').evaluate(n=>n===document.activeElement));
    await search.fill('割草机');
    assert.equal(await choice('割草机').count(),2);
    await choice('割草机').last().check();
    await search.fill('割草机');
    assert.deepEqual(await choice('割草机').evaluateAll(nodes=>nodes.map(n=>n.checked)),[false,true]);
    await page.keyboard.press('Escape');
    await choices.waitFor({state:'hidden'});
    assert.ok(await category.evaluate(n=>n===document.activeElement));
    assert.equal(await category.innerText(),'收纳篮 + 6');
    assert.equal(await selection.locator('[data-selection-export]').isDisabled(),true);
    assert.equal(await selection.locator('tbody tr').count(),0);
    for (const site of await sites.all()) {
      await site.check();
      assert.equal(await site.isChecked(),true);
      await category.click();
      await choices.waitFor();
      assert.equal(await category.innerText(),'请选择');
      assert.equal(await search.inputValue(),'');
      assert.equal(await labels.count(),28);
      assert.equal(await choices.locator('input:indeterminate').count(),0);
      assert.equal(await selection.locator('[name=categoryLabel]:checked').count(),0);
      await search.fill('收纳盒');
      await choice('收纳盒').check();
      assert.equal(await category.innerText(),'收纳盒');
      await choice('收纳盒').uncheck();
      await page.keyboard.press('Escape');
      await choices.waitFor({state:'hidden'});
    }
    await pageSize.selectOption('20');
    for (const [name,value] of Object.entries(fields)) await input(name).fill(value);
    for (const toggle of await switches.all()) await toggle.check();
    assert.deepEqual((await state()).sort,[['growth','descending']]);
    await selection.locator('[data-selection-sort=sales]').click();
    assert.deepEqual((await state()).sort,[['sales','descending']]);
    await selection.locator('[data-selection-sort=sales]').click();
    const entered = {country:'GB',pageSize:'20',fields,switches:[true,true,true],sort:[['sales','ascending']]};
    assert.deepEqual(await state(),entered);
    for (const [theme,density] of [['dark','compact'],['system','standard'],['light','standard']]) {
      await page.locator('#appearance [name=theme]').selectOption(theme);
      await page.locator('#appearance [name=density]').selectOption(density);
      assert.deepEqual(await state(),entered);
    }
    await selection.locator('[type=submit]').click();
    assert.match(await selection.getByRole('status').innerText(),/尚未配置自备选品清单.*未发送查询/);
    assert.equal(await selection.locator('a,iframe,img').count(),0);
    assert.deepEqual(await state(),entered);
    assert.equal(await selection.locator('tbody tr').count(),0);
    assert.equal(await selection.locator('[data-selection-export]').isDisabled(),true);
    assert.equal(await selection.locator('[data-selection-sort=growth]').isDisabled(),true);
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(history.state)),/手机壳|选品模拟店/);
    await follow('/tk/ads');
    await checkAdAccount();
    await page.goBack();
    await checkMenu('/tk/selection');
    assert.deepEqual(await state(),entered);
    await selection.locator('[data-selection-sort=price]').click();
    assert.deepEqual((await state()).sort,[['price','descending']]);
    await selection.locator('[type=reset]').click();
    assert.deepEqual(await state(),initial);
    await input('keyword').fill('仅先前这次选品');
    await follow('/tk/ads');
    await follow('/tk/selection');
    assert.deepEqual(await state(),initial);
    assert.equal(page.url(),origin+'/tk/selection');
    assert.deepEqual(apiCalls.slice(before),[]);
    assert.deepEqual(errors,[]);
  });
  async function closeImport(saved){
    const form=page.getByRole('dialog').locator('.word-form');
    await form.getByRole('region',{name:'导入结果'}).filter({hasText:'成功 '+saved+' 条'}).waitFor();
    assert.equal(await form.locator('textarea').inputValue(),'');
    assert.equal(await form.locator('[type=submit]').isDisabled(),true);
    await form.getByRole('button',{name:'关闭',exact:true}).click();
  }
  await t.test('169–171 personal terms use authenticated requests and never modify global terms',async()=>{
    await direct('/tk/keywords',200);
    await page.locator('[data-product=import]').click();
    const dialog=page.getByRole('dialog');
    await dialog.locator('textarea').fill('演示商标,测试理由\n演示商标,忽略重复\nTestWord\ntestword');
    await dialog.locator('[name=reason]').fill('临时测试');
    await dialog.locator('[type=submit]').click();
    await closeImport(2);
    await page.getByText('已新增 2 条。',{exact:true}).waitFor();
    await page.getByText('测试理由').waitFor();
    assert.deepEqual(keywordImports,[{rows:[
      {keyword:'演示商标',violationReason:'测试理由'},{keyword:'TestWord',violationReason:'临时测试'}
    ]}]);
    assert.equal(await page.locator('tbody tr').count(),2);
    await page.locator('[data-product=remove]').first().click();
    await dialog.locator('[type=submit]').click();
    await page.getByText('已删除 1 条。',{exact:true}).waitFor();
    await page.locator('[data-product=remove]').first().waitFor();
    assert.equal(await page.locator('tbody tr').count(),1);
  });
  await t.test('169–170: the owner can create and withdraw an effective service word without waiting for review',async()=>{
    await page.locator('[data-product=add]').click();
    const dialog=page.getByRole('dialog');
    await dialog.locator('[name=keyword]').fill('本地全局样词');
    await dialog.locator('[name=serviceWord]').check();
    assert.equal(await dialog.locator('header h2').innerText(),'新增星轨全局词');
    await dialog.locator('[type=submit]').click();
    const row=page.locator('tbody tr').filter({hasText:'本地全局样词'});
    await row.getByText('星轨全局',{exact:true}).waitFor();
    assert.match(await row.innerText(),/已生效/);
    await row.locator('[data-product=remove]').click();
    await dialog.getByText('删除星轨全局词',{exact:true}).waitFor();
    await dialog.locator('[type=submit]').click();
    await row.waitFor({state:'detached'});
    await page.locator('[data-product=remove]').first().waitFor();
    assert.equal(await page.locator('tbody tr').count(),1);
  });
  await t.test('170: GBK, header and quoted preview reflect the current local draft in both themes',async()=>{
    const before=apiCalls.length,viewport=page.viewportSize();
    const dialog=page.getByRole('dialog'),box=dialog.locator('textarea');
    const preview=dialog.getByRole('region',{name:'导入预览'});
    const submit=dialog.locator('[type=submit]');
    try{
      for(const [theme,density,width] of [['dark','compact',390],['light','standard',1440]]){
        await page.locator('#appearance [name=theme]').selectOption(theme);
        await page.locator('#appearance [name=density]').selectOption(density);
        await page.setViewportSize({width,height:820});
        await page.locator('[data-product=import]').click();
        await dialog.locator('input[type=file]').setInputFiles({
          name:'分国词库.csv',mimeType:'text/csv',buffer:Buffer.from('d6d0cec42cb2e2cad4','hex')
        });
        await preview.getByText('中文',{exact:true}).waitFor();
        assert.equal(await box.inputValue(),'中文,测试');
        assert.equal(await preview.locator('li span').innerText(),'测试');
        await box.fill('关键词,原因\n#本周');
        assert.equal(await submit.isDisabled(),true);
        await box.fill('关键词,原因\n#本周\n"红杉,  海岸"；"名称,需复核"\n"红杉, 海岸"｜重复\n<em>样例</em>,<img src=no>\n溪流');
        await dialog.locator('input[name=reason]').fill('默认原因');
        assert.equal(await preview.locator('li').count(),3);
        assert.equal(await preview.locator('img,em').count(),0);
        assert.equal(await preview.locator('li span').last().innerText(),'默认原因');
        assert.equal(await preview.locator('li span').first().innerText(),'名称,需复核');
        assert.match(await preview.innerText(),/将导入 3 条.*合并 1 行重复词.*跳过 2 行/);
        assert.equal(await submit.innerText(),'导入 3 条');
        await box.fill('关键词,原因\n#本周\n"红杉, 海岸"；"名称,需复核"\n"红杉, 海岸"｜重复\n飞鸟｜包装图案\n溪流\n星河，商品授权');
        await preview.scrollIntoViewIfNeeded();
        assert.equal(await preview.locator('li').count(),4);
        assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
        await dialog.screenshot({path:fileURLToPath(new URL('../reports/operations-keywords/import-'+theme+'.png',import.meta.url))});
        await dialog.getByRole('button',{name:'取消',exact:true}).click();
        await dialog.waitFor({state:'hidden'});
      }
    }finally{await page.setViewportSize(viewport);}
    assert.deepEqual(apiCalls.slice(before),[]);
  });
  await t.test('169–171: file previews are editable, local until submission and deduplicated before one batch write', async()=>{
    const dialog = page.getByRole('dialog');
    const file = dialog.locator('input[type=file]');
    const draft = dialog.locator('textarea[name=keyword]');
    const reason = dialog.locator('input[name=reason]');
    const submit = dialog.locator('[type=submit]');
    async function loadFile(name,mimeType,text) {
      await file.setInputFiles({name,mimeType,buffer:Buffer.from(text)});
      await page.waitForFunction(value=>document.querySelector('dialog textarea[name=keyword]')?.value===value,text);
      assert.equal(await draft.isEditable(),true);
      assert.equal(await submit.isEnabled(),true);
    }
    async function rejectFile(name,buffer) {
      const previous = await draft.inputValue();
      await file.setInputFiles({name,mimeType:'text/plain',buffer});
      await page.waitForFunction(()=>document.querySelector('dialog textarea[name=keyword]')?.readOnly===false);
      assert.equal(await draft.inputValue(),previous);
      assert.equal(await submit.isDisabled(),true);
      assert.match(await dialog.getByRole('status').innerText(),/\S/);
    }
    const before = apiCalls.length;
    await page.locator('[data-product=import]').click();
    assert.equal(await file.getAttribute('accept'),'.txt,.csv,text/plain,text/csv');
    assert.equal(await file.getAttribute('multiple'),null);
    assert.equal(await submit.isDisabled(),true);
    await draft.fill('   \n  ');
    await reason.fill('模拟原因');
    assert.equal(await submit.isDisabled(),true);
    await draft.clear();
    await loadFile('取消导入.txt','text/plain','取消导入词,不可入库');
    await rejectFile('编码错误.txt',Buffer.from([0xc3,0x28]));
    await reason.fill('只改默认原因');
    assert.equal(await submit.isDisabled(),true);
    await draft.fill('取消导入词,手动修订');
    assert.equal(await submit.isEnabled(),true);
    await rejectFile('格式错误.bin',Buffer.from('不应覆盖上份内容'));
    await loadFile('重新读取.txt','text/plain','取消导入词,重新读入');
    await dialog.getByRole('button',{name:'取消',exact:true}).click();
    await dialog.waitFor({state:'hidden'});
    assert.deepEqual(apiCalls.slice(before),[]);
    await direct('/tk/keywords',200);
    await page.locator('[data-product=remove]').first().waitFor();
    assert.equal(await page.locator('tbody tr').count(),1);
    assert.doesNotMatch(await workspace.innerText(),/取消导入词/);

    const start = apiCalls.length, reports = keywordImports.length;
    await page.locator('[data-product=import]').click();
    const text = '文件示例｜编辑前,保留逗号\nFileWord,文件原因｜保留竖线\nfileword,忽略重复\n默认原因词';
    await loadFile('批量导入.csv','text/csv',text);
    const viewport=page.viewportSize();
    try{
      for(const width of [320,390,768]){
        await page.setViewportSize({width,height:700});
        assert.ok(await dialog.evaluate(panel=>{
          const rect=panel.getBoundingClientRect();
          return rect.left>=0 && rect.right<=innerWidth && panel.scrollWidth<=panel.clientWidth+1 &&
            panel.querySelector('form').scrollWidth<=panel.querySelector('form').clientWidth+1;
        }),'导入窗口不应横向溢出 '+width);
        assert.equal(await draft.inputValue(),text);
      }
    }finally{
      await page.setViewportSize(viewport);
    }
    await draft.fill(text.replace('编辑前','编辑后'));
    await reason.fill('模拟默认原因');
    assert.deepEqual(apiCalls.slice(start),[]);
    await submit.click();
    await closeImport(3);
    await page.getByText('已新增 3 条。',{exact:true}).waitFor();
    await page.getByText('编辑后,保留逗号',{exact:true}).waitFor();
    assert.equal(await page.locator('tbody tr').count(),4);
    assert.doesNotMatch(await workspace.innerText(),/编辑前|忽略重复|取消导入词/);
    assert.deepEqual(keywordImports.slice(reports),[{rows:[
      {keyword:'文件示例',violationReason:'编辑后,保留逗号'},
      {keyword:'FileWord',violationReason:'文件原因｜保留竖线'},
      {keyword:'默认原因词',violationReason:'模拟默认原因'}
    ]}]);
    assert.deepEqual(apiCalls.slice(start).filter(call=>call.startsWith('POST /api/v1/keywords/')),['POST /api/v1/keywords/import']);
  });
  await t.test('170: stored duplicates are counted by the service and the import confirmation stays on its own page',async()=>{
    const dialog = page.getByRole('dialog');
    const prior = keywordImports.length;
    const original = page.getByText('文件原因｜保留竖线',{exact:true});
    await original.waitFor();
    await page.locator('[data-product=import]').click();
    await dialog.locator('textarea[name=keyword]').fill('FileWord｜不能覆盖\nfileword,同文件重复\n新增示例词,新增原因');
    await dialog.locator('[type=submit]').click();
    const message = '已新增 1 条，重复 1 条已跳过。';
    await closeImport(1);
    await page.getByText(message,{exact:true}).waitFor();
    await page.getByText('新增原因',{exact:true}).waitFor();
    assert.deepEqual(keywordImports.slice(prior),[{rows:[
      {keyword:'FileWord',violationReason:'不能覆盖'},{keyword:'新增示例词',violationReason:'新增原因'}
    ]}]);
    assert.equal(await original.count(),1);
    assert.equal(await page.locator('tbody tr').count(),5);
    assert.doesNotMatch(await workspace.innerText(),/不能覆盖|同文件重复/);
    await follow('/tk/ads');
    await checkAdAccount();
    assert.equal(await page.getByText(message,{exact:true}).count(),0);
    await page.goBack();
    await checkMenu('/tk/keywords');
    await original.waitFor();
    assert.equal(await page.getByText(message,{exact:true}).count(),0);
    assert.equal(keywordImports.length,prior+1);
  });
  await t.test('170: only confirmed rejections have inline reasons and can be edited',async()=>{
    const url=origin+'/api/v1/keywords/import';
    const dialog=page.getByRole('dialog'),draft=dialog.locator('textarea');
    let calls=0;
    const intercept=route=>{
      calls++;
      const rows=route.request().postDataJSON().rows;
      return route.fulfill({json:{success_count:rows.length-1,failed_count:1,
        failed_items:[{keyword:rows[0].keyword,reason:'<b>模拟原因</b>'}]}});
    };
    await page.route(url,intercept);
    try{
      await page.locator('[data-product=import]').click();
      await draft.fill('测试词一');
      await dialog.locator('[type=submit]').click();
      await dialog.getByText(/没有导入成功的词/).waitFor();
      assert.equal(await draft.inputValue(),'测试词一');
      assert.equal(await dialog.locator('[type=submit]').isEnabled(),true);
      assert.equal(calls,1);
      await draft.fill('测试词一,修订后\n测试词二');
      await dialog.locator('[type=submit]').click();
      const result=dialog.getByRole('region',{name:'导入结果'});
      await result.getByText('成功 1 条 · 失败 1 条',{exact:true}).waitFor();
      const rejected=result.getByRole('list',{name:'失败明细'});
      assert.equal(await rejected.locator('li').count(),1);
      assert.equal(await rejected.locator('span').innerText(),'<b>模拟原因</b>');
      assert.equal(await rejected.locator('span b').count(),0);
      assert.equal(await result.locator('[data-word-retry]').innerText(),'');
      assert.equal(calls,2);
      await dialog.screenshot({path:fileURLToPath(new URL('../reports/operations-keywords/partial.png',import.meta.url))});
      await closeImport(1);
      await page.getByText('已新增 1 条，失败 1 条。',{exact:true}).waitFor();
      assert.equal(await page.locator('tbody tr').count(),5);
    }finally{await page.unroute(url,intercept);}
  });
  await t.test('170: missing second receipt stops a 2001-row import and explains what remains',async()=>{
    const endpoint=origin+'/api/v1/keywords/import';
    const sizes=[];
    const intercept=route=>{
      sizes.push(route.request().postDataJSON().rows.length);
      if(sizes.length===1)return route.fulfill({json:{saved:999,duplicates:1}});
      return route.abort('timedout');
    };
    await page.route(endpoint,intercept);
    try{
      const dialog=page.getByRole('dialog');
      await page.locator('[data-product=import]').click();
      const batch=Array.from({length:2001},(_,i)=>'模拟'+i).join('\n');
      await dialog.locator('input[type=file]').setInputFiles({
        name:'多批次测试.txt',mimeType:'text/plain',buffer:Buffer.from(batch)
      });
      await dialog.getByText('文件已读入，确认内容后再导入。',{exact:true}).waitFor();
      assert.equal(await dialog.locator('.word-preview li').count(),50);
      assert.equal(await dialog.locator('.word-preview li b').last().innerText(),'模拟49');
      assert.match(await dialog.getByRole('region',{name:'导入预览'}).locator('[data-word-count]').innerText(),/将导入 2001 条.*分 3 批/);
      assert.match(await dialog.locator('[data-word-rest]').innerText(),/1951/);
      await dialog.locator('[type=submit]').click();
      await dialog.getByText(/本批 1000 条待核对，后续 1 条未发送/).waitFor();
      assert.match(await dialog.getByRole('status').innerText(),/已新增 999 条，重复 1 条已跳过/);
      assert.equal(await dialog.locator('[type=submit]').isDisabled(),true);
      await dialog.getByRole('button',{name:'取消',exact:true}).click();
      await dialog.waitFor({state:'hidden'});
      assert.deepEqual(sizes,[1000,1000]);
    }finally{
      await page.unroute(endpoint,intercept);
    }
  });
  const monthlyShop={name:'模拟月结店',region:'TH',bindingKey:'123TH',sellerId:'9007199254740992999',origin:'https://seller-th.tiktok.com'};
  await t.test('the shop menu scopes every link and disappears if the session expires during the read',async sub => {
    const device=await loginDevice();
    await device('shops/bind',{shop:monthlyShop});
    await direct('/tk/shops',200);
    await follow('/tk/selection');
    await selection.locator('[name=keyword]').fill('仅本次会话');
    await follow('/tk/shops');
    const shop = page.locator('[data-ops-shop]');
    const key = await shop.getAttribute('data-ops-shop');
    assert.equal(key,operationsShopKey(monthlyShop));
    assert.equal(await workspace.locator('[data-demo-guide]').count(),0);
    await shop.click();
    const dialog = page.getByRole('dialog');
    const links = await dialog.locator('.web-links a').evaluateAll(nodes=>nodes.map(a=>[a.textContent.trim(),a.getAttribute('href')]));
    const query = '?' + new URLSearchParams({shop:key});
    assert.equal(await dialog.locator('a').count(),6);
    assert.equal(await dialog.getByRole('link',{name:'本页只看这家店',exact:true}).getAttribute('href'),'/tk/shops'+query);
    assert.deepEqual(links,[['违规记录','/tk/violations'+query],['健康分与差评','/tk/health'+query],
      ['保证金','/tk/deposits'+query+'&withdraw=all'],['在途资金与回款','/tk/funds'+query],['侵权商品','/tk/products'+query]]);
    await dialog.getByRole('link',{name:'健康分与差评'}).click();
    await checkMenu('/tk/health');
    assert.equal(page.url(),origin+'/tk/health'+query);
    const queryDb=db.query.bind(db);
    let held=true;
    sub.mock.method(db,'query',async (...args)=>{
      const result=await queryDb(...args);
      if(held && String(args[0]).includes('SELECT o.health_enabled')){
        held=false;
        now+=86_400_000;
      }
      return result;
    });
    const [expired] = await Promise.all([page.waitForResponse(overview),page.locator('#session [data-action=refresh]').click()]);
    assert.equal(held,false);
    assert.equal(expired.status(),401);
    assert.deepEqual(Object.keys(await expired.json()),['error']);
    await signedOut();
    assert.equal(page.url(),origin+'/tk/health');
    await page.goBack();
    await signedOut();
    await page.goBack();
    await signedOut();
    assert.equal(page.url(),origin+'/tk/selection');
    await signIn();
    await checkMenu('/tk/selection');
    assert.equal(await selection.locator('[name=keyword]').inputValue(),'');
    now += 86_400_000;
    const [again]=await Promise.all([page.waitForResponse(overview),page.locator('#session [data-action=refresh]').click()]);
    assert.equal(again.status(),401);
    await signedOut();
  });
  async function loginDevice() {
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
    return device;
  }
  await t.test('130–154: the paired service returns private financial rows only on demand, never after expiry',async()=>{
    const device=await loginDevice();
    const shop=monthlyShop;
    const key=operationsShopKey(shop);
    const {sequence}=await device('summary/start',{shop,observedAt:now,financeVersion:1});
    const save=(group,value)=>device('summary/finish',{sequence,key,observedAt:now,group,value});
    await save('count',{count:0});
    await save('identity',{shop_status:2});
    await save('deposit',{deposit_balance:'51.2300',deposit_currency:'USD',
      deposit_account:{opened:true,margin_amount:'100.0000',margin_payable_amount:'48.7700',enough:false,
        margin_freeze_amount:'12.7000',margin_withdraw_freeze_amount:'3.2000'},
      deposit_flows:[{flow_id:'FL-9007199254740999999',flow_type:4,status:23,currency:'USD',quote_amount:'-99.0000'},
        {flow_id:'FL-2',flow_type:2,status:2,currency:'USD',quote_amount:'-10.0000'},
        {flow_id:'FL-3',flow_type:4,status:3,currency:'USD',quote_amount:'-25.0000',create_time:now-10},
        {flow_id:'FL-4',flow_type:4,status:4,currency:'USD',quote_amount:'-45.0000',create_time:now-1},
        {flow_id:'FL-5',flow_type:5,status:3,currency:'USD',quote_amount:'-55.0000',create_time:now}],
      deposit_refunds:[{refund_id:'RF-9007199254740993888',currency:'USD',amount:'90.0000',create_time:now}]});
    await save('funds',{funds:{statement:{currency:'USD',settled_amount:'100.0000',adjustment_amount:'-5.0000',
      paid_amount:'70.0000',unsettled_amount:'20.0000'},payouts_since:now-70*86400000,
      payouts:[{payment_id:'P-9007199254740995555',currency:'CNY',payment_status:20,amount:'76.9900',paid_at:now-2*86400000},
        {payment_id:'P-9007199254740995556',currency:'CNY',payment_status:20,amount:'999.8800',paid_at:now+86400000},
        {payment_id:'P-9007199254740995557',currency:'CNY',payment_status:0,amount:'621.0300',paid_at:now-10},
        {payment_id:'P-9007199254740995558',currency:'CNY',payment_status:20,amount:'815.5000',started_at:now-1}]}});
    await direct('/tk/deposits?issue=due',401);
    await signIn();
    const detail=page.locator('[data-money-detail]');
    await detail.waitFor();
    assert.match(await workspace.innerText(),/待补缴 48\.77 美金/);
    assert.match(await workspace.innerText(),/51\.23 美金\s+应缴 100\.00/);
    assert.equal(await workspace.locator('.money-stores tbody td').nth(4).innerText(),'15.90');
    assert.equal(await workspace.locator('.money-currencies tbody td').nth(4).innerText(),'15.90');
    assert.match(await workspace.innerText(),/25\.00/);
    assert.match(await workspace.innerText(),/待核对/);
    assert.doesNotMatch(await workspace.innerText(),/演示汇率|RF-9|FL-9/);
    assert.equal(detailReads,0);
    const [file]=await Promise.all([page.waitForEvent('download'),workspace.locator('[data-read-csv]').click()]);
    assert.equal(file.suggestedFilename(),'星轨-保证金.csv');
    assert.equal(await file.failure(),null);
    const csv=await (await import('node:fs/promises')).readFile(await file.path(),'utf8');
    assert.match(csv,/51\.23/);
    assert.doesNotMatch(csv,/RF-900719|FL-900719|演示数据|星轨样表/);
    assert.equal(detailReads,0);
    await detail.click();
    const dialog=page.getByRole('dialog');
    await dialog.getByText('RF-9007199254740993888').waitFor();
    assert.match(await dialog.innerText(),/FL-9007199254740999999/);
    const flows=dialog.locator('tbody tr').filter({hasText:'FL-'});
    for (const [id,label,flag] of [['2','冻结/扣款 · 待处理','—'],['3','提现 · 成功','提取'],
      ['4','提现 · 失败','—'],['5','充值/提现 · 成功','—'],['9007199254740999999','提现 · 23','—']]) {
      const cells=flows.filter({hasText:'FL-'+id}).locator('td');
      assert.equal(await cells.nth(2).innerText(),label);
      assert.equal(await cells.nth(2).locator('.web-pill').getAttribute('data-tone'),
        ({2:'warning',3:'good',4:'danger',5:'good'})[id]??'neutral');
      assert.equal(await cells.last().innerText(),flag);
    }
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    // The fixture now has a real binding in the ephemeral database. Its shop grant
    // must still leave advertising and posting unavailable.
    const before = apiCalls.length;
    await follow('/tk/ads');
    await checkAdAccount();
    await follow(publishPath);
    await checkPublish(0);
    assert.deepEqual(apiCalls.slice(before),[]);
    await direct('/tk/funds',200);
    await detail.waitFor();
    assert.match(await workspace.innerText(),/45\.00 美金/);
    assert.doesNotMatch(await workspace.innerText(),/P-9|演示汇率/);
    assert.match(await workspace.innerText(),/76\.99 人民币/);
    assert.doesNotMatch(await workspace.innerText(),/999\.88|621\.03|815\.50/);
    await detail.click();
    await page.getByText('P-9007199254740995555').waitFor();
    const payouts=workspace.locator('.money-inline tbody tr');
    assert.equal(await payouts.count(),4);
    const paid=payouts.filter({hasText:'P-9007199254740995555'});
    const future=payouts.filter({hasText:'P-9007199254740995556'});
    assert.equal(await paid.locator('td').nth(2).innerText(),'付款成功');
    assert.equal(await future.locator('td').nth(2).innerText(),'待核对');
    assert.equal(await paid.locator('.web-pill').getAttribute('data-tone'),'good');
    assert.equal(await future.locator('.web-pill').getAttribute('data-tone'),'neutral');
    assert.match(await future.innerText(),/999\.88 人民币/);
    const unpaid=payouts.filter({hasText:'P-9007199254740995557'});
    assert.match(await unpaid.locator('td').nth(2).innerText(),/未确认付款\s*状态码 0/);
    assert.match(await unpaid.innerText(),/621\.03 人民币/);
    assert.equal(await payouts.filter({hasText:'P-9007199254740995558'}).locator('td').nth(2).innerText(),'待核对');
    await detail.click();
    assert.equal(detailReads,2);
    now+=86400000;
    await detail.click();
    await signedOut();
    assert.equal(detailReads,3);
  });
  await t.test('125/163/172: website-only evidence links an unsynced product and a violation in both directions',async()=>{
    // Isolated local fixture. Only the test database supplies penalty evidence.
    const {rows:[{shop_key:key}]}=await db.query("SELECT shop_key FROM operations_shops WHERE seller_id='9007199254740992999'");
    const record_id='7700110099001100223',product_id='9800110099001100224';
    const snapshot={violations:{observedAt:now,complete:true,records:[{record_id,type:'平台模拟违规',create_time:now,reason:'核对商品'}]}};
    const evidence={title:'模拟保温杯',penalty:{key,product_id,record_id,category:'知识产权'}};
    await db.query('UPDATE operations_shops SET snapshot=$1 WHERE shop_key=$2',[JSON.stringify(snapshot),key]);
    await db.query('INSERT INTO operations_product_evidence VALUES ($1,$2,$3)',[key,product_id,JSON.stringify(evidence)]);
    await direct('/tk/violations',401);
    await signIn();
    assert.equal(await workspace.locator('[data-read-csv]').innerText(),'导出筛选结果 (1)');
    assert.equal(await workspace.locator('[data-violation-export]').count(),0);
    const detail=page.locator('[data-ops-record="'+record_id+'"]');
    const dialog=page.getByRole('dialog');
    const inspect=async()=>{
      await detail.waitFor();
      const before=apiCalls.length;
      await detail.click();
      await dialog.locator('.penalty-items').getByText(evidence.title,{exact:true}).waitFor();
      assert.equal(await dialog.locator('.penalty-items small').innerText(),'商品 ID '+product_id);
      assert.equal(await dialog.locator('[data-penalty-image]').count(),0);
      await page.keyboard.press('Escape');
      await page.locator('[data-ops-record]:focus').waitFor();
      assert.equal(apiCalls.length,before);
    };
    await inspect();
    await direct('/tk/products?penalized=1',200);
    await workspace.locator('.catalog-empty').filter({hasText:'切换到「含已下架」'}).waitFor();
    await workspace.locator('[data-quick-filter=include][value="1"]').click();
    await workspace.getByText('商品尚未同步，当前显示违规记录中的商品信息',{exact:true}).waitFor();
    const setEvidence=value=>db.query('UPDATE operations_product_evidence SET evidence=$3 WHERE shop_key=$1 AND product_id=$2',
      [key,product_id,JSON.stringify(value)]);
    await setEvidence({penalty:evidence.penalty});
    await direct('/tk/products?penalized=1&include=1',200);
    await workspace.getByText('商品尚未同步，违规记录中没有商品标题',{exact:true}).waitFor();
    assert.equal(await workspace.getByText(product_id,{exact:true}).count(),1);
    assert.doesNotMatch(await workspace.innerText(),/已下架，无需处理|模拟保温杯/);
    await setEvidence(evidence);
    await direct('/tk/products?penalized=1&include=1',200);
    await inspect();
    assert.equal((await db.query('SELECT 1 FROM operations_products WHERE shop_key=$1',[key])).rows.length,0);
    assert.equal(await workspace.locator('[data-demo-guide]').count(),0);
    now+=86400000;
    await page.locator('#session [data-action=refresh]').click();
    await signedOut();
    assert.doesNotMatch(await page.locator('body').innerText(),/模拟保温杯|9800110099001100224/);
  });
  await t.test('159/163/168: peer AI tag keeps the source clear and retracts when that evidence no longer matches',async()=>{
    const device=await loginDevice();
    const shop={name:'模拟同款店',region:'US',bindingKey:'456US',sellerId:'9007199254740993111',origin:'https://seller-us.tiktok.com'};
    await device('shops/bind',{shop});
    const {rows:[{shop_key:key}]}=await db.query("SELECT shop_key FROM operations_shops WHERE seller_id='9007199254740992999'");
    const peer=operationsShopKey(shop);
    const image_url='https://p.tiktokcdn.com/test/mug.png';
    await page.route(image_url,r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="#315eda" d="M12 10h32v42H12zM44 16h12v22H44v-5h7V21h-7z"/></svg>'}));
    const item={product_id:'9911223344556677001',title:'模拟随行杯',image_url};
    const other={...item,product_id:'9911223344556677002'};
    for(const [site,p] of [[key,item],[peer,other]])await db.query(
      'INSERT INTO operations_products (shop_key,product_id,item) VALUES ($1,$2,$3)',[site,p.product_id,JSON.stringify(p)]);
    const evidence={...item,key,ai:true,detected_at:now};
    await db.query('INSERT INTO operations_product_evidence VALUES ($1,$2,$3)',[key,item.product_id,JSON.stringify(evidence)]);
    await direct('/tk/products',401);
    await signIn();
    const rows=workspace.locator('.catalog-table tbody tr');
    const directRow=rows.filter({hasText:item.product_id});
    const peerRow=rows.filter({hasText:other.product_id});
    const note=peerRow.getByText('其他店铺同款',{exact:true});
    await note.waitFor();
    assert.equal(await rows.count(),2);
    assert.equal(await directRow.getByText('其他店铺同款',{exact:true}).count(),0);
    for(const row of [directRow,peerRow])assert.equal(await row.getByText('AI检测',{exact:true}).count(),1);
    const before=apiCalls.length;
    for(const [theme,density,width] of [['dark','compact',320],['system','standard',1024],['light','standard',1440]]) {
      await page.locator('#appearance [name=theme]').selectOption(theme);
      await page.locator('#appearance [name=density]').selectOption(density);
      await page.setViewportSize({width,height:820});
      await note.scrollIntoViewIfNeeded();
      assert.equal(await note.evaluate(n=>n.scrollWidth<=n.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth),true);
      await page.screenshot({path:fileURLToPath(new URL('../reports/operations-product-peer-'+theme+'.png',import.meta.url))});
    }
    assert.equal(apiCalls.length,before);
    const input={title:item.title,imageUrl:image_url,country:'TH'};
    const account='sample_receipt_owner',requestId='test_task_scope_only';
    const task={requestId,userScope:account,createdAt:now,region:'TH',productId:item.product_id};
    const reply={requestId,status:'SUCCESS',result:{title_infringement:true,image_infringement:true,
      infringement_probability:84,infringement_probability_text:'84%'}};
    for(const country of ['US','TH']){
      const check={key,product_id:item.product_id,http:200,account,reply,
        task:{...task,key:infringementKey({...input,country},account)}};
      await db.query('UPDATE operations_product_evidence SET evidence=$3 WHERE shop_key=$1 AND product_id=$2',
        [key,item.product_id,JSON.stringify({...item,key,check})]);
      await direct('/tk/products',200);
      if(country==='US'){
        await workspace.locator('.catalog-empty').waitFor();
        assert.equal(await rows.count(),0);
        assert.doesNotMatch(await workspace.innerText(),/其他店铺同款|AI检测/);
      }else{
        await note.waitFor();
        assert.equal(await rows.count(),2);
        assert.equal(await directRow.getByText('AI检测',{exact:true}).count(),1);
      }
      assert.doesNotMatch(await workspace.innerText(),/sample_receipt_owner|test_task_scope_only/);
    }
    await db.query('UPDATE operations_product_evidence SET evidence=$3 WHERE shop_key=$1 AND product_id=$2',
      [key,item.product_id,JSON.stringify({...evidence,key:peer})]);
    await direct('/tk/products',200);
    await workspace.locator('.catalog-empty').waitFor();
    assert.equal(await rows.count(),0);
    assert.doesNotMatch(await workspace.innerText(),/其他店铺同款|AI检测/);
  });
  assert.deepEqual(errors,[]);
});
