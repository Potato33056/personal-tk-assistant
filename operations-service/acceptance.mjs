import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {chromium} from 'playwright-core';
import {createOperationsService} from './server.mjs';
import {HEALTH_SYNC_INTERVAL} from '../src/operations-model.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const reports = path.join(root, 'reports');
await fs.mkdir(reports, {recursive: true});
const directory = await fs.mkdtemp(path.join(reports, 'operations-phase1-'));
const extensionDir = path.join(directory, 'extension');
const executablePath = process.env.TK_TEST_CHROME || path.join(reports, 'tooling', 'chrome-win64', 'chrome.exe');
const password = 'fixture-password-not-a-live-account';
const shops = [
  {id: '9007199254740993123', region: 'US', name: '模拟 A 店', host: 'seller-us.tiktok.com'},
  {id: '9007199254740993124', region: 'TH', name: '模拟 B 店', host: 'seller-th.tiktok.com'}
];
const browsers = [];
const remoteDevice = process.argv.find(arg => /^--device=[AB]$/.test(arg))?.at(-1);
const report = {directory, mode: remoteDevice ? 'isolated browser on acceptance device ' + remoteDevice : 'two local isolated Chrome profiles', syntheticSellerPages: true, checks: []};
let origin, db, server;
let clock = Date.now();
const requests = [];
if (remoteDevice) {
  origin = new URL(process.env.XINGGUI_ACCEPTANCE_ORIGIN).origin;
  const health = await fetch(origin + '/api/health', {redirect: 'error'}).then(response => response.json());
  if (health.fixtures !== true || !process.env.XINGGUI_ACCEPTANCE_PAIR_CODE) throw new Error('请配置独立验收服务的地址和一次性配对码。');
} else {
  const reserve = net.createServer();
  await new Promise(resolve => reserve.listen(0, '127.0.0.1', resolve));
  const port = reserve.address().port;
  await new Promise(resolve => reserve.close(resolve));
  origin = 'http://127.0.0.1:' + port;
  db = new PGlite(path.join(directory, 'database'));
  server = await createOperationsService({db, webOrigin: origin, username: 'fixture', password, now: () => clock, fixtureMode: true});
  server.on('request', (req, res) => {
    const route = new URL(req.url, origin).pathname;
    if (route.startsWith('/api/v1/device/')) res.once('finish', () => requests.push([route, res.statusCode]));
  });
  await new Promise((resolve, reject) => {server.once('error', reject); server.listen(port, '127.0.0.1', resolve);});
}
report.service = origin;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let cookie;
async function service(route, input) {
  const result = await fetch(origin + '/api/v1/' + route, {headers: {
    ...(cookie ? {Cookie: cookie} : {}), ...(input ? {'Content-Type': 'application/json', Origin: origin} : {})
  }, ...(input ? {method: 'POST', body: JSON.stringify(input)} : {})});
  if (route === 'login' && result.ok) cookie = result.headers.get('set-cookie').split(';')[0];
  const value = await result.json();
  if (!result.ok) throw new Error(value.error);
  return value;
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
async function device(shop, index) {
  const context = await chromium.launchPersistentContext(path.join(directory, 'profile-' + index), {
    executablePath, headless: true, ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--disable-background-networking', '--host-resolver-rules=MAP *.tiktok.com ~NOTFOUND',
      '--disable-extensions-except=' + extensionDir, '--load-extension=' + extensionDir,
      '--enable-unsafe-extension-debugging']
  });
  browsers.push(context);
  const state = {reads: 0, failReviews: false};
  await context.route('https://**/*', route => route.abort());
  await context.route('https://' + shop.host + '/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/product/manage') return route.fulfill({contentType: 'text/html', body: '<main>星轨隔离模拟商家页</main>'});
    if (url.pathname.includes('/violation/records')) {
      state.reads++;
      const records = Array.from({length: index + 1}, (_, n) => ({
        record_id: '7711223344556677' + n, create_time: Math.floor(Date.now() / 1000),
        static_expression: {type: '模拟违规', reason: shop.name + '违规详情'},
        state: {appeal_state: {can_appeal: true, appeal_deadline: Math.floor((Date.now() + (n + 3) * 86400000) / 1000)}}
      }));
      return route.fulfill({json: {code: 0, data: {total: records.length, records}}});
    }
    if (url.pathname === '/api/v1/account/ahr/score') return route.fulfill({json: {code: 0, data: {score: 200 + index}}});
    if (url.pathname === '/api/v1/review/biz_backend/list') return route.fulfill(state.failReviews
      ? {status: 500, json: {code: 500}}
      : {json: {code: 0, data: {total: 1, list: [{main_review_id: '7755443322110099', star_level: 2,
        review_time: Date.now() - 3600000, review_text: shop.name + '差评详情'}]}}});
    if (url.pathname.includes('/negative/review/stats')) return route.fulfill({json: {code: 0, data: {segments: []}}});
    return route.abort();
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', {timeout: 8000});
  await worker.evaluate(async ({shop, origin}) => {
    const fetchLocal = self.fetch.bind(self);
    self.fetch = async (address, options) => {
      const url = new URL(address);
      if (url.origin === origin) return fetchLocal(address, options);
      if (url.hostname === shop.host && url.pathname === '/api/v3/seller/common/get') {
        return Response.json({code: 0, data: {seller: {seller_id: shop.id, shop_name: shop.name, shop_region: shop.region, seller_type: 2}}});
      }
      throw Error('已阻断非模拟网络请求。');
    };
    await chrome.storage.local.set({preferences: {view: 'operations'}});
  }, {shop, origin});
  const seller = await context.newPage();
  seller.on('pageerror', error => (report.pageErrors ??= []).push(error.message));
  await seller.goto('https://' + shop.host + '/product/manage');
  const openPanel = async () => {
    await seller.bringToFront();
    await seller.locator('#tk-personal-page-root [data-open-main]').click();
    const frame = seller.frameLocator('iframe[src*="app.html"]');
    await frame.getByRole('heading', {name: 'TK运营中心'}).waitFor();
    return frame;
  };
  let frame = await openPanel();
  const code = remoteDevice ? process.env.XINGGUI_ACCEPTANCE_PAIR_CODE : (await service('pairings', {})).code;
  await frame.getByLabel('运营中心地址').fill(origin);
  await frame.getByLabel('设备名称').fill('验收设备 ' + index);
  await frame.getByLabel('配对码').fill(code);
  await frame.getByRole('button', {name: '连接设备'}).click();
  await frame.getByRole('button', {name: '绑定当前店铺'}).click();
  await frame.getByRole('button', {name: '确认绑定'}).click();
  await frame.getByRole('status').filter({hasText: '已绑定'}).waitFor();
  return {context, seller, openPanel, get frame() {return frame;}, state, async reload() {await seller.reload();frame = null;}};
}

try {
  await prepareExtension();
  if (remoteDevice) {
    const index = remoteDevice === 'A' ? 0 : 1;
    const station = await device(shops[index], index);
    const enable = station.frame.getByRole('button', {name: '开启店铺健康统计'});
    if (await enable.count()) await enable.click();
    const row = station.frame.getByRole('row').filter({hasText: shops[index].name});
    await row.getByRole('cell', {name: String(200 + index), exact: true}).waitFor();
    assert.ok(station.state.reads > 0);
    await station.seller.screenshot({path: path.join(directory, 'device.png')});
    report.checks.push('this device paired and bound a synthetic shop and started automatic synchronization');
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
  if (server) await new Promise(resolve => server.close(resolve));
  await db?.close();
}

async function acceptance() {
  await service('login', {username: 'fixture', password});
  const a = await device(shops[0], 0);
  assert.equal(a.state.reads, 0);
  await a.frame.getByRole('button', {name: '开启店铺健康统计'}).click();
  await until(async () => (await service('overview')).shops[0]?.snapshot.violations?.observedAt);
  const b = await device(shops[1], 1);
  await until(async () => (await service('overview')).shops.length === 2 &&
    (await service('overview')).shops.every(shop => shop.snapshot.reviews?.observedAt));
  report.checks.push('two paired devices bind only their current shops and share both snapshots');
  const webpage = await a.context.newPage();
  await webpage.goto(origin);
  await webpage.getByLabel('星轨账号').fill('fixture');
  await webpage.getByLabel('密码').fill(password);
  await webpage.getByRole('button', {name: '登录'}).click();
  await webpage.getByRole('button', {name: '临期申诉 3'}).click();
  const bViolation = webpage.getByRole('row').filter({hasText: '模拟 B 店'}).filter({hasText: '模拟违规'}).first();
  await bViolation.getByRole('button', {name: '查看详情'}).click();
  await webpage.getByText('模拟 B 店违规详情', {exact: true}).waitFor();
  await webpage.getByRole('button', {name: '未回复差评 2'}).click();
  await webpage.getByRole('row').filter({hasText: '模拟 A 店'}).filter({hasText: '2 星差评'}).getByRole('button', {name: '查看详情'}).click();
  await webpage.getByText('模拟 A 店差评详情', {exact: true}).waitFor();
  report.checks.push('combined dashboard links to the correct shop even with identical record IDs');
  const aReads = a.state.reads;
  await a.reload();
  await delay(1000);
  assert.equal(a.state.reads, aReads);
  clock += HEALTH_SYNC_INTERVAL + 1000;
  await a.reload();
  await until(() => a.state.reads > aReads);
  const fresh = await until(async () => (await service('overview')).shops.find(shop => shop.sellerId === shops[0].id && shop.snapshot.violations.attemptedAt === clock));
  report.checks.push('opening a bound seller page triggers eligible auto sync; the interval skips duplicates');
  const panel = await a.openPanel();
  await panel.getByRole('button', {name: '模拟 B 店 · TH'}).click();
  a.state.failReviews = true;
  const oldReview = fresh.snapshot.reviews.observedAt;
  clock += 1000;
  const syncButton = panel.getByRole('button', {name: '同步当前店铺'});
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
  const intact = (await service('overview')).shops.find(shop => shop.sellerId === shops[1].id);
  assert.equal(intact.snapshot.reviews.attempt, 'complete');
  report.checks.push('manual sync bypasses the interval and preserves the previous reviews on one-side failure');
  await panel.getByRole('button', {name: '绑定当前店铺'}).click();
  await panel.getByRole('button', {name: '确认绑定'}).click();
  await panel.getByRole('status').filter({hasText: '已绑定'}).waitFor();
  assert.equal((await service('overview')).shops.length, 2);
  report.checks.push('binding the same shop again preserves the two-shop inventory');
  a.state.failReviews = false;
  clock += HEALTH_SYNC_INTERVAL + 1000;
  await service('login', {username: 'fixture', password});
  const alarmWorker = a.context.serviceWorkers()[0];
  await alarmWorker.evaluate(() => chrome.alarms.create('operations-health-sync', {when: Date.now() + 500}));
  await until(async () => (await service('overview')).shops.some(shop =>
    shop.sellerId === shops[0].id && shop.snapshot.reviews.attemptedAt === clock && shop.snapshot.reviews.attempt === 'complete'));
  report.checks.push('a browser alarm checks the currently observed shop after the interval');
  await a.seller.close();
  await b.seller.close();
  await webpage.bringToFront();
  await webpage.reload();
  await webpage.getByLabel('星轨账号').fill('fixture');
  await webpage.getByLabel('密码').fill(password);
  await webpage.getByRole('button', {name: '登录'}).click();
  await webpage.getByRole('button', {name: '临期申诉 3'}).waitFor();
  await webpage.getByRole('button', {name: '未回复差评 2'}).click();
  await webpage.getByRole('row').filter({hasText: '模拟 A 店'}).filter({hasText: '2 星差评'}).getByRole('button', {name: '查看详情'}).click();
  await webpage.getByText('模拟 A 店差评详情', {exact: true}).waitFor();
  report.checks.push('closing both merchant pages leaves the saved dashboard records available');
  await webpage.screenshot({path: path.join(directory, 'dashboard.png')});
  report.passed = true;
}
