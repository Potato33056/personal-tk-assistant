import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createPenaltyRunner} from '../src/operations-penalty-runner.js';
import {imageFingerprint} from '../src/operations-product-fingerprint.js';

const scope = {user_id: 'u1', seller_key: 's1', shop_id: '9007199254740993123', region_code: 'LOCAL-TH'};
const primary = {saved: true, ignored: false, rateLimited: false};
const row = (record, product = 123456 + Number(record)) => ({record_id: String(record), product_id: String(product)});
const rows = count => Array.from({length: count}, (_, i) => row(i + 1));
const product = id => ({product_id: String(id), product_name: '  产品   ' + id, unknown: 'omit',
  product_image_urls: ['http://bad.invalid/p', 'https://img.invalid/' + id]});
const detail = (record_id, ...products) => JSON.stringify({code: '0', data: {detail: {
  record_id, dynamic_expression: {product_modules: [{product_expressions: products}]}
}}});
const response = id => detail(id, product(row(id).product_id));
const receipt = written => ({ok: true, code: '0', data: {written}});
const day = 86400000;
const start = 1700000000000;
const missing = {records: rows(1)};
const request = {scope, primary, missing};
const runRows = (env, records) => env.runner.run({...request, missing: {records}});

function fixtures(overrides = {}, store = new Map()) {
  let at = start;
  const calls = [], uploads = [], pace = [];
  const advance = ms => {at += ms;};
  const deps = {
    storageGet: key => store.get(key),
    storageSet: (key, value) => store.set(key, value),
    isCurrent: () => true,
    pace: () => pace.push(at),
    sleep: advance,
    now: () => at,
    readDetail: input => {
      calls.push({at, input});
      return response(input.body.record_id);
    },
    upload: input => {
      uploads.push(input);
      return receipt(input.body.items.length);
    },
    ...overrides
  };
  return {deps, runner: createPenaltyRunner(deps), calls, pace, uploads, advance, store, state: () => [...store.values()][0]};
}

test('73: only a supplied list for an eligible primary sync can trigger the fixture callbacks', async () => {
  const env = fixtures();
  for (const bad of [null, {}, {...primary, saved: false}, {...primary, rateLimited: true}, {...primary, ignored: true}]) {
    assert.equal((await env.runner.run({...request, primary: bad})).reason, 'primary_ineligible');
  }
  for (const bad of [null, {...scope, seller_key: ''}, {...scope, shop_id: Number(scope.shop_id)}, {...scope, region_code: 'LOCAL-'}]) {
    assert.equal((await env.runner.run({...request, scope: bad})).reason, 'invalid_scope');
  }
  for (const bad of [undefined, {}, {records: []}, {records: [{record_id: '2', object_id: '123456'}]}]) {
    assert.equal((await env.runner.run({...request, missing: bad})).reason, 'nothing_missing');
  }
  assert.equal((await env.runner.run({...request, missing: {...missing, enabled: false}})).reason, 'disabled');
  assert.equal(env.calls.length + env.uploads.length + env.store.size, 0);
  const supplied = rows(1);
  const task = runRows(env, supplied);
  supplied[0] = row(99);
  assert.equal((await task).verified.records[0].record_id, '1');
});

test('163/172: keep verified record links separate from the exact deduplicated upload and cap image work at four', async () => {
  const longId = '9007199254740993125', record = '9007199254740993126';
  const ids = [longId, '123457', '123458', '123459', '123460', '123461'];
  const records = [...ids.map(id => row(record, id)), row(2, longId), row(3, '333333')];
  const fp = imageFingerprint(new Uint8Array(48), 4, 4, 3);
  let active = 0, max = 0;
  const inputs = [];
  const env = fixtures({
    readDetail(input) {
      inputs.push(input);
      if (input.body.record_id === record) return detail(record, product('222222'), ...ids.map(product))
        .replace('"' + record + '"', record).replace('"' + longId + '"', longId);
      if (input.body.record_id === '2') return detail('2', {...product(longId), product_name: '新标题'});
      return detail('3', product(longId));
    },
    async computeFingerprint(url) {
      max = Math.max(max, ++active);
      await new Promise(resolve => setImmediate(resolve));
      active--;
      if (url.endsWith('123461')) throw Error('unavailable');
      if (url.endsWith('123460')) return {...fp, hash: 'malformed'};
      return {...fp, extra: 'omit'};
    }
  });
  const {verified, ...result} = await runRows(env, records);
  assert.deepEqual(result, {status: 'done', queried: 3, found: 6, written: 6, failed: 0});
  assert.deepEqual(inputs[0], {method: 'POST', path: '/v1/seller/growth_center/shop/violation/record/query',
    region: 'LOCAL-TH', query: {oec_seller_id: scope.shop_id, seller_id: scope.shop_id}, body: {record_id: record, view_source: 0}});
  assert.deepEqual(verified.scope, scope);
  assert.deepEqual(verified.records.map(r => [r.record_id, r.products.map(p => p.product_id)]), [[record, ids], ['2', [longId]]]);
  assert.equal(verified.records[0].products[0].title, '产品 ' + longId);
  assert.equal(max, 4);
  const items = ids.map((id, i) => ({product_id: id, title: i ? '产品 ' + id : '新标题', image_url: 'https://img.invalid/' + id,
    ...(i < 4 ? {fingerprint: {algo: fp.algo, hash: fp.hash, low_information: fp.lowInformation, cropped_hash: fp.trimHash}} : {})}));
  assert.deepEqual(env.uploads, [{method: 'POST', path: '/api/tk-plugin/penalty-products/details',
    query: {seller_key: 's1', shop_id: scope.shop_id, region_code: 'TH'}, body: {items}}]);
  assert.equal(env.state().tried['333333'], start + 6000 + 7 * day);
  assert.equal((await runRows(env, records)).reason, 'all_recent');
  assert.equal(env.uploads.length, 1);
});

test('73: pace plus minimum gap applies across ten-record chunks, even with a partial or zero written count', async () => {
  const env = fixtures({pace: () => env.advance(750), upload: input => {
    env.uploads.push(input);
    return receipt(input.body.items.length === 1 ? 0 : 3);
  }});
  const result = await runRows(env, rows(11));
  assert.deepEqual(env.calls.map(r => r.at), rows(11).map((_, i) => start + 750 + i * 3000));
  assert.deepEqual(env.uploads.map(u => u.body.items.length), [10, 1]);
  assert.equal(result.found, 11);
  assert.equal(result.written, 3);
  assert.equal((await runRows(env, rows(11))).reason, 'all_recent');
  env.advance(7 * day);
  assert.equal((await runRows(env, rows(11))).queried, 11);
});

test('73: a rate signal ends the run, flushes prior matches and never counts the throttled ID as attempted', async () => {
  for (const fail of [() => {throw Object.assign(Error('status'), {status: 429});},
    () => '{"code":1,"message":"too many requests"}', () => '{"code":2,"msg":"请求过于频繁"}']) {
    const env = fixtures({readDetail: input => input.body.record_id === '1' ? response(1) : fail()});
    const {verified, ...result} = await runRows(env, rows(3));
    assert.deepEqual(result, {status: 'stopped', reason: 'rate_limited', queried: 2, found: 1, written: 1, failed: 1});
    assert.equal(verified.records.length, 1);
    assert.deepEqual(Object.keys(env.state().tried), [row(1).product_id]);
    assert.equal('cooldownUntil' in env.state(), false);
  }
});

test('73: no-match resets consecutive failures, failures span batches, shop cooldown and per-product retries expire separately', async () => {
  const env = fixtures({readDetail({body}) {
    const id = Number(body.record_id);
    if ([1, 2, 9, 10, 11].includes(id)) return detail(id + 1);
    return detail(id);
  }});
  const result = await runRows(env, rows(12));
  assert.equal(result.reason, 'failures');
  assert.equal(result.queried, 11);
  assert.equal(result.failed, 5);
  assert.equal(env.uploads.length, 0);
  const last = start + 30000;
  assert.equal(env.state().tried[row(1).product_id], start + day);
  assert.equal(env.state().tried[row(3).product_id], start + 27000 + 7 * day);
  assert.equal(env.state().cooldownUntil, last + 3 * day);
  for (const id of [9, 10, 11]) assert.equal(env.state().tried[row(id).product_id], last + 10 * day);
  assert.equal((await runRows(env, [row(12)])).reason, 'cooldown');
  env.advance(3 * day);
  assert.equal((await runRows(env, [row(12)])).queried, 1);
  assert.equal((await runRows(env, [row(9)])).reason, 'all_recent');
  env.advance(7 * day);
  assert.equal((await runRows(env, [row(9)])).queried, 1);
});

test('73: one task per user, seller, shop and normalized site yields to a health refresh', async () => {
  let release, ready;
  const paused = new Promise(resolve => {release = resolve;});
  const started = new Promise(resolve => {ready = resolve;});
  const env = fixtures({sleep: () => {ready(); return paused;}});
  const task = runRows(env, rows(3));
  const alias = {...scope, region_code: 'TH'};
  assert.equal(env.runner.run({...request, scope: alias}), task);
  await started;
  assert.equal(await env.runner.yieldToHealth({...scope, shop_id: 'other'}), false);
  const waiting = env.runner.yieldToHealth(alias);
  release();
  assert.equal(await waiting, true);
  assert.equal((await task).reason, 'yielded');
  assert.equal(env.calls.length, 1);
  assert.equal(env.uploads.length, 1);
  assert.equal(await env.runner.yieldToHealth(scope), false);
  assert.equal((await env.runner.run({...request, scope: alias})).reason, 'all_recent');
  for (const field of Object.keys(scope)) {
    assert.equal((await env.runner.run({...request, scope: {...scope, [field]: 'other'}})).written, 1);
  }
});

test('73: an account or shop change while pacing, reading, hashing or saving cannot publish or expose matches', async () => {
  for (const stage of ['pace', 'readDetail', 'computeFingerprint', 'storageSet']) {
    let current = true;
    const env = fixtures({isCurrent: () => current, [stage]: (...args) => {
      current = false;
      if (stage === 'readDetail') return response(1);
      if (stage === 'storageSet') env.store.set(...args);
    }});
    const result = await env.runner.run(request);
    assert.equal(result.reason, 'account_changed');
    assert.equal(result.verified, undefined);
    assert.equal(env.uploads.length, 0);
    assert.equal(env.state()?.pending, undefined);
    assert.deepEqual(env.state()?.tried, {});
  }
  for (const outcome of [null, receipt(1)]) {
    let current = true;
    const env = fixtures({isCurrent: () => current, upload() {
      current = false;
      return outcome;
    }});
    const result = await env.runner.run(request);
    assert.equal(result.reason, 'account_changed');
    assert.equal(result.verified, undefined);
    assert.equal(result.pendingId, undefined);
    assert.equal((await env.runner.run(request)).reason, 'account_changed');
    current = true;
    assert.equal((await env.runner.run(request)).reason, outcome ? 'all_recent' : 'unconfirmed');
  }
});

test('73: uncertain reports survive restart and require a matching scope, local ID and explicit valid receipt', async () => {
  for (const outcome of [null, {...receipt(1), ok: false}, {...receipt(1), code: 1}, receipt(2), receipt('1'), receipt(-1)]) {
    const env = fixtures({upload: () => outcome});
    const result = await env.runner.run(request);
    assert.equal(result.reason, 'unconfirmed');
    assert.equal(result.written, 0);
    const {pendingId} = result;
    assert.equal(env.state().pending.id, pendingId);
    assert.deepEqual(env.state().pending.matched, [row(1).product_id]);
    assert.doesNotMatch(JSON.stringify(env.state()), /https|产品|title|image_url/);
    const restart = fixtures({}, env.store);
    assert.equal((await restart.runner.run(request)).pendingId, pendingId);
    const confirm = args => restart.runner.confirm({scope, pendingId, receipt: receipt(1), ...args});
    assert.equal((await confirm({scope: {...scope, user_id: 'u2'}})).reason, 'no_match');
    assert.equal((await confirm({pendingId: 'unrelated'})).reason, 'no_match');
    assert.equal((await confirm({receipt: null})).reason, 'unconfirmed');
    assert.deepEqual(await confirm(), {status: 'confirmed', written: 1});
    assert.equal((await confirm()).reason, 'no_match');
    assert.equal((await restart.runner.run(request)).reason, 'all_recent');
    assert.equal(restart.calls.length + restart.uploads.length, 0);
  }
});

test('73: failure to journal prevents submission, response loss and failed final persistence prevent replay', async () => {
  const prior = fixtures({storageSet: () => {throw Error('storage unavailable');}});
  await assert.rejects(prior.runner.run(request), /storage unavailable/);
  assert.equal(prior.uploads.length, 0);
  for (const failure of ['upload', 'finalSave']) {
    const env = fixtures({
      storageSet(key, value) {
        if (!value.pending) throw Error('storage unavailable');
        env.store.set(key, value);
      },
      upload(input) {
        assert.ok(env.state().pending.id);
        env.uploads.push(input);
        if (failure === 'upload') throw Error('timeout');
        return receipt(1);
      }
    });
    assert.equal((await env.runner.run(request)).reason, 'unconfirmed');
    assert.equal((await env.runner.run(request)).reason, 'unconfirmed');
    assert.equal(env.uploads.length, 1);
    assert.deepEqual(env.state().tried, {});
  }
});

test('73: only the 3000 longest active retry windows are retained', async () => {
  const tried = Object.fromEntries(rows(3002).map(({product_id}, i) => [product_id, start + i * 10000]));
  const env = fixtures({storageGet: () => ({tried})});
  assert.equal((await runRows(env, rows(3))).queried, 2);
  assert.equal(Object.keys(env.state().tried).length, 3000);
  assert.equal(env.state().tried[row(3).product_id], undefined);
  assert.equal(env.state().tried[row(3002).product_id], start + 3001 * 10000);
});

const source = path => new URL('../../tk-aurora-3.3.2-audit/recovered/' + path, import.meta.url);
const original = [
  source('modules/a62d50a33ea1f5199b52.js'),
  source('modules/55da78b6d76e1a48c301.js'),
  source('project/common/tiktokRequestPacing__background__atc4f.js')
];

function reference(file, imports = {}) {
  const ref = {}, noop = () => {};
  const helpers = {defineInteropFlag: noop, export(obj, key, get) {Object.defineProperty(obj, key, {get});}};
  const factory = runInNewContext(readFileSync(file, 'utf8'), {_0x503239: noop, _0x3814db: noop, URL}, {timeout: 1000});
  factory(name => imports[name] ?? helpers, {}, ref);
  return ref;
}

test('73: optional local 3.3.2 comparison of requests, report fields, counters, pacing and retries',
  {skip: !original.every(file => existsSync(file))}, async () => {
    const [runnerFile, parserFile, pacerFile] = original;
    const parser = reference(parserFile);
    const ref = reference(runnerFile, {'~common/tiktokRequestPacing': reference(pacerFile)});
    const records = [...rows(14), row(2, '555550'), row(3, row(2).product_id), row(2, '555550')];
    const list = {records, query_limit: 13, query_gap_ms: 2500};
    for (const scenario of ['normal', 'failures', 'rate_limited']) {
      const raw = id => {
        if (id === '1' || (scenario === 'failures' && Number(id) > 7)) return detail('999999');
        if (scenario === 'rate_limited' && id === '7') return '{"code": 2, "msg": "Too many requests"}';
        if (id === '4') return detail(id);
        return detail(id, product('666666'), ...records.filter(r => r.record_id === id).map(r => product(r.product_id)));
      };
      const computeFingerprint = async () => imageFingerprint(new Uint8Array(48), 4, 4, 3);
      const expected = fixtures();
      const counters = await ref.backfillPenaltyDetails(scope, {
        ...expected.deps, computeFingerprint, fetchMissing: () => list, isCurrentUser: () => true,
        fetchRecordDetail(query) {
          expected.calls.push({at: expected.deps.now(), ...query});
          return parser.parseViolationRecordDetail(parser.parseJsonKeepingIds(raw(query.recordId)), query);
        },
        upload(_, items) {
          expected.uploads.push(structuredClone(items));
          return {written: items.length};
        }
      });
      const env = fixtures({computeFingerprint, readDetail(input) {
        env.calls.push({at: env.deps.now(), regionCode: input.region, shopId: input.query.seller_id, recordId: input.body.record_id});
        return raw(input.body.record_id);
      }});
      const {verified, ...actual} = await env.runner.run({...request, missing: list});
      assert.deepEqual(actual, {...counters}, scenario);
      assert.deepEqual(env.calls, expected.calls, scenario);
      assert.deepEqual(env.uploads.map(u => u.body.items), expected.uploads, scenario);
      const key = 'u1:s1:' + scope.shop_id + ':TH';
      assert.deepEqual(env.state().tried, {...expected.store.get('jg-penalty-detail-tried:' + key)}, scenario);
      assert.equal(env.state().cooldownUntil, expected.store.get('jg-penalty-detail-cooldown:' + key)?.until, scenario);
    }
  });
