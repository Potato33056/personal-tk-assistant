import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {chromium, testChromeExecutable} from '../tests/browser-runtime.mjs';
import {createOperationsService} from './server.mjs';

// This is the Xinggui first-phase menu, independent of the application's route
// registry. A website session proves no third-party role or edition rights.
const menu = [
  ['/tk','数据大盘'], ['/tk/intro','功能介绍'], ['/tk/shops','店铺管理'],
  ['/tk/health','健康与评价'], ['/tk/violations','违规记录']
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
  // Run the actual shell, scripts and authenticated API in memory. No listener,
  // persistent profile, remote requests, or mock copy of the server's route list.
  await context.route('**/*',async route => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const read = method === 'GET' && (!url.pathname.startsWith('/api/') || request.url() === overview);
    if (url.origin !== origin || !(read || method === 'POST' && url.pathname === '/api/v1/login')) {
      errors.push(method + ' ' + url.pathname);
      return route.abort();
    }
    if (url.pathname === '/favicon.ico') return route.fulfill({status:204});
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
    const links = await nav.locator('a').evaluateAll(nodes => nodes.map(a=>[a.getAttribute('href'),a.textContent.trim()]));
    assert.deepEqual(links,menu);
    assert.deepEqual(await nav.locator('small').allTextContents(),['店铺','风控']);
    assert.equal(await nav.locator('[aria-current="page"]').getAttribute('href'),path);
    assert.equal(await nav.locator('button,[role=menuitem]').count(),0);
    assert.equal(await workspace.locator('.web-title h2').innerText(),new Map(menu).get(path));
    assert.equal(await login.isVisible(),false);
  }

  await t.test('all five direct entries show login alone before a session exists',async () => {
    for (const [path] of menu) {
      await direct(path,401);
      await signedOut();
    }
  });
  await t.test('sign-in retains the deep link and each direct page marks only its own menu entry',async () => {
    await login.locator('[name=username]').fill(account.username);
    await login.locator('[name=password]').fill(account.password);
    await login.getByRole('button').click();
    await checkMenu('/tk/violations');
    for (const [path] of menu) {
      await direct(path,200);
      await checkMenu(path);
      await page.locator('[data-demo-toggle]').click();
      await checkMenu(path);
      assert.equal(await page.locator('[data-ops-shop]').count(),0);
    }
  });
  await t.test('the shop menu exposes just the two scoped links and disappears on a session expiry response',async () => {
    await direct('/tk/shops',200);
    const shop = page.locator('[data-ops-shop]').first();
    const key = await shop.getAttribute('data-ops-shop');
    await shop.click();
    const dialog = page.getByRole('dialog');
    const links = await dialog.locator('a').evaluateAll(nodes=>nodes.map(a=>[a.textContent.trim(),a.getAttribute('href')]));
    const query = '?' + new URLSearchParams({shop:key});
    assert.deepEqual(links,[['违规记录','/tk/violations'+query],['健康分与差评','/tk/health'+query]]);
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
  assert.deepEqual(errors,[]);
});
