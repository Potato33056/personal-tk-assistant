import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {chromium} from 'playwright-core';
import {createOperationsService} from './server.mjs';
import {HEALTH_SYNC_INTERVAL} from '../src/operations-model.js';
import {checkPairedLists} from '../tests/operations-health-paired.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const reports = path.join(root, 'reports');
await fs.mkdir(reports, {recursive: true});
const directory = await fs.mkdtemp(path.join(reports, 'operations-phase1-'));
const extensionDir = path.join(directory, 'extension');
const executablePath = process.env.TK_TEST_CHROME || path.join(reports, 'tooling', 'chrome-win64', 'chrome.exe');
const remoteDevice = process.argv.find(arg => /^--device=[AB]$/.test(arg))?.at(-1);
const username = remoteDevice ? process.env.XINGGUI_ACCEPTANCE_USERNAME : 'fixture';
const password = remoteDevice ? process.env.XINGGUI_ACCEPTANCE_PASSWORD : 'fixture-password-not-a-live-account';
const shops = [
  {id: '9007199254740993123', region: 'US', name: '模拟 A 店', host: 'seller-us.tiktok.com'},
  {id: '9007199254740993124', region: 'TH', name: '模拟 B 店', host: 'seller-th.tiktok.com'}
];
const violationId = index => '7711223344556677' + index;
const adviceMode=!remoteDevice&&process.argv.includes('--advice');
const penaltyMode=adviceMode||(!remoteDevice&&process.argv.includes('--penalty'));
const adviceLabels=['IPR_Trademark_Infringement','Listing_Non_Shippable_Products'];
function penaltySample(s) {
  const key=JSON.stringify([s.id,s.region,'https://'+s.host]),bindingKey=String(BigInt(s.id)+100n)+s.region;
  const product_id='9512345678912345678';
  const rows=[0,1].map(i=>({record_id:violationId(i),product_id}));
  return {key,bindingKey,missing:{records:rows,query_gap_ms:1000},replies:Object.fromEntries(rows.map(({record_id},i)=>[
    record_id,JSON.stringify({code:0,data:{detail:{record_id,dynamic_expression:{product_modules:[{product_expressions:[
      {product_id,product_name:s.name+'商品'+i},{product_id:'12345678',product_name:'不在清单内'}]}]}}}})]))};
}
const browsers = [];
const report = {directory, mode: remoteDevice ? 'isolated browser on acceptance device ' + remoteDevice : 'two local extension profiles and a separate browser without extensions', syntheticSellerPages: true, checks: []};
let origin, db, server;
let clock = Date.now();
const requests = [];
if (remoteDevice) {
  origin = new URL(process.env.XINGGUI_ACCEPTANCE_ORIGIN).origin;
  const health = await fetch(origin + '/api/health', {redirect: 'error'}).then(response => response.json());
  if (health.fixtures !== true || !username || !password) throw new Error('请配置独立验收服务的地址和星轨测试账号。');
} else {
  const reserve = net.createServer();
  await new Promise(resolve => reserve.listen(0, '127.0.0.1', resolve));
  const port = reserve.address().port;
  await new Promise(resolve => reserve.close(resolve));
  origin = 'http://127.0.0.1:' + port;
  await startFixtureService();
}
async function startFixtureService() {
  const port = Number(new URL(origin).port);
  db = new PGlite(path.join(directory, 'database'));
  server = await createOperationsService({db, webOrigin: origin, username, password, now: () => clock, fixtureMode: true,
    ...(penaltyMode?{penaltySamples:shops.map(penaltySample)}:{})});
  server.on('request', (req, res) => {
    const route = new URL(req.url, origin).pathname;
    if (route.startsWith('/api/v1/device/') || route === '/api/v1/handoff' || route === '/api/v1/health') {
      res.once('finish', () => requests.push([route, res.statusCode]));
    }
  });
  await new Promise((resolve, reject) => {server.once('error', reject); server.listen(port, '127.0.0.1', resolve);});
}
async function stopFixtureService() {
  if (server?.listening) await new Promise((resolve, reject) => {
    // The simulated restart runs while the dashboard is still open. A browser
    // connection with no HTTP request must not delay closing this fixture.
    server.close(error => error ? reject(error) : resolve());
    server.closeAllConnections();
  });
  server = null;
  await db?.close();
  db = null;
}
report.service = origin;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let cookie;
async function service(route, input) {
  const result = await sessionRequest(route, {input, webSession: Boolean(cookie)});
  if (route === 'login' && result.ok) cookie = result.headers.get('set-cookie').split(';')[0];
  const value = await result.json();
  if (!result.ok) throw new Error(value.error);
  return value;
}
function sessionRequest(route, {input, credential, webSession = false} = {}) {
  return fetch(origin + '/api/v1/' + route, {
    headers: {
      ...(input === undefined ? {} : {'Content-Type': 'application/json', Origin: origin}),
      ...(credential ? {Authorization: 'Bearer ' + credential} : {}),
      ...(webSession ? {Cookie: cookie} : {})
    },
    ...(input === undefined ? {} : {method: 'POST', body: JSON.stringify(input)}),
    redirect: 'error'
  });
}
async function until(predicate) {
  const end = Date.now() + 18000;
  while (Date.now() < end) {
    const value = await predicate();
    if (value) return value;
    await delay(200);
  }
  throw new Error('等待模拟同步超时。');
}
async function prepareExtension() {
  await fs.cp(path.join(root, 'src'), extensionDir, {recursive: true});
  await fs.copyFile(path.join(root, 'CHANGELOG.md'), path.join(extensionDir, 'CHANGELOG.md'));
  const file = path.join(extensionDir, 'manifest.json');
  const manifest = JSON.parse(await fs.readFile(file, 'utf8'));
  manifest.name = '星轨运营中心 · 隔离验收';
  const serviceUrl = new URL(origin);
  manifest.host_permissions.push(serviceUrl.protocol + '//' + serviceUrl.hostname + '/*');
  await fs.writeFile(file, JSON.stringify(manifest));
}
async function device(shop, index, {onLogin, beforeBind} = {}) {
  const context = await chromium.launchPersistentContext(path.join(directory, 'profile-' + index), {
    executablePath, headless: true, ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--disable-background-networking', ...(remoteDevice ? ['--host-resolver-rules=MAP *.tiktok.com ~NOTFOUND'] :
      ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']),
      '--disable-extensions-except=' + extensionDir, '--load-extension=' + extensionDir,
      '--enable-unsafe-extension-debugging']
  });
  browsers.push(context);
  // An unmet UI expectation must produce a report and close the fixture browsers.
  if (!remoteDevice) context.setDefaultTimeout(30_000);
  const state = {reads: 0, scores: 0, reviews: 0, stats: 0, failViolations: false, limitScore: false, failReviews: false};
  const fixtures = {};
  await context.route('https://**/*', route => route.abort());
  await context.route('https://' + shop.host + '/**', async route => {
    const url = new URL(route.request().url());
    function respond(data) {
      fixtures[url.pathname] = {code: 0, data};
      return route.fulfill({json: fixtures[url.pathname]});
    }
    if (url.pathname === '/product/manage') return route.fulfill({contentType: 'text/html', body: '<main>星轨隔离模拟商家页</main>'});
    if (url.pathname.includes('/violation/records')) {
      state.reads++;
      if (state.failViolations) return route.fulfill({status: 500, json: {code: 500}});
      const records = Array.from({length: index + 1}, (_, n) => ({
        record_id: violationId(n), create_time: Math.floor(Date.now() / 1000),
        ...(adviceMode?{strategy_information:{label_code:n?'Unknown_listing':adviceLabels[index],
          object_id:'unverified-merchant-object',affected_countries:[shop.region]}}:{}),
        static_expression: {type: '模拟违规', reason: shop.name + '违规详情',
          ...(!remoteDevice && n === 0 ? {SuggestionWithoutSor: '<b>' + shop.name + '处理建议</b>'} : {})},
        state: {appeal_state: {...(adviceMode?{appeal_status:index+1}:{}),can_appeal: true,
          appeal_deadline: Math.floor((Date.now() + (n ? 4 : 1) * 86400000) / 1000)}}
      }));
      return respond({total: records.length, records});
    }
    if (url.pathname === '/api/v1/account/ahr/score') {
      state.scores++;
      if (state.limitScore) return route.fulfill({status: 429, json: {code: 429}});
      return respond({score: 200 + index});
    }
    if (url.pathname === '/api/v1/review/biz_backend/list') {
      state.reviews++;
      if (state.failReviews) return route.fulfill({status: 500, json: {code: 500}});
      return respond({total: 3, list: [
        {main_review_id: '7755443322110099', star_level: 2, review_time: Date.now() - 3600000, review_text: shop.name + '差评详情'},
        {main_review_id: '7755443322110098', star_level: 3, review_time: Date.now() - 7200000, review_text: '仅留本地中评'},
        {main_review_id: '7755443322110097', star_level: 5, review_time: Date.now() - 7300000, review_text: '仅留本地好评'}
      ]});
    }
    if (url.pathname.includes('/negative/review/stats')) {
      state.stats++;
      return respond({segments: [{timed_stats: [{stats: {
        negative_review_core_total_cnt: 1, negative_review_core_total_rate: 0.01,
        negative_review_core_product_cnt: 1, negative_review_core_service_cnt: 0, negative_review_core_other_cnt: 0
      }}]}]});
    }
    return route.abort();
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', {timeout: 8000});
  await worker.evaluate(async ({shop, origin, index}) => {
    const fetchLocal = self.fetch.bind(self);
    const realNow = Date.now;
    self.clockOffset = 0;
    Date.now = () => self.fixtureNow ?? (realNow() + self.clockOffset);
    self.sellerLookups = 0;
    self.ignoreWrites = [];
    self.fetch = async (address, options) => {
      const url = new URL(address);
      if (url.origin === origin) {
        if (url.pathname === '/api/v1/device/shops/ignore') self.ignoreWrites.push(JSON.parse(options.body));
        return fetchLocal(address, options);
      }
      if (url.hostname === shop.host && url.pathname === '/api/v3/seller/common/get') {
        self.sellerLookups++;
        const id = self.changedSeller ? '9007199254740993777' : shop.id;
        const globalId = String(BigInt(id) + 100n);
        return Response.json({code: 0, data: {
          global_seller: {global_seller_id: globalId, base_region: shop.region},
          seller: {seller_id: id, shop_name: self.changedSeller ? '模拟未绑定店' : shop.name, shop_region: shop.region,
            shop_status: index === 0 ? 2 : 3, seller_type: 2}
        }});
      }
      if (url.hostname === shop.host && self.alarmFixtures?.[url.pathname] &&
          url.searchParams.get('oec_seller_id') === shop.id) {
        self.alarmReads.push(url.pathname);
        return Response.json(self.alarmFixtures[url.pathname]);
      }
      throw Error('已阻断非模拟网络请求。');
    };
    await chrome.storage.local.set({preferences: {view: index === 0 ? 'violations' : 'reviews'}});
  }, {shop, origin, index});
  const seller = await context.newPage();
  seller.on('pageerror', error => (report.pageErrors ??= []).push(error.message));
  await seller.goto('https://' + shop.host + '/product/manage');
  const openPanel = async () => {
    await seller.bringToFront();
    await seller.locator('#tk-personal-page-root [data-open-main]').click();
    const frame = seller.frameLocator('iframe[src*="app.html"]');
    await frame.locator('#workspace-nav').waitFor();
    return frame;
  };
  const mode = index === 0 ? 'violations' : 'reviews';
  let frame = await openPanel();
  const extensionUrl = new URL('app.html?view=operations', worker.url()).href;
  if (!remoteDevice && index === 0) {
    const account = await openTab(context, frame.locator('#workspace-nav [data-nav=operations]'),
      new URL('?view=account', extensionUrl).href);
    await account.locator('[data-ops-login]').waitFor();
    await account.locator('#workspace-nav [data-nav=account][aria-current=page]').waitFor();
    await account.close();
    await seller.bringToFront();
    report.checks.push('35–36: an unconfigured operations link opens Personal Center in a separate extension tab');
  }
  await openHealth(frame, mode);
  const confirmation = bindingDialog(frame);
  const enable = frame.locator('[data-ops-action=enable]');
  assert.equal(await confirmation.count(), 0);
  assert.equal(await frame.locator('[data-ops-action=sync]').count(), 0);
  await enable.click();
  await frame.locator('#workspace-nav [data-nav=account][aria-current=page]').waitFor();
  await signInExtension(frame);
  await onLogin?.();
  const beforeEnabling = requests.length;
  let firstWebsite;
  if (!remoteDevice && index === 0) {
    firstWebsite = await checkFirstUse(context);
    await seller.bringToFront();
    for (const target of ['violations', 'reviews']) {
      await openHealth(frame, target);
      await checkDisabledHealth(frame);
    }
    assert.equal(state.reviews, 0);
    await frame.locator('[data-health-action=read]').click();
    await frame.locator('.health-read-status').filter({hasText: '当前店铺 ID ' + shop.id}).waitFor();
    await frame.locator('.health-details').getByText(shop.name + '差评详情', {exact: true}).waitFor();
    assert.equal(state.reviews, 1);
    assert.equal(successfulDeviceCalls('sync/start', beforeEnabling), 0);
    assert.equal(successfulDeviceCalls('health', beforeEnabling), 0);
    await onLogin?.();
    report.checks.push('57: while disabled only an explicit local read opens the current reviews and it does not enable, bind or upload');
  }
  await openHealth(frame, mode);
  const sync = frame.locator('[data-ops-action=sync]');
  await Promise.race([enable.waitFor(), sync.waitFor()]);
  if (await enable.isVisible()) await enable.click();
  await sync.waitFor();
  assert.equal(await confirmation.count(), 0);
  if (!remoteDevice && index === 0) {
    await frame.locator('[data-ops-status]').filter({hasText: '已开启店铺健康统计'}).waitFor();
    assert.equal(await frame.locator('.ops-health-enable').count(), 0);
    assert.equal(successfulDeviceCalls('health', beforeEnabling), 1);
    assert.equal(successfulDeviceCalls('shops/bind', beforeEnabling), 0);
    assert.equal(successfulDeviceCalls('sync/finish', beforeEnabling), 0);
    report.checks.push('38: both menus show the disabled guide, enabling updates the account once without binding or saving a shop');
  }
  await beforeBind?.();
  const beforeConfirmation = requests.length;
  const success = frame.getByRole('status').filter({hasText: '当前店铺已同步，违规记录 ' + (index + 1) + ' 条'});
  await sync.click();
  if (remoteDevice) {
    await Promise.race([confirmation.waitFor(), success.waitFor()]);
    if (await confirmation.isVisible()) await confirmation.getByRole('button', {name: '确认绑定', exact: true}).click();
  } else {
    await confirmation.waitFor();
    await confirmation.getByRole('button', {name: '取消', exact: true}).click();
    await confirmation.waitFor({state: 'hidden'});
    if (firstWebsite) {
      await checkStillEmpty(firstWebsite);
      await seller.bringToFront();
    }
    await beforeBind?.();
    assert.equal(successfulDeviceCalls('shops/bind', beforeConfirmation), 0);
    assert.equal(successfulDeviceCalls('sync/finish', beforeConfirmation), 0);
    await sync.click();
    await confirmation.getByRole('button', {name: '确认绑定', exact: true}).click();
  }
  await confirmation.waitFor({state: 'hidden'});
  await success.waitFor();
  if (!remoteDevice) {
    assert.equal(successfulDeviceCalls('shops/bind', beforeConfirmation), 1);
    assert.equal(successfulDeviceCalls('sync/finish', beforeConfirmation), 1);
  }
  if (firstWebsite) {
    await checkFirstShop(firstWebsite, shop);
    await seller.bringToFront();
  }
  return {context, seller, worker, fixtures, openPanel, mode, extensionUrl, get frame() {return frame;},
    state, async reload() {await seller.reload();frame = null;}};
}

function successfulDeviceCalls(route, offset) {
  return requests.slice(offset).filter(([path, status]) => path === '/api/v1/device/' + route && status === 200).length;
}

async function openHealth(frame, mode) {
  await frame.locator('#workspace-nav [data-nav=' + mode + ']').click();
  await frame.getByRole('heading', {name: mode === 'violations' ? '扣分违规' : '差评管理', exact: true}).waitFor();
}

function bindingDialog(frame) {
  return frame.getByRole('dialog').filter({has: frame.getByRole('button', {name: '确认绑定', exact: true})});
}

async function checkDisabledHealth(frame) {
  const guide = frame.locator('[data-operations-health] .ops-health-enable');
  await guide.getByRole('heading', {name: '店铺健康统计尚未开启'}).waitFor();
  for (const label of ['按账号保存', '只统计已绑定店铺', '关闭后停止后续记录']) {
    await guide.getByText(label, {exact: true}).waitFor();
  }
  await guide.locator('[data-ops-action=enable]').waitFor();
  await frame.locator('[data-ops-action=reload]').waitFor();
  await frame.locator('[data-health-action=read]').waitFor();
  assert.equal(await frame.locator('[data-ops-action=sync], [data-ops-action=bind], [data-health-sources]').count(), 0);
}

async function openTab(context, trigger, url) {
  const [page] = await Promise.all([context.waitForEvent('page'), trigger.click()]);
  await page.waitForURL(value => value.href === url);
  return page;
}

async function checkGuest(page) {
  await page.locator('#workspace:not([aria-busy]) [data-demo-guide]').getByText('这是演示数据', {exact:true}).waitFor();
  await page.locator('#guest-login').waitFor();
  assert.equal(await page.locator('#session').isVisible(), false);
  const keys = await page.locator('tbody [data-ops-shop]').evaluateAll(nodes => nodes.map(node => node.dataset.opsShop));
  assert.ok(keys.length && keys.every(key => key.startsWith('demo-')));
  for (const shop of shops) assert.equal(await page.locator('#workspace').getByText(shop.id).count(), 0);
  assert.equal(await page.locator('[data-shelf-site], [data-confirm-shelf]').count(), 0);
}

async function checkFirstUse(context) {
  const page = await context.newPage();
  await page.goto(origin + '/tk');
  await checkGuest(page);
  await signInWebpage(page);
  const guide = page.locator('[data-demo-guide]');
  const toggle = guide.locator('[data-demo-toggle]');
  await guide.getByText('正在查看演示数据', {exact:true}).waitFor();
  await page.locator('#health-guide [data-action=enable-health]').waitFor();
  assert.equal(await page.locator('#guest-login').isVisible(), false);
  assert.equal(await guide.getByRole('button', {name:'下载插件'}).isDisabled(), true);
  assert.equal(await page.locator('.overview-cards').first().locator('.overview-tile').count(), 4);
  assert.equal(await page.locator('[data-shelf-site]').count(), 0);
  await toggle.click();
  await guide.getByText('还没有绑定店铺', {exact:true}).waitFor();
  assert.equal(await page.locator('[data-ops-shop], [data-ops-pending]').count(), 0);
  await guide.locator('[data-demo-refresh]').click();
  await page.locator('#workspace:not([aria-busy])').waitFor();
  assert.equal(await page.locator('[data-ops-shop]').count(), 0);
  await toggle.click();
  await guide.getByText('正在查看演示数据', {exact:true}).waitFor();
  await checkStillEmpty(page);
  report.checks.push('38, 86: guest, signed-in sample and empty account are distinct. Toggling examples and refreshing never binds or enables a shop');
  return page;
}

async function checkStillEmpty(page) {
  await page.bringToFront();
  await page.locator('[data-demo-refresh]').click();
  await page.locator('#workspace:not([aria-busy]) [data-demo-guide]').getByText('正在查看演示数据', {exact:true}).waitFor();
  const keys = await page.locator('tbody [data-ops-shop]').evaluateAll(nodes => nodes.map(node => node.dataset.opsShop));
  assert.ok(keys.length > 0 && keys.every(key => key.startsWith('demo-')));
  for (const shop of shops) assert.equal(await page.locator('#workspace').getByText(shop.id).count(), 0);
}

async function checkFirstShop(page, shop) {
  await page.bringToFront();
  await page.locator('[data-demo-refresh]').click();
  const overview = page.locator('#workspace:not([aria-busy])');
  await overview.locator('tbody [data-ops-shop]').filter({hasText: shop.name}).waitFor();
  assert.equal(await overview.locator('tbody [data-ops-shop]').count(), 1);
  assert.equal(await overview.locator('[data-demo-guide],[data-ops-shop^="demo-"],[data-demo-toggle],[data-demo-refresh]').count(), 0);
  assert.equal(await overview.locator('.overview-cards').first().locator('.overview-tile').count(), 4);
  assert.equal(await overview.getByText(shop.id, {exact: true}).count(), 1);
  report.checks.push('86: cancellation retains only examples, then the same tab shows only the confirmed first shop on refresh');
  await page.locator('#session [data-action=logout]').click();
  await page.locator('#login').waitFor();
  await page.close();
}

async function checkWebsiteNeedsLogin(context, panel) {
  const [response, page] = await Promise.all([
    context.waitForEvent('response', result => result.url() === origin + '/api/v1/overview'),
    openTab(context, panel.locator('#workspace-nav [data-nav=operations]'), origin + '/tk')
  ]);
  assert.equal(response.status(), 401);
  await checkGuest(page);
  await page.locator('#guest-login').click();
  await page.locator('#login').waitFor();
  assert.equal(await page.locator('#workspace').isVisible(), false);
  await page.close();
}

async function checkStandaloneWebsite(savedShops) {
  assert.equal(remoteDevice, undefined);
  assert.equal(new URL(origin).hostname, '127.0.0.1');
  const browser = await chromium.launch({
    executablePath, headless: true, args: ['--disable-extensions', '--disable-background-networking',
      '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']
  });
  try {
    const context = await browser.newContext({serviceWorkers: 'block'});
    const blocked = [];
    await context.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      const read = request.method() === 'GET' && (!url.pathname.startsWith('/api/') || url.pathname === '/api/v1/overview');
      const auth = request.method() === 'POST' && ['/api/v1/login', '/api/v1/logout'].includes(url.pathname);
      if (url.origin === origin && (read || auth)) return route.continue();
      blocked.push(url.pathname);
      return route.abort();
    });
    const page = await context.newPage();
    await page.goto(origin + '/tk');
    await checkGuest(page);
    const keys = savedShops.map(shop => shop.key).sort();
    for (const open of [() => signInWebpage(page), () => page.reload()]) {
      const [response] = await Promise.all([page.waitForResponse(origin + '/api/v1/overview'), open()]);
      assert.equal(response.status(), 200);
      assert.deepEqual((await response.json()).shops, savedShops);
      await page.locator('#workspace:not([aria-busy])').waitFor();
      assert.equal(await page.locator('[data-demo-guide]').count(), 0);
      const shopsOnScreen = page.locator('#workspace tbody [data-ops-shop]');
      assert.deepEqual(await shopsOnScreen.evaluateAll(nodes => nodes.map(node => node.dataset.opsShop).sort()), keys);
      await checkWebsiteCounts(page);
    }
    await page.locator('#session [data-action=logout]').click();
    await page.locator('#login').waitFor();
    assert.equal(await page.locator('#workspace').innerHTML(), '');
    await page.close();
    const reopened = await context.newPage();
    const [denied] = await Promise.all([reopened.waitForResponse(origin + '/api/v1/overview'), reopened.goto(origin + '/tk/shops')]);
    assert.equal(denied.status(), 401);
    await checkGuest(reopened);
    await reopened.locator('[data-demo-guide] [data-login]').click();
    await reopened.locator('#login').waitFor();
    assert.equal(await reopened.locator('[data-ops-shop]').count(), 0);
    assert.deepEqual(blocked, []);
    report.checks.push('81: an extension-free local browser shows only examples as a guest, sees both saved shops and pending counts after login and reload, and gets 401 with only public examples after logout');
  } finally {
    await browser.close();
  }
}

async function openDashboard(station) {
  // The menu now goes to the web service. Retain the original extension deep-link regression.
  const dashboard = await station.context.newPage();
  await dashboard.goto(station.extensionUrl);
  await dashboard.getByRole('heading', {name: 'TK运营中心', exact: true}).waitFor();
  assert.equal(dashboard.url(), station.extensionUrl);
  for (const action of ['sync', 'enable', 'identify', 'bind']) {
    assert.equal(await dashboard.locator('[data-ops-action=' + action + ']').count(), 0);
  }
  return dashboard;
}

async function signInExtension(frame) {
  const login = frame.locator('[data-ops-login]');
  await login.waitFor();
  assert.equal(await login.getByText(/配对码|连接设备/).count(), 0);
  await login.locator('[name=origin]').fill(origin);
  await login.locator('[name=username]').fill(username);
  await login.locator('[name=password]').fill(password);
  await login.locator('button[type=submit]').click();
  await frame.locator('[data-ops-action=logout]').waitFor();
}

async function checkWebsiteLogin(account) {
  const login = account.locator('[data-ops-login]');
  const logout = account.locator('[data-ops-action=logout]');
  const signOut = async () => {
    await logout.click();
    await account.locator('[data-ops-action=confirm-logout]').click();
    await login.waitFor();
    assert.equal(await login.locator('[name=origin]').inputValue(), origin);
    assert.equal(await login.locator('[name=username]').inputValue(), username);
    assert.equal(await login.locator('[name=password]').inputValue(), '');
  };
  const begin = () => openTab(account.context(), account.locator('[data-ops-action=website]'),
    origin + '/?auth=login&from=tk-plugin');
  const checkHandoff = async (page, count) => {
    await page.locator('#plugin-login-status[data-state=success]').waitFor();
    await logout.waitFor();
    assert.equal(successfulDeviceCalls('handoff', start), count);
  };
  const start = requests.length;
  const issued = () => requests.slice(start).filter(([route]) => route === '/api/v1/handoff').length;
  await signOut();
  const ordinary = await account.context().newPage();
  await ordinary.goto(origin + '/tk');
  await signInWebpage(ordinary);
  await ordinary.locator('#workspace').waitFor();
  await account.reload();
  await login.waitFor();
  await ordinary.locator('#session [data-action=logout]').click();
  await ordinary.locator('#login').waitFor();
  await ordinary.close();
  assert.equal(issued(), 0);
  assert.equal(successfulDeviceCalls('handoff', start), 0);
  report.checks.push('37: ordinary website login and logout do not request an extension session');

  const first = await begin();
  await first.locator('#login').waitFor();
  await signInWebpage(first);
  await checkHandoff(first, 1);
  report.checks.push('37: website login launched from the extension signs the extension in once');

  await signOut();
  await first.reload();
  await first.locator('#workspace').waitFor();
  assert.equal(await first.locator('#plugin-login').isVisible(), false);
  await first.evaluate(() => document.dispatchEvent(new Event('xinggui:website-login')));
  await account.reload();
  await login.waitFor();
  assert.equal(issued(), 1);
  assert.equal(successfulDeviceCalls('handoff', start), 1);
  await first.close();
  const second = await begin();
  const confirm = second.locator('#plugin-login [data-action=plugin-login]');
  await confirm.waitFor();
  assert.equal(issued(), 1);
  assert.equal(successfulDeviceCalls('handoff', start), 1);
  await login.waitFor();
  await confirm.click();
  await checkHandoff(second, 2);
  assert.equal(issued(), 2);
  await second.locator('#session [data-action=logout]').click();
  await second.locator('#login').waitFor();
  await account.reload();
  await logout.waitFor();
  await second.close();
  await checkWebsiteNeedsLogin(account.context(), account);
  assert.equal(successfulDeviceCalls('login', start), 0);
  assert.equal(successfulDeviceCalls('shops/bind', start), 0);
  report.checks.push('36–37, 83: plugin logout leaves the website signed in, reload does not sign the plugin back in, explicit website confirmation does, and web logout keeps the plugin signed in but a reopened website needs login');
}

try {
  await prepareExtension();
  if (remoteDevice) {
    const index = remoteDevice === 'A' ? 0 : 1;
    const station = await device(shops[index], index);
    const dashboard = await openDashboard(station);
    const row = dashboard.getByRole('row').filter({hasText: shops[index].name});
    await row.getByRole('cell', {name: String(200 + index), exact: true}).waitFor();
    assert.ok(station.state.reads > 0);
    await station.seller.screenshot({path: path.join(directory, 'device.png')});
    report.checks.push('this browser signed in with the acceptance account, confirmed its synthetic shop and started automatic synchronization');
    report.passed = true;
  } else {
    await acceptance();
  }
} catch (error) {
  report.error = error.stack;
  throw error;
} finally {
  if (!report.passed) report.requests = requests;
  await fs.writeFile(path.join(directory, 'result.json'), JSON.stringify(report, null, 2));
  console.log(path.join(directory, 'result.json'));
  await Promise.allSettled(browsers.map(context => context.close()));
  await stopFixtureService();
}

async function checkHealthFailures(a, panel, previous) {
  const before = {...a.state};
  const sync = panel.locator('[data-ops-action=sync]');
  const attempt = async (delta, message) => {
    clock += delta;
    await a.worker.evaluate(ms => {self.clockOffset += ms;}, delta);
    const offset = requests.length;
    await sync.click();
    await panel.locator('[data-ops-status]').filter({hasText: message}).waitFor();
    await panel.locator('[data-ops-action=sync]:enabled').waitFor();
    assert.equal(successfulDeviceCalls('sync/finish', offset), 1);
    assert.equal(a.state.reviews, before.reviews);
    assert.equal(a.state.stats, before.stats);
    return (await service('overview')).shops.find(shop => shop.sellerId === shops[0].id).snapshot;
  };
  const checkPreserved = (snapshot, types) => {
    for (const type of types) {
      const section = snapshot[type];
      assert.equal(section.attemptedAt, clock);
      assert.equal(section.attempt, 'failed');
      assert.equal(section.observedAt, previous[type].observedAt);
      const field = type === 'score' || type === 'stats' ? 'value' : 'records';
      assert.deepEqual(section[field], previous[type][field]);
    }
  };
  assert.equal(previous.score.value, 200);
  assert.equal(previous.stats.value.total_rate, 0.01);
  // Expire the 30-second successful read cache without waiting in real time.
  a.state.failViolations = true;
  const failed = await attempt(31000, '获取店铺违规记录失败: HTTP 500');
  a.state.failViolations = false;
  assert.equal(a.state.reads, before.reads + 1);
  assert.equal(a.state.scores, before.scores);
  checkPreserved(failed, ['violations', 'score', 'reviews', 'stats']);
  report.checks.push('52: a failed violation request stops all optional reads and preserves all four previous sections');

  a.state.limitScore = true;
  const limited = await attempt(1000, '违规记录 1 条。健康分、差评、商责差评率本次未完整读取，已触发限流，请稍后重试。');
  a.state.limitScore = false;
  assert.equal(a.state.reads, before.reads + 2);
  assert.equal(a.state.scores, before.scores + 1);
  assert.equal(limited.violations.attempt, 'complete');
  assert.equal(limited.violations.observedAt, clock);
  assert.equal(limited.violations.records.length, 1);
  checkPreserved(limited, ['score', 'reviews', 'stats']);
  report.checks.push('52: a score 429 saves fresh violations, skips reviews and stats and retains all three optional values');
}

async function checkMixedIgnore(a, b, work, original, webpage) {
  const offset = requests.length;
  const peer = await a.context.newPage();
  await peer.goto(new URL('app.html?view=violations', a.extensionUrl).href);
  const rows = page => page.locator('.health-shop-row');
  const filter = (page, value) => page.locator('[data-health-filter=ignoreStatus]').selectOption(value);
  const refresh = page => page.locator('[data-health-action=refresh-shared]').click();
  const sort = page => page.locator('[data-health-action=sort]');
  const applyBoth = async (page, worker, ignored) => {
    await page.locator('[data-health-select-all]').check();
    assert.equal(await page.locator('[data-health-select]:checked').count(), 2);
    assert.equal(await sort(page).count(), 0);
    await page.getByRole('button', {name: ignored ? '忽略 (2)' : '移除忽略 (2)', exact: true}).click();
    await sort(page).waitFor();
    assert.equal(await page.locator('[data-ops-status]').innerText(), ignored ? '已忽略 2 个店铺' : '已移除 2 个店铺的忽略');
    const write = await worker.evaluate(() => self.ignoreWrites.at(-1));
    assert.equal(write.ignored, ignored);
    assert.deepEqual(write.keys.sort(), original.map(shop => shop.key).sort());
    assert.equal(await page.locator('[data-health-select]:checked').count(), 0);
  };
  // A ignores one shop. B's reviews view is still filtered to ignored shops.
  const pickA = rows(peer).filter({hasText: shops[0].name}).locator('input');
  await pickA.check();
  await peer.locator('[data-health-action=ignore]').click();
  await pickA.waitFor({state: 'detached'});
  await refresh(work);
  await rows(work).filter({hasText: shops[0].name}).waitFor();
  await filter(work, 'all');
  assert.equal(await rows(work).filter({hasText: '已忽略'}).count(), 1);
  await applyBoth(work, b.worker, true);
  assert.equal(await rows(work).filter({hasText: '已忽略'}).count(), 2);
  assert.deepEqual((await service('overview')).shops, original.map(shop => ({...shop, ignored: true})));
  report.checks.push('45, 46: B selects one ignored and one active shop, submits both keys and returns to sorting');

  await filter(peer, 'ignored');
  await refresh(peer);
  await rows(peer).nth(1).waitFor();
  await applyBoth(peer, a.worker, false);
  await rows(peer).first().waitFor({state: 'detached'});
  await filter(work, 'ignored');
  await refresh(work);
  await rows(work).first().waitFor({state: 'detached'});
  await filter(work, 'active');
  assert.equal(await rows(work).count(), 2);
  assert.equal(successfulDeviceCalls('shops/ignore', offset), 3);
  assert.deepEqual((await service('overview')).shops, original);
  report.checks.push('45, 46: A restores both ignored shops, B sees both active again and all stored snapshots are unchanged');

  // B is showing active shops. A still has its ignored list open, and its
  // website holds the original overview. Neither merchant tab is open.
  const before = requests.length;
  const inB = rows(work).filter({hasText: shops[0].name}).locator('input');
  await inB.check();
  await work.locator('[data-health-action=ignore]').click();
  await inB.waitFor({state: 'detached'});
  await checkWebsiteIgnore(webpage, original, true);
  report.checks.push('03, 13: B ignores shop A, the website in A excludes it from both appeal windows and unreplied reviews but keeps its history');

  await refresh(peer);
  await pickA.check();
  await peer.locator('[data-health-action=restore]').click();
  await pickA.waitFor({state: 'detached'});
  await refresh(work);
  await inB.waitFor();
  assert.equal(await rows(work).count(), 2);
  await checkWebsiteIgnore(webpage, original, false);
  assert.equal(successfulDeviceCalls('shops/ignore', before), 2);
  assert.equal(successfulDeviceCalls('sync/start', before), 0);
  assert.equal(successfulDeviceCalls('sync/finish', before), 0);
  await peer.close();
  report.checks.push('03, 14: A restores its shop, B and the website see it again with all pending items and no new synchronization');
}

async function acceptance() {
  const credentials = {username, password};
  await service('login', credentials);
  assert.equal((await sessionRequest('device/login', {input: {username, password: 'invalid-fixture-password'}})).status, 401);
  assert.equal((await sessionRequest('device/overview', {webSession: true})).status, 401);
  assert.equal((await sessionRequest('pairings', {input: {}, webSession: true})).status, 404);
  report.checks.push('invalid credentials and website cookies cannot access extension data');
  const a = await device(shops[0], 0, {
    onLogin: async () => {
      const overview = await service('overview');
      assert.equal(overview.healthEnabled, false);
      assert.equal(overview.shops.length, 0);
    },
    beforeBind: async () => {
      const overview = await service('overview');
      assert.equal(overview.healthEnabled, true);
      assert.equal(overview.shops.length, 0);
    }
  });
  await until(async () => (await service('overview')).shops[0]?.snapshot.violations?.observedAt);
  const verifyOnlyA = async () => {
    const overview = await service('overview');
    assert.equal(overview.healthEnabled, true);
    assert.deepEqual(overview.shops.map(shop => shop.sellerId), [shops[0].id]);
  };
  const b = await device(shops[1], 1, {
    onLogin: verifyOnlyA,
    beforeBind: verifyOnlyA
  });
  report.checks.push('both health menus open without a binding prompt, and enabling health needs only account login');
  report.checks.push('first manual sync in violations and reviews prompts only unbound shops, cancel makes no writes, and confirmation binds and syncs exactly once');
  await until(async () => (await service('overview')).shops.length === 2 &&
    (await service('overview')).shops.every(shop => shop.snapshot.reviews?.observedAt));
  if(penaltyMode) {
    await until(()=>successfulDeviceCalls('penalty/details',0)===2);
    assert.equal(successfulDeviceCalls('penalty/missing',0),2);
    assert.equal(successfulDeviceCalls('penalty/query',0),3);
    const overview=await service('overview');
    const site=a.context;
    await site.addCookies([{name:'xinggui_session',value:cookie.split('=')[1],url:origin}]);
    const page=await site.newPage();
    await page.goto(origin+'/tk/violations');
    for(const [i,s] of shops.entries()){
      const row=overview.shops.find(x=>x.region===s.region);
      assert.deepEqual(row.penaltyProducts.map(x=>x.title).sort(),[0,1].slice(0,i+1).map(n=>s.name+'商品'+n));
      assert.doesNotMatch(JSON.stringify(row),/不在清单内/);
      const records=page.locator('tr').filter({hasText:s.name});
      for(let n=0;n<=i;n++){
        await records.locator('[data-ops-record="'+violationId(n)+'"]').click();
        const dialog=page.locator('dialog[open]').last();
        await dialog.getByText(s.name+'商品'+n,{exact:true}).first().waitFor();
        assert.doesNotMatch(await dialog.innerText(),new RegExp(shops[1-i].name+'商品'));
        if(adviceMode){
          const record=row.snapshot.violations.records.find(r=>r.record_id===violationId(n));
          assert.doesNotMatch(JSON.stringify(row),/Unknown_listing|unverified-merchant-object|raw_record|sampleLabel|sampleObject/);
          assert.equal(record.label_code,n?undefined:adviceLabels[i]);
          const guide=dialog.locator('.violation-guide');
          if(!n){
            assert.equal(await guide.locator('.web-pill').innerText(),i?'商品安全与禁限售':'知识产权');
            assert.equal(await guide.locator('strong').innerText(),i?'等平台结果':'准备材料申诉');
            assert.equal(await dialog.locator('.web-advice b').innerText(),s.name+'处理建议');
            assert.ok((await dialog.innerText()).includes(adviceLabels[i]));
            assert.ok(!(await dialog.innerText()).includes(adviceLabels[1-i]));
          }else{
            assert.equal(await guide.count(),0);
            assert.equal(await dialog.locator('.web-advice').innerText(),'暂无建议内容');
          }
        }
        await page.screenshot({path:path.join(directory,'ticket-'+s.region+'-'+n+'.png')});
        await page.keyboard.press('Escape');
      }
    }
    report.checks.push('73: two isolated extension profiles completed primary health reads then fetched three simulated details and uploaded twice. Three website drawers matched their source shops and record IDs.');
    if(adviceMode)report.checks.push('125: two sites sharing a record ID kept distinct verified advice and official text. An unrecognised code did not create a recommendation or expose the raw object.');
    report.passed=true;
    return;
  }
  const overviewAfterSync=await service('overview');
  const synced = overviewAfterSync.shops;
  assert.equal(overviewAfterSync.summary.basic_negative_review_rate,2/6);
  for (const [index, shop] of shops.entries()) {
    const {snapshot,basic_negative_review_rate} = synced.find(row => row.sellerId === shop.id);
    assert.equal(basic_negative_review_rate,1/3);
    assert.equal(snapshot.stats.value.total_rate,0.01);
    assert.equal(snapshot.shop_status, index === 0 ? 2 : 3);
    assert.deepEqual(snapshot.reviews.records.map(record => record.star_level), [2]);
    assert.equal(snapshot.reviews.neutral_review_count, 1);
    assert.equal(snapshot.reviews.positive_review_count, 1);
    assert.equal(snapshot.reviews.review_count, 3);
    assert.doesNotMatch(JSON.stringify(snapshot), /仅留本地|775544332211009[78]/);
  }
  report.checks.push('68,75,77: normal and closed sites each retain 1 of 3 reviews as negative, account 2/6. Merchant fault 1% stays separate. No buyer or non-negative review details.');
  const listStart = requests.length;
  const readsBefore = [a, b].map(station => ({...station.state}));
  await checkPairedLists([a,b], synced);
  assert.deepEqual([a.state, b.state], readsBefore);
  assert.equal(successfulDeviceCalls('sync/start', listStart), 0);
  assert.deepEqual((await service('overview')).shops, synced);
  report.checks.push('39, 47–51, 55: both shared lists show country, exact and relative times, filtered bars and shop-specific suggestions with no merchant reads. Five downloaded workbooks preserve source order, selections and duplicate record IDs');
  for (const [index, station] of [a, b].entries()) {
    const {frame, mode} = station;
    await frame.locator('[data-health-action=current]').click();
    const name = shops[index].name;
    if (index === 0) {
      // A explicitly opened the local report while health was disabled.
      // Switching back must keep that report until the user refreshes it.
      await frame.locator('.health-read-status').filter({hasText: '当前店铺 ID ' + shops[index].id}).waitFor();
      assert.deepEqual(station.state, readsBefore[index]);
      await frame.locator('[data-health-action=read]').click();
      await until(() => station.state.reviews === readsBefore[index].reviews + 1);
    }
    await frame.locator('.health-read-status').filter({hasText: '当前店铺 ID ' + shops[index].id}).waitFor();
    const detail = mode === 'reviews' ? name + '差评详情' : '原因　' + name + '违规详情';
    await frame.locator('.health-details article').getByText(detail, {exact: true}).first().waitFor();
    // Both views load the full local report. Reviews bypass the short-lived
    // violation and score cache and prove the current shop was actually read.
    assert.equal(station.state.reviews, readsBefore[index].reviews + 1);
    assert.equal(await frame.locator('.health-shop-row').count(), 1);
    await frame.locator('[data-health-action=shared]').click();
    await frame.locator('.health-shop-row').nth(1).waitFor();
  }
  assert.equal(successfulDeviceCalls('sync/start',listStart),0);
  assert.deepEqual((await service('overview')).shops,synced);
  report.checks.push('39, 55, 57: explicit local reads work in both panels, only show the current shop and never upload a shared snapshot');
  for (const station of [a, b]) await checkWebsiteNeedsLogin(station.context, station.frame);
  report.checks.push('35, 82: both configured operations links open /tk in a new tab with no website session despite the extension being signed in');
  const aDashboard = await openDashboard(a);
  const bDashboard = await openDashboard(b);
  for (const dashboard of [aDashboard, bDashboard]) {
    for (const shop of shops) await dashboard.getByRole('button', {name: shop.name + ' · ' + shop.region}).waitFor();
    const legacyLink = dashboard.getByRole('link', {name: /^在网页打开运营中心(?:\s*↗)?$/});
    assert.equal(await legacyLink.getAttribute('href'), origin + '/tk');
    const legacyPage = await openTab(dashboard.context(), legacyLink, origin + '/tk');
    await checkGuest(legacyPage);
    assert.equal(await legacyPage.evaluate(() => window.opener), null);
    await legacyPage.close();
  }
  report.checks.push('53, 54: both legacy tabs still offer an isolated /tk link. The main menu did not need an intermediate page or share credentials');
  report.checks.push('two independently signed-in Chrome profiles share both shop snapshots through the original extension deep link');
  const staleScope = await aDashboard.evaluate(async accountUsername => {
    const results = await Promise.all(['OVERVIEW', 'HEALTH', 'LOGOUT'].map(action => chrome.runtime.sendMessage({
      type: 'OPERATIONS_' + action, accountOrigin: 'https://different-operations.invalid', accountUsername, enabled: false
    })));
    return results.map(result => result.status);
  }, username);
  assert.deepEqual(staleScope, [409, 409, 409]);
  assert.equal((await service('overview')).healthEnabled, true);
  report.checks.push('stale tabs cannot read, update or log out a session on a different service address');
  const webpage = await a.context.newPage();
  await webpage.goto(origin);
  await signInWebpage(webpage);
  assert.equal(await webpage.getByText(/配对码|连接设备/).count(), 0);
  await checkWebsiteCounts(webpage);
  await checkWebsiteAppeals(webpage);
  await checkWebsiteReviews(webpage, 'both merchant pages open');
  assert.equal(successfulDeviceCalls('handoff', 0), 0);
  report.checks.push('combined dashboard links to the correct shop even with identical record IDs');
  // A fresh merchant document may change the authenticated seller without
  // changing its URL. A mere focus change below must not have this effect.
  const changeStart = requests.length;
  const unchanged = {...a.state};
  await a.worker.evaluate(() => {self.changedSeller = true;});
  await a.reload();
  await until(() => successfulDeviceCalls('sync/start',changeStart) === 1);
  const other = await a.openPanel();
  await openHealth(other, a.mode);
  await other.locator('[data-ops-action=sync]:enabled').click();
  await bindingDialog(other).getByText('模拟未绑定店',{exact:true}).waitFor();
  await bindingDialog(other).getByRole('button',{name:'取消',exact:true}).click();
  await a.worker.evaluate(() => {self.changedSeller = false;});
  assert.equal(successfulDeviceCalls('sync/finish',changeStart),0);
  assert.equal(successfulDeviceCalls('shops/bind',changeStart),0);
  assert.deepEqual(a.state,unchanged);
  assert.deepEqual((await service('overview')).shops,synced);
  report.checks.push('56: reloading the same URL with a different merchant asks for that merchant’s binding and cancellation preserves both old snapshots');
  const aReads = a.state.reads;
  const beforeReload = requests.length;
  await a.reload();
  await delay(1000);
  assert.equal(a.state.reads, aReads);
  assert.equal(successfulDeviceCalls('sync/start', beforeReload), 0);
  assert.equal(successfulDeviceCalls('health', beforeReload), 0);
  const lookups = await a.worker.evaluate(() => self.sellerLookups);
  await a.seller.bringToFront();
  await webpage.bringToFront();
  await a.seller.bringToFront();
  await delay(400);
  assert.equal(await a.worker.evaluate(() => self.sellerLookups), lookups);
  report.checks.push('40, 56: interval hits stay local, tab visibility alone does not recheck identity');
  // Advance only this local test's clocks. Use the browser's actual reservation
  // and the service's own start time, not a guessed offset from process startup.
  const scheduled = await a.worker.evaluate(() => chrome.alarms.get('operations-health-sync'));
  assert.equal(scheduled.periodInMinutes, 900);
  assert.equal(HEALTH_SYNC_INTERVAL, 54_000_000);
  const browserDue = await a.worker.evaluate(async () => {
    const entries = Object.entries(await chrome.storage.local.get(null)).filter(([key]) => key.startsWith('operationsSync:'));
    if (entries.length !== 1) throw new Error('Expected one shop clock in profile A');
    const due = entries[0][1].nextSyncAt;
    self.fixtureNow = due - 1;
    return due;
  });
  assert.ok(Number.isSafeInteger(browserDue));
  assert.equal(clock, synced.find(shop => shop.sellerId === shops[0].id).snapshot.violations.observedAt);
  clock += HEALTH_SYNC_INTERVAL - 1;
  await a.reload();
  await until(() => successfulDeviceCalls('health', beforeReload) === 1);
  await until(() => a.worker.evaluate(async () => Object.entries(await chrome.storage.local.get(null))
    .some(([key,value]) => key.startsWith('operationsHealth:') && value.checkedAt === self.fixtureNow)));
  assert.equal(successfulDeviceCalls('sync/start', beforeReload), 0);
  assert.equal(a.state.reads, aReads);
  assert.deepEqual((await service('overview')).shops, synced);
  clock++;
  await a.worker.evaluate(() => {self.fixtureNow++;});
  await a.reload();
  await until(() => a.state.reads > aReads);
  assert.equal(successfulDeviceCalls('health', beforeReload), 1);
  const fresh = await until(async () => (await service('overview')).shops.find(shop => shop.sellerId === shops[0].id && shop.snapshot.violations.attemptedAt === clock));
  await until(() => a.worker.evaluate(async () => Object.entries(await chrome.storage.local.get(null))
    .some(([key,value]) => key.startsWith('operationsSync:') && value.lastSentAt === self.fixtureNow)));
  assert.equal(successfulDeviceCalls('sync/start', beforeReload), 1);
  assert.equal(successfulDeviceCalls('sync/finish', beforeReload), 1);
  assert.equal(a.state.reads, aReads + 1);
  assert.deepEqual((await service('overview')).shops.find(s => s.sellerId === shops[1].id), synced.find(s => s.sellerId === shops[1].id));
  await a.worker.evaluate(() => {
    const target = self.fixtureNow;
    delete self.fixtureNow;
    self.clockOffset += target - Date.now();
  });
  report.checks.push('09–11: 900-minute alarm, no collection 1 ms early, exactly one automatic save at 15 hours, profile B unchanged (simulated clocks)');
  report.checks.push('opening a bound seller page triggers eligible auto sync; the interval skips duplicates');
  const panel = await a.openPanel();
  const beforeOpening = {...a.state};
  await openHealth(panel, a.mode);
  await panel.locator('[data-health-action=shared][aria-pressed=true]').waitFor();
  await panel.locator('[data-ops-action=sync]:enabled').waitFor();
  assert.deepEqual(a.state, beforeOpening);
  report.checks.push('39, 55: opening the shared list does not read the current shop health endpoints');
  await aDashboard.getByRole('button', {name: '模拟 B 店 · TH'}).click();
  a.state.failReviews = true;
  const oldReview = fresh.snapshot.reviews.observedAt;
  clock += 1000;
  const beforeManual = requests.length;
  const syncButton = panel.locator('[data-ops-action=sync]');
  await syncButton.evaluate(button => {
    button.ownerDocument.addEventListener('click', event => {
      button.ownerDocument.documentElement.dataset.acceptanceLastClick = event.target.closest('button')?.textContent || '';
    }, {capture: true});
  });
  await syncButton.click();
  const failed = await until(async () => {
    const value = await panel.locator('[data-ops-status]').textContent({timeout: 1000}).catch(() => '');
    if (value && !(report.syncStatuses ??= []).includes(value)) report.syncStatuses.push(value);
    report.lastClick = await panel.locator('html').getAttribute('data-acceptance-last-click', {timeout: 1000}).catch(() => null);
    return (await service('overview')).shops.find(shop => shop.sellerId === shops[0].id && shop.snapshot.reviews.attempt === 'failed');
  });
  assert.equal(failed.snapshot.reviews.observedAt, oldReview);
  await panel.getByRole('status').filter({hasText: '差评本次未完整读取'}).waitFor();
  await panel.getByRole('status').filter({hasText: '违规记录 1 条'}).waitFor();
  assert.equal(a.state.reads, beforeOpening.reads);
  assert.equal(a.state.scores, beforeOpening.scores);
  assert.equal(a.state.reviews, beforeOpening.reviews + 1);
  report.checks.push('42, 44: a second manual sync reuses complete violations and score, reports the count and retries reviews');
  const intact = (await service('overview')).shops.find(shop => shop.sellerId === shops[1].id);
  assert.equal(intact.snapshot.reviews.attempt, 'complete');
  assert.equal(await bindingDialog(panel).count(), 0);
  assert.equal(successfulDeviceCalls('shops/bind', beforeManual), 0);
  assert.equal(successfulDeviceCalls('sync/finish', beforeManual), 1);
  assert.equal(successfulDeviceCalls('health', beforeManual), 1);
  report.checks.push('43: reload uses the fresh switch cache, expiry and manual sync each recheck it once');
  assert.equal((await service('overview')).shops.length, 2);
  report.checks.push('already-bound manual sync skips confirmation and interval, and preserves previous reviews on one-side failure');
  a.state.failReviews = false;
  await checkHealthFailures(a, panel, failed.snapshot);
  clock += HEALTH_SYNC_INTERVAL + 1000;
  await a.worker.evaluate(delta => {self.clockOffset += delta;}, HEALTH_SYNC_INTERVAL + 1000);
  await service('login', credentials);
  const alarmWorker = a.context.serviceWorkers()[0];
  await a.seller.close();
  await alarmWorker.evaluate(fixtures => {
    self.alarmFixtures = fixtures;
    self.alarmReads = [];
    return chrome.alarms.create('operations-health-sync', {when: Date.now() - self.clockOffset + 500});
  }, a.fixtures);
  await until(async () => (await service('overview')).shops.some(shop =>
    shop.sellerId === shops[0].id && shop.snapshot.reviews.attemptedAt === clock && shop.snapshot.reviews.attempt === 'complete'));
  assert.equal(await alarmWorker.evaluate(() => self.alarmReads.length), 4);
  report.checks.push('41: after closing the merchant tab the alarm verifies the cached shop and refreshes all four sections');
  const sessionA = await sessionRequest('device/login', {input: credentials}).then(response => {
    assert.equal(response.status, 200);
    return response.json();
  });
  const sessionB = await sessionRequest('device/login', {input: credentials}).then(response => {
    assert.equal(response.status, 200);
    return response.json();
  });
  assert.equal(sessionA.username, username);
  assert.equal(sessionB.username, username);
  assert.ok(sessionA.credential && sessionB.credential);
  assert.notEqual(sessionA.credential, sessionB.credential);
  assert.equal((await sessionRequest('device/claim', {credential: sessionB.credential, input: {}})).status, 404);
  report.checks.push('authenticated clients cannot access either legacy pairing endpoint');
  assert.equal((await sessionRequest('device/logout', {credential: sessionA.credential, input: {}})).status, 200);
  assert.equal((await sessionRequest('device/overview', {credential: sessionA.credential})).status, 401);
  assert.equal((await sessionRequest('device/overview', {credential: sessionB.credential})).status, 200);
  const savedShop = (await service('overview')).shops.find(shop => shop.sellerId === shops[0].id);
  const mismatched = await sessionRequest('device/sync/start', {credential: sessionB.credential, input: {
    shop: {...savedShop, bindingKey: '9007199254740993999US'}, force: true
  }});
  assert.deepEqual(await mismatched.json(), {skipped: 'unbound'});
  report.checks.push('an existing site cannot be synchronized under an unbound global merchant identity');
  await aDashboard.locator('[data-ops-action=logout]').click();
  await aDashboard.locator('[data-ops-login]').waitFor();
  await aDashboard.reload();
  const lastLogin = aDashboard.locator('[data-ops-login]');
  assert.equal(await lastLogin.locator('[name=username]').inputValue(), username);
  assert.equal(await lastLogin.locator('[name=origin]').inputValue(), origin);
  assert.equal(await lastLogin.locator('[name=password]').inputValue(), '');
  await bDashboard.getByRole('button', {name: '刷新列表'}).click();
  for (const shop of shops) await bDashboard.getByRole('button', {name: shop.name + ' · ' + shop.region}).waitFor();
  report.checks.push('extension logout revokes its own session and preserves the other browser session');
  const reloginReads = a.state.reads;
  const reopened = await a.context.newPage();
  await reopened.goto('https://' + shops[0].host + '/product/manage');
  await reopened.locator('#tk-personal-page-root [data-open-main]').waitFor();
  const afterLogout = requests.length;
  const beforeLoginLookups = await a.worker.evaluate(() => self.sellerLookups);
  await signInExtension(aDashboard);
  await until(async () => await a.worker.evaluate(() => self.sellerLookups) > beforeLoginLookups);
  assert.equal(successfulDeviceCalls('sync/start', afterLogout), 0);
  assert.equal(a.state.reads, reloginReads);
  report.checks.push('signing in again retains the existing automatic sync interval');
  await reopened.close();
  await b.seller.close();
  const beforeRestart = await service('overview');
  const dashboard = await b.context.newPage();
  await dashboard.goto(b.extensionUrl);
  for (const shop of shops) await dashboard.getByRole('button', {name: shop.name + ' · ' + shop.region}).waitFor();
  await webpage.bringToFront();
  await webpage.reload();
  await signInWebpage(webpage);
  await checkWebsiteCounts(webpage);
  await checkWebsiteReviews(webpage, 'both merchant pages closed');
  report.checks.push('closing both merchant pages leaves the saved dashboard records available');
  await webpage.screenshot({path: path.join(directory, 'dashboard.png')});
  // Local synthetic run only. Exercise the actual bridge, service and DB after the
  // seller tabs have closed. No authorized merchant page or real account is required.
  const work = await b.context.newPage();
  const open = view => work.goto(new URL('app.html?view=' + view, b.extensionUrl).href);
  const checkIgnored = async expected => {
    const snapshot = await service('overview');
    assert.deepEqual(snapshot.shops.filter(shop => shop.ignored).map(shop => shop.sellerId), expected);
  };
  await open('violations');
  const pickA = work.locator('.health-shop-row').filter({hasText: shops[0].name}).locator('input');
  await pickA.check();
  await work.locator('[data-health-action=ignore]').click();
  await pickA.waitFor({state:'detached'});
  await checkIgnored([shops[0].id]);
  await open('reviews');
  await work.locator('[data-health-action=shared][aria-pressed=true]').waitFor();
  await work.locator('[data-health-filter=ignoreStatus]').selectOption('ignored');
  await pickA.check();
  await work.locator('[data-health-action=restore]').click();
  await pickA.waitFor({state:'detached'});
  await checkIgnored([]);
  report.checks.push('ignore one bound shop from violations and restore it from reviews after reopening');
  await checkMixedIgnore(a, b, work, beforeRestart.shops, webpage);
  await open('settings');
  const toggle = work.locator('[data-ops-health-switch]');
  await work.waitForFunction(() => document.querySelector('[data-ops-health-switch]:checked:enabled'));
  await toggle.uncheck();
  await work.waitForFunction(() => document.querySelector('[data-ops-health-switch]:not(:checked):enabled'));
  assert.equal((await service('overview')).healthEnabled, false);
  await work.reload();
  await work.waitForFunction(() => document.querySelector('[data-ops-health-switch]:not(:checked):enabled'));
  await toggle.check();
  await work.waitForFunction(() => document.querySelector('[data-ops-health-switch]:checked:enabled'));
  assert.equal((await service('overview')).healthEnabled, true);
  report.checks.push('turn health off, reload and re-enable it using the account-level settings switch');
  await toggle.uncheck();
  await work.waitForFunction(() => document.querySelector('[data-ops-health-switch]:not(:checked):enabled'));
  const witness = await a.context.newPage();
  await witness.goto(new URL('app.html?view=reviews', a.extensionUrl).href);
  await witness.getByRole('heading', {name:'店铺健康统计尚未开启'}).waitFor();
  const healthCache = () => witness.evaluate(async () => Object.entries(await chrome.storage.local.get(null))
    .find(([key]) => key.startsWith('operationsHealth:'))?.[1]?.enabled);
  assert.equal(await healthCache(),false);
  await webpage.reload();
  const guide = webpage.locator('#health-guide');
  await guide.waitFor();
  const oldViewport = webpage.viewportSize();
  const beforeTheme = requests.length;
  for (const [theme, density] of [['dark','compact'], ['light','standard']]) {
    await webpage.locator('#appearance [name=theme]').selectOption(theme);
    await webpage.locator('#appearance [name=density]').selectOption(density);
    await webpage.locator(`html[data-xg-theme="${theme}"][data-xg-density="${density}"]`).waitFor({state:'attached'});
    for (const width of [1440, 768, 390, 320]) {
      await webpage.setViewportSize({width, height: 900});
      assert.ok(await webpage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (width === 1440) await webpage.screenshot({path: path.join(directory, 'website-enable-' + theme + '.png')});
    }
  }
  await webpage.setViewportSize(oldViewport);
  assert.equal(requests.slice(beforeTheme).filter(([path]) => path === '/api/v1/health').length, 0);
  await guide.locator('[data-action=enable-health]').click();
  await guide.waitFor({state: 'hidden'});
  const afterWebEnable = await service('overview');
  assert.equal(afterWebEnable.healthEnabled, true);
  assert.equal(requests.slice(beforeTheme).filter(([path]) => path === '/api/v1/health').length, 1);
  assert.deepEqual(afterWebEnable.shops, beforeRestart.shops);
  await witness.locator('[data-ops-action=reload]').click();
  await witness.locator('.health-shop-row').nth(1).waitFor();
  assert.equal(await healthCache(),true);
  await witness.close();
  assert.equal(successfulDeviceCalls('sync/finish',beforeTheme),0);
  report.checks.push('43: B turned off health. A read the disabled state and refreshed after website enable, updating its own cache without a new sync');
  report.checks.push('38: the website can re-enable account health statistics without changing existing shops or snapshots');
  await open('account');
  await checkWebsiteLogin(work);
  await work.close();
  await checkStandaloneWebsite(beforeRestart.shops);
  await stopFixtureService();
  await startFixtureService();
  await service('login', credentials);
  const recovered = await service('overview');
  assert.deepEqual(recovered.shops, beforeRestart.shops);
  assert.equal(recovered.healthEnabled, beforeRestart.healthEnabled);
  report.checks.push('restarting the service and database preserves bound shops, snapshots and health settings');
  await checkGrantActions(a, b, webpage, recovered);
  await checkSecondRegion(b, webpage);
  report.passed = true;
}

async function checkSecondRegion(b, page) {
  assert.equal(remoteDevice, undefined);
  assert.equal(new URL(origin).hostname, '127.0.0.1');
  const original = await service('overview');
  assert.equal(original.bindings.length, 1);
  const start = requests.length;
  const {credential} = await sessionRequest('device/login', {input:{username,password}}).then(r => r.json());
  const {bindingKey} = original.bindings[0];
  // An artificial code exercises the unmapped-region fallback. Only add it to
  // this disposable server, after all assertions for the original pair.
  const shop = {sellerId:'9007199254740993129', name:'模拟未映射站点', origin:'https://seller-zz.tiktok.com', region:'ZZ', bindingKey};
  const result = await sessionRequest('device/shops/bind', {credential, input:{shop}});
  assert.equal(result.status, 200);
  const saved = await service('overview');
  assert.equal(saved.bindings.length, 1);
  assert.equal(saved.bindings[0].siteKeys.length, 2);
  assert.equal(saved.shops.length, 2);
  assert.deepEqual(saved.shops.find(s => s.sellerId === shops[1].id), original.shops[0]);
  await page.goto(origin + '/tk');
  const tile = page.locator('.overview-cards').first().locator('.overview-tile').first();
  assert.equal(await tile.locator('strong').innerText(), '2');
  assert.match(await tile.innerText(), /已同步 1 家/);
  const region = page.getByRole('row').filter({hasText:shop.name});
  assert.match(await region.innerText(), /ZZ/);
  await page.goto(origin + '/tk/shops');
  await region.getByText('涉及 2 个站点').waitFor();
  await region.locator('[data-shelf-site]').click();
  const dialog = page.locator('dialog[open]');
  for (const site of saved.shops) assert.ok((await dialog.innerText()).includes(site.name));
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  const panel = await b.context.newPage();
  await panel.goto(new URL('app.html?view=account', b.extensionUrl).href);
  const account = panel.locator('.ops-bindings');
  await account.getByText('共 1 个授权').waitFor();
  assert.equal(await account.locator('li').count(), 1);
  for (const site of saved.shops) assert.ok((await account.locator('li').innerText()).includes(site.name + ' · ' + site.region));
  await openHealth(panel, 'violations');
  await panel.locator('.health-shop-row').filter({hasText:shop.name}).getByText(/ZZ · 同步/).waitFor();
  await panel.locator('[data-health-filter=country]').selectOption('ZZ');
  assert.equal(await panel.locator('.health-shop-row').count(), 1);
  assert.deepEqual(await panel.locator('.health-score-bars progress').evaluateAll(bars => bars.map(bar => bar.value)), [0,0,0,0,100]);
  await panel.close();
  assert.equal(successfulDeviceCalls('sync/start', start), 0);
  assert.deepEqual(await service('overview'), saved);
  report.checks.push('47, 48, 79, 87: one grant with two sites, one synchronized. The unknown site keeps ZZ and an unknown score, and cancelling shelving changes neither site');
}

async function checkGrantActions(a, b, page, original) {
  // Only after the persistence assertions, on the disposable local database.
  assert.equal(remoteDevice, undefined);
  assert.equal(new URL(origin).hostname, '127.0.0.1');
  const start = requests.length;
  const seller = await a.context.newPage();
  await seller.goto('https://' + shops[0].host + '/product/manage');
  await seller.locator('#tk-personal-page-root [data-open-main]').click();
  const frame = seller.frameLocator('iframe[src*="app.html"]');
  await frame.locator('#workspace-nav [data-nav=account]').click();
  const first = frame.locator('.ops-bindings li').first();
  const refresh = frame.locator('.ops-bindings [data-ops-action=reload]');
  await first.filter({hasText:'当前店铺'}).waitFor();
  assert.match(await first.innerText(), /模拟 A 店/);
  const change = async shelved => {
    await page.goto(origin + '/tk/shops');
    if (!shelved) await page.locator('[data-shelf-tab="1"]').click();
    await page.getByRole('row').filter({hasText:shops[0].name}).locator('[data-shelf-site]').click();
    await page.locator('[data-confirm-shelf]').click();
    await page.getByText(shelved ? '已搁置 1 个站点。' : '已还原 1 个站点。', {exact:true}).waitFor();
    await page.goto(origin + '/tk');
    await checkWebsiteCounts(page, shelved);
    const list=page.locator('.web-list .web-records tbody tr');
    assert.equal(await list.count(),shelved?1:2);
    assert.equal(await list.filter({hasText:shops[0].name}).count(),shelved?0:1);
    const expected = original.shops.map(s => s.sellerId === shops[0].id ?
      {...s, shelved, ...(shelved ? {shelvedAt:clock} : {})} : s);
    assert.deepEqual((await service('overview')).shops, expected);
    await refresh.click();
  };
  await change(true);
  await frame.locator('.ops-bindings .ops-notice').filter({hasText:'当前店铺已搁置'}).waitFor();
  await frame.getByRole('note',{name:'已搁置 1 家店铺'}).filter({hasText:'保证金照常同步'}).waitFor();
  assert.equal(await frame.locator('.ops-bindings li').count(), 1);
  await change(false);
  await first.filter({hasText:'当前店铺'}).waitFor();
  assert.equal(await frame.locator('.ops-bindings li').count(), 2);
  report.checks.push('78–79, 87, 90: website shelving and restoration change pending counts and Personal Center without changing site snapshots or ignore flags');

  const remove = first.locator('[data-ops-action=unbind]');
  await remove.click();
  const dialog = frame.locator('dialog[open]');
  assert.match(await dialog.innerText(), /退出此浏览器/);
  await dialog.locator('[data-ops-action=cancel]').click();
  assert.equal(successfulDeviceCalls('shops/unbind', start), 0);
  await remove.click();
  await dialog.locator('[data-ops-action=confirm-unbind]').click();
  await frame.locator('[data-ops-login]').waitFor();
  await until(async () => successfulDeviceCalls('logout', start) === 1);
  assert.equal(successfulDeviceCalls('shops/unbind', start), 1);
  assert.deepEqual(await a.worker.evaluate(() => chrome.storage.local.get(['operationsObservedSeller','operationsAccountSession'])), {});
  const remaining = original.shops.filter(s => s.sellerId === shops[1].id);
  assert.deepEqual((await service('overview')).shops, remaining);
  await page.reload();
  await page.locator('#workspace tbody [data-ops-shop]').waitFor();
  assert.equal(await page.locator('#workspace tbody [data-ops-shop]').count(), 1);
  const peer = await openDashboard(b);
  await peer.getByRole('button', {name:shops[1].name + ' · ' + shops[1].region}).waitFor();
  assert.equal(await peer.getByText(shops[0].name,{exact:true}).count(), 0);
  assert.equal(successfulDeviceCalls('sync/finish', start), 0);
  await peer.close();
  await seller.close();
  report.checks.push('80, 83: cancel makes no write, confirmed current unbind clears only A’s plugin identity, website and B retain B’s saved shop');
}

async function signInWebpage(webpage) {
  const login = webpage.locator('#login button[type=submit]');
  await webpage.locator('#login:visible, #workspace:not([aria-busy]):visible').waitFor();
  if (await webpage.locator('#guest-login').isVisible()) {
    await checkGuest(webpage);
    await webpage.locator('#guest-login').click();
    await login.waitFor();
  }
  if (await login.isVisible()) {
    await webpage.getByLabel('星轨账号').fill(username);
    await webpage.getByLabel('密码').fill(password);
    await login.click();
  }
  await webpage.locator('#workspace:not([aria-busy])').waitFor();
  await webpage.locator('#session').waitFor();
}

async function checkWebsiteCounts(page, ignoredA = false) {
  assert.equal(await page.locator('[data-ops-pending=violations] strong').innerText(), ignoredA ? '2' : '3');
  assert.equal(await page.locator('[data-ops-pending=reviews] strong').innerText(), ignoredA ? '1' : '2');
  assert.match(await page.locator('[data-ops-due="3"]').innerText(), ignoredA ? /\b1\b/ : /\b2\b/);
}

async function checkWebsiteIgnore(page, original, ignored) {
  const [a, b] = shops.map(({id}) => original.find(shop => shop.sellerId === id));
  const [response] = await Promise.all([
    page.waitForResponse(origin + '/api/v1/overview'),
    page.locator('#session [data-action=refresh]').click()
  ]);
  assert.equal(response.status(), 200);
  assert.deepEqual((await response.json()).shops, original.map(shop => shop === a ? {...shop, ignored} : shop));
  await page.locator('#workspace:not([aria-busy])').waitFor();
  await checkWebsiteCounts(page, ignored);
  const row = page.getByRole('row').filter({hasText: a.name});
  assert.equal(await row.locator('[data-state]').getAttribute('data-state'), ignored ? 'ignored' : 'ready');

  // The two shops share a record ID. Check shop keys in each destination too.
  const active = ignored ? [b.key] : [a.key, b.key];
  for (const [selector, path, expected] of [
    ['[data-ops-pending=violations]', '/tk/violations?dueDays=30&sort=deadline', [...active, b.key]],
    ['[data-ops-due="3"]', '/tk/violations?dueDays=3&sort=deadline', active],
    ['[data-ops-pending=reviews]', '/tk/health?unreplied=1', active]
  ]) {
    await page.locator(selector).click();
    await page.waitForURL(origin + path);
    const keys = await page.locator('tbody [data-ops-shop]').evaluateAll(nodes => nodes.map(node => node.dataset.opsShop));
    assert.deepEqual(keys.sort(), [...expected].sort(), path);
    await backToWebsiteHome(page);
  }

  await row.locator('[data-ops-shop]').click();
  await page.locator('dialog[open]').getByRole('link', {name: '健康分与差评'}).click();
  await row.locator('[data-ops-health]').click();
  const history = page.locator('dialog[open].web-health');
  assert.equal(await history.locator('[data-ops-record]').getAttribute('data-ops-store'), a.key);
  await history.getByText(a.name + '违规详情', {exact: true}).waitFor();
  await history.getByText(a.name + '差评详情', {exact: true}).waitFor();
  assert.equal(await history.getByText(b.name + '违规详情', {exact: true}).count(), 0);
  assert.equal(await history.getByText(b.name + '差评详情', {exact: true}).count(), 0);
  await page.keyboard.press('Escape');
  await history.waitFor({state: 'hidden'});
  await backToWebsiteHome(page);
}

async function backToWebsiteHome(page) {
  await page.locator('a[href="/tk"]:visible').first().click();
  await page.waitForURL(origin + '/tk');
  await page.locator('[data-ops-pending=reviews]').waitFor();
}

async function checkWebsiteAppeals(page) {
  const records = page.locator('[data-ops-record][data-ops-store]');
  const open = async (selector, days, expectedIds) => {
    await page.locator(selector).click();
    await page.waitForURL(origin + '/tk/violations?dueDays=' + days + '&sort=deadline');
    if (days === 30) await page.reload();
    await records.nth(expectedIds.length - 1).waitFor();
    const rows = await records.evaluateAll(nodes => nodes.map(node => [node.dataset.opsRecord, node.dataset.opsStore]));
    assert.deepEqual(rows.map(([id]) => id), expectedIds);
    assert.notEqual(rows[0][1], rows[1][1]);
  };
  await open('[data-ops-pending=violations]', 30, [violationId(0), violationId(0), violationId(1)]);
  const bViolation = page.getByRole('row').filter({hasText: '模拟 B 店'}).filter({hasText: '模拟违规'}).first();
  await bViolation.locator('[data-ops-record][data-ops-store]').click();
  const detail = page.locator('dialog[open]');
  await detail.getByText('模拟 B 店违规详情', {exact: true}).waitFor();
  assert.equal(await detail.getByText('模拟 A 店违规详情', {exact: true}).count(), 0);
  await page.keyboard.press('Escape');
  await detail.waitFor({state: 'hidden'});
  await backToWebsiteHome(page);
  await open('[data-ops-due="3"]', 3, [violationId(0), violationId(0)]);
  for (const shop of shops) {
    assert.equal(await page.getByRole('row').filter({hasText: shop.name}).filter({hasText: '模拟违规'}).count(), 1);
  }
  await backToWebsiteHome(page);
  report.checks.push('88: the 30-day and 3-day links show three and two appealable records from the two simulated shops');
}

async function checkWebsiteReviews(page, scenario) {
  await page.locator('[data-ops-pending=reviews]').click();
  await page.waitForURL(origin + '/tk/health?unreplied=1');
  await page.reload();
  const row = page.getByRole('row').filter({hasText: '模拟 A 店'});
  await row.locator('[data-ops-health]').click();
  const health = page.locator('dialog[open]').filter({has: page.locator('[data-ops-reviews]')});
  await health.getByText('最近差评').first().waitFor();
  await health.locator('[data-ops-reviews]').click();
  const reviews = page.locator('dialog[open]').filter({has: page.locator('[data-review-tab=unreplied]')});
  await reviews.locator('[data-review-tab=unreplied]').click();
  await reviews.getByText('2 星差评').first().waitFor();
  await reviews.getByText('模拟 A 店差评详情', {exact: true}).waitFor();
  assert.equal(await reviews.getByText('模拟 B 店差评详情', {exact: true}).count(), 0);
  await page.keyboard.press('Escape');
  await reviews.waitFor({state: 'hidden'});
  await health.waitFor();
  await page.keyboard.press('Escape');
  await health.waitFor({state: 'hidden'});
  for (const path of ['/tk/intro','/tk/shops']) {
    const document = await page.goto(origin + path);
    assert.equal(document.status(), 200);
    const current = page.locator('nav [aria-current="page"][href="' + path + '"]');
    await current.waitFor({state: 'attached'});
    if (path === '/tk/intro') {
      const expand = page.getByRole('button', {name: '展开完整菜单', exact: true});
      await expand.waitFor();
      assert.equal(await current.isVisible(), false);
      await expand.click();
      await page.locator('[data-intro-menu][aria-expanded="true"]').waitFor();
    }
    const closedGroup = page.locator('nav details:not([open])').filter({has:page.locator('[aria-current="page"]')});
    if (await closedGroup.count()) await closedGroup.locator('summary').click();
    await current.waitFor();
    if (path === '/tk/intro') {
      const shops = page.locator('nav a[href="/tk/shops"]');
      const group = page.locator('nav details:not([open])').filter({has:page.locator('a[href="/tk/shops"]')});
      if (await group.count()) await group.locator('summary').click();
      await shops.click();
      await page.waitForURL(origin + '/tk/shops');
      await page.locator('nav [aria-current="page"][href="/tk/shops"]').waitFor({state: 'attached'});
    }
  }
  await backToWebsiteHome(page);
  report.checks.push('89, 91, 93: ' + scenario + ' — refreshing preserves the filter, nested dialogs return correctly and direct links open the guide and shops');
}
