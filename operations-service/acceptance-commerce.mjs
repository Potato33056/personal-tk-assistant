// Local-only paired test. No profile, data directory or service URL is accepted.
// --natural adds real 5/15/30/60 minute failure recovery, 15 h metrics and
// 20 h catalog checks. No clock is replaced, and no write is replayed.
// --natural --metrics-only ends after the seven groups refresh at 15 h.
// It verifies the unchanged catalog and does not certify the 20 h upload.
// --badges selects a separate two-site run. Add --natural for its 15 min
// post-upload and 1 h regular cache windows, without starting a 20 h test.
// --limits isolates a deposit flow limit vs a statement limit. --natural
// waits one hour before the previously blocked metrics can be read again.
// --limit-race also saves a newer observation through a second device before
// the browser receives its simulated 429.
// --limit-refresh opens a newer first page in the same browser during the 429.
// --partial tests the legacy product-triggered protocol with first failures,
// payment-only success and earlier records from a second device.
// --silent uses the real 60s timer and the local-only product provider.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {createOperationsService} from './server.mjs';
import {chromium, testChromeExecutable} from '../tests/browser-runtime.mjs';
import {sites, catalog, merchantResponse, installCommerceTransport, merchantHosts} from '../tests/operations-commerce-seller.mjs';
import {checkCommerceWebsite} from '../tests/operations-commerce-website.mjs';
import {badgeSellerHTML, checkCommerceBadges} from '../tests/operations-commerce-badges.mjs';
import {checkCommerceLimits} from '../tests/operations-commerce-limits.mjs';
import {checkCommercePartial} from '../tests/operations-commerce-partial.mjs';
import {checkDepositMarkers} from '../tests/operations-commerce-markers.mjs';

const natural = process.argv.includes('--natural');
const metricsOnly = process.argv.includes('--metrics-only');
const badges = process.argv.includes('--badges');
const race = process.argv.includes('--limit-race');
const refresh = process.argv.includes('--limit-refresh');
const limits = race || refresh || process.argv.includes('--limits');
const partial = process.argv.includes('--partial');
const crossMinute=process.argv.includes('--marker-minute');
const markers=process.argv.includes('--markers')||crossMinute;
const silent=process.argv.includes('--silent');
assert.ok(process.argv.slice(2).every(arg=>['--natural','--metrics-only','--badges','--limits','--limit-race','--limit-refresh','--partial','--markers','--marker-minute','--silent'].includes(arg))&&
  [race,refresh,process.argv.includes('--limits')].filter(Boolean).length<=1&&
  [badges,limits,partial,markers,metricsOnly,silent].filter(Boolean).length<=1&&!((partial||markers||silent)&&natural)&&
  (!metricsOnly||natural),
  'Use one paired scenario at a time');
const minute = 60_000;
const hour = 60 * minute;
const root = fileURLToPath(new URL('../', import.meta.url));
const reports = path.join(root, 'reports');
await fs.mkdir(reports, {recursive:true});
const directory = await fs.mkdtemp(path.join(reports, 'operations-commerce-'));
const output = path.join(directory, 'result.json');
const account = {username:'isolated-commerce', password:randomUUID()};
const groups = ['identity','sps','growth','deposit','funds','health','violations'];
const report = {mode:(metricsOnly ? 'metrics-only-' : badges ? 'badges-' : limits ? 'limits-' : partial ? 'partial-' : markers?'markers-':'')+(natural ? 'natural' : 'paired'), started:Date.now(), checks:[], reads:[], calls:[], errors:[]};
console.log(output);
const db = new PGlite();
let origin, service, context, control;
async function checkpoint(message) {
  report.checks.push({at:Date.now(), message});
  console.log(new Date().toISOString(), message);
  await fs.writeFile(output, JSON.stringify(report,null,2));
}
async function until(predicate, label, timeout = 45_000) {
  const end = Date.now()+timeout;
  while (Date.now() < end) {
    assert.deepEqual(report.errors, []);
    const result = await predicate();
    if (result) return result;
    await wait(180);
  }
  throw new Error('Timed out: ' + label);
}
const sleepTo = async at => {
  while (Date.now() < at) await wait(Math.min(15 * minute, at - Date.now()));
};
async function merchant(site, url, method, body) {
  const entry = {at:Date.now(), region:site.region, path:url.pathname};
  report.reads.push(entry);
  try {
    const data = merchantResponse(site, url, method, body);
    const simulated = partial && site.errors?.[url.pathname] || (limits && site.limitedPath===url.pathname ? 429 : null);
    if (simulated) {
      entry.status = simulated;
      if (site.onLimit) await site.onLimit();
      return {code:simulated, data:null};
    }
    if (!data) entry.failed = true;
    return {code:data ? 0 : 500, data};
  } catch (error) {
    report.errors.push(error.message);
    return {code:400, data:null};
  }
}
const listener = createServer(async (req,res) => {
  if (!service) {res.writeHead(503); res.end(); return;}
  const url = new URL(req.url, origin);
  const match = /^\/__merchant\/(US|TH)(\/.*)$/.exec(url.pathname);
  if (match) {
    const site = sites.find(s => s.region === match[1]);
    url.pathname = match[2];
    let body = '';
    for await (const chunk of req) body += chunk;
    const json = await merchant(site,url,req.method,body);
    res.writeHead(json.code || 200, {'Content-Type':'application/json','Cache-Control':'no-store'});
    return res.end(JSON.stringify(json));
  }
  if (url.pathname.startsWith('/api/v1/')) res.once('finish', () => report.calls.push({
    at:Date.now(), path:url.pathname.slice(8), status:res.statusCode
  }));
  service.emit('request', req,res);
});

async function setup() {
  await new Promise((resolve,reject) => listener.once('error',reject).listen(0,'127.0.0.1',resolve));
  origin = 'http://127.0.0.1:' + listener.address().port;
  // Only short isolated tests enable fixture-only actions.
  service = await createOperationsService({db, webOrigin:origin, ...account,fixtureMode:(badges||markers)&&!natural});
  const post = async (route, body, credential) => {
    const response = await fetch(origin + '/api/v1/device/' + route, {
      method:'POST', redirect:'error', body:JSON.stringify(body), headers:{
        'Content-Type':'application/json', Origin:origin, ...(credential ? {Authorization:'Bearer '+credential} : {})
      }
    });
    assert.equal(response.status,200,route);
    return response.json();
  };
  const {credential} = await post('login',account);
  for (const {name, sellerId, region, origin:merchantOrigin, bindingKey} of sites) {
    await post('shops/bind', {shop:{name,sellerId,region,origin:merchantOrigin,bindingKey}}, credential);
  }
  await post('logout',{},credential);
  const dir = path.join(directory, 'extension');
  await fs.cp(path.join(root,'src'),dir,{recursive:true});
  await fs.copyFile(path.join(root,'CHANGELOG.md'),path.join(dir,'CHANGELOG.md'));
  const file = path.join(dir,'manifest.json');
  const manifest = JSON.parse(await fs.readFile(file,'utf8'));
  manifest.name = '星轨 · 本机商品和资金模拟';
  manifest.host_permissions.push('http://127.0.0.1/*');
  const options = JSON.stringify({origin,hosts:merchantHosts});
  await fs.writeFile(path.join(dir,'fixture-transport.js'),'('+installCommerceTransport.toString()+')('+options+');\n');
  await fs.writeFile(path.join(dir,'fixture-worker.js'),"import './fixture-transport.js';\nimport './background.js';\n");
  manifest.background.service_worker = 'fixture-worker.js';
  await fs.writeFile(file,JSON.stringify(manifest));
  context = await chromium.launchPersistentContext('',{
    executablePath:testChromeExecutable(reports), headless:true, ignoreDefaultArgs:['--disable-extensions'],
    args:['--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--disable-extensions-except='+dir,'--load-extension='+dir,'--enable-unsafe-extension-debugging']
  });
  context.setDefaultTimeout(18_000);
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin || url.protocol === 'chrome-extension:') return route.continue();
    const site = sites.find(s => url.origin === s.origin || url.origin === s.pageOrigin);
    if (!site) {report.errors.push('Unexpected origin'); return route.abort();}
    if (url.pathname === '/favicon.ico') return route.fulfill({status:204});
    if (url.pathname === '/product/manage') return route.fulfill({contentType:'text/html',
      body:badges ? badgeSellerHTML(site) : '<main>本机模拟商品管理</main>'});
    const json = await merchant(site,url,request.method(),request.postData());
    return route.fulfill({status:json.code || 200,json,
      headers:{'access-control-allow-origin':site.pageOrigin,'access-control-allow-credentials':'true'}});
  });
  context.on('weberror', e => report.errors.push(e.error().message));
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  control = await context.newPage();
  await control.goto(new URL('app.html?view=account',worker.url()).href);
  const login = await control.evaluate(input => chrome.runtime.sendMessage(input), {
    type:'OPERATIONS_LOGIN',accountOrigin:origin,accountUsername:account.username,origin,...account
  });
  assert.equal(login?.ok,true,login?.error);
  return post;
}
async function clocks(site) {
  return control.evaluate(id => chrome.storage.local.get(null).then(data => {
    const find = prefix => Object.entries(data).find(([key]) => key.startsWith(prefix) && key.includes(id))?.[1];
    return {metrics:find('operationsShopMetrics:'), product:find('operationsProductSync:')?.until};
  }), site.sellerId);
}
async function saved(site) {
  const {rows:[row]} = await db.query(`SELECT s.summary, s.summary_request->'groups' AS written,
    s.summary_request->>'sequence' AS seq, r.completed_at, r.mode,
    (SELECT json_agg(item ORDER BY product_id) FROM operations_products p WHERE p.shop_key=s.shop_key AND NOT p.removed) AS items
    FROM operations_shops s LEFT JOIN operations_product_runs r USING (shop_key) WHERE s.seller_id=$1`, [site.sellerId]);
  assert.doesNotMatch(JSON.stringify(row), /PRIVATE|900719925474099680[12]|base_region|ubo_region/);
  return row;
}
const actions = (start, name) => report.calls.slice(start).filter(call => call.path === 'device/' + name);
async function openSeller(site) {
  const page = await context.newPage();
  await page.goto(site.pageOrigin + '/product/manage');
  await page.evaluate(async ({origin,sellerId,region}) => {
    await fetch(origin+'/api/v1/product/local/products/list?oec_seller_id=' + sellerId + '&aid=6556&fp=PRIVATE',
      {headers:{'x-tt-oec-region':region,'agw-js-conv':'str'}});
  }, {origin:site.origin,sellerId:site.sellerId,region:site.region});
  await page.locator('#tk-personal-page-root [data-open-main]').click();
  await page.frameLocator('iframe[src*="app.html"]').locator('main').waitFor();
  return page;
}
async function read(site, due, catalogMode = '') {
  const before = await saved(site);
  const calls = report.calls.length;
  const start = Date.now();
  const page = await openSeller(site);
  await until(async () => {
    const row = await saved(site);
    if (!row.seq || row.seq === before.seq || row.written.length < 1 + due.length) return false;
    const {metrics, product} = await clocks(site);
    if (!due.every(group => metrics?.[group]?.successAt >= start || metrics?.[group]?.retryAt > start)) return false;
    return !catalogMode || (row.completed_at > (before.completed_at || 0) && product >= start + 20*hour);
  }, 'product list and service ' + site.region);
  await wait(1200);
  const row = await saved(site);
  const timing = await clocks(site);
  assert.deepEqual(row.written, ['count',...due]);
  assert.equal(actions(calls, 'summary/start').length, 1);
  assert.equal(actions(calls, 'summary/finish').length, 1+due.length);
  assert.equal(actions(calls, 'products/complete').length, catalogMode ? 1 : 0);
  assert.equal(row.summary.count.value.count, catalog(site).length);
  if (due.length) {
    const stamps = due.map(key => row.summary[key].failedAt || row.summary[key].observedAt);
    assert.ok(stamps.every(t => t >= start && t <= Date.now()));
    assert.equal(new Set(stamps).size,1);
  }
  // A first visit may be interrupted before later groups have ever been read.
  for (const key of groups.filter(group => !due.includes(group))) assert.deepEqual(row.summary[key], before.summary?.[key]);
  if (catalogMode) {
    assert.equal(row.mode,catalogMode);
    assert.deepEqual(row.items.map(p => [p.product_id,p.title]),catalog(site).map(p => [p.product_id,p.product_name]));
    assert.ok(timing.product >= Number(row.completed_at) + 20*hour);
  } else {
    assert.deepEqual(row.items,before.items);
    assert.equal(row.completed_at,before.completed_at);
  }
  await page.close();
  await checkpoint(site.region+' '+row.written.join(',')+(catalogMode?' + '+catalogMode+' catalog':''));
  return {row, timing, start};
}

async function verifyInitial() {
  const initial = {};
  for (const site of sites) {
    site.failSps = natural && site.region === 'US';
    const {row, timing} = await read(site, groups, 'full');
    const {identity, sps, growth, deposit, funds, health, violations} = row.summary;
    assert.equal(identity.value.shop_code, site.region+'-SHOP');
    if (site.failSps) assert.ok(sps.failedAt && !sps.value);
    else assert.equal(sps.value.sps_score,site.sps);
    assert.equal(growth.value.order_limit,site.region === 'US' ? 0 : 30);
    assert.equal(deposit.value.deposit_balance,site.balance + '00');
    assert.equal(deposit.value.deposit_currency,site.currency);
    assert.deepEqual(deposit.value.deposit_flows.map(flow => flow.flow_id), ['fl-5','fl-2']);
    assert.equal(deposit.value.deposit_refunds[0].refund_id,'rf-1');
    assert.equal(funds.value.funds.statement.adjustment_amount,'-5.0000');
    assert.equal(funds.value.funds.payouts[0].amount,site.payout + '00');
    assert.equal(health.value.health_score,site.score);
    assert.deepEqual(violations.value.review_cases,[]);
    initial[site.region] = timing;
  }
  report.initial = initial;
  await read(sites[0], []);
  await checkpoint('Two sites shared IDs without mixing funds or products. Reopening refreshed only the count.');
  return initial;
}

async function naturalChecks(initial) {
  const [th,us] = sites;
  report.retries = [];
  let previous = initial.US.metrics.sps;
  for (const [i,minutes] of [5,15,30,60].entries()) {
    const expected = previous.retryAt;
    assert.equal(previous.fails,i+1);
    const failed = (await saved(us)).summary.sps.failedAt;
    assert.ok(expected >= failed+minutes*minute && expected < failed+(minutes+1)*minute);
    report.retries.push({failed,minutes,expected});
    const prior = report.reads.filter(r => r.region === 'US' && r.path.endsWith('score-overview')).length;
    await read(us,[]);
    assert.equal(report.reads.filter(r => r.region === 'US' && r.path.endsWith('score-overview')).length, prior);
    await checkpoint('SPS attempt '+(i+1)+' backed off '+minutes+' minutes. An immediate first-page read did not retry it.');
    await sleepTo(expected + 2000);
    us.failSps = i < 3;
    const {row,timing,start} = await read(us,['sps']);
    assert.ok(start >= expected);
    const attempts = report.reads.filter(r => r.region === 'US' && r.path.endsWith('score-overview'));
    assert.equal(attempts.length,prior+1);
    assert.ok(attempts.at(-1).at >= expected);
    previous = timing.metrics.sps;
    if (!us.failSps) {
      assert.equal(row.summary.sps.value.sps_score, us.sps);
      assert.equal(row.summary.sps.failedAt, undefined);
      assert.ok(previous.successAt >= expected && !previous.retryAt && !previous.fails);
    }
  }
  const metricDue = groups.map(key => initial.TH.metrics[key].successAt + 15*hour);
  await checkpoint('All four real retry windows elapsed. Only the failed group retried, then recovered.');
  await sleepTo(Math.min(...metricDue)-minute);
  const original = await read(th,[]);
  assert.ok(original.start < Math.min(...metricDue));
  const unchanged = await saved(us);
  th.balance = '227.82';
  th.revision = 10;
  await sleepTo(Math.max(...metricDue)+3000);
  const fresh = await read(th,groups);
  assert.ok(fresh.start >= Math.max(...metricDue));
  assert.equal(fresh.row.summary.deposit.value.deposit_balance,'227.8200');
  assert.deepEqual(await saved(us),unchanged);
  assert.equal(fresh.timing.product,initial.TH.product);
  report.afterMetrics = fresh.timing;
  await checkpoint('15h: all seven TH groups refreshed on the first page. The catalog and US were untouched.');
  if (metricsOnly) {
    const repeat = await read(th,[]);
    assert.deepEqual(repeat.timing,fresh.timing);
    assert.deepEqual(await saved(us),unchanged);
    await checkpoint('15h: reopening refreshed only the count. This run excludes the 20h catalog window.');
    return;
  }
  await sleepTo(initial.TH.product-minute);
  const early = await read(th,[]);
  assert.ok(early.start < initial.TH.product);
  await sleepTo(initial.TH.product+3000);
  const updated = await read(th,[], 'incremental');
  assert.ok(updated.start >= initial.TH.product);
  assert.deepEqual(updated.timing.metrics, fresh.timing.metrics);
  assert.deepEqual(await saved(us),unchanged);
  assert.ok(updated.row.items[0].title.endsWith('更新'));
  await read(th,[]);
  report.afterCatalog = updated.timing;
  await checkpoint('20h: incremental product update from a full seller read changed only TH. No duplicate upload on reopening.');
}

try {
  const post = await setup();
  if (silent) {
    report.mode='silent-paired';
    const {checkCommerceSilent}=await import('../tests/operations-commerce-silent.mjs');
    await checkCommerceSilent({control,context,origin,checkpoint,report,actions,db,saved});
  } else if (badges) {
    await checkCommerceBadges({account,actions,checkpoint,context,control,db,directory,groups,natural,
      origin,post,read,report,saved,sleepTo});
  } else if (limits) {
    if (race || refresh) report.mode = (race ? 'limit-race-' : 'limit-refresh-') + (natural ? 'natural' : 'paired');
    await checkCommerceLimits({account,actions,checkpoint,clocks,groups,natural,openSeller,post,race,refresh,read,report,saved,sleepTo,until});
  } else if (partial) {
    await checkCommercePartial({account,checkpoint,context,directory,groups,origin,post,read,report,saved});
  } else if (natural) await naturalChecks(await verifyInitial());
  else {
    await verifyInitial();
    const start = report.reads.length;
    const snapshots = await Promise.all(sites.map(saved));
    if(markers)await checkDepositMarkers({context,origin,account,directory,checkpoint,report,crossMinute});
    else await checkCommerceWebsite({context,origin,account,directory,checkpoint});
    assert.equal(report.reads.length,start);
    assert.deepEqual(await Promise.all(sites.map(saved)),snapshots);
  }
  assert.deepEqual(report.errors,[]);
  report.passed = true;
} catch (error) {
  report.error = error.stack;
  process.exitCode = 1;
  console.error(error.message);
} finally {
  report.finished = Date.now();
  await fs.writeFile(output,JSON.stringify(report,null,2));
  await context?.close();
  listener.closeAllConnections();
  await new Promise(resolve => listener.close(resolve));
  await db.close();
}
