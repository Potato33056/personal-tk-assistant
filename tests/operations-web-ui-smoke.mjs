import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium, testChromeExecutable} from './browser-runtime.mjs';
import {operationsShopKey} from '../src/operations-model.js';
import {catalogView} from '../operations-service/web-product-model.js';
import {productRisk} from '../operations-service/product-risk.mjs';
import {checkCatalogHistory, checkLongTable, checkShopCopyNavigation} from './operations-web-scroll.mjs';
import {checkSelectionPicker} from './operations-selection-ui.mjs';
import {checkPayouts} from './operations-web-payments.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const reports = path.join(root, 'reports');
const out = path.join(reports, 'operations-web-ui');
const origin = 'https://operations-web.invalid';
const now = Date.parse('2026-12-15T04:00:00Z');
const day = 86_400_000;
const account = {username: '网页模拟验收员', password: 'fixture-only'};
const duplicateSeller = '7496000000000000123';
const duplicateViolation = '7512300100000000001';
const duplicateReview = '7312200100000000001';
const shopRoutes = ['/tk', '/tk/intro', '/tk/shops', '/tk/health', '/tk/violations', '/tk/deposits', '/tk/funds','/tk/products','/tk/keywords','/tk/penalty-library','/tk/selection','/tk/ads','/tk/ads/rules','/tk/ads/publish','/tk/ads/bc'];

function violation(title, reason, days, extra = {}) {
  return {record_id: duplicateViolation, type: title, reason, punishment: '模拟处罚',
    suggestion: '核对商品详情后更新说明。', can_appeal: true, create_time: now - 2 * day,
    appeal_deadline: now + days * day, ...extra};
}

function review(text, age, isReplied, extra = {}) {
  return {review_id: duplicateReview, review_text: text, review_time: now - age * day,
    star_level: 2, is_replied: isReplied, can_reply: !isReplied, reply_text: isReplied ? '已处理模拟反馈' : '',
    product_name: '模拟水杯', sku_specification: '海蓝 / 350 ml', ...extra};
}

function shop(name, region, sellerId, score, {violations = [], reviews = [], ignored = false} = {}) {
  const identity = {name, region, sellerId, origin: 'https://seller-' + region.toLowerCase() + '.invalid'};
  const section = {complete: true, attempt: 'complete', observedAt: now - day};
  return {...identity, key: operationsShopKey(identity), ignored, boundAt: now - 8 * day,
    snapshot: score === null ? null : {
      shop_status: 2,
      score: {...section, value: score},
      violations: {...section, total: violations.length, records: violations},
      reviews: {...section, total: reviews.length, records: reviews, neutral_review_count: 0, positive_review_count: 0},
      stats: {...section, value: {total_count: 0, total_rate: 0, service_count: 0, product_count: 0, other_count: 0}}
    }};
}

const penaltyImage='https://p.tiktokcdn.com/local-fixture/penalty.png';
const buyerImage='https://p.ibyteimg.com/local-fixture/buyer.png?x=1&v=2';
const brokenImage='https://p.tiktokcdn-us.com/local-fixture/gone.png';
const manualImage='https://p.tiktokcdn.com.invalid/local-fixture/manual.png';
const first = shop('清迈松露生活馆', 'TH', duplicateSeller, 217, {
  violations: [
    violation('模糊图片', '泰国店颜色描述缺失', 1),
    violation('即将到期', '泰国店三天到期', 3, {record_id: '7512300100000000002'}),
    violation('尚早到期', '泰国店三十一天到期', 31, {record_id: '7512300100000000003'}),
    violation('过期', '泰国店已过期', -1, {record_id: '7512300100000000004'}),
    violation('不可申诉', '泰国店无申诉资格', 1, {record_id: '7512300100000000005', can_appeal: false})
  ],
  reviews: [
    review('泰国店收到的颜色偏深', 1, false, {product_id:'9900112233445566778',product_image_url:penaltyImage,
      review_image_urls:['',null,buyerImage,'javascript:void(0)',manualImage,brokenImage]}),
    review('泰国店已回复的包装反馈', 2, true, {review_id: '7312200100000000002',
      product_name:'<img src="/must-not-load"> '+ 'x'.repeat(72),product_image_url:buyerImage}),
    review('泰国店早于待办窗口的未回复评价', 31, false, {review_id: '7312200100000000003'})
  ]
});
first.penaltyProducts=[
  {record_id:duplicateViolation,product_id:'9900112233445566778',title:'模拟水杯 · 海蓝 / 350 ml',image_url:penaltyImage},
  {record_id:duplicateViolation,product_id:'9900112233445566779',title:'<img src="/must-not-load"> '+ 'x'.repeat(72),image_url:null},
  {record_id:'7512300100000000002',product_id:'9900112233445566780',title:null,image_url:penaltyImage}
];
first.penaltyReferences=[
  {record_id:duplicateViolation,product_id:'9900112233445566778'},
  {record_id:duplicateViolation,product_id:'9900112233445566781'}
];
const second = shop('滨海青石家居', 'MX', duplicateSeller, 208, {
  violations: [violation('规格缺项', '墨西哥店容量规格缺失', 15, {
    suggestion:'<p>请<strong>检查容量</strong></p><ol><li>更新说明</li></ol><img src="/must-not-load"><script>throw Error()</script>'
  })],
  reviews: [review('墨西哥店外包装破损', 1, false)]
});
second.snapshot.violations.attempt = 'failed';
second.snapshot.violations.attemptedAt = now;
second.summary={sps:{value:{sps_score:4.1},observedAt:now-day,failedAt:now-60000}};

const ignored = shop('忽略标记模拟店', 'US', '7496000000000000124', 201, {
  ignored: true, violations: [violation('忽略店违规', '待办沿用星轨的忽略规则', 1)],
  reviews: [review('忽略店差评', 1, false)]
});
const waiting = shop('尚未同步体验店', 'JP', '7496000000000000125', null);
const shops = [first, second, ignored, waiting, ...Array.from({length: 21}, (_, index) =>
  shop('分页模拟店 ' + String(index + 1).padStart(2, '0'), 'VN', String(7496000000000000130n + BigInt(index)), 180 - index))];

function locationOfAsset(pathname) {
  if (shopRoutes.includes(pathname) || pathname === '/') return 'operations-service/index.html';
  if (pathname === '/app.js') return 'operations-service/web.js';
  if (pathname === '/app.css') return 'operations-service/web.css';
  if (/^\/web-[\w-]+\.(?:js|css)$/.test(pathname)) return 'operations-service' + pathname;
  if (/^\/src\/[\w-]+\.(js|css)$/.test(pathname)) return pathname.slice(1);
  if (/^\/(operations|ui)-[\w-]+\.(js|css)$/.test(pathname)) return 'src' + pathname;
}

const state = {authenticated: false, enabled: false, shops: [], fault: '', requests: []};
const unexpected = [];
const errors = [];
const layouts = [];
const screenshots = [];
const checks = [];

async function routeFixture(route) {
  const request = route.request();
  const url = new URL(request.url());
  const method = request.method();
  if([penaltyImage,buyerImage,brokenImage].includes(request.url()) && method==='GET' && request.resourceType()==='image') {
    assert.equal(request.headers().referer,undefined);
    if(request.url()===brokenImage) return route.fulfill({status:404,body:''});
    return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#ebf5ff"/><path fill="#20669c" d="M23 23h34l-5 44H28zM21 14h38v6H21z"/></svg>'});
  }
  if (url.origin === origin) {
    const reply = (json, status = 200) => route.fulfill({json, status});
    if (url.pathname === '/favicon.ico' && method === 'GET') return route.fulfill({status: 204});
    if (url.pathname.startsWith('/api/v1/')) {
      const action = url.pathname.slice('/api/v1/'.length);
      const input = method === 'POST' ? request.postDataJSON() : null;
      state.requests.push({action, method, ...(action === 'health' ? {enabled: input?.enabled} : {}),
        ...(action === 'shops/shelve' ? {input} : {})});
      if (action === 'login' && method === 'POST') {
        if (input?.username !== account.username || input?.password !== account.password) {
          return reply({error: '模拟账号或密码错误'}, 401);
        }
        state.authenticated = true;
        return reply({ok: true});
      }
      if (!state.authenticated && action === 'overview') return reply({error: '请登录星轨运营中心'}, 401);
      if (state.authenticated) {
        if (action === state.fault) return reply({error: '模拟服务暂时不可用'}, 503);
        if (action === 'overview' && method === 'GET') return reply({healthEnabled: state.enabled, shops: state.shops, bindings:state.bindings});
        if (action === 'products' && ['products','keywords','penalty-library'].includes(input?.page) && state.catalog)
          return reply(catalogView(state.catalog,input));
        if (action === 'shops/shelve' && method === 'POST') {
          const grant = state.bindings?.find(g=>g.bindingKey === input.bindingKey);
          if (!grant?.manageable || grant.revision !== input.revision || grant.shelved === input.shelved) {
            return reply({error:'模拟授权变化'},409);
          }
          grant.revision++;
          grant.shelved = input.shelved;
          for (const site of state.shops) if (grant.siteKeys.includes(site.key)) {
            site.shelved = input.shelved;
            if(input.shelved)site.shelvedAt=now-3000;
            else delete site.shelvedAt;
          }
          if (state.fault === 'lost-reply') return route.abort('timedout');
          return reply({ok:true});
        }
        if (action === 'health' && method === 'POST' && typeof input?.enabled === 'boolean') {
          state.enabled = input.enabled;
          return reply({healthEnabled: state.enabled});
        }
        if (action === 'logout' && method === 'POST') {
          state.authenticated = false;
          return reply({ok: true});
        }
      }
    } else if (method === 'GET') {
      const asset = locationOfAsset(url.pathname);
      if (asset) return route.fulfill({path: path.join(root, asset)});
    }
  }
  unexpected.push({method, origin: url.origin, pathname: url.pathname});
  return route.abort();
}

const shopSelector = (attribute, row) => `[${attribute}=${JSON.stringify(row.key)}]`;

await fs.mkdir(out, {recursive: true});
let browser;
try {
  browser = await chromium.launch({executablePath: testChromeExecutable(reports), headless: true});
  const context = await browser.newContext({viewport: {width: 1440, height: 900}, timezoneId: 'Asia/Shanghai',
    locale: 'zh-CN', serviceWorkers: 'block', reducedMotion: 'reduce'});
  await context.addInitScript(value => { Date.now = () => value; }, now);
  await context.route('**/*', routeFixture);
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  page.on('pageerror', error => errors.push(error.message));
  const el = selector => page.locator(selector);
  const shown = item => item.waitFor({state: 'visible'});
  const hidden = item => item.waitFor({state: 'hidden'});
  const workspace = el('#workspace');
  const dialogs = () => el('dialog[open]');
  const activeDialog = () => dialogs().last();
  const refresh = async () => {
    await el('#session [data-action=refresh]').click();
    // The click starts an asynchronous overview read. Even an empty result
    // or a simulated failure must finish before inspecting the old table.
    await el('#workspace[aria-busy=true]').waitFor({state:'detached'});
  };
  const appearance = name => el('#appearance select[name=' + name + ']');
  const nav = pathname => el('.web-nav a[href=' + JSON.stringify(pathname) + ']').first();
  const form = el('[data-ops-filter-form]');
  const filters = name => form.locator('[name=' + name + ']');
  const numbers=()=>el('[data-page-number]').allTextContents();
  const jump=async n=>{
    const item=el('[data-page-number="'+n+'"]');
    await item.press('Enter');
    await shown(el('[data-page-number="'+n+'"][aria-current=page]:focus'));
    assert.equal(new URL(page.url()).searchParams.get('page'),n===1?null:String(n));
  };
  const shopTrigger=el('[data-shop-trigger]');
  const shopInput=el('[data-picker-search]');
  const shopOptions=el('.web-picker [role=option]');
  async function chooseShop(key,term='') {
    await shopTrigger.click();
    await shown(shopInput);
    if(term)await shopInput.fill(term);
    await shopOptions.and(el(shopSelector('data-key',{key}))).click();
    assert.equal(await filters('shop').inputValue(),key);
    await shown(el('[data-shop-trigger]:focus'));
  }
  const submitFilters = () => form.locator('button[type=submit]').click();
  const resetFilters = () => form.locator('[data-ops-reset]').click();
  const shopButton = row => el(shopSelector('data-ops-shop', row));
  const shelfButton = row => el(shopSelector('data-shelf-site', row));
  const healthButton = row => el(shopSelector('data-ops-health', row));
  const info = el('#status');

  async function expectPath(pathname, params = {}) {
    await page.waitForURL(url => url.origin === origin && url.pathname === pathname &&
      Object.entries(params).every(([key, value]) => url.searchParams.get(key) === value));
    await shown(workspace);
  }

  async function open(pathname) {
    const introMenu=el('[data-intro-menu][aria-expanded=false]');
    if(await introMenu.isVisible())await introMenu.click();
    const menu=el('[data-mobile-nav]');
    if(await menu.isVisible() && !await el('.mobile-navigation[open]').count())await menu.click();
    if(!await nav(pathname).isVisible()) await nav(pathname).locator('xpath=ancestor::details/summary').click();
    await nav(pathname).click();
    await expectPath(pathname);
  }

  async function overflow(label, width) {
    const overflowing = await page.evaluate(() => [document.documentElement, document.body,
      ...document.querySelectorAll('main.operations, #workspace, dialog[open]')]
      .filter(node => node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1)
      .map(node => ({selector: node.id || node.localName, width: node.clientWidth, scrollWidth: node.scrollWidth})));
    assert.deepEqual(overflowing, [], label + ' at ' + width + ' px');
    layouts.push({label, width});
  }

  async function capture(name) {
    await page.evaluate(async () => { await document.fonts.ready; });
    await page.screenshot({path: path.join(out, name + '.png'), animations: 'disabled'});
    screenshots.push(name + '.png');
  }

  async function captureLayouts(view) {
    for (const theme of ['light', 'dark']) {
      await appearance('theme').selectOption(theme);
      await el('html[data-xg-theme=' + theme + ']').waitFor({state: 'attached'});
      for (const density of ['standard', 'compact']) {
        await appearance('density').selectOption(density);
        await el('html[data-xg-density=' + density + ']').waitFor({state: 'attached'});
        for (const width of [1440, 1024, 768, 390, 320]) {
          await page.setViewportSize({width, height: width >= 1024 ? 900 : 768});
          await overflow(view + '-' + theme + '-' + density, width);
          if (view==='deposits' || view==='funds') await checkMoneyLayout(view,width,density);
          if(['shops','health','violations'].includes(view)){
            const figures=await el('.ops-metrics > .overview-tile').evaluateAll(nodes=>nodes.map(n=>({
              top:n.offsetTop,icon:!!n.querySelector('svg[aria-hidden=true]'),fits:n.scrollWidth<=n.clientWidth+1
            })));
            assert.equal(figures.length,view==='health'?6:4);
            assert.ok(figures.every(x=>x.icon&&x.fits),view+' metric at '+width);
            const firstRow=figures.filter(x=>x.top===figures[0].top).length;
            if(width>=1440)assert.equal(firstRow,figures.length);
            if(width<=390)assert.equal(firstRow,2);
          }
          if(['products','all-products','keywords','penalty-library'].includes(view)) {
            const controls=el('[data-catalog-query] > :is(input,select,button,.web-picker)');
            const rects=await controls.evaluateAll(nodes=>nodes.map(n=>({top:n.offsetTop,height:n.offsetHeight})));
            assert.ok(rects.every(r=>r.height<=44),view+' search controls, '+width);
            if(width===1440)assert.equal(new Set(rects.map(r=>r.top)).size,1,view+' search controls must align');
          }
          if (view === 'summary' && (width === 1440 || width === 320)) {
            await form.evaluate(el => el.scrollIntoView({block:'start'}));
          }
          if (width === 1440 && density === 'standard') await capture(view + '-' + theme);
          if (width === 320 && theme === 'dark' && density === 'compact') await capture(view + '-dark-compact-320');
        }
      }
    }
    await page.setViewportSize({width: 1440, height: 900});
  }

  // Authentication changes come only from the intercepted, synthetic service.
  await page.goto(origin + '/tk');
  await shown(el('#guest-login'));
  const menuToggle=el('[data-mobile-nav]');
  const drawer=el('dialog.mobile-navigation[open]');
  async function mobileHeader(width,signed=false,height=844){
    await page.setViewportSize({width,height});
    await shown(menuToggle);
    await overflow('mobile-header-'+(signed?'account':'guest'),width);
    const header=el('.web-header');
    assert.ok((await header.boundingBox()).height<=60,'single header row at '+width);
    assert.ok(!await nav('/tk').isVisible());
    assert.ok(!await el('button[data-layout]').isVisible());
    const icons=header.locator('button svg:visible,summary svg:visible,#appearance label svg:visible');
    assert.equal(await icons.count(),width<=560?(signed?6:4):2);
    for(const svg of await icons.all()){
      const box=await svg.boundingBox();
      assert.ok(box.y>=0 && box.y+box.height<=60 && box.width>=16);
    }
    for(const item of await header.locator('button:visible,summary:visible,select:visible').all()){
      const box=await item.boundingBox();
      assert.ok(box.height>=44 && box.width>=44 && box.x>=0 && box.x+box.width<=width,'mobile hit area '+JSON.stringify(box));
    }
  }
  async function checkMobileLinks(signed){
    const links=await drawer.locator('.web-nav a:visible').evaluateAll(nodes=>nodes.map(link=>{
      const badge=getComputedStyle(link,'::after').content;
      return [link.getAttribute('href'),link.innerText.trim(),badge==='none'||badge==='normal'?'':JSON.parse(badge)];
    }));
    const expected=[
      ['/tk','数据大盘',''],['/tk/intro','功能介绍',''],
      ['/tk/shops','店铺管理',''],['/tk/health','健康与评价',''],
      ['/tk/deposits','保证金管理','新'],['/tk/funds','在途资金','新'],
      ['/tk/violations','违规记录',''],['/tk/products','侵权商品','新'],
      ['/tk/keywords','侵权词库',''],['/tk/penalty-library','判罚库与品牌词',''],
      ['/tk/selection','星轨选品',''],
      ['/tk/ads','TikTok 广告','内测'],['/tk/ads/rules','自动规则','']
    ];
    if(signed)expected.push(['/tk/ads/publish','发布到 TikTok',''],['/tk/ads/bc','商务中心','']);
    assert.deepEqual(links,expected);
    assert.deepEqual(await drawer.locator('.web-group-name:visible').allInnerTexts(),
      ['店铺','风控','选品与货源',signed?'广告与视频':'广告']);
  }
  async function checkDrawer(signed=false){
    const before=state.requests.length;
    for(const w of [1024,768,561,560,390,360,320])await mobileHeader(w,signed);
    await appearance('theme').selectOption('dark');
    await appearance('density').selectOption('compact');
    await shown(el('html[data-xg-theme=dark][data-xg-density=compact]'));
    await el('#site-tools summary').first().click();
    await shown(el('#site-tools details[open] section'));
    const updates=el('#site-tools details[open] section');
    assert.deepEqual(await updates.locator('a').evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href'))),['/tk/intro']);
    assert.match(await updates.innerText(),/保证金、回款和店铺经营数据独立更新/);
    await page.keyboard.press('Escape');
    await menuToggle.press('Enter');
    await shown(drawer);
    assert.equal(await el('.web-nav').count(),1);
    assert.equal(await drawer.locator('a:not([target]):visible').count(),signed?15:13);
    assert.equal(await drawer.locator('a[target]').count(),0);
    assert.equal(await drawer.locator('[aria-current=page]').count(),1);
    assert.equal(await drawer.locator('.web-group-name:visible').count(),4);
    await checkMobileLinks(signed);
    assert.match(await drawer.locator('section').innerText(),/插件同步[\s\S]*按权限自动同步[\s\S]*各自开关/);
    await shown(drawer.locator('[aria-label="收起菜单"]:focus'));
    await overflow('mobile-menu',320);
    await capture('mobile-menu-'+(signed?'account':'guest')+'-320');
    await page.keyboard.press('Tab');
    await shown(drawer.locator('a[href="/tk"]:focus'));
    await page.keyboard.press('Escape');
    await shown(el('[data-mobile-nav][aria-expanded=false]:focus'));
    await mobileHeader(580,signed,340);
    await menuToggle.click();
    await drawer.locator('section').scrollIntoViewIfNeeded();
    assert.ok(await drawer.locator('section').evaluate(node=>node.parentElement.scrollTop>0));
    await page.mouse.click(510,150);
    assert.equal(await drawer.count(),0);
    await mobileHeader(390,signed,820);
    await appearance('theme').selectOption('light');
    await appearance('density').selectOption('standard');
    await shown(el('html[data-xg-theme=light][data-xg-density=standard]'));
    await menuToggle.click();
    await checkMobileLinks(signed);
    await capture('mobile-menu-'+(signed?'account':'guest')+'-390');
    const lastPath=signed?'/tk/ads/bc':'/tk/ads/rules';
    const lastLink=drawer.locator('a[href="'+lastPath+'"]');
    await lastLink.scrollIntoViewIfNeeded();
    assert.ok(await lastLink.evaluate(link=>{
      const {left,top,width,height}=link.getBoundingClientRect();
      return height>=44 && document.elementFromPoint(left+width/2,top+height/2)?.closest('a')===link;
    }),'last menu entry must be reachable at 390px');
    await capture('mobile-menu-'+(signed?'account':'guest')+'-end-390');
    await drawer.locator('[aria-label="收起菜单"]').click();
    await shown(el('[data-mobile-nav]:focus'));
    await menuToggle.click();
    await page.setViewportSize({width:1025,height:900});
    await shown(nav('/tk'));
    assert.equal(await drawer.count(),0);
    assert.ok(!await menuToggle.isVisible());
    await overflow('desktop-breakpoint',1025);
    assert.equal(state.requests.length,before);
    await page.setViewportSize({width:1440,height:900});
  }
  await checkDrawer();
  await mobileHeader(390);
  const lastTodo=await el('.overview-task').last().boundingBox();
  assert.ok(lastTodo.y+lastTodo.height<=844);
  await capture('mobile-overview-390');
  await open('/tk/health');
  assert.equal(await drawer.count(),0);
  await menuToggle.click();
  assert.equal(await nav('/tk/health').getAttribute('aria-current'),'page');
  await capture('mobile-menu-health-390');
  await open('/tk');
  await page.setViewportSize({width:1440,height:900});
  checks.push('1024 及以下左侧菜单与同步说明，访客 13 页均在本站，390 像素首屏三条待办，点遮罩、按 Esc、键盘和跨页收起');
  const overviewWidth=async (w,layout,expected)=>{
    await page.setViewportSize({width:w,height:w>2000?1306:900});
    await overflow('overview-'+layout,w);
    const {x,width}=await el('.overview-tasks').boundingBox();
    assert.ok(Math.abs(expected[0]-x)<=12 && Math.abs(expected[1]-width)<=12,JSON.stringify({x,width,w,expected}));
    assert.equal(await el('main').getAttribute('data-layout'),layout);
    await page.mouse.move(1,1);
    await capture('overview-'+layout+'-'+w);
  };
  assert.equal(await el('.overview-task').count(),3);
  assert.deepEqual(await el('.overview-cards').first().locator('strong').allTextContents(),['7','5','1','1']);
  assert.deepEqual(await el('.overview-cards').last().locator('strong').allTextContents(),['12','5','12','12']);
  const riskCard=el('.overview a[href="/tk/products"]');
  assert.match(await riskCard.locator('small').innerText(),/已下架 4 件 · 已检测 219 件 · 在售中已判罚 7 件/);
  await riskCard.click();
  await expectPath('/tk/products');
  assert.deepEqual((await el('.web-catalog .overview-cards strong').allTextContents()).slice(0,3),['12','4','219']);
  await page.goBack();
  await shown(riskCard);
  assert.match(await el('.overview').innerText(),/1,820\.00/);
  await overviewWidth(1280,'top',[20,1230]);
  await overviewWidth(2560,'top',[463,1624]);
  await el('button[data-layout]').click();
  await overviewWidth(2560,'rail',[579,1624]);
  await el('[data-rail-fold]').click();
  await overviewWidth(2560,'fold',[497,1624]);
  await mobileHeader(1024);
  await menuToggle.click();
  await page.setViewportSize({width:1440,height:900});
  await shown(el('main[data-layout=fold] [data-rail-fold]'));
  assert.equal(await drawer.count(),0);
  await open('/tk/health');
  assert.equal(await nav('/tk/health').getAttribute('aria-current'),'page');
  await el('[data-rail-fold]').click();
  await el('button[data-layout]').click();
  await open('/tk');
  await page.setViewportSize({width:1440,height:900});
  await page.screenshot({path:path.join(out,'overview-full.png'),fullPage:true,animations:'disabled'});
  screenshots.push('overview-full.png');
  await el('.overview-cards a[href="/tk/products"]').click();
  await expectPath('/tk/products');
  const catalogCounts=()=>el('.catalog-toolbar .product-pair button').allTextContents();
  assert.deepEqual(await el('.overview-cards strong').allTextContents(),['12','4','219','23 分钟前']);
  assert.deepEqual(await catalogCounts(),['未违规 5','已违规 7','仅看未下架 5','含已下架 9']);
  await captureLayouts('products');
  await el('[data-product=image]').first().click();
  await shown(activeDialog().locator('svg'));
  assert.match(await activeDialog().innerText(),/我的商品[\s\S]*P-US-\d+ · 美国/);
  await page.keyboard.press('Escape');
  await el('[data-product=evidence]').first().click();
  await shown(activeDialog().getByText('判罚库里的商品'));
  await page.keyboard.press('Escape');
  await el('[data-product=evidence]').nth(1).click();
  assert.equal(await activeDialog().locator('figure').count(),3);
  assert.match(await activeDialog().innerText(),/品牌词.*马来西亚.*的来源/);
  await page.keyboard.press('Escape');
  {
    await appearance('theme').selectOption('light');
    await page.setViewportSize({width:1440,height:900});
    const proof=el('[data-product=evidence]').nth(2);
    await proof.focus();
    await page.keyboard.press('Enter');
    const dlg=activeDialog();
    await shown(dlg);
    const sources=dlg.locator('figure:not(:first-child)');
    assert.equal(await sources.count(),3);
    assert.ok((await sources.locator('b').allInnerTexts()).every(h=>h.includes('（全局）的来源')));
    assert.deepEqual(await sources.locator('figcaption small').allInnerTexts(),['判罚国家 马来西亚','判罚国家 菲律宾','判罚国家 泰国']);
    assert.match(await dlg.locator('figure').first().innerText(),/店铺站点 美国 · 在售/);
    assert.ok(await sources.locator('p:last-child').evaluateAll(nodes=>
      nodes.length===3&&nodes.every(n=>n.offsetHeight<2*parseFloat(getComputedStyle(n).lineHeight))));
    assert.equal(await dlg.locator('figure').evaluateAll(nodes=>new Set(nodes.map(n=>n.offsetTop)).size),1);
    await capture('risk-global-sources-light');
    await page.keyboard.press('Escape');
    assert.ok(await proof.evaluate(b=>document.activeElement===b));
    await appearance('theme').selectOption('dark');
  }
  const column=async i=>el('.catalog-table tbody tr td:nth-child('+i+')').allInnerTexts();
  const sortCycle=async (key,check,root='')=>{
    const header=el(root+'[data-sort='+key+']');
    for (const order of ['desc','asc','']) {
      await header.click();
      assert.equal(new URL(page.url()).searchParams.get('sort'),order?key:null);
      assert.equal(new URL(page.url()).searchParams.get('direction'),order||null);
      assert.ok(await header.evaluate(n=>n===document.activeElement));
      if(order==='asc')assert.match(await header.getAttribute('aria-label'),/恢复默认顺序/);
      await check(order);
    }
  };
  const risks=()=>el('.overview-cards strong').allTextContents();
  const checkDraft=async n=>{
    assert.equal(await filters('keyword').inputValue(),'耳机');
    assert.equal(new URL(page.url()).searchParams.has('keyword'),false);
    assert.match(await el('.web-pages').innerText(),new RegExp('共 '+n+' 件'));
  };
  await filters('keyword').fill('耳机');
  await filters('level').selectOption('medium');
  await checkDraft(4);
  await el('[data-quick-filter=include][value="1"]').click();
  await checkDraft(7);
  await el('[data-sort=level]').click();
  await checkDraft(7);
  await el('[data-quick-filter=tab][value=all]').click();
  await checkDraft(208);
  assert.deepEqual(await numbers(),['1','2','11']);
  await jump(11);
  assert.equal((await column(1)).length,8);
  assert.deepEqual(await numbers(),['1','10','11']);
  assert.ok(await el('[data-page-next]').isDisabled());
  await checkDraft(208);
  for(const n of [10,9,8,7,6])await jump(n);
  assert.deepEqual(await numbers(),['1','5','6','7','11']);
  assert.equal(await el('.web-page-numbers span').count(),2);
  assert.equal(new URL(page.url()).searchParams.get('tab'),'all');
  await checkDraft(208);
  await jump(1);
  await el('[data-page-next]').click();
  await checkDraft(208);
  const catalogSize=el('.web-catalog [name=size]');
  await catalogSize.selectOption('50');
  assert.deepEqual(await numbers(),['1','2','3','4','5']);
  assert.equal((await column(1)).length,50);
  await checkDraft(208);
  await el('.catalog-sites a').first().click();
  await checkDraft(22);
  await el('[data-quick-filter=tab][value=""]').click();
  await checkDraft(5);
  assert.equal(await catalogSize.inputValue(),'50');
  await filters('keyword').press('Enter');
  assert.equal((await column(1)).length,1);
  await el('[data-quick-filter=tab][value=all]').click();
  assert.equal(await filters('keyword').inputValue(),'');
  await catalogSize.selectOption('20');
  await el('[data-quick-filter=tab][value=""]').click();
  await filters('keyword').fill('未提交');
  await el('[data-ops-reset]').click();
  assert.equal(await filters('keyword').inputValue(),'');
  checks.push('商品草稿保留到明确提交，切换等级、在架状态、排序、店铺及分页时沿用已应用的查询');
  await el('[data-quick-filter=include][value="1"]').click();
  assert.equal((await column(6)).filter(t=>t.includes('已下架，无需处理')).length,4);
  await sortCycle('level',async order=>{
    const index=(await column(2)).findIndex(t=>t.includes('新加坡'));
    assert.equal(index,order==='asc'?8:order==='desc'?1:5);
  });
  await filters('keyword').fill('耳机');
  await shopTrigger.press('ArrowDown');
  assert.equal(await shopOptions.count(),8);
  await shopInput.fill('EX-US');
  await shopInput.press('Enter');
  await expectPath('/tk/products',{shop:'demo-US',include:'1'});
  assert.equal(await filters('keyword').inputValue(),'耳机');
  assert.deepEqual(await risks(),['4','1','68','23 分钟前']);
  assert.deepEqual(await catalogCounts(),['未违规 4','已违规 1','仅看未下架 3','含已下架 4']);
  assert.equal((await column(1)).length,4);
  await filters('keyword').press('Enter');
  assert.equal((await column(1)).length,1);
  assert.deepEqual(await catalogCounts(),['未违规 4','已违规 1','仅看未下架 3','含已下架 4']);
  await el('[data-ops-reset]').click();
  await chooseShop('demo-TH','EX-TH');
  await el('[data-quick-filter=include][value="1"]').click();
  await filters('level').selectOption('high');
  assert.equal((await column(1)).length,0);
  assert.deepEqual(await risks(),['3','1','45','23 分钟前']);
  assert.deepEqual(await catalogCounts(),['未违规 2','已违规 2','仅看未下架 1','含已下架 2']);
  await el('[data-ops-reset]').click();
  await el('[data-quick-filter=penalized][value="1"]').click();
  assert.deepEqual(await catalogCounts(),['未违规 5','已违规 7','仅看未下架 7','含已下架 7']);
  await el('[data-quick-filter=include][value="1"]').click();
  assert.deepEqual(await catalogCounts(),['未违规 9','已违规 7','仅看未下架 7','含已下架 7']);
  assert.equal((await column(5)).filter(t=>t==='未同步').length,1);
  {
    const unsynced=el('.catalog-table tbody tr').filter({hasText:'商品尚未同步'});
    assert.equal(await unsynced.count(),1);
    assert.match(await unsynced.innerText(),/违规记录中的商品信息/);
    await unsynced.locator('[data-product=evidence]').click();
    assert.match(await activeDialog().innerText(),/已被平台判罚[\s\S]*判罚国家 越南 · 未同步/);
    assert.doesNotMatch(await activeDialog().innerText(),/在售|已下架/);
    await page.keyboard.press('Escape');
    const ph=el('[data-product=evidence]').nth(4);
    await ph.click();
    const cards=activeDialog().locator('figure');
    assert.equal(await cards.count(),4);
    assert.deepEqual(await cards.locator('figcaption small').allInnerTexts().then(txt=>txt.slice(1)),
      ['判罚国家 美国','判罚国家 英国','判罚国家 菲律宾']);
    assert.match(await cards.first().innerText(),/判罚国家 菲律宾 · 在售/);
    await page.setViewportSize({width:320,height:768});
    await overflow('risk-multi-country-dark',320);
    await cards.last().scrollIntoViewIfNeeded();
    assert.ok(await activeDialog().locator('.web-content').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    await capture('risk-multi-country-dark');
    await page.keyboard.press('Escape');
    assert.ok(await ph.evaluate(b=>document.activeElement===b));
    await page.setViewportSize({width:1440,height:900});
    checks.push('163、164、172、173 全局词分列三地工单，判罚商品和样本区分国家，未同步商品保留来源，键盘关闭回焦');
  }
  await el('[data-product=evidence]').first().click();
  assert.equal(await activeDialog().locator('h2').innerText(),'判罚原因和品牌词来源');
  assert.equal(await activeDialog().locator('figure').count(),3);
  assert.match(await activeDialog().locator('figure').first().innerText(),/知识产权[\s\S]*侵犯商标/);
  assert.equal(await activeDialog().locator('figure').evaluateAll(nodes=>new Set(nodes.map(n=>n.offsetTop)).size),1);
  await capture('risk-brand-origin-dark');
  await page.setViewportSize({width:320,height:768});
  await overflow('risk-brand-origin-dark',320);
  assert.ok(await activeDialog().locator('.web-content').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await page.keyboard.press('Escape');
  await shown(el('[data-product=evidence]:focus'));
  await page.setViewportSize({width:1440,height:900});
  const tickets=el('.product-actions a').first();
  await tickets.click();
  await expectPath('/tk/violations',{shop:'demo-TH',keyword:'P-TH-3'});
  assert.deepEqual(await el('[data-ops-record]').evaluateAll(nodes=>nodes.map(n=>n.dataset.opsRecord)),['V-TH-3','V-TH-9']);
  await el('[data-ops-record="V-TH-9"]').click();
  assert.equal(await activeDialog().locator('.penalty-items small').innerText(),'商品 ID P-TH-3');
  await capture('risk-history-ticket-dark');
  await page.keyboard.press('Escape');
  await shown(el('[data-ops-record="V-TH-9"]:focus'));
  await page.goBack();
  await expectPath('/tk/products',{include:'1',penalized:'1'});
  await shown(el('.product-actions a:focus'));
  const penaltyButton=el('[data-ops-record]').first();
  const listedTitle=await penaltyButton.locator('xpath=ancestor::tr').locator('.product-cell b').innerText();
  await penaltyButton.click();
  await shown(activeDialog().locator('#web-title-violation'));
  assert.equal(await activeDialog().locator('.penalty-items b').innerText(),listedTitle);
  await activeDialog().locator('[data-penalty-image]').click();
  await shown(activeDialog().locator('svg'));
  await page.keyboard.press('Escape');
  await shown(el('[data-penalty-image]:focus'));
  await page.keyboard.press('Escape');
  await shown(el('[data-ops-record]:focus'));
  await el('[data-quick-filter=tab][value=all]').click();
  assert.match(await el('.web-pages').innerText(),/共 208 件/);
  assert.equal(await el('[data-product=performance]').count(),0);
  await el('.catalog-sites a').first().click();
  await expectPath('/tk/products',{tab:'all',shop:'demo-SG'});
  assert.deepEqual(await risks(),['6','22','0']);
  {
    await catalogSize.selectOption('50');
    const badge=text=>el('.catalog-table td:nth-child(5) [data-sync-tip]').filter({hasText:text}).first();
    const hint=el('.web-sync-tip[role=tooltip]');
    const tip=async(text,expected,by)=>{
      const node=badge(text);
      await node.scrollIntoViewIfNeeded();
      if(by==='keyboard'){
        await page.mouse.move(1,1);
        await node.locator('xpath=ancestor::tr').locator('[data-ops-shop]').focus();
        await page.keyboard.press('Tab');
        assert.ok(await node.evaluate(n=>n===document.activeElement));
      }else if(by==='hover')await node.hover();
      else await node.click();
      await shown(hint);
      assert.match(await hint.innerText(),expected);
      assert.equal(await node.getAttribute('aria-describedby'),await hint.getAttribute('id'));
      assert.ok(await hint.evaluate(t=>{
        const r=t.getBoundingClientRect();
        return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;
      }));
      return node;
    };
    const clear=async node=>{
      await page.keyboard.press('Escape');
      await hidden(hint);
      assert.equal(await node.getAttribute('aria-describedby'),null);
    };
    assert.equal((await column(5)).filter(v=>v==='已算').length,19);
    const active=await tip('待重算',/算法.*下次同步/,'keyboard');
    await capture('product-fingerprint-outdated-dark');
    await clear(active);
    await clear(await tip('已算',/可用于侵权比对/,'hover'));
    await appearance('theme').selectOption('light');
    await clear(await tip('未算',/旧版插件.*下载主图/,'hover'));
    await page.setViewportSize({width:320,height:768});
    const plain=await tip('纯色图',/高风险.*不采用/,'click');
    await capture('product-fingerprint-plain-light');
    await clear(plain);
    await page.setViewportSize({width:1440,height:900});
    await appearance('theme').selectOption('dark');
    await catalogSize.selectOption('20');
    await tip('待重算',/算法/,'click');
    await el('[data-page-next]').click();
    await hidden(hint);
    assert.deepEqual(await column(5),['纯色图','已算']);
    await jump(1);
    checks.push('158、162 指纹按版本及图片信息显示四种状态，排序分页不改变标志，键盘、悬停、点击及窄屏提示');
  }
  assert.equal(await el('.catalog-current a').innerText(),'看全部');
  await el('.catalog-current a').click();
  assert.deepEqual(await risks(),['6','208','0']);
  await el('.catalog-sites a').last().click();
  assert.deepEqual(await risks(),['6','0','0']);
  assert.equal((await column(1)).length,0);
  await el('[data-quick-filter=tab][value=""]').click();
  assert.equal(new URL(page.url()).searchParams.has('shop'),false);
  assert.deepEqual(await catalogCounts(),['未违规 5','已违规 7','仅看未下架 5','含已下架 9']);
  await chooseShop('demo-VN','ex-vn');
  assert.deepEqual(await risks(),['1','0','0','23 分钟前']);
  assert.doesNotMatch(await el('.overview-cards').innerText(),/在架 — 件/);
  await el('[data-quick-filter=tab][value=all]').click();
  assert.deepEqual(await risks(),['6','208','0']);
  await captureLayouts('all-products');
  await checkLongTable(page, '.catalog-table', capture);
  await appearance('theme').selectOption('light');
  await appearance('density').selectOption('standard');
  await checkLongTable(page, '.catalog-table', capture);
  await checkCatalogHistory(page);
  await el('[data-page-next]').click();
  await expectPath('/tk/products',{page:'2'});
  await el('[data-sort=price]').click();
  await el('[data-quick-filter=removed][value="1"]').click();
  assert.match(await el('.web-pages').innerText(),/共 11 件/);
  assert.equal((await column(5)).filter(text=>text==='已算').length,10);
  assert.equal((await column(5)).filter(text=>text==='未算').length,1);
  await el('[data-sort=price]').click();
  await el('[data-sort=price]').click();
  await sortCycle('price',async order=>{
    const rows=await column(3);
    assert.equal(rows[0],order==='desc'?'1149 ~ 1359':order==='asc'?'12.99':'349 ~ 559');
  });
  await sortCycle('created',async order=>{
    const rows=await column(3);
    assert.equal(rows[0],order==='asc'?'36.99':'349 ~ 559');
  });
  checks.push('161～165 选店更新顶部，等级和标题只筛列表。按商品查同站两张工单，保留单条详情，三次排序复位');
  await open('/tk/keywords');
  assert.match(await el('.web-pages').innerText(),/共 14 条/);
  assert.equal(await el('[data-product=remove]').count(),14);
  const sizeOptions=()=>catalogSize.locator('option').evaluateAll(opts=>opts.map(o=>o.value));
  const appliedKeyword=()=>new URL(page.url()).searchParams.get('keyword');
  assert.deepEqual(await sizeOptions(),['20','50','100']);
  assert.ok((await column(5)).every(name=>/演示账号\s*我/.test(name)));
  await filters('keyword').fill('  飞鸟  ');
  await filters('keyword').press('Enter');
  assert.equal(appliedKeyword(),'飞鸟');
  await filters('keyword').fill('夏木');
  await filters('audience').selectOption('global');
  assert.equal(await filters('keyword').inputValue(),'夏木');
  assert.match((await column(1))[0],/飞鸟/);
  await filters('audit').selectOption('rejected');
  assert.equal((await column(1)).length,0);
  assert.equal(appliedKeyword(),'飞鸟');
  await filters('keyword').press('Enter');
  assert.match((await column(1))[0],/夏木/);
  await filters('keyword').fill('海风');
  await catalogSize.selectOption('100');
  assert.equal(appliedKeyword(),'夏木');
  assert.equal(await filters('keyword').inputValue(),'海风');
  assert.match((await column(1))[0],/夏木/);
  await capture('keywords-draft-light');
  await appearance('theme').selectOption('dark');
  await el('html[data-xg-theme=dark]').waitFor({state:'attached'});
  assert.equal(await filters('keyword').inputValue(),'海风');
  assert.equal(appliedKeyword(),'夏木');
  await capture('keywords-draft-dark');
  await form.locator('[data-ops-reset]').click();
  assert.equal(await filters('keyword').inputValue(),'');
  assert.equal(await catalogSize.inputValue(),'100');
  assert.equal((await column(1)).length,14);
  checks.push('169、171 词库按回车查词，切范围、审核状态、页长保留草稿，重置保留页长，创建人单列本人标志');
  const keywordTip=el('.web-keyword-tip');
  const wordBadges=el('[data-keyword-tip]');
  const focusKeywordStatus=async()=>{
    await page.mouse.move(1,1);
    await el('[data-product=remove]').first().focus();
    await page.keyboard.press('Shift+Tab');
    assert.ok(await wordBadges.first().evaluate(node=>node.matches(':focus-visible')));
  };
  await focusKeywordStatus();
  await shown(keywordTip);
  assert.match(await keywordTip.innerText(),/全局生效.*平台审核/);
  await capture('keywords-approved-tip');
  await page.keyboard.press('Escape');
  await hidden(keywordTip);
  await wordBadges.nth(3).hover();
  await shown(keywordTip);
  assert.match(await keywordTip.innerText(),/审核通过后/);
  await page.keyboard.press('Escape');
  await hidden(keywordTip);
  await captureLayouts('keywords');
  await filters('audience').selectOption('self');
  assert.equal(await wordBadges.count(),8);
  await focusKeywordStatus();
  await shown(keywordTip);
  assert.match(await keywordTip.innerText(),/本人.*无需审核/);
  await page.keyboard.press('Escape');
  await filters('audit').selectOption('pending');
  assert.equal(await wordBadges.count(),0);
  await filters('audience').selectOption('global');
  assert.equal(await wordBadges.count(),2);
  await filters('audit').selectOption('rejected');
  assert.equal(await wordBadges.count(),1);
  await wordBadges.first().click();
  await shown(keywordTip);
  assert.match(await keywordTip.innerText(),/未通过.*误判/);
  await page.keyboard.press('Escape');
  await filters('audit').selectOption('approved');
  assert.match(await el('.web-pages').innerText(),/共 3 条/);
  await el('[data-product=remove]').first().click();
  await shown(activeDialog().locator('[data-login]'));
  await page.keyboard.press('Escape');
  assert.equal(await wordBadges.count(),3);
  await el('[data-product=add]').click();
  await shown(activeDialog().locator('[data-login]'));
  await page.keyboard.press('Escape');
  await open('/tk/penalty-library');
  assert.match(await el('.web-pages').innerText(),/共 30 个/);
  assert.deepEqual(await sizeOptions(),['50','100','200']);
  assert.equal(await catalogSize.inputValue(),'50');
  assert.deepEqual(await filters('region').locator('option').allInnerTexts(),
    ['全部国家','全局','美国','泰国','英国','印度尼西亚','马来西亚']);
  assert.equal((await column(3)).filter(v=>v==='手工').length,3);
  const brandHints=el('[data-brand-tip]'),brandHint=el('.web-brand-tip');
  assert.equal(await brandHints.count(),12);
  assert.match((await column(5))[12],/新加坡有违规罚单/);
  assert.match((await column(5))[26],/美国有违规罚单/);
  await page.mouse.move(1,1);
  await el('[data-sort=occurrences]').focus();
  await page.keyboard.press('Tab');
  await shown(brandHint);
  assert.ok(await brandHints.first().evaluate(node=>node.matches(':focus-visible')));
  assert.match(await brandHint.innerText(),/泰国、马来西亚/);
  await capture('brand-countries-dark');
  await page.keyboard.press('Escape');
  await hidden(brandHint);
  await brandHints.nth(1).hover();
  await shown(brandHint);
  assert.match(await brandHint.innerText(),/美国、马来西亚、菲律宾、泰国、英国/);
  await page.keyboard.press('Escape');
  await hidden(brandHint);
  await captureLayouts('penalty-library');
  await filters('keyword').fill('海风');
  await sortCycle('occurrences',async order=>{
    const rows=await column(4);
    assert.equal(rows.indexOf('—'),order==='asc'?0:order==='desc'?29:26);
    assert.equal(await filters('keyword').inputValue(),'海风');
  });
  await catalogSize.selectOption('200');
  await filters('region').selectOption('global');
  assert.equal(await el('.catalog-table tbody tr').count(),17);
  await el('[data-quick-filter=status][value=ignored]').click();
  assert.equal(await el('.catalog-table tbody tr').count(),1);
  assert.equal(await filters('keyword').inputValue(),'海风');
  assert.equal(appliedKeyword(),null);
  await form.locator('[data-ops-reset]').click();
  assert.equal(await catalogSize.inputValue(),'200');
  assert.equal(await filters('keyword').inputValue(),'');
  await filters('keyword').fill('晴岛');
  await filters('keyword').press('Enter');
  await filters('keyword').fill('海风');
  await el('[data-quick-filter=status][value=ignored]').click();
  assert.equal((await column(1)).length,0);
  await el('[data-quick-filter=status][value=""]').click();
  assert.deepEqual(await column(1),['晴岛']);
  await filters('keyword').press('Enter');
  assert.deepEqual(await column(1),['海风']);
  checks.push('174 判罚库切状态、国家、排序、200 个每页沿用已应用条件，保留输入直至提交或重置');
  // Restore a bookmarked scope in the same app session. Guest navigation
  // must keep the single initial overview request for all demo pages.
  await page.evaluate(()=>{
    history.pushState(null,'','/tk/penalty-library?country=us&status=active&sort=hits_asc&pageSize=20');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await shown(el('.catalog-table'));
  assert.equal(await filters('region').inputValue(),'US');
  assert.equal((await column(4))[0],'6 次');
  assert.equal((await column(4)).length,6);
  await form.locator('[data-ops-reset]').click();
  assert.equal(await filters('region').inputValue(),'');
  assert.equal((await column(4))[0],'—');
  assert.equal((await column(4)).length,20);
  assert.equal(await catalogSize.inputValue(),'20');
  await filters('keyword').fill('草稿');
  await el('[data-page-next]').click();
  assert.equal(await filters('keyword').inputValue(),'草稿');
  assert.equal(appliedKeyword(),null);
  assert.equal((await column(4)).length,10);
  assert.equal((await column(4)).at(-1),'64 次');
  await appearance('theme').selectOption('light');
  await appearance('density').selectOption('standard');
  await el('[data-page-prev]').click();
  await open('/tk/penalty-library');
  await page.setViewportSize({width:390,height:768});
  await brandHints.first().click();
  await shown(brandHint);
  assert.equal(await brandHints.first().locator('.web-pill').evaluate(node=>{
    const range=document.createRange();
    range.selectNodeContents(node);
    return new Set(Array.from(range.getClientRects(),rect=>Math.round(rect.top))).size;
  }),1);
  assert.ok(await brandHint.evaluate(node=>{
    const rect=node.getBoundingClientRect();
    return rect.left>=0&&rect.right<=innerWidth&&rect.top>=0&&rect.bottom<=innerHeight;
  }));
  await capture('brand-countries-narrow');
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:1440,height:900});
  checks.push('173、174 多国证据可键盘、悬停、点击展开。单国来源与全局覆盖分开，重置保留排序和页长');
  checks.push('风险四卡、判罚和品牌来源、已下架交叉计数、全部商品翻页、个人词库只读、品牌分国和忽略');
  for(const url of ['/tk/selection','/tk/ads','/tk/ads/rules']){
    await open(url);
    await shown(el('.web-auth-required [data-login]'));
    assert.equal(await workspace.locator('table,iframe,[data-demo-guide]').count(),0);
    await captureLayouts(url.slice(4).replace('/','-'));
  }
  await appearance('theme').selectOption('light');
  await appearance('density').selectOption('standard');
  checks.push('星轨选品、广告及自动规则未登录不产生示例或授权请求');
  await open('/tk');
  await el('.overview a[href="/tk/shops?tag=normal"]').click();
  assert.equal(await el('[data-ops-shop]').count(),5);
  await page.goBack();
  await el('.overview a[href="/tk/shops?tag=second_review"]').click();
  assert.equal(await el('[data-ops-shop]').count(),1);
  await page.goBack();
  await el('.trend-bars a').filter({hasText:'违规扣分'}).click();
  await expectPath('/tk/violations',{punishment:'违规扣分'});
  assert.equal(await el('[data-ops-record]').count(),20);
  assert.match(await el('.web-pages').innerText(),/共 27 条/);
  await page.goBack();
  await el('.recent-row').first().click();
  await expectPath('/tk/violations',{shop:'demo-TH',keyword:'V-TH-0'});
  const guestRead={action:'overview',method:'GET'};
  assert.deepEqual(state.requests,[guestRead]);
  await page.reload();
  await shown(el('[data-ops-record]'));
  assert.equal(await el('[data-ops-record]').count(),1);
  await el('[data-ops-record]').click();
  assert.equal(await activeDialog().locator('.penalty-items').count(),0);
  assert.match(await activeDialog().innerText(),/服务指标违规/);
  assert.equal(await activeDialog().locator('.violation-guide strong').innerText(),'整改履约与服务');
  assert.equal(await activeDialog().locator('.violation-guide li').count(),3);
  assert.equal(await activeDialog().locator('.web-advice').innerText(),'请在卖家中心核对该条模拟记录和相关材料。');
  assert.match(await activeDialog().locator('dl').innerText(),/店铺 DEMO-TH.*泰国.*Service_Negative_Feedback_Rate/s);
  await capture('violation-service-light');
  const box=await activeDialog().boundingBox();
  assert.equal(box.x+box.width,1440);
  await page.keyboard.press('Escape');
  assert.equal(await el('[data-ops-record]').evaluate(b=>b===document.activeElement),true);
  await open('/tk/health');
  assert.deepEqual(state.requests,[guestRead,guestRead]);
  await page.reload();
  {
    const original={theme:await appearance('theme').inputValue(),density:await appearance('density').inputValue()};
    const listEntry=el('[data-ops-health="demo-US"]');
    const detail=el('dialog.web-health'),drawer=el('dialog.web-reviews');
    const checkInside=async dialog=>{
      assert.deepEqual(await dialog.locator('header,footer,.web-content,.health-pair,section,.web-item,.review-meta,.review-reply')
        .evaluateAll(nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className||n.tagName)),[]);
    };
    for(const [theme,density] of [['light','standard'],['dark','compact']]){
      await appearance('theme').selectOption(theme);
      await appearance('density').selectOption(density);
      await listEntry.click();
      await shown(detail);
      assert.equal(await detail.locator('.health-pair > section').count(),2);
      assert.equal(await detail.locator('.health-ticket').count(),5);
      assert.equal(await detail.locator('.health-ticket [aria-haspopup=dialog]').count(),5);
      assert.equal(await detail.locator('.web-review .web-pill[data-tone=warning]').count(),1);
      assert.equal(await detail.locator('.web-review .web-pill[data-tone=good]').count(),4);
      assert.equal(await detail.locator('.web-review .review-reply').count(),4);
      for(const width of [1440,1025,1024,768,390,320]){
        await page.setViewportSize({width,height:width>1000?900:760});
        const dialog=await detail.boundingBox();
        assert.equal(dialog.width,Math.min(980,width-32));
        assert.ok(Math.abs(2*dialog.x+dialog.width-width)<2);
        const left=await detail.locator('#recent-violations').boundingBox();
        const right=await detail.locator('#recent-reviews').boundingBox();
        if(width>1024)assert.ok(left.x<right.x && Math.abs(left.y-right.y)<2);
        else assert.ok(left.y<right.y && Math.abs(left.x-right.x)<2);
        await checkInside(detail);
        await overflow('health-summary-'+theme,width);
        if(width===1440 || width===320)await capture('health-summary-'+theme+'-'+width);
      }
      await detail.locator('[data-ops-reviews]').click();
      await shown(drawer);
      for(const width of [320,390,560,768,1440]){
        await page.setViewportSize({width,height:width>1000?900:760});
        const box=await drawer.boundingBox();
        assert.equal(box.width,Math.min(width,560));
        assert.equal(box.width+box.x,width);
        await checkInside(drawer);
        await overflow('review-drawer-'+theme,width);
        if(width===320||width===1440)await capture('review-drawer-'+theme+'-'+width);
      }
      await page.keyboard.press('Escape');
      await shown(detail.locator('[data-ops-reviews]:focus'));
      await page.keyboard.press('Escape');
      await shown(el('[data-ops-health=demo-US]:focus'));
    }
    await appearance('theme').selectOption(original.theme);
    await appearance('density').selectOption(original.density);
    checks.push('123～124 健康摘要 1024 与 1025 宽度切换，左右标签、回复与 560 评价抽屉，深浅色和键盘返回');
  }
  await el('[data-ops-health="demo-SG"]').click();
  assert.ok(await activeDialog().locator('[data-step="-1"]').isDisabled());
  assert.equal(await activeDialog().locator('[data-ops-reviews]').innerText(),'未回复 0 条，看全部评价 →');
  await activeDialog().locator('[data-ops-reviews]').click();
  assert.deepEqual(await activeDialog().locator('[data-review-tab]').allInnerTexts(),['差评 1','未回复差评 0','全部评价 1']);
  assert.match(await activeDialog().innerText(),/中评 3 · 好评 126/);
  await activeDialog().locator('[data-review-tab=unreplied]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await activeDialog().locator('.web-review-rows [role=status]').innerText(),'差评都回复过了。');
  assert.equal(await activeDialog().locator('.web-review-pages').isVisible(),false);
  await capture('review-replied-light');
  await page.keyboard.press('Escape');
  await shown(el('[data-ops-reviews]:focus'));
  await activeDialog().locator('[data-ops-record="V-SG-0"]').click();
  assert.equal(await activeDialog().locator('[data-penalty-image]').count(),0);
  await page.keyboard.press('Escape');
  await shown(el('[data-ops-record="V-SG-0"]:focus'));
  await page.keyboard.press('Escape');
  await shown(el('[data-ops-health="demo-SG"]:focus'));
  await el('[data-ops-health="demo-TH"]').click();
  await activeDialog().locator('[data-ops-record="V-TH-2"]').click();
  assert.equal(await activeDialog().locator('.penalty-items small').innerText(),'商品 ID P-TH-2');
  await capture('penalty-demo');
  await activeDialog().locator('[data-penalty-image]').click();
  await shown(activeDialog().locator('svg'));
  assert.equal(await dialogs().count(),3);
  for(const selector of ['[data-penalty-image]','[data-ops-record]','[data-ops-health]']) {
    await page.keyboard.press('Escape');
    await shown(el(selector+':focus'));
  }
  {
    const ph=el('[data-ops-health="demo-PH"]');
    await ph.click();
    const detail=el('dialog.web-health');
    assert.equal(await detail.locator('footer span').innerText(),'第 5 / 7 家');
    assert.deepEqual(await detail.locator('[data-ops-record]').evaluateAll(nodes=>nodes.map(n=>n.dataset.opsRecord)),
      ['V-PH-0','V-PH-1','V-PH-2','V-PH-3','V-PH-4']);
    assert.equal(await detail.locator('.web-review').count(),5);
    assert.equal(await detail.locator('[data-review-zoom]').count(),9);
    assert.equal(await detail.locator('.web-review').last().getByText(/R-PH-4/).count(),1);
    const recentRatings=detail.locator('.web-review .web-between');
    assert.deepEqual(await recentRatings.locator('strong').allInnerTexts(),
      [1,2,1,1,2].map(n=>n+' 星差评'));
    assert.match(await recentRatings.first().innerText(),/未回复.*2026-12-15 08:39/);
    assert.match(await recentRatings.last().innerText(),/未回复.*2026-12-01 10:56/);
    await detail.locator('.web-review').first().locator('[data-review-zoom]').first().click();
    await shown(activeDialog().locator('svg'));
    assert.equal(await activeDialog().locator('h2').innerText(),'便携水杯');
    assert.equal(await activeDialog().locator('p').innerText(),'商品 ID P-PH-0');
    await page.keyboard.press('Escape');
    await shown(detail.locator('[data-review-zoom]:focus'));
    await detail.locator('[data-ops-reviews]').click();
    const reviews=el('dialog.web-reviews');
    assert.deepEqual(await reviews.locator('[data-review-tab]').allInnerTexts(),['差评 11','未回复差评 5','全部评价 11']);
    assert.match(await reviews.innerText(),/中评 9 · 好评 164/);
    assert.equal(await reviews.locator('.web-review').count(),11);
    assert.match(await reviews.locator('.web-review').last().innerText(),/已回复.*2026-11-16 21:03/);
    await capture('reviews-demo-light');
    await reviews.locator('[data-review-tab=unreplied]').click();
    assert.equal(await reviews.locator('.web-review').count(),5);
    const photo=reviews.locator('.review-photos button').last();
    await photo.focus();
    const scroll=()=>reviews.locator('.web-content').evaluate(n=>n.scrollTop);
    const before=await scroll();
    await photo.press('Enter');
    assert.equal(await dialogs().count(),3);
    assert.equal(await activeDialog().locator('h2').innerText(),'买家图片 2 / 2');
    assert.equal(await activeDialog().locator('p').innerText(),'便携水杯');
    await page.keyboard.press('ArrowRight');
    assert.equal(await activeDialog().locator('h2').innerText(),'买家图片 2 / 2');
    await capture('review-photo-light');
    await page.keyboard.press('Escape');
    await shown(reviews.locator('[data-review-zoom]:focus'));
    assert.equal(await scroll(),before);
    assert.equal(await reviews.locator('[aria-pressed=true]').getAttribute('data-review-tab'),'unreplied');
    await page.keyboard.press('Escape');
    await shown(detail.locator('[data-ops-reviews]:focus'));
    const inspectTab=async (tab,count)=>{
      await detail.locator('[data-ops-reviews]').click();
      await shown(reviews);
      assert.equal(await reviews.locator('[aria-pressed=true]').getAttribute('data-review-tab'),tab);
      assert.equal(await reviews.locator('.web-review').count(),count);
      await page.keyboard.press('Escape');
      await shown(detail.locator('[data-ops-reviews]:focus'));
    };
    await inspectTab('unreplied',5);
    await detail.locator('[data-step="1"]').click();
    await detail.locator('[data-step="-1"]').click();
    await inspectTab('unreplied',5);
    await page.keyboard.press('Escape');
    await shown(el('[data-ops-health="demo-PH"]:focus'));
    await el('[data-quick-filter=kind][value=severe]').click();
    await ph.click();
    await inspectTab('unreplied',5);
    await page.keyboard.press('Escape');
    await shown(el('[data-ops-health="demo-PH"]:focus'));
    await el('[data-quick-filter=kind][value=""]').click();
    await ph.click();
    for(const [region,count,unread] of [['VN',5,6],['ID',1,1]]) {
      await detail.locator('[data-step="1"]').click();
      assert.equal(await detail.locator('.web-review').count(),count);
      assert.match(await detail.locator('.web-review').first().innerText(),new RegExp('R-'+region+'-0'));
      assert.match(await detail.locator('[data-ops-reviews]').innerText(),new RegExp('未回复 '+unread+' 条'));
      assert.equal(await detail.locator('.web-content').evaluate(n=>n.scrollTop),0);
      if(region==='VN')await inspectTab('negative',8);
    }
    assert.ok(await detail.locator('[data-step="1"]').isDisabled());
    await page.keyboard.press('Escape');
    await shown(el('[data-ops-health="demo-PH"]:focus'));
    await ph.click();
    await inspectTab('negative',11);
    await detail.locator('[data-ops-reviews]').click();
    await reviews.locator('[data-review-tab=all]').click();
    await page.keyboard.press('Escape');
    await shown(detail.locator('[data-ops-reviews]:focus'));
    await inspectTab('all',11);
    await detail.locator('a[href="/tk/violations?shop=demo-PH"]').click();
    await expectPath('/tk/violations',{shop:'demo-PH'});
    assert.equal(await el('[data-ops-record]').count(),8);
    await page.goBack();
    await expectPath('/tk/health');
    await shown(ph);
  }
  await el('[data-quick-filter=kind][value=severe]').click();
  assert.equal(await el('[data-ops-health]').count(),3);
  await el('[data-ops-health="demo-PH"]').click();
  assert.equal(await activeDialog().locator('footer span').innerText(),'第 2 / 3 家');
  await page.keyboard.press('Escape');
  await hidden(activeDialog());
  checks.push('123、124 最近各五条，完整八条违规和十一条评价，未回复与切店首尾，主图、晒图和三层焦点');
  await el('[data-quick-filter=kind][value=""]').click();
  const healthOrder=()=>el('[data-ops-health]').evaluateAll(nodes=>nodes.map(n=>n.dataset.opsHealth));
  const defaultHealth=await healthOrder();
  const moreHealth=el('[data-health-more]');
  const healthOptions=el('#health-options');
  {
    const before=state.requests.length;
    const group=el('[data-quick-filter=kind]');
    const reply=filters('unreplied');
    const overview=el('.metrics-health strong');
    assert.deepEqual(defaultHealth,['demo-SG','demo-US','demo-MY','demo-TH','demo-PH','demo-VN','demo-ID']);
    assert.deepEqual(await overview.allTextContents(),['42','12','5','4','18','1']);
    assert.match(await el('.web-records tbody tr').first().locator('td').nth(5).innerText(),/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);
    await hidden(healthOptions);
    assert.equal(await moreHealth.getAttribute('aria-expanded'),'false');
    await shown(reply);
    await shown(shopTrigger);
    await capture('health-filters');
    await reply.check();
    await chooseShop('demo-US');
    assert.deepEqual(await overview.allTextContents(),['6','1','0','0','1','0']);
    await group.last().click();
    assert.deepEqual(await group.allTextContents(),['全部店铺 1','有严重违规 0']);
    assert.deepEqual(await overview.allTextContents(),Array(6).fill('0'));
    assert.match(await el('.metrics-health').innerText(),/差评率 —/);
    await shown(el('.web-list .ops-empty'));
    assert.ok(await reply.isChecked());
    await group.first().click();
    await el('[data-shop-clear]').click();
    await chooseShop('demo-PH');
    await el('[data-ops-health=demo-PH]').click();
    await activeDialog().locator('[data-ops-reviews]').click();
    assert.equal(await activeDialog().locator('[aria-pressed=true]').getAttribute('data-review-tab'),'negative');
    assert.deepEqual(await activeDialog().locator('[data-review-tab]').allInnerTexts(),['差评 11','未回复差评 5','全部评价 11']);
    await page.keyboard.press('Escape');
    await shown(activeDialog().locator('[data-ops-reviews]'));
    await page.keyboard.press('Escape');
    await hidden(activeDialog());
    await chooseShop('demo-SG');
    assert.match(await el('.web-list .ops-empty').innerText(),/没有符合条件的店铺/);
    await el('[data-shop-clear]').click();
    await reply.uncheck();
    await moreHealth.press('Enter');
    await shown(healthOptions);
    await filters('keyword').fill('尚未提交');
    await filters('region').selectOption('US');
    await group.last().click();
    await el('[data-sort=violations]').click();
    assert.equal(await filters('keyword').inputValue(),'尚未提交');
    assert.equal(await filters('region').inputValue(),'US');
    assert.equal(new URL(page.url()).searchParams.has('region'),false);
    assert.equal(await filters('kind').inputValue(),'severe');
    assert.equal(await filters('sort').inputValue(),'violations');
    assert.equal(appliedKeyword(),null);
    assert.equal((await healthOrder()).length,3);
    await group.first().click();
    await filters('keyword').fill('EX-US');
    await submitFilters();
    assert.deepEqual(await healthOrder(),['demo-US']);
    assert.match(await moreHealth.innerText(),/更多筛选 \(2\)/);
    await moreHealth.click();
    await hidden(healthOptions);
    await reply.check();
    await hidden(healthOptions);
    assert.equal(appliedKeyword(),'EX-US');
    await moreHealth.press('Space');
    await shown(healthOptions);
    await resetFilters();
    await shown(filters('keyword').and(el(':focus')));
    assert.deepEqual(await healthOrder(),defaultHealth);
    assert.equal(state.requests.length,before);
    checks.push('健康页六项汇总、美国店与严重空结果、未回复联动、按秒时间、更多筛选键盘与草稿、展开和重置');
  }
  for(const field of ['violations','reviews','latest'])await sortCycle(field,async order=>{
    if(!order)assert.deepEqual(await healthOrder(),defaultHealth);
  });
  await el('[data-sort=health]').click();
  assert.equal(await el('[data-ops-health]').first().getAttribute('data-ops-health'),'demo-VN');
  await filters('keyword').fill('还没有提交');
  const beforePicker=page.url();
  await shopTrigger.press('ArrowDown');
  await shown(shopInput);
  assert.equal(await shopOptions.count(),9);
  assert.match(await shopOptions.last().innerText(),/已搁置/);
  await capture('shop-picker-light');
  await shopInput.fill('北美');
  assert.match(await el('.web-picker small').innerText(),/匹配 1 家/);
  assert.match(await el('.web-picker [role=option]:visible').innerText(),/野径家居.*美国.*EX-US/);
  await shopInput.press('Enter');
  await expectPath('/tk/health',{shop:'demo-US'});
  assert.equal(await filters('keyword').inputValue(),'还没有提交');
  const reviewCard=el('.metrics-health a').filter({hasText:'未回复差评'});
  assert.match(await reviewCard.innerText(),/差评率 1\.5%/);
  assert.match(await el('.web-records tbody').innerText(),/差评率 0\.9%/);
  assert.equal(new URL(page.url()).searchParams.has('keyword'),false);
  assert.equal(await el('[data-ops-health]').count(),1);
  await shopTrigger.click();
  await shopInput.fill('不存在的店铺');
  assert.match(await el('.web-picker small').innerText(),/没有匹配/);
  await shopInput.press('Enter');
  await shopInput.press('Escape');
  await shown(el('[data-shop-trigger]:focus'));
  assert.equal(await filters('shop').inputValue(),'demo-US');
  await page.goBack();
  await page.waitForURL(beforePicker);
  await chooseShop('demo-US','ex-us');
  await submitFilters();
  await el('[data-ops-shop]').hover();
  await shown(el('.web-copy-panel'));
  assert.match(await el('.web-copy-panel').innerText(),/北美家居店/);
  assert.match(await el('.web-copy-panel').innerText(),/美国/);
  await el('.web-copy-panel [data-copy="code"]').click();
  await shown(el('.web-copy-panel [role=status]').filter({hasText:/已复制|复制失败/}));
  await el('[data-shop-clear]').click();
  assert.equal(await el('[data-ops-health]').count(),7);
  assert.match(await reviewCard.innerText(),/差评率 3\.4%/);
  await el('[data-quick-filter=kind][value=severe]').click();
  assert.deepEqual(await el('.metrics-health strong').allTextContents(),['21','5','5','2','13','1']);
  assert.match(await reviewCard.innerText(),/差评率 6\.5%/);
  assert.equal(await el('.web-records .web-pill').filter({hasText:'已封店'}).count(),1);
  await capture('health-severe');
  await form.locator('[name=unreplied]').check();
  assert.match(await reviewCard.innerText(),/差评率 6\.5%/);
  await el('[data-quick-filter=kind][value=""]').click();
  await form.locator('[name=unreplied]').check();
  assert.equal(await el('[data-ops-health]').count(),6);
  assert.deepEqual(await el('.metrics-health strong').allTextContents(),['40','12','5','4','18','1']);
  assert.match(await reviewCard.innerText(),/差评率 3\.7%/);
  assert.deepEqual(await el('[data-quick-filter=kind]').allTextContents(),['全部店铺 6','有严重违规 3']);
  await chooseShop('demo-TH');
  await el('[data-quick-filter=kind][value=severe]').click();
  assert.deepEqual(await el('[data-quick-filter=kind]').allTextContents(),['全部店铺 1','有严重违规 0']);
  assert.deepEqual(await el('.ops-metrics strong').allTextContents(),Array(6).fill('0'));
  await el('[data-quick-filter=kind][value=""]').click();
  assert.match(await reviewCard.innerText(),/差评率 3\.4%/);
  assert.match(await el('.web-records tbody').innerText(),/差评率 3\.1%/);
  await el('[data-ops-shop=demo-TH]').hover();
  await shown(el('.web-copy-panel'));
  assert.doesNotMatch(await el('.web-copy-panel').innerText(),/备注/);
  await el('.ops-metrics a').first().click();
  await expectPath('/tk/violations',{shop:'demo-TH'});
  assert.equal(await el('[data-ops-record]').count(),10);
  assert.deepEqual(await el('.ops-metrics strong').allTextContents(),['42','12','5','4']);
  await appearance('theme').selectOption('dark');
  await appearance('density').selectOption('compact');
  await page.setViewportSize({width:320,height:640});
  await shopTrigger.click();
  await shown(shopInput);
  await shopInput.press('ArrowDown');
  await shopInput.press('ArrowUp');
  assert.equal(await shopInput.getAttribute('aria-activedescendant'),await el('.web-picker [data-key="demo-TH"]').getAttribute('id'));
  const pickerBox=await el('.web-picker-dialog').boundingBox();
  assert.ok(pickerBox.x>=0 && pickerBox.x+pickerBox.width<=320 && pickerBox.y>=0 && pickerBox.y+pickerBox.height<=640,JSON.stringify(pickerBox));
  await overflow('shop-picker-dark-compact',320);
  await capture('shop-picker-dark-320');
  await shopInput.fill('榕树');
  await shopInput.press('Enter');
  assert.equal(await el('[data-ops-record]').count(),6);
  assert.deepEqual(await el('[data-quick-filter=kind]').allTextContents(),['全部 42','严重违规 5']);
  await page.setViewportSize({width:1440,height:900});
  await resetFilters();
  const dueOnly=el('[data-only-due]');
  const ticketIds=()=>el('[data-ops-record]').evaluateAll(nodes=>nodes.map(n=>n.dataset.opsRecord));
  const urgentTickets=['V-PH-0','V-TH-2','V-TH-3','V-VN-1'];
  await filters('keyword').fill('侵犯商标');
  assert.equal((await ticketIds()).length,20);
  await dueOnly.check();
  await shown(el('[data-only-due]:focus'));
  assert.equal(new URL(page.url()).searchParams.get('dueSoon'),'1');
  assert.equal(new URL(page.url()).searchParams.has('dueDays'),false);
  assert.equal((await dueOnly.locator('..').innerText()).trim(),'只看临期');
  assert.deepEqual(await ticketIds(),urgentTickets);
  assert.equal(await filters('keyword').inputValue(),'侵犯商标');
  assert.equal(new URL(page.url()).searchParams.has('keyword'),false);
  assert.equal(await filters('reason').locator('option').count(),19);
  assert.equal(await filters('region').locator('option').count(),8);
  assert.equal(await filters('punishment').locator('option').count(),12);
  assert.equal(await filters('appeal').locator('option').count(),9);
  assert.equal(await filters('reason').locator('[value="侵犯商标"]').innerText(),'侵犯商标（5）');
  await el('[data-quick-filter=kind][value=severe]').click();
  assert.deepEqual(await ticketIds(),['V-PH-0','V-VN-1']);
  assert.match(await el('.web-urgent').last().innerText(),/剩 1 天/);
  const urgentTime=el('.web-urgent time').last();
  const urgentDate=await urgentTime.innerText();
  assert.match(urgentDate,/^\d{4}-\d{2}-\d{2}$/);
  assert.equal(await urgentTime.getAttribute('title'),urgentDate);
  assert.equal(await urgentTime.getAttribute('aria-label'),urgentDate);
  await el('[data-ops-record="V-VN-1"]').click();
  await shown(activeDialog());
  assert.equal(await activeDialog().locator('dt').filter({hasText:'申诉截止'}).evaluate(n=>n.nextElementSibling.innerText),
    urgentDate+' · 剩 1 天');
  await page.keyboard.press('Escape');
  await shown(el('[data-ops-record="V-VN-1"]:focus'));
  assert.match(await el('.web-records').innerText(),/可以再次申诉/);
  assert.equal(await filters('reason').locator('option').count(),19);
  await el('[data-quick-filter=kind][value=""]').click();
  const byDeadline=el('[data-sort=deadline]');
  for(const ids of [['V-TH-3','V-PH-0','V-TH-2','V-VN-1'],['V-VN-1','V-TH-2','V-PH-0','V-TH-3'],urgentTickets]) {
    await byDeadline.click();
    await shown(el('[data-sort=deadline]:focus'));
    assert.deepEqual(await ticketIds(),ids);
    assert.equal(await filters('keyword').inputValue(),'侵犯商标');
  }
  const penalty=el('[data-penalty-tip]').first();
  const raw=el('.web-penalty-tip');
  assert.deepEqual(await penalty.locator('.web-pill').allTextContents(),['降曝光','限单','资金提现冻结','其他处罚']);
  await penalty.hover();
  await shown(raw);
  assert.match(await raw.innerText(),/每日订单创建数量已受限.*暂停资金提现功能.*活动权限已暂停/);
  await capture('violations-urgent-dark');
  await page.keyboard.press('Escape');
  await hidden(raw);
  await page.mouse.move(2,2);
  await penalty.press('Enter');
  await shown(raw);
  assert.equal(await penalty.getAttribute('aria-describedby'),await raw.getAttribute('id'));
  await page.keyboard.press('Escape');
  await hidden(raw);
  await shown(el('[data-penalty-tip]:focus'));
  assert.equal(await penalty.getAttribute('aria-describedby'),null);
  await dueOnly.uncheck();
  await filters('keyword').press('Enter');
  assert.equal((await ticketIds()).length,5);
  await resetFilters();
  await el('[data-sort=created]').click();
  assert.equal((await ticketIds())[0],'V-TH-9');
  await el('[data-sort=created]').click();
  assert.equal((await ticketIds())[0],'V-TH-0');
  await el('[data-quick-filter=dueDays][value="30"]').click();
  assert.equal((await ticketIds()).length,12);
  assert.equal((await ticketIds())[0],'V-VN-1');
  assert.match(await dueOnly.locator('..').innerText(),/30 天内/);
  assert.equal(await el('[data-quick-filter=dueDays][value="3"]').innerText(),'只看临期');
  await dueOnly.uncheck();
  assert.match(await el('.web-pages').innerText(),/共 42 条/);
  assert.equal((await ticketIds())[0],'V-TH-0');
  assert.equal(new URL(page.url()).searchParams.has('sort'),false);
  assert.deepEqual(await numbers(),['1','2','3']);
  assert.ok(await el('[data-page-prev]').isDisabled());
  await checkLongTable(page,'.web-records',name=>capture('violations-'+name));
  const firstIds=await ticketIds();
  await jump(2);
  const nextIds=await ticketIds();
  assert.equal(nextIds.length,20);
  await jump(3);
  const lastIds=await ticketIds();
  assert.equal(lastIds.length,2);
  const historyDepth=await page.evaluate(()=>history.length);
  await jump(3);
  assert.equal(await page.evaluate(()=>history.length),historyDepth);
  assert.ok(await el('[data-page-next]').isDisabled());
  await el('[data-page-prev]').click();
  assert.deepEqual(await ticketIds(),nextIds);
  await el('[data-list-size]').selectOption('50');
  assert.deepEqual(await ticketIds(),[...firstIds,...nextIds,...lastIds]);
  assert.deepEqual(await numbers(),['1']);
  await el('[data-list-size]').selectOption('20');
  assert.deepEqual(await ticketIds(),firstIds);
  checks.push('核对商品 11 页首尾和省略页、违规 20/20/2、切换每页条数、草稿、焦点、重复点当前页');
  for(const [days,total] of [[1,1],[3,4],[7,10],[30,12],[90,12]]){
    await page.evaluate(n=>{
      history.pushState(null,'','/tk/violations?dueDays='+n);
      window.dispatchEvent(new PopStateEvent('popstate'));
    },days);
    await shown(el('[data-only-due]'));
    assert.equal((await ticketIds()).length,total,'direct deadline filter '+days);
    assert.equal(await filters('dueDays').inputValue(),String(days));
    assert.equal((await dueOnly.locator('..').innerText()).trim(),'只看 '+days+' 天内要截止的');
  }
  await dueOnly.uncheck();
  assert.equal((await ticketIds()).length,20);
  await appearance('theme').selectOption('light');
  await appearance('density').selectOption('standard');
  await page.setViewportSize({width:2560,height:1306});
  await overflow('violations-full-light',2560);
  await capture('violations-wide-2560');
  await page.setViewportSize({width:1440,height:900});
  checks.push('违规列表临期按违规时间、待办按截止时间。复验原因计数、筛选草稿、两列排序复位和处罚原文');
  checks.push('跨页保持站点，健康卡随组变化，违规卡覆盖全店。键盘选店、无匹配、清除、未提交输入和窄屏通过');
  await open('/tk/intro');
  await el('[data-intro="2"]').click();
  await shown(el('.intro-feature article:visible').filter({hasText:'冻结'}));
  await el('[data-intro="0"]').click();
  await el('[data-site="2"]').click();
  const globe=el('.intro-world svg');
  const geometry=await globe.locator('path.intro-grid').getAttribute('d');
  await globe.press('ArrowRight');
  assert.notEqual(await globe.locator('path.intro-grid').getAttribute('d'),geometry);
  await capture('intro-globe');
  await open('/tk/shops');
  for(const shelf of ['','1']){
    if(shelf)await el('[data-shelf-tab="1"]').click();
    await el('[data-demo-shelf]').first().click();
    await shown(activeDialog().locator('[data-login]'));
    assert.match(await activeDialog().innerText(),/这是演示数据.*先看看/s);
    assert.equal(await activeDialog().locator('[data-plugin-site]').count(),0);
    await page.keyboard.press('Escape');
    await hidden(activeDialog());
  }
  await open('/tk');
  assert.deepEqual(state.requests,[guestRead,guestRead,guestRead]);
  checks.push('访客只读，双布局及折叠宽度、店铺四卡、图表跳转、抽屉焦点、严重筛选、排序、店铺检索与复制、介绍地球');
  const demoGuide = el('[data-demo-guide]');
  const demoToggle = el('[data-demo-toggle]');
  const violationsCard = el('[data-ops-pending=violations]');
  const reviewsCard = el('[data-ops-pending=reviews]');
  const demoDetailMarker = () => activeDialog().locator('header > span').filter({hasText: /^演示数据$/});
  const posts = () => state.requests.filter(request => request.method === 'POST');

  const beforeDemo = posts();
  assert.equal(state.authenticated,false);
  await shown(demoGuide.getByText('这是演示数据',{exact:true}));
  const moneyRequests = state.requests.length;
  await el('a[href="/tk/deposits?issue=due"]').click();
  await expectPath('/tk/deposits',{issue:'due'});
  const moneyRows=el('.money-stores > table > tbody > tr:not(.money-inline)');
  const moneyFilter=name=>el('[data-money-filters] [name='+name+']');
  const moneyDetail=key=>el('[data-money-detail="demo-'+key+'"]');
  const tips=el('.web-money-tip[role=tooltip]');
  const figures=()=>el('.money-stats strong').allTextContents();
  const rateButton=el('.money-stats [data-money-tip]').first();
  async function checkMoneyLayout(view,width,density) {
    const layout=await workspace.evaluate(root=>{
      const $=s=>root.querySelector(s);
      const cards=[...root.querySelectorAll('.money-stats .overview-tile')];
      const summary=$('.money-summary');
      const toolbar=$('.money-toolbar');
      const controls=toolbar.querySelectorAll('.web-filters > :is(.web-picker,select,button)');
      const mid=n=>n.offsetTop+n.offsetHeight/2;
      const rows=[...summary.querySelectorAll('tbody tr')];
      const bottom=summary.getBoundingClientRect().top+summary.clientHeight;
      const probe=document.createElement('span');
      const expected=(q,key)=>{
        const target=$(q);
        if(!target)return false;
        const css=getComputedStyle(target);
        probe.style.color=css.getPropertyValue('--xg-'+key).trim();
        return css.color===probe.style.color;
      };
      return {cards:cards.length,iconCount:cards.filter(n=>n.querySelector('svg[aria-hidden=true]')).length,
        clipped:cards.some(n=>n.scrollWidth>n.clientWidth+1),
        firstLine:cards.filter(n=>n.offsetTop===cards[0].offsetTop).length,
        centerDistance:Math.abs(mid(toolbar.querySelector('.ops-heading'))-mid(toolbar.querySelector('.web-filters'))),
        filterLines:new Set([...controls].map(n=>n.offsetTop)).size,
        rows:rows.length,firstPage:rows.filter(n=>n.getBoundingClientRect().bottom<=bottom+1).length,
        scrollable:summary.scrollHeight>summary.clientHeight,
        positive:expected('.money-withdrawn','good'),frozen:expected('.money-frozen b','danger'),
        warnings:expected('.money-stores [data-tone=warning]','warning')};
    });
    const where=view+' '+width+' '+density+' '+JSON.stringify(layout);
    assert.equal(layout.cards,4,where);
    assert.equal(layout.iconCount,4,where);
    assert.equal(layout.clipped,false,where);
    if(width>=1024)assert.equal(layout.firstLine,4,where);
    if(width<=390)assert.equal(layout.firstLine,2,where);
    if(width===1440)assert.ok(layout.centerDistance<=1&&layout.filterLines===1,where);
    assert.equal(layout.rows,view==='funds'?8:3,where);
    assert.equal(layout.scrollable,view==='funds',where);
    if(view==='funds'){
      if(width>=1024&&density==='standard')assert.equal(layout.firstPage,5,where);
    }else assert.ok(layout.positive&&layout.frozen&&layout.warnings,where);
  }
  async function assertTipFits() {
    await shown(tips);
    const rect=await tips.boundingBox(),size=page.viewportSize();
    assert.ok(rect.x>=0 && rect.y>=0 && rect.x+rect.width<=size.width && rect.y+rect.height<=size.height,JSON.stringify(rect));
    assert.equal(await tips.evaluate(n=>n.scrollWidth<=n.clientWidth+1),true);
  }
  async function checkMoneyShopSearch() {
    const chooser=moneyFilter('shop');
    const locationState=()=>page.evaluate(()=>({href:location.href,length:history.length,key:navigation.currentEntry.key}));
    const before=await locationState(), count=await moneyRows.count();
    const summary=await figures();
    await shopTrigger.click();
    await shopInput.fill('海风');
    assert.equal(await el('.web-picker [role=option]:visible').getAttribute('data-key'),'demo-TH');
    await shopInput.press('Tab');
    await hidden(shopInput);
    assert.deepEqual(await locationState(),before);
    assert.equal(await chooser.inputValue(),'');
    assert.equal(await moneyRows.count(),count);
    await shopTrigger.click();
    await shopInput.fill('ex-th');
    await shopInput.press('Enter');
    await expectPath(new URL(before.href).pathname,{shop:'demo-TH'});
    await shown(el('[data-shop-trigger]:focus'));
    assert.equal(await moneyRows.count(),1);
    assert.match(await moneyRows.first().innerText(),/海风百货/);
    assert.deepEqual(await figures(),summary);
    await el('[data-shop-clear]').click();
    await page.waitForURL(before.href);
    assert.equal(await moneyRows.count(),count);
    await page.goBack();
    await expectPath(new URL(before.href).pathname,{shop:'demo-TH'});
    assert.equal(await chooser.inputValue(),'demo-TH');
    await page.goBack();
    await page.waitForURL(before.href);
    assert.equal((await locationState()).key,before.key);
    assert.equal(await chooser.inputValue(),'');
    assert.equal(await moneyRows.count(),count);
  }
  assert.equal(await moneyRows.count(),2);
  assert.match(await moneyRows.first().innerText(),/平台判定不足额/);
  assert.match(await moneyRows.first().innerText(),/待补缴 40\.00 美金/);
  assert.match(await moneyRows.first().locator('td').nth(2).innerText(),/50\.00 美金\s+应缴 90\.00/);
  assert.match(await moneyRows.last().innerText(),/待补缴 90\.00 美金/);
  assert.doesNotMatch(await moneyRows.last().innerText(),/平台判定不足额/);
  assert.equal(await moneyFilter('shelf').inputValue(),'active');
  await el('.money-list [data-ops-reset]').click();
  assert.equal(await moneyRows.count(),7);
  assert.deepEqual(await figures(),['¥12,194.00','8','1','1']);
  const demoFrozen=el('.money-currencies [data-money-tip]');
  assert.equal(await demoFrozen.innerText(),'30.00');
  await demoFrozen.hover();
  await assertTipFits();
  assert.match(await tips.innerText(),/封店余额 90\.00 美金。各店冻结明细合计 30\.00 美金/);
  await page.keyboard.press('Escape');
  await hidden(tips);
  await page.mouse.move(1,1);
  for(const [closed,count,amounts] of [['yes',1,[]],['no',6,['30.00']]]){
    await moneyFilter('closed').selectOption(closed);
    assert.equal(await moneyRows.count(),count);
    assert.equal(await demoFrozen.innerText(),'30.00');
    const cells=await moneyRows.locator('td:nth-child(5)').allInnerTexts();
    assert.deepEqual(cells.map(s=>s.split('\n')[0]).filter(s=>s!=='0.00'),amounts);
  }
  await moneyFilter('closed').selectOption('');
  await demoFrozen.focus();
  await demoFrozen.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await assertTipFits();
  assert.match(await tips.innerText(),/封店余额 90\.00 美金/);
  await page.keyboard.press('Escape');
  await hidden(tips);
  assert.equal(await demoFrozen.evaluate(node=>node===document.activeElement),true);
  await rateButton.hover();
  await assertTipFits();
  assert.match(await tips.innerText(),/1 美金 ≈ 6\.70 元/);
  await page.keyboard.press('Escape');
  await hidden(tips);
  await checkMoneyShopSearch();
  assert.equal(await el('[data-money-mark]').count(),7);
  assert.equal(await moneyDetail('US').getAttribute('aria-label'),'查看 野径家居 的保证金流水和退款单');
  assert.equal(await el('[data-money-mark="demo-US"]').getAttribute('aria-label'),'标记 野径家居 已提取保证金');
  await moneyDetail('US').click();
  await shown(demoDetailMarker());
  assert.match(await activeDialog().innerText(),/北美家居店 的保证金/);
  await page.keyboard.press('Escape');
  await shown(el('[data-money-detail="demo-US"]:focus'));
  const moneySites=()=>el('.money-stores [data-money-detail]').evaluateAll(ns=>ns.map(n=>n.dataset.moneyDetail));
  const defaultMoney=await moneySites();
  const groupColumn=el('.money-currencies [data-sort=count]');
  await groupColumn.click();
  await expectPath('/tk/deposits',{groupSort:'count',groupDirection:'desc'});
  for(const key of ['available','recent','synced'])await sortCycle(key,async order=>{
    assert.equal(new URL(page.url()).searchParams.get('groupSort'),'count');
    if(!order)assert.deepEqual(await moneySites(),defaultMoney);
  },'.money-stores ');
  const frozenHeader=el('.money-stores [data-sort=frozen]');
  await frozenHeader.click();
  assert.equal((await moneySites())[0],'demo-PH');
  await groupColumn.click();
  assert.match(await groupColumn.getAttribute('aria-label'),/恢复默认顺序/);
  await groupColumn.click();
  await expectPath('/tk/deposits',{sort:'frozen',groupSort:null,groupDirection:null});
  await frozenHeader.click();
  await frozenHeader.click();
  assert.deepEqual(await moneySites(),defaultMoney);
  assert.match(await moneyRows.filter({hasText:'菲律宾'}).innerText(),/冻结于 2026-12-11 20:06/);
  assert.match(await moneyRows.filter({hasText:'越南'}).innerText(),/冻结于 2026-12-09 23:03/);
  await moneyDetail('PH').click();
  await shown(demoDetailMarker());
  assert.match(await activeDialog().innerText(),/2026-12-11 20:39/);
  const checkAmountColumns=async (table,indexes)=>{
    const positions=await table.evaluate(node=>Array.from(node.rows,tr=>Array.from(tr.cells,(td,i)=>
      getComputedStyle(td).textAlign==='right'?i+1:0).filter(Boolean)));
    assert.ok(positions.length>1);
    for(const cols of positions)assert.deepEqual(cols,indexes);
  };
  const flows=activeDialog().locator('.money-flows table');
  await checkAmountColumns(flows,[4,5,6]);
  assert.equal(await flows.locator('.web-pill[data-tone=warning]').innerText(),'待处理');
  assert.equal(await flows.locator('.web-pill[data-tone=good]').innerText(),'成功');
  assert.equal(await flows.locator('.money-negative').innerText(),'−30.00 美金');
  for(const width of [1440,1024,960,768,390,320]){
    await page.setViewportSize({width,height:820});
    const bounds=await activeDialog().boundingBox();
    assert.equal(bounds.width,Math.min(width,960));
    assert.equal(bounds.x+bounds.width,width);
    if(width===1440||width===320)await capture('deposit-ph-'+width);
  }
  await page.setViewportSize({width:1440,height:900});
  assert.match(await activeDialog().innerText(),/冻结\/扣款 · 待处理/);
  assert.match(await activeDialog().innerText(),/−30\.00 美金/);
  await page.keyboard.press('Escape');
  await hidden(activeDialog());
  await page.evaluate(()=>window.scrollTo(0,0));
  await captureLayouts('deposits');
  await moneyFilter('withdraw').selectOption('all');
  assert.equal(await moneyRows.count(),8);
  await moneyFilter('shelf').selectOption('only');
  assert.equal(await moneyRows.count(),1);
  assert.equal(await demoFrozen.count(),0);
  assert.equal(await el('[data-money-mark]').count(),0);
  await moneyDetail('GB').click();
  await shown(demoDetailMarker());
  assert.match(await activeDialog().innerText(),/RF-GB-01/);
  assert.match(await activeDialog().innerText(),/400\.00 英镑/);
  const refundTable=activeDialog().locator('table').filter({hasText:'RF-GB-01'});
  await checkAmountColumns(refundTable,[3]);
  const refundColumns=await refundTable.locator('thead th').allInnerTexts();
  assert.equal(refundColumns.length,4);
  for (const [i,label] of ['时间（北京）','退款单号','金额','更新时间'].entries())
    assert.ok(refundColumns[i].includes(label),refundColumns[i]);
  assert.match(await activeDialog().innerText(),/退款单不会自动计为已提取/);
  const byFlow=activeDialog().locator('[data-sort="quote_amount"]');
  const byRefund=refundTable.locator('[data-sort="amount"]');
  const firstFlow=()=>activeDialog().locator('table[aria-label="保证金流水"] tbody tr').first().locator('td').nth(3).innerText();
  assert.match(await firstFlow(),/−400/);
  await byFlow.press('Enter');
  assert.match(await firstFlow(),/\+400/);
  await byRefund.press('Enter');
  assert.match(await firstFlow(),/\+400/);
  assert.match(await byFlow.getAttribute('aria-label'),/当前降序/);
  await byFlow.press('Enter');
  assert.match(await byFlow.getAttribute('aria-label'),/恢复默认顺序/);
  await byFlow.press('Enter');
  assert.match(await firstFlow(),/−400/);
  assert.doesNotMatch(await byFlow.getAttribute('aria-label'),/当前/);
  assert.match(await byRefund.getAttribute('aria-label'),/当前降序/);
  assert.ok(await byFlow.evaluate(n=>n===document.activeElement));
  await byRefund.click();
  await byRefund.click();
  assert.doesNotMatch(await byRefund.getAttribute('aria-label'),/当前/);
  assert.equal(await refundTable.locator('tbody tr').count(),1);
  for(const stamp of ['2026-12-05 15:47','2026-12-05 14:02','2026-12-07 14:02'])
    assert.ok((await activeDialog().innerText()).includes(stamp),stamp);
  await capture('deposit-refund');
  await page.keyboard.press('Escape');
  await hidden(activeDialog());
  await el('.money-list [data-ops-reset]').click();
  await moneyFilter('withdraw').selectOption('part');
  assert.equal(await el('[data-money-mark]').count(),1);
  await moneyDetail('SG').click();
  await shown(demoDetailMarker());
  assert.match(await activeDialog().innerText(),/2026-11-25 16:30/);
  assert.match(await activeDialog().innerText(),/2026-11-15 10:29/);
  assert.equal(await flows.locator('td.money-negative').count(),2);
  assert.deepEqual(await flows.locator('tbody td:last-child').allInnerTexts(),['提取','—','—']);
  assert.equal(await flows.locator('[data-tone=danger]').innerText(),'失败');
  await activeDialog().locator('[data-sort="quote_amount"]').click();
  assert.match(await activeDialog().innerText(),/失败/);
  assert.match(await activeDialog().innerText(),/没有保证金退款单/);
  await page.setViewportSize({width:320,height:740});
  await overflow('money-drawer',320);
  const rateSort=flows.locator('[data-sort=exchange_rate]');
  await rateSort.focus();
  await rateSort.press('Enter');
  assert.ok(await rateSort.evaluate(el=>{
    const frame=el.closest('.operations-scroll').getBoundingClientRect(),button=el.getBoundingClientRect();
    return document.activeElement===el && button.left>=frame.left && button.right<=frame.right;
  }));
  await capture('deposit-sg-right-320');
  await page.keyboard.press('Escape');
  await hidden(activeDialog());
  await page.setViewportSize({width:1440,height:900});
  await el('[data-money-mark]').click();
  await shown(demoDetailMarker());
  await page.keyboard.press('Escape');
  await hidden(activeDialog());
  await open('/tk/funds');
  assert.equal((await figures())[0],'¥111,043.10');
  await checkMoneyShopSearch();
  await appearance('theme').selectOption('light');
  await appearance('density').selectOption('standard');
  await page.evaluate(()=>window.scrollTo(0,0));
  await appearance('density').focus();
  await rateButton.hover();
  await assertTipFits();
  assert.match(await tips.innerText(),/已结算.*调整.*已付款.*未结算/);
  assert.match(await tips.innerText(),/1 印尼盾 ≈ 0\.000448 元/);
  await capture('funds-rates-light');
  await page.keyboard.press('Escape');
  await hidden(tips);
  assert.equal(await appearance('density').evaluate(el=>el===document.activeElement),true);
  await rateButton.press('Tab');
  await shown(tips);
  assert.match(await tips.innerText(),/北京时间自然月/);
  await assertTipFits();
  assert.equal((await tips.innerText()).match(/≈/g)?.length,8);
  assert.match(await tips.innerText(),/1 美金 ≈ 6\.70 元[\s\S]*1 英镑 ≈ 8\.94 元/);
  await capture('funds-month-rates-light');
  await page.keyboard.press('Escape');
  await hidden(tips);
  await page.mouse.move(1,1);
  await captureLayouts('funds');
  const currencies=el('.money-summary');
  async function scrollCurrencies(key){
    await currencies.focus();
    await currencies.evaluate(node=>{
      node.addEventListener('scrollend',()=>node.dataset.scrollDone='1',{once:true});
      delete node.dataset.scrollDone;
    });
    await currencies.press(key);
    await page.waitForFunction(()=>document.querySelector('.money-summary').dataset.scrollDone==='1');
    return currencies.evaluate(n=>[n.scrollTop,n.scrollHeight-n.clientHeight]);
  }
  const [bottom,limit]=await scrollCurrencies('End');
  assert.ok(limit>0 && Math.abs(bottom-limit)<=1);
  assert.match(await currencies.locator('tbody tr').last().innerText(),/越南盾/);
  assert.ok((await scrollCurrencies('Home'))[0]<=1);
  await moneyFilter('shelf').selectOption('only');
  assert.equal(await moneyRows.count(),1);
  assert.equal((await figures())[0],'¥4,383.91');
  await rateButton.click();
  await assertTipFits();
  assert.match(await tips.innerText(),/1 英镑 ≈ 8\.94 元/);
  assert.doesNotMatch(await tips.innerText(),/美金/);
  await page.keyboard.press('Escape');
  await shopTrigger.click();
  assert.equal(await shopOptions.count(),9);
  await shopInput.press('Escape');
  assert.equal(await moneyFilter('currency').locator('option').count(),2);
  await el('.money-list [data-ops-reset]').click();
  await moneyFilter('sort').selectOption('asc');
  await moneyFilter('closed').selectOption('yes');
  assert.equal(await moneyRows.count(),1);
  const statementButton=el('.money-stores [data-money-tip]');
  await page.setViewportSize({width:320,height:740});
  await statementButton.click();
  await assertTipFits();
  assert.match(await tips.innerText(),/已结算 664,628,315 越南盾/);
  assert.match(await tips.innerText(),/调整 −1,349,598 越南盾/);
  assert.match(await tips.innerText(),/减去已付款 557,959,136 越南盾/);
  assert.match(await tips.innerText(),/未结算 4,721,736 越南盾/);
  await capture('funds-breakdown-dark-320');
  await page.keyboard.press('Escape');
  await hidden(tips);
  assert.equal(await statementButton.getAttribute('aria-describedby'),null);
  await page.setViewportSize({width:1440,height:900});
  await moneyDetail('VN').click();
  await shown(el('.money-inline'));
  assert.match(await el('.money-inline').innerText(),/结算金额/);
  assert.equal(await el('.money-inline tbody tr').count(),8);
  await checkAmountColumns(el('.money-inline table'),[4,5]);
  await appearance('density').selectOption('standard');
  assert.equal(await moneyDetail('VN').getAttribute('aria-expanded'),'true');
  await el('.money-inline').evaluate(el=>el.scrollIntoView({block:'center'}));
  await capture('funds-details');
  await moneyDetail('VN').click();
  assert.equal(await el('.money-inline').count(),0);
  await moneyFilter('closed').selectOption('');
  assert.equal(await moneyRows.count(),8);
  await moneyDetail('VN').click();
  assert.equal(await moneyDetail('US').getAttribute('aria-label'),'展开 野径家居 的回款记录');
  await moneyDetail('US').click();
  assert.equal(await el('.money-inline').count(),2);
  const payoutRows=()=>el('.money-inline').evaluateAll(rs=>rs.map(tr=>[
    tr.previousElementSibling.querySelector('[data-money-detail]').dataset.moneyDetail,
    tr.querySelector('tbody').innerText
  ]).sort(([a],[b])=>a.localeCompare(b)));
  const openedRows=await payoutRows();
  await moneyFilter('sort').selectOption('current');
  assert.deepEqual(await payoutRows(),openedRows);
  await moneyFilter('currency').selectOption('VND');
  assert.deepEqual(await payoutRows(),openedRows.filter(([key])=>key==='demo-VN'));
  await moneyFilter('currency').selectOption('PHP');
  assert.deepEqual(await payoutRows(),[]);
  await moneyFilter('currency').selectOption('');
  await el('[data-money-size]').selectOption('50');
  assert.deepEqual(await payoutRows(),openedRows);
  assert.equal(await el('[data-money-size]:focus').count(),1);
  assert.equal(await moneyDetail('US').getAttribute('aria-label'),'收起 野径家居 的回款记录');
  await moneyDetail('US').click();
  await moneyFilter('sort').selectOption('');
  assert.equal(await el('.money-inline').count(),1);
  assert.equal(await moneyDetail('VN').getAttribute('aria-expanded'),'true');
  await moneyDetail('VN').click();
  assert.equal(await el('.money-inline').count(),0);
  await el('[data-money-export]').click();
  await shown(demoDetailMarker());
  await page.keyboard.press('Escape');
  await hidden(activeDialog());
  assert.equal(state.requests.length,moneyRequests);
  await checkPayouts(context,origin,shops,now);
  checks.push('多店回款按站点保留，筛选、分页、迟到与失效回执互不串店');
  // Inspect the dated public demo separately. The main history test keeps its
  // earlier fixture date to exercise a different Beijing month boundary.
  const touch=await browser.newContext({hasTouch:true,viewport:{width:2560,height:1306},timezoneId:'Asia/Shanghai',
    locale:'zh-CN',serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    await touch.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-16T11:47+08:00');});
    await touch.route('**/*',routeFixture);
    const sample=await touch.newPage();
    sample.setDefaultTimeout(7000);
    sample.on('pageerror',error=>errors.push(error.message));
    const tip=sample.locator('.web-money-tip');
    const picture=async name=>{
      await sample.evaluate(()=>document.fonts.ready);
      await sample.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
      screenshots.push(name+'.png');
    };
    for(const [issue,expected] of [['not_enough',1],['payable',2],['due',2]]) {
      await sample.goto(origin+'/tk/deposits?issue='+issue);
      const selection=sample.locator('[data-money-filters] [name=issue]');
      await selection.waitFor();
      const start=state.requests.length;
      const issueRows=sample.locator('.money-stores tbody tr');
      assert.equal(await issueRows.count(),expected);
      assert.match(await issueRows.first().innerText(),/平台判定不足额/);
      const choice=key=>sample.locator('[data-money-filters] [name='+key+']');
      assert.equal(await choice('withdraw').inputValue(),'all');
      assert.equal(await choice('shelf').inputValue(),'active');
      await sample.locator('.money-stores th button').filter({hasText:'保证金余额'}).tap();
      assert.match(await issueRows.first().innerText(),/平台判定不足额/);
      await choice('currency').selectOption('USD');
      if(issue==='payable')await picture('deposits-payable-2560');
      await selection.tap();
      await selection.waitFor({state:'detached'});
      assert.equal(new URL(sample.url()).searchParams.has('issue'),false);
      assert.equal(await choice('currency').inputValue(),'USD');
      assert.equal(await choice('withdraw').inputValue(),'');
      assert.equal(await choice('shelf').inputValue(),'');
      assert.equal(await issueRows.count(),6);
      assert.equal(state.requests.length,start);
    }
    for(const view of ['deposits','funds']) {
      await sample.goto(origin+'/tk/'+view);
      await sample.locator('.money-stats').waitFor();
      const baseline=state.requests.length;
      const wide=sample.locator('.money-stores');
      assert.equal(await wide.evaluate(node=>node.scrollWidth<=node.clientWidth+1),true);
      assert.deepEqual(await sample.locator('.money-stats strong').allTextContents(),view==='funds'?
        ['¥111,043.10','¥44,906.36','¥95,311.35','1']:['¥12,194.00','8','1','1']);
      await picture(view+'-wide-2560');
      if(view==='deposits'){
        await sample.setViewportSize({width:390,height:760});
        await sample.locator('.money-currencies [data-money-tip]').tap();
        await tip.waitFor();
        assert.match(await tip.innerText(),/冻结明细合计 30\.00 美金/);
        const rect=await tip.boundingBox();
        assert.ok(rect.x>=0 && rect.y>=0 && rect.x+rect.width<=390 && rect.y+rect.height<=760);
        await picture('deposits-frozen-touch-390');
        // The top-left edge may be inside Chrome's expanded touch target
        // for the first metric. Verify switching tips before tapping a
        // specific static card, independent of the viewport scroll offset.
        await sample.locator('.money-stats [data-money-tip]').tap();
        await sample.getByRole('tooltip').filter({hasText:'仅按演示汇率估算'}).waitFor();
        assert.equal(await sample.locator('.money-currencies [aria-describedby]').count(),0);
        await sample.locator('.money-stats > div').last().tap();
        await tip.waitFor({state:'hidden'});
        await sample.setViewportSize({width:2560,height:1306});
      }
      if(view==='funds') {
        await sample.setViewportSize({width:390,height:760});
        const shelf=sample.locator('[data-money-filters] [name=shelf]');
        const previous=sample.locator('.money-stats [data-money-tip]').nth(2);
        await sample.locator('#appearance [name=theme]').selectOption('dark');
        for(const [filter,count] of [['',8],['active',7],['only',1]]){
          await shelf.selectOption(filter);
          await previous.tap();
          await tip.waitFor();
          const body=await tip.innerText();
          assert.match(body,/北京时间自然月/);
          assert.equal(body.match(/≈/g)?.length,count);
          assert.equal(body.includes('1 英镑 ≈ 8.94 元'),filter!=='active');
          const bounds=await tip.boundingBox();
          assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=390&&bounds.y+bounds.height<=760);
          if(!filter)await picture('funds-previous-rates-dark-390');
          await sample.locator('.money-stats > div').last().tap();
          await tip.waitFor({state:'hidden'});
        }
        await sample.locator('#appearance [name=theme]').selectOption('light');
        await shelf.selectOption('');
        checks.push('资金卡参考汇率，按含搁置、不含搁置和只看搁置分别显示八、七、一种，回款按到账月统计');
        assert.equal(await wide.locator('.money-shop-head').evaluateAll(rows=>rows.every(head=>{
          const arrow=head.querySelector('.money-expand').getBoundingClientRect();
          const info=head.querySelector('.money-store').getBoundingClientRect();
          return arrow.right<=info.left && Math.abs((arrow.top+arrow.bottom)-(info.top+info.bottom))<=2;
        })),true);
        const trigger=wide.locator('[data-money-tip]').first();
        await trigger.tap();
        await tip.waitFor();
        assert.match(await tip.innerText(),/调整 −1,349,598 越南盾/);
        const box=await tip.boundingBox();
        assert.ok(box.x>=0 && box.x+box.width<=390 && box.y>=0 && box.y+box.height<=760);
        await picture('funds-touch-390');
        await sample.touchscreen.tap(4,4);
        await tip.waitFor({state:'hidden'});
        await sample.locator('[data-shop-trigger]').tap();
        await sample.locator('[data-picker-search]').fill('EX-SG');
        await sample.locator('[role=option][data-key=demo-SG]').tap();
        await sample.locator('.money-stores [data-money-detail="demo-SG"]').waitFor();
        assert.equal(await wide.locator('[data-money-detail]').count(),1);
      }
      assert.equal(state.requests.length,baseline);
    }
    await sample.goto(origin+'/tk/funds?shop=DEMO-GB');
    const gb=sample.locator('[data-money-detail="demo-GB"]');
    await gb.waitFor();
    const selectedRows=sample.locator('.money-stores [data-money-detail]');
    assert.equal(await selectedRows.count(),1);
    const selectedRequests=state.requests.length;
    await gb.tap();
    const receipts=sample.locator('.money-inline tbody tr');
    assert.equal(await receipts.count(),11);
    assert.deepEqual(await receipts.first().locator('td').allTextContents(),
      ['2026-12-12 23:54','P-GB-0','付款成功','4,459.87 人民币','498.87 英镑','8.940000']);
    await gb.tap();
    assert.equal(await receipts.count(),0);
    await sample.locator('[data-ops-shop="demo-GB"]').tap();
    await sample.locator('.web-links a[href^="/tk/deposits"]').tap();
    const withdraw=sample.locator('[data-money-filters] [name=withdraw]');
    await withdraw.waitFor();
    assert.equal(await withdraw.inputValue(),'all');
    assert.equal(await selectedRows.count(),1);
    await gb.tap();
    const drawer=sample.locator('dialog[open]');
    await drawer.getByText('RF-GB-01',{exact:true}).waitFor();
    assert.deepEqual(await drawer.locator('tbody').evaluateAll(a=>a.map(t=>t.rows.length)),[2,1]);
    await sample.keyboard.press('Escape');
    await drawer.waitFor({state:'hidden'});
    assert.equal(await gb.evaluate(node=>node===document.activeElement),true);
    assert.equal(state.requests.length,selectedRequests);
    await sample.goBack();
    await sample.locator('.money-funds [data-money-detail="demo-GB"]').waitFor();
    assert.equal(await selectedRows.count(),1);
    await sample.goto(origin+'/tk/deposits?shop=DEMO-GB&shopName=other');
    await withdraw.waitFor();
    assert.equal(await withdraw.inputValue(),'all');
    assert.equal(await selectedRows.count(),1);
    assert.equal(await sample.locator('[data-money-mark]').count(),0);
    assert.doesNotMatch(await sample.locator('[data-shop-trigger]').innerText(),/other/);
    await gb.scrollIntoViewIfNeeded();
    await picture('deposit-gb-shop-link');
    await withdraw.selectOption('');
    assert.equal(await selectedRows.count(),0);
    await sample.reload();
    await withdraw.waitFor();
    assert.equal(await selectedRows.count(),0);
    assert.equal(await withdraw.inputValue(),'');
    await sample.goto(origin+'/tk/deposits?shopName=DEMO-GB');
    await withdraw.waitFor();
    assert.equal(await selectedRows.count(),7);
    assert.equal(await gb.count(),0);
    await sample.goto(origin+'/tk/deposits?shop=DEMO-GB&issue=due');
    await withdraw.waitFor();
    assert.deepEqual(await selectedRows.evaluateAll(a=>a.map(b=>b.dataset.moneyDetail)),['demo-MY','demo-TH']);
    await sample.goto(origin+'/tk/violations');
    const trigger=sample.locator('[data-penalty-tip]').first();
    await trigger.waitFor();
    const before=state.requests.length;
    await trigger.tap();
    const penaltyText=sample.locator('.web-penalty-tip');
    await penaltyText.waitFor();
    assert.equal(await penaltyText.innerText(),'AHR 违规分：2 分');
    const rect=await penaltyText.boundingBox();
    assert.ok(rect.x>=0 && rect.x+rect.width<=390 && rect.y>=0 && rect.y+rect.height<=760);
    await picture('violations-touch-390');
    await sample.touchscreen.tap(4,4);
    await penaltyText.waitFor({state:'hidden'});
    assert.equal(state.requests.length,before);
    await sample.goto(origin+'/tk/products?tab=all&shop=demo-SG');
    const outdated=sample.locator('.catalog-table [data-sync-tip]').filter({hasText:'待重算'}).first();
    const fpTip=sample.locator('.web-sync-tip');
    await outdated.waitFor();
    const beforeStatus=state.requests.length;
    await outdated.tap();
    await fpTip.waitFor();
    assert.match(await fpTip.innerText(),/算法.*下次同步/);
    const bounds=await fpTip.boundingBox();
    assert.ok(bounds.x>=0&&bounds.x+bounds.width<=390&&bounds.y>=0&&bounds.y+bounds.height<=760);
    await picture('product-fingerprint-touch-390');
    await sample.touchscreen.tap(4,4);
    await fpTip.waitFor({state:'hidden'});
    assert.equal(state.requests.length,beforeStatus);
    checks.push('162 触屏查看和关闭指纹说明，不发起新的同步或查询');
    checks.push('演示冻结合计和明细独立，按是否封店与搁置筛选，悬停、键盘与触屏可核对两组金额');
    checks.push('12 月 16 日模拟快照两张资金宽屏表、两月回款和 390 像素触摸查看在途、选店和处罚原文');
  } finally {
    await touch.close();
  }
  await open('/tk');
  checks.push('补缴优先、保证金 8/7 店与两类明细、搁置、回款展开、主题切换及演示操作均未发业务请求');
  checks.push('资金按站点选择、清除与返回，单店保留汇总，搁置收窄币种，键盘和窄屏查看汇率及在途四项');
  const beforeSummary = state.requests.length;
  await el('.web-shortcuts a[href="/tk/shops?tag=order_limited"]').click();
  await expectPath('/tk/shops', {tag:'order_limited'});
  assert.equal(await filters('tag').inputValue(), 'order_limited');
  const demoSites = () => el('[data-ops-shop]').evaluateAll(nodes => nodes.map(node => node.dataset.opsShop).sort());
  assert.deepEqual(await demoSites(), ['demo-PH']);
  await appearance('theme').selectOption('system');
  for (const colorScheme of ['light','dark']) {
    await page.emulateMedia({colorScheme});
    await el('html[data-xg-theme='+colorScheme+']').waitFor({state:'attached'});
    assert.equal(await filters('tag').inputValue(), 'order_limited');
    assert.deepEqual(await demoSites(), ['demo-PH']);
  }
  await resetFilters();
  await shown(el('[data-ops-shop=demo-TH]'));
  assert.equal((await demoSites()).length, 7);
  assert.match(await el('.web-links-total').innerText(), /265.*7\s*\/\s*7/);
  assert.deepEqual(await el('.metrics-shops strong').allTextContents(),['7','265','7','2']);
  await filters('tag').selectOption('novice');
  await submitFilters();
  assert.deepEqual(await demoSites(),['demo-ID','demo-MY']);
  assert.match(await el('.web-records').innerText(),/每日上限 200/);
  const shopTip=el('.web-shop-tip[role=tooltip]');
  const shopBadge=(region,tag)=>el('tr:has([data-ops-shop="demo-'+region+'"]) [data-shop-tip]').filter({hasText:tag});
  await shopBadge('ID','每日上限').click();
  await shown(shopTip);
  assert.equal(await shopTip.innerText(),'成长额度 · 每日上限 200 单');
  await page.keyboard.press('Escape');
  await hidden(shopTip);
  await filters('tag').selectOption('graduated');
  await submitFilters();
  assert.deepEqual(await demoSites(),['demo-PH','demo-SG','demo-TH','demo-US','demo-VN']);
  await resetFilters();
  await captureLayouts('summary');
  for (const width of [1280,2560]) {
    await page.setViewportSize({width, height:1000});
    await overflow('summary', width);
  }
  await page.setViewportSize({width:1440, height:900});
  await page.evaluate(()=>window.scrollTo(0,0));
  await appearance('theme').selectOption('light');
  await appearance('density').selectOption('standard');
  await page.evaluate(()=>document.activeElement?.blur());
  await page.screenshot({path:path.join(out,'summary-full.png'),fullPage:true,animations:'disabled'});
  screenshots.push('summary-full.png');
  const timeTip=el('.web-sync-tip[role=tooltip]');
  const timeFor=code=>el('tr:has([data-ops-shop="demo-'+code+'"]) [data-sync-tip]');
  await timeFor('US').hover();
  await shown(timeTip);
  assert.match(await timeTip.innerText(),/^北京时间\n最近同步：(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)\n商品同步：\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\n指标同步：\1$/);
  assert.equal(await timeFor('US').getAttribute('aria-describedby'),'sync-explanation');
  await capture('shop-time-light');
  await page.keyboard.press('Escape');
  await hidden(timeTip);
  assert.equal(await timeFor('US').getAttribute('aria-describedby'),null);
  const detailTip=shopBadge('PH','二审提示');
  await detailTip.hover();
  await shown(shopTip);
  assert.match(await shopTip.innerText(),/^V-PH-\d+ · 未申诉$/);
  await capture('shop-review-cause-light');
  await shopBadge('PH','限单记录').hover();
  await shown(shopTip);
  assert.match(await shopTip.innerText(),/^V-PH-\d+ · 未申诉$/);
  await el('[data-shelf-tab="1"]').click();
  await hidden(shopTip);
  assert.deepEqual(await demoSites(),['demo-GB']);
  assert.deepEqual(await el('.metrics-shops strong').allTextContents(),['7','265','7','2']);
  assert.match(await el('.web-links-total').innerText(),/133.*1\s*\/\s*1/);
  const shelfTime=shopBadge('GB','已搁置');
  await shelfTime.hover();
  await shown(shopTip);
  assert.match(await shopTip.innerText(),/^搁置于 \d{4}-\d\d-\d\d 16:20:00（北京时间）$/);
  assert.equal(await shelfTime.getAttribute('aria-describedby'),'shop-explanation');
  await capture('shelf-time-light');
  await page.keyboard.press('Escape');
  await hidden(shopTip);
  assert.equal(await shelfTime.getAttribute('aria-describedby'),null);
  await appearance('theme').selectOption('dark');
  await appearance('density').selectOption('compact');
  await page.setViewportSize({width:320,height:750});
  await page.mouse.move(1,1);
  await page.keyboard.press('Tab');
  await shelfTime.focus();
  await shown(shopTip);
  await overflow('shelf-time-compact',320);
  const shelfRect=await shopTip.boundingBox();
  assert.ok(shelfRect.x>=0 && shelfRect.x+shelfRect.width<=320);
  await capture('shelf-time-compact');
  await page.keyboard.press('Escape');
  await hidden(shopTip);
  await page.setViewportSize({width:1440,height:900});
  await el('[data-shelf-tab=""]').click();
  assert.equal(await shelfTime.count(),0);
  checks.push('英国店搁置时间使用北京时间，键盘、指针和窄屏停靠已验。成长额度与违规工单各自说明，在用汇总不含搁置店');
  await appearance('theme').selectOption('dark');
  await appearance('density').selectOption('compact');
  await page.mouse.move(1,1);
  await page.keyboard.press('Tab');
  await timeFor('VN').focus();
  await shown(timeTip);
  assert.match(await timeTip.innerText(),/商品同步：未同步\n指标同步：\d{4}-/);
  await capture('shop-time-dark');
  await page.keyboard.press('Escape');
  await hidden(timeTip);
  await el('[data-ops-shop=demo-TH]').click();
  await shown(activeDialog());
  assert.match(await activeDialog().innerText(), /分项同步时间/);
  assert.doesNotMatch(await activeDialog().innerText(), /失败/);
  await capture('summary-details');
  await page.keyboard.press('Escape');
  await hidden(el('dialog[open]'));
  assert.equal(state.requests.length, beforeSummary);
  await appearance('theme').selectOption('light');
  await appearance('density').selectOption('standard');
  checks.push('二审限单记录 PH 和新手 MY、ID 分开，管理四卡 7/265/7/2。主题、密度和筛选不触发业务请求');
  await open('/tk/shops');
  assert.equal(await el('[data-shelf-site]').count(),0);
  const shopOrder=()=>el('.web-records [data-ops-shop]').evaluateAll(ns=>ns.map(n=>n.dataset.opsShop));
  const startingOrder=await shopOrder();
  {
    const before=state.requests.length;
    const original=page.url();
    const details=el('[data-store-details]');
    const columns=()=>el('.web-records th:visible').evaluateAll(ns=>ns.map(n=>n.textContent.replace(/[↑↓↕]/g,'').trim()));
    const primary=['店铺','状态','链接数量','SPS','健康分','最近同步','保证金','操作'];
    const countryOptions=()=>filters('region').locator('option').evaluateAll(ns=>ns.map(n=>n.value).filter(Boolean).sort());
    assert.deepEqual(await columns(),primary);
    assert.deepEqual(await countryOptions(),['ID','MY','PH','SG','TH','US','VN']);
    assert.equal(await el('[data-demo-shelf]').count(),7);
    await capture('shops-primary-light');
    const deposit=el('tr:has([data-ops-shop="demo-US"]) a[data-money-tip]');
    await deposit.hover();
    await shown(tips);
    assert.match(await tips.innerText(),/可用余额 · \d{4}-\d\d-\d\d \d\d:\d\d:\d\d（北京时间）/);
    await page.keyboard.press('Escape');
    await hidden(tips);
    await timeFor('US').focus();
    await page.keyboard.press('Tab');
    assert.ok(await deposit.evaluate(node=>node===document.activeElement));
    await shown(tips);
    await page.keyboard.press('Escape');
    await hidden(tips);
    await details.check();
    assert.deepEqual(await columns(),[...primary.slice(0,-1),'成长与限单','违规记录','已读差评','违规最近同步','差评最近同步','违规与差评同步','操作']);
    assert.equal(page.url(),original);
    await appearance('theme').selectOption('dark');
    await capture('shops-details-dark');
    await filters('keyword').fill('草稿');
    for(const [tag,count] of [['normal',5],['graduated',5],['novice',2],['order_limited',1],['second_review',1],['banned',1],['accu',1],['attention',2],['',7]]){
      await filters('tag').selectOption(tag);
      assert.equal((await shopOrder()).length,count,tag);
      assert.equal(await filters('keyword').inputValue(),'草稿');
      assert.equal(appliedKeyword(),null);
      assert.equal((await columns()).length,14);
      assert.deepEqual(await el('.metrics-shops strong').allTextContents(),['7','265','7','2']);
    }
    await details.uncheck();
    await filters('region').selectOption('US');
    assert.deepEqual(await shopOrder(),['demo-US']);
    await el('[data-shelf-tab="1"]').click();
    assert.deepEqual(await countryOptions(),['GB']);
    assert.equal(await filters('region').inputValue(),'');
    assert.deepEqual(await shopOrder(),['demo-GB']);
    await el('[data-demo-shelf]').click();
    await shown(activeDialog().locator('[data-login]'));
    assert.equal(await activeDialog().locator('[data-plugin-site]').count(),0);
    assert.match(await activeDialog().innerText(),/这是演示数据.*先看看/s);
    await page.keyboard.press('Escape');
    await hidden(activeDialog());
    await el('[data-shelf-tab=""]').click();
    await el('[data-demo-shelf]').first().click();
    await shown(activeDialog().locator('[data-login]'));
    await activeDialog().locator('[data-close]').filter({hasText:'先看看'}).click();
    await hidden(activeDialog());
    await el('[data-list-size]').selectOption('100');
    assert.equal(await filters('keyword').inputValue(),'草稿');
    assert.equal(appliedKeyword(),null);
    await filters('keyword').press('Enter');
    assert.equal(appliedKeyword(),'草稿');
    assert.equal((await shopOrder()).length,0);
    await resetFilters();
    assert.equal(await el('[data-list-size]').inputValue(),'100');
    const sps=el('[data-sort=sps]');
    await sps.click();
    await filters('region').selectOption('US');
    await resetFilters();
    assert.equal(new URL(page.url()).searchParams.get('sort'),'sps');
    await sps.click();
    await sps.click();
    assert.deepEqual(await shopOrder(),startingOrder);
    assert.deepEqual(await columns(),primary);
    await appearance('theme').selectOption('light');
    assert.equal(state.requests.length,before);
    checks.push('店铺管理 8/14 列切换、保证金独立时间、八种标签即时过滤、跨搁置页国家与关键词、重置保留排序页长、访客搁置和还原仅引导');
  }
  for(const key of ['links','sps','health','deposit'])await sortCycle(key,async order=>{
    if(!order)assert.deepEqual(await shopOrder(),startingOrder);
  });
  checks.push('店铺、健康、保证金恢复默认顺序，汇总和列表分开。流水和退款分别记住排序，展开多家回款后可逐店收起');
  await open('/tk');
  await el('.web-shortcuts a[href="/tk/health?kind=low&sort=health_asc"]').click();
  await expectPath('/tk/health', {kind:'low',sort: 'health_asc'});
  assert.equal(await el('[data-ops-health]').count(),1);
  assert.equal(await el('[data-ops-health]').first().getAttribute('data-ops-health'), 'demo-TH');
  await page.goBack();
  await el('.web-shortcuts a[href="/tk/violations?days=7"]').click();
  await expectPath('/tk/violations', {days: '7'});
  assert.equal(await filters('period').inputValue(), '7');
  assert.equal(await el('[data-ops-record]').count(),12);
  await el('[data-list-size]').selectOption('50');
  await shown(el('[data-list-size]:focus'));
  await resetFilters();
  assert.equal(await el('[data-list-size]').inputValue(),'50');
  assert.equal(await el('[data-ops-record]').count(),42);
  {
    const byRow=el('[data-ops-record]');
    const originalTheme=await appearance('theme').inputValue();
    const before=state.requests.length;
    for(const [row,group,action,flag] of [
      [7,'账户合规','核对官方要求','是'],[12,'履约与服务','等平台结果','是'],
      [14,'商品安全与禁限售','等平台结果','是'],[15,'商品信息与资质','等平台结果','是'],
      [35,'知识产权','核对官方要求','否'],[42,'知识产权','准备材料申诉','否']
    ]){
      if(row===12)await appearance('theme').selectOption('dark');
      if(row===14)await appearance('theme').selectOption('light');
      const control=byRow.nth(row-1);
      await control.focus();
      await page.keyboard.press('Enter');
      const dialog=activeDialog();
      await shown(dialog);
      assert.equal(await dialog.locator('.violation-guide .web-pill').innerText(),group);
      assert.equal(await dialog.locator('.violation-guide strong').innerText(),action);
      const fields=await dialog.locator('dl').evaluate(dl=>Object.fromEntries(
        [...dl.querySelectorAll(':scope > dt')].map(k=>[k.textContent,k.nextElementSibling.innerText])));
      assert.equal(fields['可申诉'],flag);
      if(action==='等平台结果'){
        assert.equal(fields['申诉状态'],'申诉中');
        assert.match(fields['申诉截止'],/申诉中，等结果/);
        assert.match(await dialog.innerText(),/避免重复提交/);
      }
      if(row===42)assert.match(await dialog.innerText(),/申诉已成功/);
      if(row===12)await capture('violation-pending-dark');
      if(row===14){
        await page.setViewportSize({width:320,height:700});
        const content=dialog.locator('.web-content');
        assert.ok(await content.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
        await capture('violation-review-narrow');
        await content.evaluate(n=>n.scrollTop=n.scrollHeight);
        await capture('violation-flag-narrow');
        await page.setViewportSize({width:1440,height:900});
      }
      await page.keyboard.press('Escape');
      await shown(el('[data-ops-record]:focus'));
      assert.equal(await control.evaluate(b=>document.activeElement===b),true);
    }
    await appearance('theme').selectOption(originalTheme);
    assert.equal(state.requests.length,before);
    checks.push('125 五类建议与官方建议分别显示，审核中保留源标记和等待提示，退出返回原记录');
  }
  await filters('punishment').selectOption('限单');
  await submitFilters();
  assert.deepEqual(await demoSites(),['demo-MY','demo-PH']);
  assert.equal(await el('[data-list-size]').inputValue(),'50');
  await page.goBack();
  await page.goBack();
  await page.goBack();
  await expectPath('/tk/violations',{days:'7'});
  assert.equal(await el('[data-list-size]').inputValue(),'20');
  await page.goBack();
  await expectPath('/tk');
  assert.equal(await violationsCard.locator('strong').innerText(), '12');
  assert.match(await el('[data-ops-due="3"]').innerText(), /截止\s*4\s*条/);
  assert.equal(await reviewsCard.locator('strong').innerText(), '18');
  await violationsCard.click();
  await expectPath('/tk/violations', {dueDays: '30', sort: 'deadline'});
  const demoRecords = el('[data-ops-record]');
  assert.equal(await demoRecords.count(), 12);
  await demoRecords.first().click();
  await shown(demoDetailMarker());
  await page.keyboard.press('Escape');
  await hidden(activeDialog());
  await page.goBack();
  await expectPath('/tk');

  await el('[data-ops-due="3"]').click();
  await expectPath('/tk/violations', {dueDays: '3', sort: 'deadline'});
  assert.equal(await demoRecords.count(), 4);
  await page.goBack();
  await expectPath('/tk');

  await open('/tk/violations');
  const pendingDemo = workspace.locator('a.ops-stat').filter({has: page.getByText('待处理违规', {exact: true})});
  assert.equal(await pendingDemo.locator('strong').innerText(), '12');
  await pendingDemo.click();
  await expectPath('/tk/violations', {appeal: 'pending'});
  assert.equal(await demoRecords.count(), 12);
  {
    const destinations=['violations','health','deposits','funds','products','shops'];
    const labels=['违规记录','健康分与差评','保证金','在途资金与回款','侵权商品','店铺管理'];
    for(const target of destinations){
      await open('/tk/'+target);
      const button=el('tbody [data-ops-shop]:visible').first();
      await shown(button);
      const key=await button.getAttribute('data-ops-shop');
      assert.equal(await button.getAttribute('aria-expanded'),'false');
      await button.focus();
      await page.keyboard.press('Enter');
      const dialog=activeDialog();
      await shown(dialog);
      assert.equal(await button.getAttribute('aria-expanded'),'true');
      assert.equal(await button.getAttribute('aria-controls'),await dialog.getAttribute('id'));
      const links=await dialog.locator('.web-links a').evaluateAll(nodes=>nodes.map(a=>a.href));
      assert.deepEqual(links.map(href=>new URL(href).pathname),destinations.filter(s=>s!==target).map(s=>'/tk/'+s));
      assert.deepEqual(await dialog.locator('.web-links a').allInnerTexts(),labels.filter((_,i)=>destinations[i]!==target));
      const here=dialog.locator('a.web-shop-here');
      assert.equal(await here.innerText(),'本页只看这家店');
      const url=await here.getAttribute('href');
      assert.equal(new URL(url,origin).pathname,'/tk/'+target);
      for(const href of links.concat(url))assert.equal(new URL(href,origin).searchParams.get('shop'),key);
      if(target==='violations'){
        await capture('violation-shop-links');
        await here.click();
        await expectPath('/tk/violations',{shop:key});
        assert.deepEqual([...new Set(await demoSites())],[key]);
      }else{
        await page.keyboard.press('Escape');
        await hidden(activeDialog());
        // The native close event restores the trigger after the dialog loses [open].
        await el('#web-dialog-menu').waitFor({state:'detached'});
        assert.equal(await button.getAttribute('aria-expanded'),'false');
        assert.equal(await button.getAttribute('aria-controls'),null);
        assert.equal(await button.evaluate(b=>document.activeElement===b),true);
      }
    }
    await open('/tk/violations');
    const search=filters('keyword');
    for(const [keyword,count] of [['北美家居',6],['野径家居',6],['EX-US',0],['新加坡',0],['海风百货',10]]){
      await search.fill(keyword);
      await search.press('Enter');
      assert.equal(await demoRecords.count(),count,keyword);
    }
    await page.goBack();
    await expectPath('/tk/violations',{keyword:'新加坡'});
    assert.equal(await demoRecords.count(),0);
    await resetFilters();
    assert.equal(await demoRecords.count(),20);
    checks.push('93、115 违规可查原名和备注，选店菜单只列另外五页，本页单店筛选保留，回退和重置不发写请求');
  }
  await open('/tk');

  await reviewsCard.click();
  await expectPath('/tk/health', {unreplied: '1'});
  const demoHealth = el('[data-ops-health]');
  await shown(demoHealth.first());
  assert.equal(await demoHealth.count(), 6);
  const demoShopKey = await demoHealth.first().getAttribute('data-ops-health');
  await chooseShop(demoShopKey);
  await hidden(healthOptions);
  await expectPath('/tk/health', {unreplied: '1', shop: demoShopKey});
  assert.equal(await demoHealth.count(), 1);
  await demoHealth.click();
  await shown(demoDetailMarker());
  assert.ok(await activeDialog().locator('[data-step="-1"]').isDisabled());
  assert.ok(await activeDialog().locator('[data-step="1"]').isDisabled());
  await activeDialog().locator('[data-ops-reviews]').click();
  await shown(activeDialog().locator('[data-review-tab=unreplied]'));
  assert.equal(await activeDialog().locator('[aria-pressed=true]').getAttribute('data-review-tab'),'negative');
  assert.deepEqual(await activeDialog().locator('[data-review-tab]').allInnerTexts(),['差评 6','未回复差评 1','全部评价 6']);
  await shown(demoDetailMarker());
  await page.keyboard.press('Escape');
  await shown(activeDialog().locator('[data-ops-reviews]'));
  await page.keyboard.press('Escape');
  await hidden(activeDialog());
  await page.goBack();
  await expectPath('/tk/health', {unreplied: '1'});
  assert.equal(await filters('shop').inputValue(), '');
  assert.equal(await demoHealth.count(), 6);
  await open('/tk');
  assert.deepEqual(posts(), beforeDemo);
  assert.deepEqual(state.shops, []);
  assert.equal(state.enabled, false);
  checks.push('演示中的 12／4 条申诉、12 条待处理违规和涉及六店的 18 条待回复可按页查看，弹窗标示演示且无写入');

  await el('#guest-login').click();
  await shown(el('#login'));
  await el('#login [name=username]').fill(account.username);
  await el('#login [name=password]').fill('错误样本');
  await el('#login button[type=submit]').click();
  await shown(el('#login-error').filter({hasText: '模拟账号或密码错误'}));
  assert.equal(await el('#login [name=password]').inputValue(), '');
  await el('#login [name=password]').fill(account.password);
  await el('#login button[type=submit]').click();
  await shown(workspace);
  const checkUnbound=async()=>{
    await shown(demoGuide.getByText('还没有绑定店铺',{exact:true}));
    await shown(demoGuide.locator('[data-demo-refresh]'));
    assert.match(await demoGuide.innerText(),/首次.*同步当前店铺.*确认绑定.*自动同步/);
    assert.doesNotMatch(await workspace.innerText(),/演示数据|DEMO-|数据大盘示例|28,400|96\.8/);
    assert.equal(await workspace.locator('table,.overview-cards,.overview-task,.ops-metrics,.money-stats,[data-demo-toggle],[data-demo-shelf],[data-ops-shop],[data-catalog-query],.intro-world,[data-example]').count(),0);
  };
  await checkUnbound();
  await captureLayouts('first-run-guide');
  const emptyReads=state.requests.length;
  for(const url of ['/tk/shops','/tk/health','/tk/violations','/tk/deposits','/tk/funds','/tk/products','/tk/intro']){
    await open(url);
    await checkUnbound();
  }
  assert.equal(await el('.web-intro ol li').count(),3);
  await overflow('intro',1440);
  await open('/tk');
  await page.reload();
  await checkUnbound();
  await demoGuide.locator('[data-demo-refresh]').click();
  await el('#workspace[aria-busy=true]').waitFor({state:'detached'});
  await checkUnbound();
  assert.deepEqual(state.requests.slice(emptyReads),[guestRead,guestRead]);
  checks.push('错误登录清空密码，成功登录后空账号仅提示绑定，跨页、重载和刷新不引入演示数据');

  // Empty shop lists must not hide account-owned libraries.
  state.catalog={
    keywords:[{keyword:'验收个人词',id:1,created_by:account.username,audience:'self',is_mine:true,updated_at:now}],
    brands:[{keyword:'验收品牌词',source:'manual',region:'TH',updated_at:now}]
  };
  for(const [view,term] of [['keywords','验收个人词'],['penalty-library','验收品牌词']]){
    await open('/tk/'+view);
    await shown(workspace.getByText(term,{exact:true}));
    assert.equal(await demoGuide.count(),0);
    assert.doesNotMatch(await workspace.innerText(),/演示数据/);
  }
  delete state.catalog;
  await open('/tk');
  await checkUnbound();
  checks.push('未绑店铺仍从当前账号读取侵权词库和判罚库，返回大盘仅显示绑定引导');

  const beforeAccess=state.requests.length;
  await checkDrawer(true);
  checks.push('登录后窄屏 15 页均在本站，外观、密度、刷新和退出可用，恢复桌面布局不引发读取');
  assert.equal(await el('.web-nav a:not([target])').count(),15);
  for(const url of ['/tk/selection','/tk/ads','/tk/ads/rules','/tk/ads/publish','/tk/ads/bc']){
    await open(url);
    const selection=url==='/tk/selection';
    await shown(el(selection?'[data-selection]':'[data-ads-access]'));
    assert.equal(await workspace.locator('[data-demo-guide],iframe,[data-login]').count(),0);
    if(selection){
      await el('[data-selection] [name=keyword]').fill('模拟关键词');
      await el('[data-selection] [name=whiteLabel]').check();
    }
    await captureLayouts('signed-'+url.slice(4).replace('/','-'));
    if(selection){
      assert.equal(await el('[data-selection] [name=keyword]').inputValue(),'模拟关键词');
      assert.ok(await el('[data-selection] [name=whiteLabel]').isChecked());
      await el('[data-selection] [name=pageSize]').selectOption('20');
      await checkLongTable(page, '.selection-scroll', capture);
      await appearance('theme').selectOption('light');
      await appearance('density').selectOption('standard');
      await checkLongTable(page, '.selection-scroll', capture);
      assert.equal(await el('.selection-scroll tbody tr').count(),0);
      assert.ok(await el('[data-selection-export]').isDisabled());
      checks.push('商品长表固定表头和筛选，翻页返回恢复位置。选品用临时排版行验证吸顶和贴底，清除后仍为空表');
      await checkSelectionPicker(page,capture,overflow);
      checks.push('泰国三级类目搜索、部分勾选、键盘和焦点、主题与密度、弹层边界、白牌涨量排序与重置');
    }
    await appearance('theme').selectOption('light');
    await appearance('density').selectOption('standard');
  }
  await el('button[data-layout]').click();
  await overflow('signed-rail',1440);
  await capture('signed-rail');
  await el('[data-rail-fold]').click();
  await open('/tk/ads/publish');
  await el('[data-publish-tab=accounts]').click();
  await expectPath('/tk/ads/publish',{tab:'accounts'});
  await capture('signed-publish-accounts');
  await el('button[data-layout]').click();
  await open('/tk');
  assert.equal(state.requests.length,beforeAccess);
  checks.push('登录后选品、广告、规则、发布与商务中心五页，切换外观、标签与导航不产生额外请求');

  const enable = el('#health-guide [data-action=enable-health]');
  await shown(enable);
  state.fault = 'health';
  await enable.click();
  await shown(info.filter({hasText: /模拟服务暂时不可用/}));
  assert.equal(state.enabled, false);
  state.fault = '';
  await refresh();
  await shown(enable);
  await enable.click();
  await hidden(enable);
  assert.equal(state.enabled, true);
  checks.push('健康开关请求失败时保留关闭，刷新确认后请求成功');

  state.shops=[shop('申诉时限验证','TH',duplicateSeller,300,{
    violations:[violation('申诉时限','模拟截止',0,{appeal_deadline:now+300})]
  })];
  await refresh();
  await shown(el('.overview-task.urgent'));
  const requestsAtDeadline=state.requests.length;
  await page.evaluate(t=>{Date.now=()=>t;},now+300);
  await hidden(el('.overview-task'));
  assert.equal(state.requests.length,requestsAtDeadline);
  await page.evaluate(t=>{Date.now=()=>t;},now);
  checks.push('页面保持打开，申诉到期自动移出待办，未额外请求数据');

  // Use independently synced account fields, without any sample flags.
  const reviewTag={record_id:duplicateViolation,label_code:'RiskControl_GroupControl_GroupRisk_L2_01',appeal_status:1,order_limited:true};
  const labelled=(region,stage,cap,cases)=>({
    ...shop('经营验证 '+region,region,duplicateSeller,90),
    summary:{
      identity:{observedAt:now,value:{shop_status:2}},
      growth:{observedAt:now,value:{novice_status:stage,order_limit:cap}},
      violations:{observedAt:now,value:{review_cases:cases}}
    }
  });
  state.shops=[labelled('MY',2,20,[]),labelled('ID',2,200,[]),labelled('PH',4,-1,[reviewTag])];
  const writesBeforeLabels=posts().length;
  await refresh();
  await hidden(demoGuide);
  assert.equal(await el('.overview-task').count(),0);
  assert.match(await el('.overview-sync a[href="/tk/shops?tag=novice"]').innerText(),/2 家店处于新手期/);
  const reminder=el('.overview-sync a[href="/tk/shops?tag=order_limited"]');
  assert.match(await reminder.innerText(),/1 家店有二审限单记录/);
  await reminder.click();
  await expectPath('/tk/shops',{tag:'order_limited'});
  const displayedSites=async()=>el('[data-ops-shop]').evaluateAll(nodes=>nodes.map(n=>n.innerText).sort());
  assert.equal((await displayedSites()).length,1);
  assert.match(await el('.web-records').innerText(),/二审提示/);
  assert.match(await el('.web-records').innerText(),/限单记录/);
  assert.doesNotMatch(await el('.web-records').innerText(),/上限代码 -1|每日上限 200/);
  assert.deepEqual(await el('.metrics-shops strong').allTextContents(),['3','—','3','1']);
  for(const [tag,expected] of [['limit_records',['ID','MY','PH']],['normal',['ID','MY']],['second_review',['PH']]]){
    await filters('tag').selectOption(tag);
    await submitFilters();
    assert.deepEqual((await displayedSites()).map(text=>text.match(/经营验证 (MY|ID|PH)/)?.[1]).sort(),expected);
  }
  await capture('shops-group-risk');
  reviewTag.appeal_status=3;
  await refresh();
  assert.equal(await el('[data-ops-shop]').count(),0);
  assert.equal(await filters('tag').inputValue(),'second_review');
  assert.equal((await el('.metrics-shops strong').allTextContents())[3],'0');
  assert.equal(posts().length,writesBeforeLabels);
  checks.push('同卖家三站按成长、每日额度和二审号分别打标，200 单正常，申诉成功刷新后撤销二审和关联限单，没有写操作');
  const multiPenalty='Product listing suspended；AHR 违规分：7 分；违规分：1 分；资金冻结';
  state.shops=[shop('分类店 A','TH',duplicateSeller,95,{violations:[
    violation('Serious policy violation','跨类别工单',2,{punishment:multiPenalty}),
    violation('订单履约违规','延迟',15,{record_id:'different',punishment:'商品已冻结',appeal_status:2,
      label_code:'Fulfillment_Late_Dispatch_Rate',sampleObject:'店铺',suggestion:'<b>保留物流记录</b><script>未授权</script>'})
  ]}),shop('分类店 B','MY',duplicateSeller,82,{violations:[
    violation('Chính sách','同编号其他店',2,{punishment:'仅通知'})
  ]})];
  await open('/tk');
  await refresh();
  const chartLabels=el('.trend-donut li');
  assert.equal(await chartLabels.count(),3);
  for(const name of ['严重违规','订单履约','政策合规']){
    assert.match(await chartLabels.filter({hasText:name}).innerText(),/33\.3%/);
  }
  const groupLink=el('.trend-bars a').filter({hasText:'发品受限'});
  assert.equal(await groupLink.locator('b').innerText(),'1');
  await groupLink.click();
  await expectPath('/tk/violations',{punishment:'发品受限'});
  assert.equal(await el('[data-ops-record]').count(),1);
  assert.deepEqual(await el('[data-penalty-tip] .web-pill').allTextContents(),['违规扣分','发品受限','资金提现冻结']);
  assert.equal(await el('[data-penalty-tip]').getAttribute('data-penalty-tip'),multiPenalty);
  assert.match(await el('.web-reason').innerText(),/严重违规.*Serious policy violation/s);
  await capture('violations-group-filter');
  await el('[data-ops-record]').click();
  await shown(activeDialog());
  assert.ok((await activeDialog().innerText()).includes(multiPenalty));
  assert.equal(await activeDialog().locator('.violation-guide').count(),0);
  assert.doesNotMatch(await activeDialog().innerText(),/DEMO-|IPR_|Service_Negative/);
  await page.keyboard.press('Escape');
  await hidden(activeDialog());
  await page.goBack();
  await expectPath('/tk');
  await el('.trend-bars a').filter({hasText:'商品冻结'}).click();
  await expectPath('/tk/violations',{punishment:'商品冻结'});
  assert.equal(await el('[data-ops-record]').getAttribute('data-ops-record'),'different');
  await el('[data-ops-record]').click();
  await shown(activeDialog());
  assert.equal(await activeDialog().locator('.violation-guide strong').innerText(),'等平台结果');
  assert.equal(await activeDialog().locator('.web-advice b').innerText(),'保留物流记录');
  assert.equal(await activeDialog().locator('script').count(),0);
  assert.equal(await activeDialog().locator('dt').filter({hasText:'违规对象'}).evaluate(el=>el.nextElementSibling.innerText),'—');
  assert.match(await activeDialog().innerText(),/Fulfillment_Late_Dispatch_Rate/);
  await page.keyboard.press('Escape');
  await shown(el('[data-ops-record]:focus'));
  await open('/tk/health');
  await el('[data-quick-filter=kind][value=severe]').click();
  await expectPath('/tk/health',{kind:'severe'});
  await shown(el('[data-ops-health]').first());
  assert.equal(await el('[data-ops-health]').count(),1);
  assert.match(await el('.web-records').innerText(),/分类店 A/);
  assert.equal(posts().length,writesBeforeLabels);
  checks.push('同号两站多语言违规，三类各占 33.3%，组合处罚按单去重，发品受限跳转及原文、资金冻结和商品冻结分离');
  await open('/tk');
  state.shops = shops;
  await refresh();
  await hidden(demoGuide);
  assert.equal(await demoToggle.count(), 0);
  await shown(violationsCard);
  assert.equal(await violationsCard.locator('strong').innerText(), '2');
  assert.match(await el('.overview-sync').innerText(),/读取失败或不完整/);
  assert.equal(await reviewsCard.locator('strong').innerText(), '2');
  await shown(el('[data-ops-due="3"]'));
  await captureLayouts('home');

  // More than one page and two shops with the same numeric seller and record IDs.
  await open('/tk/shops');
  await shown(el('[data-ops-shop]').first());
  assert.equal(await el('[data-shelf-site]').count(),0);
  const grant = {bindingKey:'simulated-1', revision:1, boundAt:now, siteKeys:[first.key,ignored.key], manageable:true, shelved:false};
  state.bindings = [grant, {...grant,bindingKey:'simulated-2',siteKeys:[second.key],manageable:false}];
  state.shops = shops.map(shop=>({...shop,shelved:false}));
  await refresh();
  await shown(shelfButton(first));
  assert.equal(await shelfButton(second).count(),0);
  assert.equal(await el('[data-demo-shelf]').count(),0);
  assert.equal(await el('.web-records th:visible').count(),8);
  const shortStatus=shop=>shopButton(shop).locator('xpath=ancestor::tr').locator('.web-short-status');
  assert.equal(await shortStatus(second).innerText(),'违规读取失败');
  assert.equal(await shortStatus(ignored).innerText(),'已忽略');
  await el('[data-store-details]').check();
  await refresh();
  await shown(shelfButton(first));
  assert.equal(await el('.web-records th:visible').count(),14);
  await hidden(shortStatus(second));
  await el('[data-store-details]').uncheck();
  await shown(shortStatus(second));
  await shown(el('[data-page-next]'));
  assert.equal(await el('[data-ops-shop]').count(), 20);
  await checkLongTable(page, '.web-records', capture);
  await checkShopCopyNavigation(page,'.web-records',capture);
  const firstPageKeys = await el('[data-ops-shop]').evaluateAll(nodes => nodes.map(node => node.dataset.opsShop));
  await el('[data-page-next]').click();
  await el(shopSelector('data-ops-shop', {key: firstPageKeys[0]})).waitFor({state: 'hidden'});
  assert.equal(await el('[data-ops-shop]').count(), shops.length - 20);
  await filters('keyword').fill(duplicateSeller);
  await filters('region').selectOption('MX');
  await submitFilters();
  await shown(shopButton(second));
  assert.deepEqual(await el('[data-ops-shop]').evaluateAll(nodes => nodes.map(node => node.dataset.opsShop)), [second.key]);
  await resetFilters();
  await shown(el('[data-ops-shop]').first());
  await captureLayouts('shops');
  await open('/tk/health');
  await checkLongTable(page,'.web-health-list .web-records',capture);
  await moreHealth.click();
  await shown(healthOptions);
  await page.setViewportSize({width:320,height:690});
  await overflow('health-controls',320);
  await page.setViewportSize({width:1440,height:900});
  await open('/tk/funds');
  await checkLongTable(page, '.money-stores', capture);
  await open('/tk/deposits');
  await checkLongTable(page, '.money-stores', (name)=>capture('deposits-'+name));
  await open('/tk/funds');
  await jump(2);
  assert.ok(await el('[data-page-next]').isDisabled());
  await jump(1);
  await shopButton(second).click();
  assert.match(await activeDialog().innerText(), /SPS.*读取失败.*沿用上次/s);
  await capture('shop-sps-retained');
  await activeDialog().getByRole('link',{name:'店铺管理'}).click();
  await expectPath('/tk/shops',{shop:second.key});
  const visibleSites=()=>el('[data-ops-shop]').evaluateAll(nodes=>nodes.map(n=>n.dataset.opsShop));
  assert.deepEqual(await visibleSites(),[second.key]);
  await filters('keyword').fill(duplicateSeller);
  await submitFilters();
  assert.deepEqual(await visibleSites(),[second.key],'同号筛选应留在选定站点');
  await expectPath('/tk/shops',{shop:second.key,keyword:duplicateSeller});
  assert.match(await el('.web-pinned').innerText(),/滨海青石家居.*MX/);
  await el('[data-shop-pin]').click();
  await hidden(el('[data-shop-pin]'));
  assert.equal(new URL(page.url()).searchParams.has('shop'),false);
  assert.deepEqual((await visibleSites()).sort(),[first.key,second.key].sort());
  await page.goBack();
  await expectPath('/tk/shops',{shop:second.key,keyword:duplicateSeller});
  assert.equal(await el('[data-shop-pin]').isChecked(),true);
  await el('a.ops-stat').filter({hasText:'需关注店铺'}).click();
  await expectPath('/tk/shops',{shop:second.key,tag:'attention',keyword:duplicateSeller});
  assert.deepEqual(await visibleSites(),[]);
  await page.goBack();
  await shown(shopButton(second));
  assert.deepEqual(await visibleSites(),[second.key]);
  await filters('region').selectOption('TH');
  await submitFilters();
  assert.deepEqual(await visibleSites(),[],'地区不符时不能跳到同号另一站');
  await resetFilters();
  assert.equal(new URL(page.url()).searchParams.has('shop'),false);
  assert.equal((await visibleSites()).length,20);
  await shown(shelfButton(first));
  checks.push('在途店名直达后提交同号检索、需关注、返回及地区筛选均保留该站点，重置恢复全部');
  await open('/tk/shops');
  await filters('keyword').fill(second.name);
  await submitFilters();
  await shown(shopButton(second));
  await shopButton(second).click();
  await shown(activeDialog());
  assert.match(await activeDialog().innerText(), new RegExp(second.name));
  await shown(activeDialog().getByRole('link', {name: '健康分与差评'}));
  await activeDialog().getByRole('link', {name: '违规记录'}).click();
  await expectPath('/tk/violations');
  const record = (row, id = duplicateViolation) => el('[data-ops-record=' + JSON.stringify(id) + ']' + shopSelector('data-ops-store', row));
  await shown(record(second));
  await record(second).click();
  await shown(activeDialog().getByText('墨西哥店容量规格缺失'));
  assert.equal(await activeDialog().locator('.penalty-items').count(),0);
  assert.equal(await activeDialog().locator('.web-advice strong').innerText(), '检查容量');
  assert.equal(await activeDialog().locator('.web-advice li').innerText(), '更新说明');
  assert.equal(await activeDialog().locator('.web-advice :is(script,img)').count(), 0);
  assert.equal(await activeDialog().getByText('泰国店颜色描述缺失').count(), 0);
  await capture('violation-detail');
  await page.setViewportSize({width: 320, height: 768});
  await overflow('violation-detail-dark-compact', 320);
  await page.keyboard.press('Escape');
  await hidden(activeDialog());
  await shown(record(second));
  await page.setViewportSize({width: 1440, height: 900});
  checks.push('店铺独立分页、组合筛选与重置，店铺菜单可以按复合店铺标识打开同号违规');

  await open('/tk');
  // The saved MX history becomes actionable only after a successful new read.
  Object.assign(second.snapshot.violations,{attempt:'complete',observedAt:now});
  await refresh();
  assert.equal(await violationsCard.locator('strong').innerText(),'3');
  await violationsCard.click();
  await expectPath('/tk/violations', {dueDays: '30', sort: 'deadline'});
  await shown(record(first));
  assert.deepEqual(await el('[data-ops-record]').evaluateAll(nodes => nodes.map(node => [node.dataset.opsStore, node.dataset.opsRecord])),
    [[first.key, duplicateViolation], [first.key, '7512300100000000002'], [second.key, duplicateViolation]]);
  await record(first).click();
  await shown(activeDialog().getByText('泰国店颜色描述缺失'));
  assert.equal(await activeDialog().getByText('墨西哥店容量规格缺失').count(), 0);
  assert.deepEqual(await activeDialog().locator('.penalty-items small').allTextContents(),
    ['商品 ID 9900112233445566778','商品 ID 9900112233445566779','商品 ID 9900112233445566781']);
  assert.equal(await activeDialog().locator('.penalty-items article').last().locator('button,b,img').count(),0);
  const idOnly=activeDialog().locator('.penalty-items article').last();
  assert.match(await idOnly.innerText(),/没有商品标题[\s\S]*9900112233445566781[\s\S]*没有主图/);
  assert.equal(await activeDialog().locator('.penalty-items img').count(),1);
  assert.match(await activeDialog().locator('.penalty-items b').last().innerText(),/^<img/);
  await page.waitForFunction(()=>document.querySelector('.penalty-items img')?.naturalWidth>0);
  await capture('penalty-multiple');
  await page.setViewportSize({width:320,height:768});
  await overflow('penalty-items-dark-compact',320);
  assert.equal(await activeDialog().locator('.web-content').evaluate(n=>n.scrollWidth<=n.clientWidth+1),true);
  await capture('penalty-multiple-narrow');
  await activeDialog().locator('[data-penalty-image]').click();
  await shown(activeDialog().locator('img'));
  await overflow('penalty-image-dark-compact',320);
  await page.keyboard.press('Escape');
  await shown(el('[data-penalty-image]:focus'));
  await page.keyboard.press('Escape');
  await shown(el('[data-ops-record]:focus'));
  await record(first,'7512300100000000002').click();
  await shown(activeDialog().getByRole('button',{name:'放大主图 · 9900112233445566780'}));
  assert.match(await activeDialog().locator('.penalty-items').innerText(),/没有商品标题/);
  assert.doesNotMatch(await activeDialog().locator('.penalty-items').innerText(),/没有主图/);
  assert.equal(await activeDialog().locator('.penalty-items b').count(),0);
  await page.setViewportSize({width:1440,height:900});
  await page.keyboard.press('Escape');
  await hidden(activeDialog());
  checks.push('125、163、172 从商品页、违规直达和健康详情查看同店判罚商品，核对同号隔离、多件、仅图、转义、窄屏与三层焦点');
  await captureLayouts('violations');
  {
    const {product_id,record_id,title}=first.penaltyProducts[0],key=first.key;
    const item={product_id,title};
    const penalty={key,product_id,record_id:'7512300100000000000'};
    const evidence={penalty,penalty_details:[{key,product_id,record_id,title}]};
    const p=productRisk({shop_key:key,region:first.region,product_id,item,removed:false,evidence},[],[]);
    state.catalog={products:[{...p,min_price:'10.00',max_price:'10.00',offerObservedAt:now,
      offer:{stock:0,currency:'THB',min_promotion_price:'8.00',max_promotion_price:'8.00',
        promotions:[{promotion_name:'周年 <特惠>',promotion_id:'987654'}]},
      performance:{observedAt:now-60000,dateRange:['2026-12-08','2026-12-15'],timeZone:'Asia/Bangkok',
        stats:{pv:0,product_card_ctr:.125,gmv:{amount:'99.0100',currency:'THB'}}}}],
      sites:[{key,active:1,completedAt:now,performance:{observedAt:now-60000,failedAt:now}}]};
    await page.goto(origin+'/tk/products?tab=all&shop='+encodeURIComponent(key));
    const performanceButton=el('[data-product=performance]');
    await shown(performanceButton);
    const beforeDetails=state.requests.length;
    await performanceButton.click();
    const detail=activeDialog();
    await shown(detail.locator('#web-title-catalog-performance'));
    for(const value of ['可售总库存','周年 <特惠>','20%','12.5%','99.0100 THB','已读 3 / 23 项','Asia/Bangkok','保留上次结果'])
      assert.ok((await detail.innerText()).includes(value),value);
    assert.equal(await detail.locator('dd').count(),29);
    await capture('product-performance-wide');
    await page.setViewportSize({width:320,height:640});
    await detail.locator('dd').last().scrollIntoViewIfNeeded();
    await overflow('product-performance-320',320);
    await capture('product-performance-320');
    await page.keyboard.press('Escape');
    await shown(el('[data-product=performance]:focus'));
    assert.equal(state.requests.length,beforeDetails);
    await page.setViewportSize({width:1440,height:900});
    checks.push('正常商品经营、库存、促销及分项缺失，保留上次结果，不另发请求，窄屏详情可关闭并返回原位置');
    await page.goto(origin+'/tk/products?penalized=1&shop='+encodeURIComponent(key));
    const link=el('.product-actions a').filter({hasText:'看违规记录'});
    await shown(link);
    assert.equal(await el('.product-actions [data-ops-record]').count(),0);
    await capture('penalty-remaining-ticket');
    await link.click();
    await expectPath('/tk/violations',{shop:key,keyword:product_id});
    await shown(record(first));
    assert.equal(await el('[data-ops-record]').count(),1);
    await record(first).click();
    await shown(activeDialog().getByText('泰国店颜色描述缺失'));
    await shown(activeDialog().getByText('商品 ID '+product_id,{exact:true}));
    await page.keyboard.press('Escape');
    await page.goBack();
    await shown(el('.product-actions a:focus').filter({hasText:'看违规记录'}));
    checks.push('73、125、163、172 原判罚已移出，商品仍能查同站剩余工单，隔离异站同号，返回定位原入口');
    const saved=state.shops;
    try {
      state.shops=structuredClone(saved);
      const current=state.shops.find(site=>site.key===key);
      const [same,other]=current.snapshot.violations.records;
      same.product_id=product_id;
      current.penaltyProducts=[
        {key:second.key,record_id,product_id,title:'异站同号商品',image_url:penaltyImage},
        {key:second.key,record_id:other.record_id,product_id,title:'另一店的补查'}
      ];
      await page.reload();
      await shown(link);
      assert.equal(await el('.product-actions [data-ops-record]').count(),0);
      await link.click();
      await expectPath('/tk/violations',{shop:key,keyword:product_id});
      await shown(record(first));
      assert.equal(await el('[data-ops-record]').count(),1);
      await record(first).click();
      await shown(activeDialog().getByText('违规商品 ID',{exact:true}));
      await shown(activeDialog().getByText(product_id,{exact:true}));
      assert.doesNotMatch(await activeDialog().innerText(),/异站同号商品|另一店的补查/);
      assert.equal(await activeDialog().locator('[data-penalty-image]').count(),0);
      await capture('penalty-direct-id');
      await page.keyboard.press('Escape');
      await page.goBack();
      await shown(el('.product-actions a:focus').filter({hasText:'看违规记录'}));
      checks.push('73、93、125、163、172 原单移出后仍可按新单商品号搜索，错站旧图不进入搜索或抽屉');
    } finally {
      delete state.catalog;
      state.shops=saved;
    }
    await page.goto(origin+'/tk');
    await shown(workspace);
  }
  await open('/tk');
  await el('[data-ops-due="3"]').click();
  await expectPath('/tk/violations', {dueDays: '3', sort: 'deadline'});
  await shown(record(first));
  assert.equal(await el('[data-ops-record]').count(), 2);
  assert.equal(await record(second).count(), 0);
  checks.push('未来 30 天与 3 天申诉分开，排除过期、不可申诉及忽略店，按期限从近到远');

  await open('/tk');
  await reviewsCard.click();
  await expectPath('/tk/health', {unreplied: '1'});
  await shown(healthButton(first));
  assert.deepEqual(await el('[data-ops-health]').evaluateAll(nodes => nodes.map(node => node.dataset.opsHealth)), [first.key, second.key]);
  await chooseShop(first.key,duplicateSeller);
  await hidden(healthOptions);
  await shown(healthButton(first));
  assert.equal(await healthButton(second).count(), 0);
  await page.goBack();
  await expectPath('/tk/health', {unreplied: '1'});
  await shown(healthButton(second));
  await captureLayouts('health');
  await healthButton(first).click();
  await shown(activeDialog().getByText(first.name, {exact: false}).first());
  await activeDialog().getByRole('button', {name: '下一家'}).click();
  await shown(activeDialog().getByText(second.name, {exact: false}).first());
  assert.equal(await activeDialog().locator('[data-review-zoom]').count(),0);
  await activeDialog().getByRole('button', {name: '上一家'}).click();
  await shown(activeDialog().getByText(first.name, {exact: false}).first());
  await activeDialog().locator('[data-ops-reviews]').click();
  await shown(activeDialog().locator('[data-review-tab=negative]'));
  await activeDialog().locator('[data-review-tab=unreplied]').click();
  await shown(activeDialog().getByText('泰国店收到的颜色偏深'));
  await shown(activeDialog().getByRole('link',{name:'图片未加载，查看原图'}));
  assert.equal(await activeDialog().locator('.review-photos button').count(),1);
  assert.equal(await activeDialog().locator('.review-photos button').getAttribute('data-review-zoom'),'买家图片 1 / 3');
  assert.equal(await activeDialog().getByRole('link',{name:'评价图片 2'}).getAttribute('href'),manualImage);
  assert.equal(await activeDialog().getByRole('link',{name:'评价图片 2'}).getAttribute('rel'),'noopener noreferrer');
  assert.equal(await activeDialog().locator('a[href^=javascript]').count(),0);
  await activeDialog().locator('.review-photos img').click();
  assert.equal(await activeDialog().locator('img').getAttribute('src'),buyerImage);
  assert.equal(await activeDialog().getByRole('link',{name:'查看原图'}).getAttribute('href'),buyerImage);
  await page.keyboard.press('Escape');
  await shown(activeDialog().locator('.review-photos button:focus'));
  assert.match(await activeDialog().locator('[data-review-tab=unreplied]').innerText(), /未回复差评\s*1$/);
  assert.equal(await activeDialog().getByText('泰国店早于待办窗口的未回复评价').count(), 0);
  assert.equal(await activeDialog().getByText('泰国店已回复的包装反馈').count(), 0);
  assert.equal(await activeDialog().getByText('墨西哥店外包装破损').count(), 0);
  await activeDialog().locator('[data-review-tab=all]').click();
  await shown(activeDialog().getByText('泰国店已回复的包装反馈'));
  await shown(activeDialog().getByText('泰国店早于待办窗口的未回复评价'));
  await capture('review-detail');
  await page.setViewportSize({width: 320, height: 768});
  await overflow('review-detail-dark-compact', 320);
  assert.ok(await activeDialog().locator('.web-content').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await activeDialog().locator('.web-review').nth(1).locator('[data-review-zoom]').click();
  await overflow('review-image-dark-compact',320);
  assert.match(await activeDialog().locator('h2').innerText(),/^<img src=/);
  assert.equal(await activeDialog().locator('h2 img').count(),0);
  await page.keyboard.press('Escape');
  await shown(activeDialog().locator('[data-review-zoom]:focus'));
  await page.keyboard.press('Escape');
  await shown(activeDialog().locator('[data-ops-reviews]'));
  await page.keyboard.press('Escape');
  await hidden(activeDialog());
  await shown(healthButton(first));
  await page.setViewportSize({width: 1440, height: 900});
  checks.push('未回复差评按店筛选并只列待办窗口内记录，全部评价保留旧行，支持前后店和逐层 Esc 返回');

  const originalSites=state.shops;
  {
    const many=structuredClone(second);
    many.snapshot.reviews={...many.snapshot.reviews,total:5021,review_count:153,
      neutral_review_count:11,positive_review_count:41,
      records:Array.from({length:101},(_,i)=>review('第 '+(i+1)+' 条模拟评价',1,i%2===1,{
        review_id:String(7500011100000000000n+BigInt(i)),review_time:now-day-i*1000,
        ...(i===20?{product_image_url:buyerImage}:{})}))};
    many.basic_negative_review_rate=0.234;
    many.snapshot.stats.value.total_rate=0;
    state.shops=[many];
    await refresh();
    const trigger=el(shopSelector('data-shop-reviews',many));
    await shown(trigger);
    assert.equal(await trigger.innerText(),'101 / 153');
    assert.match(await trigger.locator('xpath=..').innerText(),/差评率 0%/);
    assert.match(await reviewCard.innerText(),/差评率 66%/);
    const received=many.snapshot.reviews.review_count;
    delete many.snapshot.reviews.review_count;
    await refresh();
    assert.match(await reviewCard.innerText(),/差评率 —/);
    many.snapshot.reviews.review_count=received;
    await refresh();
    await shown(trigger);
    assert.match(await reviewCard.innerText(),/差评率 66%/);
    const address=page.url(),callsBefore=state.requests.length;
    await trigger.click();
    const drawer=el('dialog.web-reviews'),size=drawer.locator('[data-review-size]'),items=drawer.locator('.web-review');
    const next=drawer.locator('[data-review-next]'),prev=drawer.locator('[data-review-prev]');
    const count=drawer.locator('footer [role=status]');
    await shown(next);
    assert.deepEqual(await size.locator('option').allTextContents(),['20 条/页','50 条/页','100 条/页']);
    assert.equal(await count.innerText(),'共 101 条 · 1 / 6');
    assert.equal(await items.count(),20);
    assert.ok(await prev.isDisabled());
    await next.click();
    assert.match(await items.first().innerText(),/第 21 条模拟评价/);
    await items.first().locator('[data-review-zoom]').click();
    await page.keyboard.press('Escape');
    await shown(drawer.locator('[data-review-zoom]:focus'));
    assert.equal(await count.innerText(),'共 101 条 · 2 / 6');
    await size.selectOption('50');
    assert.equal(await count.innerText(),'共 101 条 · 1 / 3');
    await drawer.locator('[data-review-tab=unreplied]').click();
    assert.equal(await count.innerText(),'共 51 条 · 1 / 2');
    await next.click();
    assert.equal(await items.count(),1);
    assert.match(await items.first().innerText(),/第 101 条模拟评价/);
    assert.ok(await next.isDisabled());
    await shown(drawer.locator('[data-review-prev]:focus'));
    await page.setViewportSize({width:320,height:720});
    await overflow('review-pages-compact',320);
    assert.ok(await drawer.locator('footer').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    await capture('review-pages-320');
    await drawer.locator('[data-review-tab=all]').click();
    assert.equal(await count.innerText(),'共 101 条 · 1 / 3');
    await size.selectOption('100');
    assert.equal(await items.count(),100);
    await next.click();
    assert.equal(await items.count(),1);
    await prev.click();
    assert.equal(await items.count(),100);
    await page.keyboard.press('Escape');
    await shown(el('[data-shop-reviews]:focus'));
    assert.equal(page.url(),address);
    assert.equal(state.requests.length,callsBefore);
    await page.setViewportSize({width:1440,height:900});
    checks.push('104、123、124 区分商责零值、差评数和来源总数。抽屉 101 条，20、50、100 条独立翻页，换组、看图和窄屏返回');
  }
  {
    const store=structuredClone(second);
    const originalView=page.url(),previousTheme=await appearance('theme').inputValue();
    store.sample={neutral:20,positive:30};
    const previousDensity=await appearance('density').inputValue();
    const rows=store.snapshot.reviews.records;
    rows[0].is_replied=true;
    state.shops=[store];
    await page.goto(origin+'/tk/health?sort=reviews_desc&unreplied=1');
    await shown(el('.web-list .ops-empty'));
    assert.match(await el('.web-list .ops-empty').innerText(),/^差评都回复过了/);
    rows[0].is_replied=null;
    await refresh();
    assert.match(await el('.web-list .ops-empty').innerText(),/暂时无法确认/);
    await moreHealth.click();
    await resetFilters();
    await shown(healthButton(store));
    rows.push({...rows[0],review_text:'同号重复记录'});
    await refresh();
    await appearance('theme').selectOption('dark');
    await appearance('density').selectOption('compact');
    await page.setViewportSize({width:320,height:750});
    const countBefore=state.requests.length;
    await healthButton(store).click();
    assert.equal(await activeDialog().locator('.web-review').count(),1);
    assert.doesNotMatch(await activeDialog().innerText(),/同号重复记录|未回复 0 条/);
    assert.equal(await activeDialog().locator('.web-review .web-pill[data-tone=neutral]').innerText(),'回复状态未知');
    assert.ok(await activeDialog().locator('.web-content').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    await activeDialog().locator('[data-ops-reviews]').click();
    assert.deepEqual(await activeDialog().locator('[data-review-tab]').allInnerTexts(),['差评 1','未回复差评 —','全部评价 1']);
    assert.match(await activeDialog().innerText(),/中评 0 · 好评 0/);
    await activeDialog().locator('[data-review-tab=unreplied]').click();
    assert.match(await activeDialog().locator('.web-review-rows [role=status]').innerText(),/暂时无法确认/);
    await overflow('unknown reply status',320);
    await capture('review-unknown-compact');
    await activeDialog().locator('[data-review-tab=all]').click();
    assert.equal(await activeDialog().locator('.web-review').count(),1);
    assert.match(await activeDialog().locator('.web-review').innerText(),/回复状态未知/);
    await page.keyboard.press('Escape');
    await shown(el('[data-ops-reviews]:focus'));
    await page.keyboard.press('Escape');
    await shown(el('[data-ops-health]:focus'));
    assert.equal(state.requests.length,countBefore);
    await page.setViewportSize({width:1440,height:900});
    await appearance('theme').selectOption(previousTheme);
    await appearance('density').selectOption(previousDensity);
    state.shops=[waiting,shop('无差评模拟店','TH','7496000000000000133',100)];
    await refresh();
    for(const [store,expected] of [[waiting,/尚无可查看/],[state.shops[1],/近 30 天没有差评/]]) {
      await el(shopSelector('data-shop-reviews',store)).click();
      assert.match(await activeDialog().locator('.web-review-rows').innerText(),expected);
      await page.keyboard.press('Escape');
      await shown(el('[data-shop-reviews]:focus'));
    }
    state.shops=originalSites;
    await page.goto(originalView);
    await shown(healthButton(first));
    checks.push('75、89、123、124 未回复的空结果区分已回复、无差评、状态不明和未同步。同店重号去重，旧记录不删。');
  }
  const stale=structuredClone(second);
  for(const section of Object.values(stale.snapshot))if(section?.observedAt)section.observedAt=now-31*day;
  stale.summary.sps.observedAt=now-31*day;
  stale.summary.deposit={observedAt:now,value:{deposit_balance:'0',deposit_currency:'USD'}};
  stale.summary.funds={observedAt:now,value:{}};
  state.shops=[first,waiting,stale];
  await open('/tk');
  await refresh();
  const ageLink=age=>el('.overview-sync a[href="/tk/shops?sync='+age+'"]');
  await shown(ageLink('stale'));
  await shown(ageLink('never'));
  await ageLink('stale').click();
  await expectPath('/tk/shops',{sync:'stale'});
  assert.equal(await filters('sync').inputValue(),'stale');
  await shown(shopButton(second));
  assert.equal(await shopButton(waiting).count(),0);
  await el('[data-sort=sync]').click();
  assert.equal(await filters('sync').inputValue(),'stale');
  await page.setViewportSize({width:320,height:768});
  await overflow('shelf-sync-compact',320);
  const smallTime=el('.web-records [data-sync-tip]').first();
  await smallTime.click();
  await shown(timeTip);
  const bounds=await timeTip.boundingBox();
  assert.ok(bounds.x>=0 && bounds.x+bounds.width<=320 && bounds.y>=0 && bounds.y+bounds.height<=768);
  assert.match(await timeTip.innerText(),/商品同步：未同步/);
  await page.keyboard.press('Escape');
  await hidden(timeTip);
  assert.equal((await filters('sync').boundingBox()).width,(await filters('tag').boundingBox()).width);
  await filters('sync').evaluate(control=>control.scrollIntoView({block:'center'}));
  await capture('shelf-sync-compact');
  await filters('sync').selectOption('never');
  await submitFilters();
  await shown(shopButton(waiting));
  assert.equal(await shopButton(second).count(),0);
  await el('[data-ops-reset]').click();
  await shown(shopButton(first));
  await page.setViewportSize({width:1440,height:900});
  await open('/tk');
  await ageLink('never').click();
  await expectPath('/tk/shops',{sync:'never'});
  await shown(shopButton(waiting));
  state.shops=originalSites;
  await refresh();
  checks.push('大盘超 30 天和从未同步分别跳转，单独读资金和失败不改店铺时间。核对悬停、键盘、窄屏和北京时间三项读数');

  await open('/tk/shops');
  const shelfWrites = () => posts().filter(r=>r.action === 'shops/shelve').map(r=>r.input);
  const confirm = () => activeDialog().locator('[data-confirm-shelf]').click();
  const onShelf = el('[data-shelf-tab="1"]');
  await filters('region').selectOption('TH');
  await submitFilters();
  await shelfButton(first).click();
  await shown(activeDialog().getByText(/全部 2 个站点/));
  assert.match(await activeDialog().innerText(),/不计入店铺、违规、健康和商品统计[^]*暂停自动同步和待办提醒/);
  await shown(activeDialog().getByText(new RegExp(ignored.name)));
  assert.doesNotMatch(await activeDialog().innerText(),new RegExp(second.name));
  await capture('shelf-confirm-dark');
  await page.setViewportSize({width:320,height:768});
  await overflow('shelf-confirm-dark-compact',320);
  await activeDialog().locator('[data-cancel-shelf]').click();
  await hidden(activeDialog());
  await page.setViewportSize({width:1440,height:900});
  assert.deepEqual(shelfWrites(),[]);

  await appearance('theme').selectOption('light');
  await shelfButton(first).click();
  await capture('shelf-confirm-light');
  grant.revision++;
  await confirm();
  await shown(info.filter({hasText:'授权或关联站点已变化'}));
  assert.equal(await shelfButton(first).isDisabled(),true);
  await resetFilters();
  assert.equal(await shelfButton(ignored).isDisabled(),true);
  state.fault = 'overview';
  await refresh();
  await shown(info.filter({hasText:'尚未确认店铺操作结果'}));
  assert.equal(await shelfButton(first).isDisabled(),true);
  state.fault = '';
  await refresh();
  await shelfButton(first).click();
  await confirm();
  await shown(info.filter({hasText:'已搁置 2 个站点'}));
  assert.equal(await shopButton(first).count(),0);
  await shown(shopButton(second));
  assert.deepEqual(await el('.ops-metrics strong').allTextContents(),['23','—','22','—']);
  assert.match(await el('.ops-metrics').innerText(),/已绑定 25 家 · 搁置 2 家/);
  assert.match(await el('.ops-metrics').innerText(),/已读违规或评价 22 家 · 仅在用/);
  await open('/tk');
  assert.equal(await violationsCard.locator('strong').innerText(),'1');
  assert.equal(await reviewsCard.locator('strong').innerText(),'1');
  assert.equal(await shopButton(first).count(),0);
  await open('/tk/violations');
  assert.equal(await el('.ops-metrics strong').first().innerText(),'1');
  assert.equal(await shopButton(first).count(),0);
  await open('/tk/health');
  assert.equal(await el('.ops-metrics strong').first().innerText(),'1');
  assert.equal(await healthButton(first).count(),0);
  await chooseShop(first.key,first.name);
  await shown(healthButton(first));
  await shown(el('.web-list .ops-foot').filter({hasText:'当前查看历史记录'}));
  await capture('shelf-history-light');
  await open('/tk/shops');
  await onShelf.click();
  await filters('status').selectOption('ignored');
  await submitFilters();
  await expectPath('/tk/shops',{status:'ignored',shelved:'1'});
  await shown(shelfButton(ignored));
  assert.equal(await shopButton(first).count(),0);
  const pausedTip=el('[data-shop-tip]').filter({hasText:'已搁置'});
  await pausedTip.click();
  await shown(shopTip);
  assert.equal(await shopTip.innerText(),'搁置于 2026-12-15 11:59:57（北京时间）');
  await shelfButton(ignored).click();
  await shown(activeDialog().getByText(new RegExp(first.name)));
  state.fault = 'lost-reply';
  await confirm();
  await shown(info.filter({hasText:'尚未确认店铺操作结果'}));
  assert.equal(await shelfButton(ignored).isDisabled(),true);
  state.fault = '';
  await refresh();
  await hidden(shelfButton(ignored));
  await el('[data-shelf-tab=""]').click();
  await shown(shelfButton(ignored));
  assert.equal(await pausedTip.count(),0);
  assert.equal(await filters('status').inputValue(),'ignored');
  assert.deepEqual(state.shops,shops.map(shop=>({...shop,shelved:false})));
  assert.deepEqual(shelfWrites(), [1,2,3].map(revision=>({bindingKey:grant.bindingKey,revision,shelved:revision !== 3})));
  await open('/tk');
  assert.equal(await violationsCard.locator('strong').innerText(),'3');
  assert.equal(await reviewsCard.locator('strong').innerText(),'2');
  await shown(shopButton(first).first());
  await reviewsCard.click();
  await shown(healthButton(first));
  checks.push('搁置确认含筛选外全部站点，演示、旧服务和未确认授权只读，取消无提交，409 与还原响应丢失均需刷新，忽略与历史保持独立');

  state.fault = 'overview';
  await refresh();
  await shown(info.filter({hasText: /模拟服务暂时不可用/}));
  await shown(healthButton(first));
  state.fault = 'logout';
  await el('#session [data-action=logout]').click();
  await shown(info.filter({hasText: /尚未.*退出/}));
  assert.equal(state.authenticated, true);
  await shown(healthButton(first));
  state.fault = '';
  await el('#session [data-action=logout]').click();
  await shown(el('#login'));
  await hidden(workspace);
  assert.equal(state.authenticated, false);
  await page.reload();
  await shown(el('#login'));
  assert.equal(await el('[data-ops-shop],[data-ops-health],[data-ops-record]').count(), 0);
  checks.push('刷新与退出失败时保留上次数据，确认退出后清除账号数据及深层界面');

  assert.deepEqual(unexpected, []);
  assert.deepEqual(errors, []);
  console.log(`${checks.length} 项网页模拟检查通过，${layouts.length} 组尺寸，${screenshots.length} 张截图。`);
} catch (error) {
  if (browser) {
    const page = browser.contexts().at(-1)?.pages().at(-1);
    if (page && !page.isClosed()) {
      await page.screenshot({path: path.join(out, 'failed.png'), animations: 'disabled'}).catch(() => {});
    }
  }
  errors.push(error.message);
  throw error;
} finally {
  await browser?.close();
  await fs.writeFile(path.join(out, 'result.json'), JSON.stringify({checks, layouts, screenshots, requests: state.requests,
    unexpected, errors}, null, 2) + '\n');
}
