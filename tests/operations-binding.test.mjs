import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {Readable} from 'node:stream';
import test from 'node:test';
import {createOperationsBridge} from '../src/operations-bridge.js';
import {HEALTH_SYNC_INTERVAL, operationsShopKey} from '../src/operations-model.js';
import {readMerchantIdentity} from '../src/product-adapter.js';

const globalId = '9007199254740993378';
const sellerId = '9007199254740993379';
const merchant = 'https://seller-us.tiktok.com';

test('operations identity classifies seller verification, permission and throttling without an operations status', async t => {
  let response;
  t.mock.method(globalThis, 'fetch', async () => response);
  for (const [fixture,flags,message] of [
    [new Response('', {status:401}), {merchantDenied:true,merchantStatus:401}, /HTTP 401/],
    [new Response('', {status:403}), {merchantDenied:true,merchantStatus:403}, /HTTP 403/],
    [new Response('', {status:429}), {rateLimited:true}, /HTTP 429/],
    [new Response('', {status:503}), {}, /HTTP 503/],
    [new Response('', {status:403,headers:{'bdturing-verify':'1'}}), {manualVerification:true}, /人工验证/],
    [new Response('', {headers:{'x-vc-bdturing-parameters':'1'}}), {manualVerification:true}, /人工验证/],
    [Response.json({code:'10000'}), {manualVerification:true}, /人工验证/],
    [Response.json({code:429}), {rateLimited:true}, /确认当前店铺/],
    [Response.json({code:1,message:'too many requests (private)'}), {rateLimited:true}, /确认当前店铺/]
  ]) {
    response = fixture;
    await assert.rejects(readMerchantIdentity(merchant, JSON.parse, {includeShopName:true}), error => {
      assert.match(error.message,message);
      assert.doesNotMatch(error.message,/private/);
      assert.deepEqual({...error},{productReadMessage:error.message,...flags});
      return true;
    });
  }
});

// Aurora v3.3.2 methods__background__klPCJ:474, useAuth__chance__9GbLs:272,
// shopHealth__background__TBfBl:227. The grant and the actual site have different keys.
test('operations identity grants use the global seller and its mapped region, not the open shop region', async t => {
  const global = {global_seller_id: globalId, base_region: 'GB', seller_map: [
    {seller_id: sellerId, region: 'US'}, {seller_id: globalId, region: 'MX'}
  ]};
  const data = {global_seller: global, seller: {seller_id: sellerId, shop_region: 'US', shop_status: 2}};
  t.mock.method(globalThis, 'fetch', async () => Response.json({code: 0, data}));
  const read = () => readMerchantIdentity(merchant, JSON.parse, {includeShopName: true});
  const us = await read();
  assert.equal(us.bindingKey, globalId + 'MX');
  assert.equal(us.sellerId, sellerId);
  assert.equal(us.shopStatus, 2);
  assert.equal(us.sellerType,undefined);
  Object.assign(data.seller,{region_code:'US'});
  assert.equal((await read()).local,true);
  assert.equal((await read()).sellerType,undefined);
  data.seller.seller_type='2';
  assert.equal((await read()).sellerType,2);
  data.seller.seller_type=1;
  assert.equal((await read()).sellerType,1);
  data.seller.shop_region = 'TH';
  data.seller.shop_status = '3';
  const th = await read();
  assert.equal(th.bindingKey, us.bindingKey);
  assert.equal(th.shopStatus, 3);
  assert.notEqual(operationsShopKey({...us, origin: merchant}), operationsShopKey({...th, origin: merchant}));
  global.seller_map.pop();
  data.seller.shop_status = 99;
  assert.equal((await read()).shopStatus, undefined);
  assert.equal((await read()).bindingKey, globalId + 'GB');
  delete global.base_region;
  assert.equal((await read()).bindingKey, globalId + '-DEFT');
  delete global.global_seller_id;
  assert.equal((await read()).bindingKey, '');
});

// The extension-only CI checkout does not install the standalone Windows service.
const serviceRequire = createRequire(new URL('../operations-service/package.json', import.meta.url));
function hasServiceDependencies() {
  try {
    serviceRequire.resolve('@electric-sql/pglite');
    serviceRequire.resolve('pg');
    return true;
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    return false;
  }
}

test('a shared seller grant keeps site snapshots, automatic clocks and ignore flags independent', {
  skip: !hasServiceDependencies() && 'Requires operations-service dependencies'
}, async t => {
  const {PGlite} = serviceRequire('@electric-sql/pglite');
  const {createOperationsService} = await import('../operations-service/server.mjs');
  const db = new PGlite();
  const account = {username: 'test', password: 'local-fixture-only'};
  let now = Date.UTC(2026, 11, 14);
  t.after(() => db.close());
  const origin = 'https://operations.invalid';
  const server = await createOperationsService({db, ...account, webOrigin: origin, now: () => now, fixtureMode: true});
  const parts = [];
  let dropReceipt = false, dropped = 0;
  // Use the real service handler and database without opening a network port.
  t.mock.method(globalThis, 'fetch', (url, init = {}) => new Promise(resolve => {
    const target = new URL(url);
    assert.equal(target.origin, origin);
    let body = init.body;
    if (target.pathname.endsWith('/sync/batch')) {
      assert.doesNotMatch(body, /user_name|raw_review|raw_record|basic_negative_review_rate|actionable_record_count/);
      parts.push(JSON.parse(body).part);
    }
    if (target.pathname.endsWith('/sync/finish')) {
      assert.doesNotMatch(body, /user_name|raw_review|raw_record|basic_negative_review_rate|actionable_record_count/);
      // A mismatched client may still send extra fields. Enforce the allowlist at both ends.
      const input = JSON.parse(body);
      Object.assign(input.snapshot, {basic_negative_review_rate: 0.1, actionable_record_count: 9});
      Object.assign(input.snapshot.reviews.records[0], {user_name: 'discard', raw_review: {buyer: 'discard'}});
      input.snapshot.reviews.records.push({review_id:'201', star_level:3, review_text:'local-only'});
      input.snapshot.violations.records[0].raw_record = {extra: 'discard'};
      body = JSON.stringify(input);
    }
    const req = Readable.from(body ? [Buffer.from(body)] : []);
    Object.assign(req, {url: target.pathname, method: init.method || 'GET', headers: Object.fromEntries(new Headers(init.headers))});
    let options;
    server.emit('request', req, {
      writeHead(status, headers) {options = {status, headers};},
      end(body) {
        if (dropReceipt && options.status === 200 && /\/sync\/(finish|batch)$/.test(target.pathname) &&
            JSON.parse(body).saved === true) {
          dropped++;
          resolve(Promise.reject(new DOMException('signal timed out','TimeoutError')));
          return;
        }
        resolve(new Response(body, options));
      }
    });
  }));
  const login = await fetch(origin + '/api/v1/device/login', {method: 'POST', body: JSON.stringify(account)});
  assert.equal(login.status, 200);
  const session = {origin, ...await login.json()};
  const us = {sellerId, region: 'US', origin: merchant, name: 'US shop', bindingKey: globalId + 'MX'};
  const th = {...us, region: 'TH', origin: 'https://seller-th.tiktok.com', name: 'TH shop'};
  let current = us, large = false;
  const reads = [];
  const page = () => ({frameId: 0, documentId: 'fixture', tab: {id: 1}, url: current.origin});
  const app = {url: 'https://extension.invalid/app.html', tab: {id: 1}};
  const local = {operationsAccountSession: session};
  const send = createOperationsBridge({
    now: () => now,
    chrome: {
      runtime: {getURL: () => app.url},
      webNavigation: {getFrame: async () => page()},
      storage: {
        local: {
          get: async key => ({[key]: local[key]}),
          set: async patch => Object.assign(local, patch),
          remove: async key => {delete local[key];}
        },
        session: {get: async () => ({}), set: async () => {}}
      }
    },
    isMerchant: url => url === current.origin,
    bindSeller: async () => ({shop: current, url: current.origin, assertPage() {}, assertCurrent() {}}),
    readHealth: async ({shop}) => {
      reads.push(shop.region);
      return {
        finishedAt: now,
        shop: {
          shop_status: shop === us ? 2 : 3,
          neutral_review_count: shop === us ? 0 : 5,
          positive_review_count: shop === us ? 8 : 0,
          basic_negative_review_rate: 0.1, actionable_record_count: 9,
          health_score: shop === us ? 0 : 190,
          recent_records: Array.from({length:large ? 400 : 1},(_,i)=>({
            record_id:String(i+100),reason:shop.region,raw_record:{extra:'discard'}
          })),
          recent_negative_reviews: [{review_id: '200', star_level: 1, review_text: shop.name,
            user_name: 'discard', raw_review: {buyer: 'discard'}}]
        },
        readStatus: {score: true, violations: {complete: true}, reviews: {complete: true}, stats: false}
      };
    }
  });
  const request = (type, input) => send({type, accountOrigin: origin, accountUsername: session.username, ...input}, app);
  const auto = () => send({type: 'OPERATIONS_AUTO'}, page());
  const status = async () => (await request('OPERATIONS_CURRENT_SHOP')).alreadyBound;
  const shops = async () => (await request('OPERATIONS_OVERVIEW')).shops;
  const scope = shop => ({key: operationsShopKey(shop), bindingKey: shop.bindingKey});
  const ignore = ignored => request('OPERATIONS_IGNORE', {keys: [operationsShopKey(us)], ignored});

  await request('OPERATIONS_HEALTH', {enabled: true});
  // Cancelling in the UI sends only the identity check. A later automatic check
  // must not create a shop, and confirming after switching tabs must fail.
  assert.equal(await status(), false);
  assert.equal((await auto()).skipped, 'unbound');
  current = th;
  await assert.rejects(request('OPERATIONS_BIND', scope(us)), /店铺已切换/);
  assert.deepEqual(await shops(), []);
  assert.deepEqual(reads, []);

  current = us;
  assert.equal((await request('OPERATIONS_BIND', scope(us))).sync.saved, true);
  assert.equal(await status(), true);
  assert.equal((await auto()).skipped, 'interval');
  current = th;
  assert.equal(await status(), true);
  assert.equal((await shops()).length, 1, 'checking authorization must not create a site');
  await request('OPERATIONS_HEALTH', {enabled: false});
  assert.equal((await auto()).skipped, 'disabled');
  assert.equal((await shops()).length, 1, 'a disabled check must not register the new site');
  assert.deepEqual(reads, ['US']);
  await request('OPERATIONS_HEALTH', {enabled: true});
  assert.equal((await auto()).saved, true);
  assert.equal((await auto()).skipped, 'interval');
  assert.deepEqual(reads, ['US', 'TH']);

  for (const bindingKey of [globalId + 'GB', '9007199254740993380MX', '']) {
    current = {...us, bindingKey};
    assert.equal(await status(), false);
    assert.equal((await auto()).skipped, 'unbound');
    assert.equal((await request('OPERATIONS_SYNC', scope(current))).skipped, 'unbound');
  }
  await assert.rejects(request('OPERATIONS_BIND', scope(us)), /店铺已切换/);
  await ignore(true);
  now += HEALTH_SYNC_INTERVAL;
  current = us;
  assert.equal((await auto()).skipped, 'ignored');
  assert.equal((await request('OPERATIONS_SYNC', scope(us))).skipped, 'ignored');
  current = th;
  assert.equal((await auto()).saved, true);
  const rows = await shops();
  assert.equal(rows.length, 2);
  for (const shop of [us, th]) {
    const row = rows.find(item => item.key === operationsShopKey(shop));
    assert.equal(row.ignored, shop === us);
    assert.equal(row.snapshot.shop_status, shop === us ? 2 : 3);
    assert.equal(row.snapshot.reviews.neutral_review_count, shop === us ? 0 : 5);
    assert.equal(row.snapshot.reviews.positive_review_count, shop === us ? 8 : 0);
    assert.doesNotMatch(JSON.stringify(row), /user_name|raw_review|raw_record|basic_negative_review_rate|actionable_record_count/);
    assert.equal(row.snapshot.score.value, shop === us ? 0 : 190);
    assert.equal(row.snapshot.violations.records[0].reason, shop.region);
    assert.equal(row.snapshot.reviews.records[0].review_text, shop.name);
    assert.deepEqual(row.snapshot.reviews.records.map(record => record.review_id), ['200']);
    assert.equal(row.snapshot.reviews.observedAt, shop === us ? now - HEALTH_SYNC_INTERVAL : now);
  }
  await ignore(false);
  current = us;
  assert.equal((await auto()).saved, true);
  assert.deepEqual(reads, ['US', 'TH', 'TH', 'US']);

  // An updated worker may not have a local clock yet. The service must still
  // remember the previous grant when switching back from a second valid grant.
  const device = async (route, shop) => {
    const response = await fetch(origin + '/api/v1/device/' + route, {
      method:'POST', headers:{Authorization:'Bearer ' + session.credential}, body:JSON.stringify({shop})
    });
    assert.equal(response.status, 200);
    return response.json();
  };
  const grant = {...us, bindingKey:globalId + 'GB'};
  await device('shops/bind', grant);
  assert.ok((await device('sync/start', grant)).sequence);
  for (const site of [us, grant]) assert.equal((await device('sync/start', site)).skipped, 'interval');

  // R4 only has a device/site clock. Do not silently shorten it on upgrade.
  const legacy = {...us, sellerId:'777'};
  await device('shops/bind', legacy);
  const {rows:[{id}]} = await db.query('SELECT id FROM operations_devices');
  await db.query('INSERT INTO operations_sync_clocks (shop_key,device_id,attempted_at) VALUES ($1,$2,$3)',
    [operationsShopKey(legacy), id, now]);
  assert.equal((await device('sync/start', legacy)).skipped, 'interval');
  now += HEALTH_SYNC_INTERVAL;
  assert.ok((await device('sync/start', legacy)).sequence);
  large = true;
  const last = await request('OPERATIONS_SYNC',scope(us));
  assert.equal(last.recordCount,400);
  assert.deepEqual(parts,[1,2,3]);
  const latest = await shops();
  const saved = latest.find(s=>s.key===scope(us).key).snapshot;
  assert.equal(saved.violations.records.length,400);
  assert.equal(saved.violations.records.at(-1).record_id,'499');
  assert.equal(saved.reviews.records[0].review_id,'200');
  assert.equal(latest.find(s=>s.key===scope(th).key).snapshot.violations.records.length,1);

  // Simulate loss of the reply *after* the actual database committed.
  // A list refresh recovers the saved snapshot without posting again.
  const refreshed = latest.find(s=>s.key===scope(th).key).snapshot;
  const clock = Object.keys(local).find(k=>k.startsWith('operationsSync:') && k.includes('"US"'));
  const confirmedAt = local[clock].lastSentAt;
  const before = reads.length;
  dropReceipt = true;
  for (const many of [false,true]) {
    now += 1000;
    large = many;
    await assert.rejects(request('OPERATIONS_SYNC',scope(us)),/未能确认本次同步结果.*刷新列表/);
    assert.deepEqual(local[clock],{lastSentAt:confirmedAt,nextSyncAt:now+HEALTH_SYNC_INTERVAL});
    const list = await shops();
    const updated = list.find(s=>s.key===scope(us).key).snapshot;
    assert.equal(updated.violations.records.length,many ? 400 : 1);
    assert.equal(updated.violations.observedAt,now);
    assert.deepEqual(list.find(s=>s.key===scope(th).key).snapshot,refreshed);
    assert.equal((await auto()).skipped,'interval');
  }
  assert.equal(reads.length,before+2);
  assert.equal(dropped,2);
  assert.deepEqual(parts,[1,2,3,1,2,3]);
});
