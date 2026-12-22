import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {normalizeProductCount, normalizeShopIdentity, readShopMetric} from '../src/operations-summary-read.js';
import {syncDueShopMetrics} from '../src/operations-summary-sync.js';
import {readShopHealth} from '../src/shop-health-adapter.js';

const id = '9007199254740993128';
const label = 'RiskControl_GroupControl_GroupRisk_L2_01';
const list = '/api/v1/product/local/products/list';
const origin = 'https://seller-th.tiktok.com';
const scope = {
  shop: {sellerId: id, bindingKey: '88TH', region: 'LOCAL-TH', origin},
  tabId: 51, url: origin + '/product/manage?oec_seller_id=' + id,
  sourceUrl: origin + list + '?oec_seller_id=' + id + '&aid=6556&fp=seen&unknown=ignore&locale=zh-CN',
  assertCurrent: async () => {}, assertPage: async () => {}
};
const ok = data => ({code: '0', data});
const asPage = payload => ({ok: true, status: 200, text: JSON.stringify(payload)});
const identity = {
  seller: {seller_id: id, shop_region: 'TH', shop_name: ' F 店 ', shop_code: ' F-3 ', shop_status: '3', other: 'private'},
  global_seller: {other: true}, base_region: 'SG', ubo_region: 'TH'
};
const growth = {ShopNoviceModel: {ShopId: id, CountryCode: 'TH', NoviceStatus: '2'}, OrderLimit: '0'};
const score = (value, switchStage) => ({overview: {score: value, version: {switchStage}}});
const noWait = async () => {};

function run(group, payloads, bound = scope) {
  const requests = [];
  let paced = 0;
  const result = readShopMetric(bound, group, {
    pace: async () => { paced++; },
    readInPage: async (url, request) => {
      assert.equal(url, bound.url);
      requests.push(request);
      assert.equal(paced, requests.length);
      const payload = payloads[requests.length - 1];
      assert.ok(payload, 'unexpected request');
      return asPage(payload);
    }
  });
  return {requests, result};
}

const independent = {...scope, independent:true, documentId:'seller-document', url:origin+'/home', sourceUrl:undefined};

test('independent metrics use the current seller on home, without a product request, count or observed query', async () => {
  for (const [group, responses, expected] of [
    ['identity', [identity], {shop_name:'F 店', shop_code:'F-3', shop_status:3}],
    ['growth', [growth], {novice_status:2, order_limit:0}],
    ['sps', [score(3), score(4,2)], {sps_score:4}],
    ['health', [{score:0}], {health_score:0}],
    ['violations', [{records:[], total:0}], {review_cases:[]}]
  ]) {
    let checks = 0;
    const {requests,result} = run(group, responses.map(ok), {...independent,assertCurrent:async()=>checks++});
    assert.deepEqual(await result, expected);
    assert.equal(checks, 2);
    assert.equal(requests.length, responses.length);
    for (const request of requests) {
      const endpoint = new URL(request.url);
      assert.equal(endpoint.origin, origin);
      assert.equal(endpoint.searchParams.get('oec_seller_id'), id);
      assert.equal(endpoint.searchParams.has('fp'), false);
      assert.doesNotMatch(endpoint.pathname, /product/);
    }
  }
});

test('independent metrics require a pinned seller document and reject cross-site or stale page context before I/O', async () => {
  const pageContext = {sellerId:id, origin, query:{fp:'seen', aid:'1234', cookie:'private', oec_seller_id:'2'}};
  const {requests,result} = run('growth', [ok(growth)], {...independent,pageContext});
  await result;
  const query = new URL(requests[0].url).searchParams;
  assert.equal(query.get('fp'),'seen');
  assert.equal(query.get('aid'),'1234');
  assert.equal(query.get('oec_seller_id'),id);
  assert.equal(query.has('cookie'),false);
  for (const patch of [{tabId:-1}, {documentId:''}, {independent:false}, {url:origin+'/affiliate'},
    {url:'https://seller-sg.tiktok.com/home'}, {url:origin+'/home?shop_id=8'},
    {url:origin+'/home?oec_seller_id='+id+'&oec_seller_id=1'}, {shop:{...scope.shop,bindingKey:''}},
    {shop:{...scope.shop,origin:'https://seller-us.tiktok.com'}},
    {pageContext:{...pageContext,sellerId:'1'}}, {pageContext:{...pageContext,origin:'https://seller-us.tiktok.com'}}]) {
    const read = run('growth', [], {...independent, ...patch});
    await assert.rejects(read.result,{scopeChanged:true});
    assert.equal(read.requests.length,0);
  }
});

test('independent merchant reads pin the API to the binding across local, cross-border and global pages', async () => {
  const globalHost = 'seller.tiktokshopglobalselling.com';
  const sea = 'api16-normal-sg.tiktokshopglobalselling.com';
  const eu = 'api16-normal-no1a.tiktokshopglobalselling.com';
  for (const [region,pageHost,apiHost] of [
    ['TH','seller-th.tiktok.com',sea],
    ['US','seller-us.tiktok.com','seller.us.tiktokshopglobalselling.com'],
    ['US','seller.us.tiktokshopglobalselling.com','seller-us.tiktok.com'],
    ['ID','seller-id.tokopedia.com','seller-id.tokopedia.com'],
    ['ID',globalHost,'seller-id.tokopedia.com'],
    ['DE',globalHost,eu],
    ['MX',globalHost,sea],
    ['GB',globalHost,'seller-uk.tiktok.com'],
    ['GB','seller-uk.tiktok.com',eu],
    ['TH','seller.tiktokglobalshop.com','seller-th.tiktok.com'],
    ['SG','seller.tiktokshop.com',sea]
  ]) {
    const pageOrigin = 'https://'+pageHost, apiOrigin = 'https://'+apiHost;
    const shop = {...scope.shop,region,origin:apiOrigin};
    const data = {seller:{...identity.seller,shop_region:region}};
    for (const origin of new Set([undefined,pageOrigin,apiOrigin])) {
      const pageContext = origin && {sellerId:id,origin,query:{fp:'observed'}};
      const read = run('identity',[ok(data)],{...independent,shop,url:pageOrigin+'/home?shop_region='+region,pageContext});
      await read.result;
      const endpoint = new URL(read.requests[0].url);
      assert.equal(endpoint.origin,apiOrigin);
      assert.equal(endpoint.searchParams.get('fp'),origin ? 'observed' : null);
    }
  }
  const shop = {...scope.shop,region:'TH',origin:'https://'+sea};
  for (const patch of [
    {url:'https://seller-sg.tiktok.com/home'}, {url:'https://seller-th.tokopedia.com/home'},
    {url:'https://'+globalHost+'/home?shop_region=US'}, {url:'https://'+globalHost+'/home?seller_id=2'},
    {url:'https://seller-th.tiktok.com.attacker.test/home'}, {shop:{...shop,origin:'https://'+eu}},
    {pageContext:{sellerId:id,origin:'https://'+globalHost,query:{fp:'other'}}},
    {pageContext:{sellerId:'2',origin:shop.origin,query:{fp:'other'}}}
  ]) {
    const read = run('identity',[],{...independent,shop,...patch});
    await assert.rejects(read.result,{scopeChanged:true});
    assert.equal(read.requests.length,0);
  }
});

test('merchant 401/403 never masquerade as an operations login error, including violation pagination', async () => {
  for (const group of ['identity','growth','sps','health','violations']) {
    await assert.rejects(run(group,[{code:'429'}],independent).result,{rateLimited:true});
    for (const status of [401,403]) {
      await assert.rejects(readShopMetric(independent, group, {pace:noWait,
        readInPage:async()=>({ok:false,status,text:'private'})}), error =>
        error.merchantDenied && error.merchantStatus === status && !error.status && !error.message.includes('private'));
    }
  }
});

test('summary count accepts only nonnegative safe integers and digit strings, including a confirmed zero', () => {
  for (const value of [0, 1, ' 004 ', '0', Number.MAX_SAFE_INTEGER]) assert.equal(normalizeProductCount(value), Number(value));
  for (const value of [null, false, true, '', '  ', '-0', -1, 1.5, '2.0', '1e5', '0x10', id, NaN, Infinity, [], [8], {}]) {
    assert.equal(normalizeProductCount(value), null);
  }
});

test('summary identity keeps paired regions in the offline parser only and drops all unrelated fields', async () => {
  const value = {shop_name: 'F 店', shop_code: 'F-3', shop_status: 3};
  assert.deepEqual(normalizeShopIdentity(ok(identity), scope.shop), {...value, base_region: 'SG', ubo_region: 'TH'});
  assert.deepEqual(normalizeShopIdentity(ok({...identity, ubo_region: null}), scope.shop), value);
  const {result, requests} = run('identity', [ok(identity)]);
  assert.deepEqual(await result, value);
  assert.equal(requests.length, 1);
  const [request] = requests;
  const url = new URL(request.url);
  assert.equal(url.origin, origin);
  assert.equal(url.pathname, '/api/v3/seller/common/get');
  assert.deepEqual(Object.fromEntries(url.searchParams), {oec_seller_id: id, aid: '6556', fp: 'seen', locale: 'zh-CN'});
  assert.equal(request.headers['agw-js-conv'], 'str');
  assert.equal(request.headers['x-tt-oec-region'], 'TH');
  assert.equal(request.method, 'GET');
  assert.equal(request.body, undefined);
  assert.deepEqual(await run('identity', [ok({...identity, seller: {...identity.seller, shop_name: '', shop_code: '  ', shop_status: 1}})]).result, {});
  for (const change of [{seller_id: '2'}, {shop_region: 'US'}]) {
    await assert.rejects(run('identity', [ok({...identity, seller: {...identity.seller, ...change}})]).result, {scopeChanged: true});
  }
});

test('summary growth treats status and limit independently and distinguishes -1, zero and missing values', async () => {
  const {requests, result} = run('growth', [ok(growth)]);
  assert.deepEqual(await result, {novice_status: 2, order_limit: 0});
  const url = new URL(requests[0].url);
  assert.equal(url.pathname, '/api/v1/seller/growth_center/novice/record/get');
  assert.equal(url.searchParams.get('scene'), '1');
  const model = growth.ShopNoviceModel;
  const read = (fields, OrderLimit) => run('growth', [ok({ShopNoviceModel: {...model, ...fields}, OrderLimit})]).result;
  assert.deepEqual(await read({NoviceStatus: ''}, -1), {order_limit: -1});
  assert.deepEqual(await read({NoviceStatus: 0}, -2), {novice_status: 0});
  assert.deepEqual(await read({}, 13), {novice_status: 2, order_limit: 13});
  await assert.rejects(read({NoviceStatus: 1.1}, -2), /缺失/);
  for (const change of [{ShopId: '3'}, {CountryCode: 'SG'}, {ShopId: Number(id)}]) {
    await assert.rejects(read(change, 5), {scopeChanged: true});
  }
});

test('summary SPS uses the SEA switch stage, page preview and the release version elsewhere', async () => {
  for (const [stage, preview, expected] of [[0, true, 0], [1, false, 0], [1, true, 4.75], ['2', false, 4.75]]) {
    const bound = {...scope, url: scope.url + (preview ? '&preview=1' : '')};
    const {result, requests} = run('sps', [ok(score('0')), ok(score('4.75', stage))], bound);
    assert.deepEqual(await result, {sps_score: expected});
    assert.deepEqual(requests.map(request => {
      const url = new URL(request.url);
      assert.equal(url.pathname, '/api/v1/seller/experience-score/score-overview');
      assert.equal(url.searchParams.get('shop_id'), id);
      return url.searchParams.get('ses_version');
    }), ['release', 'beta']);
  }
  const us = 'https://seller.us.tiktokshopglobalselling.com';
  const bound = {...scope, shop: {...scope.shop, region: 'US', origin: us},
    url: scope.url.replace(origin, us), sourceUrl: scope.sourceUrl.replace(origin, us)};
  const {result, requests} = run('sps', [ok(score(5))], bound);
  assert.deepEqual(await result, {sps_score: 5});
  assert.equal(requests.length, 1);
  for (const overview of [{score: '--'}, {score: null, rank: null}, {score: ''}, {version: {}}]) {
    assert.deepEqual(await run('sps', [ok({overview})], bound).result, {sps_score: null});
  }
  for (const overview of [{score: 6}, {score: -1}, {score: null, rank: 3}, {}, [], null]) {
    await assert.rejects(run('sps', [ok({overview})], bound).result, /SPS/);
  }
  await assert.rejects(run('sps', [ok(score(4)), {code: 1}]).result, /未返回成功/);
});

test('summary health is an independent score read and never requests reviews or finance', async () => {
  const {requests, result} = run('health', [ok({score: 0})]);
  assert.deepEqual(await result, {health_score: 0});
  assert.equal(requests.length, 1);
  assert.equal(new URL(requests[0].url).pathname, '/api/v1/account/ahr/score');
  await assert.rejects(run('health', [ok({score: '--'})]).result, /健康分/);
  await assert.rejects(run('health', [ok({})]).result, /健康分/);
  for (const group of ['deposit', 'funds', 'reviews', 'unknown']) {
    await assert.rejects(run(group, []).result, /不支持/);
  }
});

test('summary reuses violation pagination, allows a true empty list and only extracts review cases', async () => {
  const record = {
    record_id: id, strategy_information: {label_code: label}, state: {appeal_state: {appeal_status: '1'}},
    static_expression: {reason: 'do not send', enforcement_expression: {enforcement_descriptions: ['每日订单创建数量已受限']}}
  };
  const page1 = [record, ...Array.from({length: 19}, (_, i) => ({record_id: String(i + 1)}))];
  const page2 = [{record_id: '28', strategy_information: {label_code: label}}];
  const {result, requests} = run('violations', [ok({records: page1, total: 21}), ok({records: page2, total: 21})]);
  assert.deepEqual(await result, {review_cases: [
    {record_id: id, label_code: label, order_limited: true, appeal_status: 1},
    {record_id: '28', label_code: label}
  ]});
  assert.deepEqual(requests.map(request => JSON.parse(request.body).offset), [0, 20]);
  assert.deepEqual(await run('violations', [ok({records: [], total: 0})]).result, {review_cases: []});
  for (const response of [{}, {records: [record], total: 2}, {records: [], total: 2}, {records: [{}]},
    {records: [record, record], total: 2}, {records: [record], total: 0}]) {
    await assert.rejects(run('violations', [ok(response)]).result, /违规记录/);
  }
});

function sharedHealthFixture(accountScope) {
  const bound = {...scope, documentId: 'first', shop: {...scope.shop, region: 'TH'}};
  const calls = [];
  const data = {
    violations: {total: 1, records: [{record_id: id, strategy_information: {label_code: label}}]},
    score: {score: 198}, reviews: {list: [], total: 0}, stats: {}
  };
  let time = 60000;
  const opts = {
    accountScope, now: () => time, pace: noWait,
    readInPage: async (_, {kind}) => {
      calls.push(kind);
      return asPage({code: 0, data: data[kind]});
    }
  };
  const health = () => readShopHealth({expected: bound.shop}, bound.url, null, noWait, opts.readInPage, {
    ...opts, readIdentity: async () => ({...bound.shop, local: true, name: '模拟店'})
  });
  const summary = (kind, options = {}, changes = {}) => readShopMetric({...bound, ...changes}, kind, {...opts, ...options});
  return {calls, data, health, summary, bound, advance: ms => { time += ms; }};
}

test('summary and health reuse verified scores and labeled lists in either direction, expiring exactly at 30 seconds', async () => {
  const {calls, health, summary, advance} = sharedHealthFixture('same-account');
  await health();
  assert.deepEqual(calls, ['violations', 'score', 'reviews', 'stats']);
  calls.length = 0;
  advance(29999);
  assert.deepEqual(await summary('health'), {health_score: 198});
  assert.deepEqual(await summary('violations'), {review_cases: [{record_id: id, label_code: label}]});
  assert.deepEqual(calls, []);
  advance(1);
  await summary('health');
  await summary('violations');
  assert.deepEqual(calls, ['score', 'violations']);
  calls.length = 0;
  const result = await health();
  assert.deepEqual(calls, ['reviews', 'stats']);
  assert.equal(result.shop.recent_records[0].label_code, label);
  assert.equal(result.shop.health_score, 198);
});

test('summary never reuses a missing-label history, incomplete read, other account, binding or site', async () => {
  const {bound, calls, data, health, summary} = sharedHealthFixture('scoped');
  const full = data.violations;
  data.violations = {records: [{record_id: id}], total: 1};
  await health();
  calls.length = 0;
  data.violations = full;
  assert.equal((await summary('violations')).review_cases.length, 1);
  assert.deepEqual(calls, ['violations']);
  const other = {accountScope: 'scoped-other'};
  data.violations = {records: [], total: 3};
  await assert.rejects(summary('violations', other), /违规记录/);
  data.violations = full;
  await summary('violations', other);
  await summary('violations', {}, {shop: {...bound.shop, bindingKey: 'new'}});
  const sg = 'https://seller-sg.tiktok.com';
  await summary('violations', {}, {
    shop: {...bound.shop, region: 'SG', origin: sg},
    sourceUrl: bound.sourceUrl.replace(origin, sg), url: bound.url.replace(origin, sg)
  });
  assert.deepEqual(calls, Array(5).fill('violations'));
});

test('summary waiters only receive the source document result after identity verification', async () => {
  const {calls, summary} = sharedHealthFixture('owners');
  const reached = Promise.withResolvers();
  const gate = Promise.withResolvers();
  const owner = summary('violations', {}, {assertCurrent: async () => {
    reached.resolve();
    await gate.promise;
    throw Object.assign(new Error('owner switched'), {scopeChanged: true});
  }});
  await reached.promise;
  const waiting = summary('violations');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ['violations']);
  gate.resolve();
  await assert.rejects(owner, {scopeChanged: true});
  assert.equal((await waiting).review_cases.length, 1);
  assert.deepEqual(calls, ['violations', 'violations']);
});

test('summary never reads on unbound, spoofed, wrong-origin, wrong-seller or stale product requests', async () => {
  for (const change of [
    {shop: {...scope.shop, bindingKey: ''}}, {url: 'https://shop.invalid/'}, {tabId: null},
    {url: scope.url.replace(id, '1')}, {sourceUrl: scope.sourceUrl.replace(id, '2')},
    {sourceUrl: scope.sourceUrl + '&oec_seller_id=99'}, {sourceUrl: scope.sourceUrl.replace(list, '/api/other')},
    {sourceUrl: scope.sourceUrl.replace(origin, 'https://seller-us.tiktok.com')},
    {sourceUrl: scope.sourceUrl.replace('https://', 'https://unexpected@')},
    {assertCurrent: async () => { throw Object.assign(new Error('switched'), {scopeChanged: true}); }}
  ]) {
    const {requests, result} = run('identity', [], {...scope, ...change});
    await assert.rejects(result, {scopeChanged: true});
    assert.equal(requests.length, 0);
  }
  let checks = 0;
  const changed = {...scope, assertCurrent: async () => {
    if (++checks > 1) throw Object.assign(new Error('shop changed'), {scopeChanged: true});
  }};
  await assert.rejects(run('sps', [ok(score(2)), ok(score(3, 2))], changed).result, {scopeChanged: true});
});

test('128: a refresh between the original document response and delivery keeps only confirmed failure clocks', async () => {
  const at = Date.UTC(2026, 11, 18);
  for (const [response, minutes] of [
    [{status:429, text:''}, 60], [asPage({code:1, message:'请求过于频繁'}), 60],
    [{status:503, text:''}, 5], [asPage(ok(identity)), 0], [null, 0], [undefined, 0]
  ]) {
    let current = true;
    const data = {}, writes = [];
    const check = async () => {
      if (!current) throw Object.assign(new Error('refreshed'), {scopeChanged:true});
    };
    const bound = {...scope, documentId:'old', assertPage:check, assertCurrent:check};
    const readInPage = async () => { current = false; return response; };
    await assert.rejects(syncDueShopMetrics({
      bound, clockKey:'original', financeVersion:1, now:()=>at, pace:noWait,
      local:{get:async()=>data, set:async patch=>Object.assign(data, patch)},
      read:(site, group, options)=>readShopMetric(site, group, {...options, readInPage}),
      save:async value=>{ writes.push(value); return {saved:true}; }
    }), {scopeChanged:true});
    assert.deepEqual(writes, []);
    if (!minutes) {
      assert.deepEqual(data, {});
      continue;
    }
    const retryAt = at + minutes * 60000;
    const expected = {identity:{fails:1, retryAt}};
    if (minutes === 60) for (const group of ['sps','growth','deposit','funds','health','violations']) {
      expected[group] = {retryAt};
    }
    assert.deepEqual(data, {original:expected});
  }
});

test('summary propagates verification, throttling, missing payload and stale document outcomes', async () => {
  for (const group of ['sps', 'violations']) {
    for (const [response, expected] of [
      [{status: 429, text: ''}, {rateLimited: true}],
      [asPage({code: 1, message: '请求过于频繁'}), {rateLimited: true}],
      [asPage({code: 10000}), {manualVerification: true}],
      [{challenge: true, text: '<html>'}, {manualVerification: true}],
      [null, {scopeChanged: true}], [undefined, /未返回/], [{status: 503}, /503/]
    ]) {
      let calls = 0;
      await assert.rejects(readShopMetric(scope, group, {pace: noWait, readInPage: async () => {
        calls++;
        return response;
      }}), expected);
      assert.equal(calls, 1);
    }
  }
});

test('serialized MAIN reader pins the top document, preserves long IDs and omits credentials from payloads', async t => {
  const before = globalThis.chrome;
  t.after(() => { if (before === undefined) delete globalThis.chrome; else globalThis.chrome = before; });
  let calls = 0;
  globalThis.chrome = {scripting: {executeScript: async ({target, world, func, args}) => {
    assert.equal(world, 'MAIN');
    assert.equal(target.tabId, scope.tabId);
    assert.deepEqual(target.documentIds || target.frameIds, [calls ? 'doc-1' : 0]);
    const fetch = async (url, opts) => {
      calls++;
      assert.equal(opts.method, 'GET');
      assert.equal(opts.redirect, 'error');
      assert.equal(opts.credentials, 'include');
      assert.equal(new URL(url).searchParams.get('unknown'), null);
      const data = args[1].kind === 'identity' ? identity : score(3, 2);
      return new Response(JSON.stringify(ok(data)).replace('"' + id + '"', id));
    };
    const injected = vm.runInNewContext('(' + func.toString() + ')', {AbortSignal, fetch, location: {href: scope.url}});
    return [{frameId: 0, documentId: 'doc-1', result: await injected(...structuredClone(args))}];
  }}};
  assert.deepEqual(await readShopMetric(scope, 'identity', {pace: noWait}), {shop_name: 'F 店', shop_code: 'F-3', shop_status: 3});
  calls = 0;
  assert.deepEqual(await readShopMetric(scope, 'sps', {pace: noWait}), {sps_score: 3});
  assert.equal(calls, 2);
});

const source = new URL('../../tk-aurora-3.3.2-audit/recovered/project/common/pluginShopSummary__background__bK9pW.js', import.meta.url);
test('offline Aurora 3.3.2 shop summary factory matches count, identity, SPS and growth results', {
  skip: existsSync(source) ? false : '未配置极光 v3.3.2 原包'
}, async () => {
  const factory = vm.runInNewContext(readFileSync(source, 'utf8'), {
    _0x503239() {}, _0x3814db() {}, a0_0x3997() {}
  }, {timeout: 1000});
  const reference = {};
  factory(() => ({
    defineInteropFlag() {},
    export(target, name, get) { Object.defineProperty(target, name, {get}); }
  }), {}, reference);
  const plain = value => JSON.parse(JSON.stringify(value));
  const original = {shop_id: id, region_code: scope.shop.region};
  for (const value of [0, '0', ' 029 ', '0xff', '', null, -1, 2.1, id]) {
    assert.equal(normalizeProductCount(value), reference.normalizeProductCount(value));
  }
  assert.deepEqual(normalizeShopIdentity(ok(identity), scope.shop), plain(reference.normalizeShopIdentity(ok(identity), original)));
  assert.deepEqual(await run('growth', [ok(growth)]).result, plain(reference.normalizeShopGrowth(ok(growth), original)));
  for (const stage of [0, 1, 2]) {
    const payloads = [ok(score(1.1)), ok(score(2.9, stage))];
    assert.deepEqual(await run('sps', payloads).result, plain(reference.normalizeShopSps(...payloads)));
  }
});
