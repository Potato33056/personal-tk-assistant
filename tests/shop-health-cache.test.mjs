import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {buildShopHealthRequest, fetchShopHealthRequestInPage, readShopHealth} from '../src/shop-health-adapter.js';

const page = 'https://seller-th.tiktok.com/product/manage';
const merchant = {sellerId:'499', region:'TH', local:false, bindingKey:'grant-1'};
const origin = 'https://api16-normal-sg.tiktokshopglobalselling.com';
const tenant = {sellerId:merchant.sellerId, region:merchant.region, origin, bindingKey:merchant.bindingKey};
const data = {
  violations:{records:[{record_id:'1'}], total:1},
  score:{score:0},
  reviews:{list:[], total:0},
  stats:{segments:[]}
};

function fixture(accountScope) {
  const calls = {violations:0, score:0, reviews:0, stats:0, identity:0};
  const clock = {now:1_000};
  const read = ({identity = () => merchant, load = kind => data[kind], account = accountScope, options = {}} = {}) =>
    readShopHealth(options, page, null, async () => {}, async (_, request) => {
      calls[request.kind]++;
      const result = await load(request.kind, request);
      return {ok:true, status:200, text:JSON.stringify({code:0, data:result})};
    }, {
      accountScope:account, now:() => clock.now, pace:async () => {},
      readIdentity:async () => {
        calls.identity++;
        return identity();
      }
    });
  return {calls, clock, read};
}

test('42: list and score expire independently 30 seconds after success, even on a forced sync', async () => {
  const {calls, clock, read} = fixture('scoped-account');
  await read({load:kind => {
    if (kind === 'violations') clock.now += 40_000;
    if (kind === 'score') clock.now += 2_000;
    return data[kind];
  }});
  clock.now = 70_999;
  const hit = await read({options:{force:true, expected:tenant}});
  assert.equal(hit.shop.health_score, 0);
  assert.equal(hit.shop.recent_records[0].record_id, '1');
  assert.doesNotMatch(JSON.stringify(hit), /grant-1|scoped-account/);
  assert.deepEqual(calls, {violations:1, score:1, reviews:2, stats:2, identity:4});
  clock.now = 71_000;
  await read();
  assert.deepEqual(calls, {violations:2, score:1, reviews:3, stats:3, identity:6});
  clock.now = 73_000;
  await read();
  assert.deepEqual(calls, {violations:2, score:2, reviews:4, stats:4, identity:8});
});

test('42: concurrent reads share a complete paginated list and score, including an explicit unknown score', async () => {
  const {calls, read} = fixture('overlap');
  const records = Array.from({length:21}, (_, i) => ({record_id:String(i + 1)}));
  function load(kind, request) {
    if (kind === 'violations') {
      const {offset, limit} = JSON.parse(request.body);
      return {records:records.slice(offset, offset + limit), total:records.length};
    }
    if (kind === 'score') return {score:'--'};
    return data[kind];
  }
  const results = await Promise.all([read({load}), read({load})]);
  for (const result of results) {
    assert.equal(result.shop.recent_records.length, 21);
    assert.equal(result.shop.health_score, null);
    assert.equal(result.readStatus.score, true);
  }
  assert.deepEqual(calls, {violations:2, score:1, reviews:2, stats:2, identity:4});
});

test('42: partial lists and malformed scores are retried independently', async () => {
  const {calls, read} = fixture('retry');
  const partial = await read({load:(kind, request) => {
    if (kind !== 'violations') return data[kind];
    if (JSON.parse(request.body).offset) throw new Error('page failed');
    return {records:Array.from({length:20}, (_, i) => ({record_id:String(i + 1)})), total:21};
  }});
  assert.equal(partial.readStatus.violations.complete, false);
  assert.equal(partial.shop.recent_records.length, 20);
  const complete = await read();
  assert.equal(complete.readStatus.violations.complete, true);
  assert.equal(calls.violations, 3);
  assert.equal(calls.score, 1);
  const missing = await read({account:'retry-score', load:kind => kind === 'score' ? {} : data[kind]});
  assert.equal(missing.readStatus.score, false);
  assert.equal((await read({account:'retry-score'})).shop.health_score, 0);
  assert.equal(calls.violations, 4);
  assert.equal(calls.score, 3);
});

test('42: origin, region, seller, binding and account scopes cannot share health results', async () => {
  const {calls, read} = fixture('isolated');
  await read();
  for (const identity of [{local:true}, {region:'MY'}, {sellerId:'500'}, {bindingKey:'grant-2'}]) {
    await read({identity:() => ({...merchant, ...identity})});
  }
  await read({account:'other'});
  await read({account:''});
  await read({account:''});
  const changed = error => error.scopeChanged === true;
  await assert.rejects(read({options:{expected:{...tenant, bindingKey:'wrong'}}}), changed);
  let first = true;
  await assert.rejects(read({identity:() => {
    if (!first) return {...merchant, bindingKey:'new-grant'};
    first = false;
    return merchant;
  }}), changed);
  assert.equal(calls.violations, 7);
  assert.equal(calls.score, 7);
  assert.equal(calls.reviews, 9);
});

test('42: an invalidated source tab cannot pass its data or its shop-switch error to another tab', async () => {
  const {calls, read} = fixture('switch');
  let first = true;
  const changed = read({
    identity:() => {
      if (!first) return {...merchant, sellerId:'500'};
      first = false;
      return merchant;
    },
    load:kind => {
      if (kind === 'violations') return {records:[{record_id:'stale'}], total:1};
      if (kind === 'score') return {score:77};
      return data[kind];
    }
  });
  const [source, other] = await Promise.allSettled([changed, read()]);
  assert.equal(source.status, 'rejected');
  assert.equal(source.reason.scopeChanged, true);
  assert.equal(other.status, 'fulfilled');
  assert.equal(other.value.shop.recent_records[0].record_id, '1');
  assert.equal(other.value.shop.health_score, 0);
  assert.equal(calls.identity, 5);
  await read();
  assert.equal(calls.violations, 2);
  assert.equal(calls.score, 2);
});

test('42: a waiting tab retries an incomplete source list but can reuse its independently valid score', async () => {
  const {calls, read} = fixture('partial-overlap');
  const partial = read({load:kind => kind === 'violations' ? {records:[{record_id:'partial'}], total:2} : data[kind]});
  const [source, other] = await Promise.all([partial, read()]);
  assert.equal(source.readStatus.violations.complete, false);
  assert.equal(source.shop.recent_records[0].record_id, 'partial');
  assert.equal(other.readStatus.violations.complete, true);
  assert.equal(other.shop.recent_records[0].record_id, '1');
  assert.equal(calls.violations, 2);
  assert.equal(calls.score, 1);
});

test('42: a waiting tab rechecks its own shop before retrying and cannot loop when both tabs changed', async () => {
  const {calls, read} = fixture('both-changed');
  const source = read({load:() => {throw Object.assign(new Error('stale'), {scopeChanged:true});}});
  let attempts = 0;
  const other = read({identity:() => ++attempts === 1 ? merchant : {...merchant, bindingKey:'switched'}});
  const results = await Promise.allSettled([source, other]);
  for (const result of results) {
    assert.equal(result.status, 'rejected');
    assert.equal(result.reason.scopeChanged, true);
  }
  assert.equal(attempts, 2);
  assert.equal(calls.violations, 1);
  assert.equal(calls.score, 0);
});

test('42/52: stop waiting tabs on verification or throttling and keep only verified successes', async () => {
  for (const flag of ['manualVerification', 'rateLimited']) {
    const {calls, read} = fixture(flag);
    const blocked = read({load:kind => {
      if (kind === 'reviews') throw Object.assign(new Error('blocked'), {[flag]:true});
      return data[kind];
    }});
    const [source, other] = await Promise.allSettled([blocked, read()]);
    assert.equal(other.status, 'rejected');
    assert.equal(other.reason[flag], true);
    if (flag === 'manualVerification') {
      assert.equal(source.status, 'rejected');
      assert.equal(source.reason.manualVerification, true);
      assert.deepEqual(calls, {violations:1, score:1, reviews:1, stats:0, identity:2});
      await read();
      assert.equal(calls.violations, 2);
      assert.equal(calls.score, 2);
    } else {
      assert.equal(source.status, 'fulfilled');
      assert.equal(source.value.readStatus.rateLimited, true);
      assert.equal(source.value.readStatus.violations.complete, true);
      assert.equal(source.value.readStatus.score, true);
      assert.deepEqual(calls, {violations:1, score:1, reviews:1, stats:0, identity:3});
      await read();
      assert.deepEqual(calls, {violations:1, score:1, reviews:2, stats:1, identity:5});
    }
  }
});

test('41: only worker requests can omit the bound page, and merchant endpoints stay restricted', async () => {
  const request = buildShopHealthRequest(tenant, 'score');
  const source = '(' + fetchShopHealthRequestInPage.toString() + ')';
  const location = {href:page};
  let requests = 0;
  const context = {
    location, URL, AbortSignal,
    fetch:async () => {
      requests++;
      location.href = 'https://seller-th.tiktok.com/';
      return {ok:true, status:200, text:async () => '{}', headers:new Headers()};
    }
  };
  const inTab = vm.runInNewContext(source, context);
  assert.equal(await inTab('', request), null);
  assert.equal(requests, 0);
  assert.equal(await inTab(page, request), null);
  assert.equal(requests, 1);
  const inWorker = vm.runInNewContext(
    'class ServiceWorkerGlobalScope { static [Symbol.hasInstance](instance) { return instance === globalThis; } }' + source,
    context);
  assert.equal((await inWorker('', request)).status, 200);
  await assert.rejects(inWorker('', {...request, url:'https://other.invalid/api/v1/account/ahr/score'}), /请求地址无效/);
  assert.equal(requests, 2);
});
