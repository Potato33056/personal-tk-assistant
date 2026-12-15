import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import test from 'node:test';
import {operationsShopKey} from '../src/operations-model.js';
import {syncDueShopMetrics} from '../src/operations-summary-sync.js';
import {cleanShopSummary, mergeShopSummary} from '../operations-service/shop-summary.mjs';

const stamp = Date.UTC(2026, 11, 15);
const a = {bindingKey:'9007199254740994123SG', sellerId:'9007199254740993234',
  name:'模拟 A 店', region:'SG', origin:'https://seller-sg.tiktok.com'};
const b = {...a, name:'模拟 B 店', region:'TH', origin:'https://seller-th.tiktok.com'};
const key = operationsShopKey(a);
const secondKey = operationsShopKey(b);
const review = {record_id:'9007199254740993222', label_code:'RiskControl_GroupControl_GroupRisk_L2_01',
  order_limited:true, appeal_status:0};
const groups = {
  identity:{shop_name:'模拟名称', shop_code:'SG-0', shop_status:2, base_region:'SG', ubo_region:'TH'},
  sps:{sps_score:0},
  growth:{novice_status:0, order_limit:0},
  deposit:{deposit_balance:'0', deposit_currency:'USD', deposit_account:{opened:false}},
  funds:{funds:{statement:{currency:'USD', settled_amount:'100.0000', adjustment_amount:'-5.0000',
    paid_amount:'70.0000', unsettled_amount:'20.0000'}, payouts:[], payouts_since:stamp - 1}},
  health:{health_score:0},
  violations:{review_cases:[review]}
};

test('117–120,129: accept only normalized summary fields and distinguish zero, empty and invalid results', () => {
  for (const [group, value] of Object.entries(groups)) {
    assert.deepEqual(cleanShopSummary(group, {...value, raw:'private'}, true), value);
    assert.throws(() => cleanShopSummary(group, {}, true), {status:400});
  }
  for (const [group, value] of [
    ['sps',{sps_score:null}], ['sps',{sps_score:5}], ['health',{health_score:null}],
    ['growth',{order_limit:-1}], ['violations',{review_cases:[]}], ['count',{count:0}]
  ]) assert.deepEqual(cleanShopSummary(group, value), value);
  for (const [group, value] of [
    ['sps',{sps_score:5.01}], ['sps',{sps_score:'0'}], ['health',{health_score:-1}],
    ['count',{count:1.3}], ['count',{count:Number.MAX_SAFE_INTEGER+1}], ['count',{count:-1}],
    ['identity',{shop_status:1}], ['identity',{base_region:'SG'}], ['growth',{order_limit:-2}],
    ['violations',{review_cases:[{...review, record_id:''}]}],
    ['violations',{review_cases:[{...review, label_code:'unknown'}]}],
    ['deposit',{deposit_balance:'12.1234'}], ['funds',{funds:{...groups.funds.funds, payouts:[{}]}}],
    ['__proto__',{count:1}]
  ]) assert.throws(() => cleanShopSummary(group, value, true), {status:400});
  assert.deepEqual(cleanShopSummary('violations',{review_cases:[{...review, buyer:'private'}]}), groups.violations);
  assert.deepEqual(cleanShopSummary('identity', groups.identity), {shop_name:'模拟名称', shop_code:'SG-0', shop_status:2});
});

test('129: omitted fields retain their own dates across partial results, failures and recovery', () => {
  const first = mergeShopSummary(null, 'identity', 1, groups.identity);
  const second = mergeShopSummary(first, 'identity', 2, {shop_name:'新名称'});
  const failed = mergeShopSummary(second, 'identity', 3);
  assert.deepEqual(failed, {...second, failedAt:3});
  assert.equal(mergeShopSummary(failed, 'identity', 2, {shop_name:'旧名称'}), null);
  const last = mergeShopSummary(failed, 'identity', 4, {shop_code:'新代码'});
  assert.deepEqual(last, {value:{...groups.identity, shop_name:'新名称', shop_code:'新代码'},
    observedAt:4, fieldObservedAt:{shop_name:2, shop_status:1, base_region:1, ubo_region:1}});
  assert.deepEqual(mergeShopSummary(last, 'identity', 5, groups.identity), {value:groups.identity, observedAt:5});
});

// The extension-only CI checkout omits the separate operations service dependencies.
const serviceRequire = createRequire(new URL('../operations-service/package.json', import.meta.url));
let skip = false;
try {
  serviceRequire.resolve('pg');
  serviceRequire.resolve('@electric-sql/pglite');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  skip = 'Requires operations-service dependencies';
}

async function setup(t, options) {
  const {fixture} = await import('../operations-service/acceptance-fixture.mjs');
  const f = await fixture(t, options);
  const browser = randomUUID();
  const session = await f.device(browser);
  const web = await f.website();
  const send = async (path, body, status, headers = session) =>
    (await f.request('device/' + path, headers, body, status)).data;
  const read = async () => {
    const result = (await f.request('overview', web)).data;
    assert.deepEqual(await send('overview'), result);
    assert.doesNotMatch(JSON.stringify(result), /summary_request|deviceDigest|secret|raw_data/);
    return result;
  };
  const get = async (id = key) => (await read()).shops.find(shop => shop.key === id);
  const start = async (shop = a, observedAt = stamp) => (await send('summary/start', {shop, observedAt})).sequence;
  const finish = (sequence, group, value, extra = {}, status, headers) => send('summary/finish',
    {key, sequence, group, observedAt:stamp, ...(value === undefined ? {failed:true} : {value}), ...extra}, status, headers);
  return {...f, web, browser, send, read, get, start, finish};
}

test('117–120,127–129: registered first page opens seven isolated writes without replacing the health history', {skip}, async t => {
  const {send, web, request, get, start, finish, advance, restart} = await setup(t);
  await request('device/summary/start', web, {shop:a}, 401);
  assert.deepEqual(await send('summary/start', {shop:a, observedAt:stamp}), {skipped:'unbound'});
  await send('shops/bind', {shop:a});
  await send('health', {enabled:true});
  const health = await send('sync/start', {shop:a});
  await send('sync/finish', {key, sequence:health.sequence, snapshot:{score:{value:204, complete:true}}});
  await send('health', {enabled:false});
  const initial = await get();
  assert.equal(initial.snapshot.score.value, 204);
  assert.ok(!Object.hasOwn(initial, 'summary'));
  for (const shop of [b, {...a, origin:b.origin}, {...a, region:'TH'}, {...a, bindingKey:'999SG'}, {...a, bindingKey:''}]) {
    assert.deepEqual(await send('summary/start', {shop, observedAt:stamp}), {skipped:'unbound'});
  }
  assert.equal(await get(secondKey), undefined);
  await send('shops/bind', {shop:b});
  const sequence = await start();
  const other = await start(b);
  assert.notEqual(sequence, other);
  assert.deepEqual(await finish(sequence, 'count', {count:5}, {key:secondKey}), {saved:false});
  assert.deepEqual(await finish(sequence, 'growth', groups.growth), {saved:false});
  await finish(sequence, 'count', {count:-1}, {}, 400);
  assert.deepEqual(await finish(sequence, 'count', {count:0, products:['secret']}), {saved:true});
  assert.deepEqual(await finish(sequence, 'count', {count:0}), {saved:true});
  assert.deepEqual(await finish(sequence, 'count', {count:23}), {saved:false});
  const observedAt = stamp + 32;
  advance(32);
  for (const [group, value] of Object.entries(groups)) {
    assert.deepEqual(await finish(sequence, group, {...value, raw_data:'secret'}, {observedAt}), {saved:true});
  }
  await restart();
  const expected = {count:{value:{count:0}, observedAt:stamp}};
  for (const [name, value] of Object.entries(groups)) expected[name] = {value, observedAt};
  assert.deepEqual(await get(), {...initial, summary:expected});
  assert.ok(!Object.hasOwn(await get(secondKey), 'summary'));
  assert.deepEqual(await finish(other, 'count', {count:100000}, {key:secondKey}), {saved:true});
  assert.equal((await get(secondKey)).summary.count.value.count, 100000);
  assert.deepEqual((await get()).summary, expected);

  advance(1);
  const later = {observedAt:observedAt + 1};
  const next = await start(a, later.observedAt);
  await finish(next, 'count', {count:1}, later);
  await finish(next, 'sps', {sps_score:7}, later, 400);
  await finish(next, 'sps', undefined, later);
  assert.deepEqual(await finish(next, 'identity', {shop_name:'旧'}, {observedAt}), {saved:false});
  await finish(next, 'growth', {order_limit:-1}, later);
  await finish(next, 'violations', {review_cases:[]}, later);
  const current = await get();
  assert.deepEqual(current.snapshot, initial.snapshot);
  assert.deepEqual(current.summary, {...expected, count:{value:{count:1}, ...later},
    growth:{value:{novice_status:0, order_limit:-1}, ...later, fieldObservedAt:{novice_status:observedAt}},
    sps:{...expected.sps, failedAt:later.observedAt}, violations:{value:{review_cases:[]}, ...later}});
});

test('127–129: session, generation, stale timestamps, future clocks, same millisecond and revoked grants', {skip}, async t => {
  const {send, start, finish, browser, device, read, get, db, advance} = await setup(t);
  await send('shops/bind', {shop:a});
  const [first, second] = await Promise.all([start(), start()]);
  const old = Math.min(first, second);
  const sequence = Math.max(first, second);
  assert.deepEqual(await finish(old, 'count', {count:9}), {saved:false});
  assert.deepEqual(await finish(sequence, 'count', {count:9}, {}, 200, await device()), {saved:false});
  await finish(sequence, 'count', {count:9}, {observedAt:Number.MAX_SAFE_INTEGER}, 400);
  assert.deepEqual(await finish(sequence, 'count', {count:1}), {saved:true});
  const future = {observedAt:stamp+100000000};
  await finish(sequence, 'identity', undefined, future);
  advance(10);
  await finish(sequence, 'sps', {sps_score:5}, future);
  assert.deepEqual((await get()).summary.identity, {failedAt:stamp});
  assert.deepEqual((await get()).summary.sps, {observedAt:stamp, value:{sps_score:5}});
  const fresh = await start();
  assert.deepEqual(await finish(fresh, 'count', {count:2}, {observedAt:stamp-1}), {saved:false});
  assert.deepEqual(await finish(fresh, 'count', {count:2}), {saved:true});
  assert.deepEqual(await finish(fresh, 'sps', {sps_score:null}), {saved:true});
  assert.deepEqual(await finish(sequence, 'sps', {sps_score:5}), {saved:false});
  assert.deepEqual((await get()).summary.sps, {observedAt:stamp, value:{sps_score:null}});
  const {bindings:[grant]} = await read();
  const before = (await get()).summary;
  const newSession = await device(browser);
  await finish(fresh, 'health', groups.health, {}, 401);
  assert.deepEqual(await finish(fresh, 'health', groups.health, {}, 200, newSession), {saved:false});
  const open = (await send('summary/start', {shop:a, observedAt:stamp}, 200, newSession)).sequence;
  await send('shops/unbind', grant, 200, newSession);
  assert.deepEqual(await finish(open, 'count', {count:0}, {}, 200, newSession), {saved:false});
  assert.deepEqual(await send('summary/start', {shop:a, observedAt:stamp}, 200, newSession), {skipped:'unbound'});
  await send('shops/bind', {shop:a}, 409, newSession);
  const {rows} = await db.query('SELECT summary, summary_request FROM operations_shops WHERE shop_key = $1', [key]);
  assert.deepEqual(rows[0], {summary:before, summary_request:null});
});

test('127: delayed first pages cannot interrupt a newer device before or after its count', {skip}, async t => {
  const {send, start, device, finish, advance} = await setup(t);
  await send('shops/bind', {shop:a});
  const other = await device();
  advance(20);
  const sequence = await start(a, stamp + 20);
  const delayed = () => send('summary/start', {shop:a, observedAt:stamp}, 200, other);
  assert.deepEqual(await delayed(), {skipped:'stale'});
  assert.deepEqual(await finish(sequence, 'count', {count:4}, {observedAt:stamp+20}), {saved:true});
  assert.deepEqual(await delayed(), {skipped:'stale'});
  assert.deepEqual(await finish(sequence, 'growth', groups.growth, {observedAt:stamp+20}), {saved:true});
});

test('129: non-fixture service refuses financial writes, never persists extra regional fields', {skip}, async t => {
  const {send, start, finish, get} = await setup(t, {fixtureMode:false});
  await send('shops/bind', {shop:a});
  const sequence = await start();
  await finish(sequence, 'count', {count:0});
  await finish(sequence, 'identity', groups.identity);
  for (const name of ['deposit','funds']) await finish(sequence, name, groups[name], {}, 403);
  assert.deepEqual((await get()).summary, {count:{observedAt:stamp, value:{count:0}}, identity:{observedAt:stamp,
    value:{shop_name:'模拟名称', shop_code:'SG-0', shop_status:2}}});
});

test('128–129: seven simulated collectors write through the scheduler and only the failed group retries', {skip}, async t => {
  const {send, start, finish, get, advance} = await setup(t);
  await send('shops/bind', {shop:a});
  const clocks = {};
  const local = {get:async () => structuredClone(clocks), set:async update => Object.assign(clocks, structuredClone(update))};
  const reads = [];
  let now = stamp;
  async function round() {
    const sequence = await start(a, now);
    assert.deepEqual(await finish(sequence, 'count', {count:17}, {observedAt:now}), {saved:true});
    await syncDueShopMetrics({
      bound:{assertPage() {}}, clockKey:'mock', local, now:() => now, includeFinancialFixtures:true,
      read:async (_, group) => {
        reads.push(group);
        if (group === 'sps' && now === stamp) throw new Error('secret');
        return groups[group];
      },
      save:async patch => send('summary/finish', {key, sequence, ...patch})
    });
  }
  await round();
  assert.deepEqual(reads, Object.keys(groups));
  assert.deepEqual(clocks.mock.sps, {fails:1, retryAt:stamp + 300000});
  const {summary} = await get();
  assert.deepEqual(summary.sps, {failedAt:stamp});
  for (const [name, value] of Object.entries(groups)) {
    if (name !== 'sps') assert.deepEqual(summary[name], {observedAt:stamp, value});
  }
  now += 300000;
  advance(300000);
  await round();
  assert.deepEqual(reads, [...Object.keys(groups), 'sps']);
  assert.deepEqual(clocks.mock.sps, {successAt:now});
  assert.deepEqual((await get()).summary, {...summary,
    count:{observedAt:now, value:{count:17}}, sps:{observedAt:now, value:groups.sps}});
});
