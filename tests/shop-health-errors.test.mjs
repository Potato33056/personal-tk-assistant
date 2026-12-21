import test from 'node:test';
import assert from 'node:assert/strict';
import {readShopHealth, shopHealthPacer} from '../src/shop-health-adapter.js';

const page = 'https://seller-th.tiktok.com/product/manage';
const seller = {sellerId:'123', region:'TH', bindingKey:'seller-123'};
const responses = {
  violations:{records:[{record_id:'1234567891234567890'}], total:1},
  score:{score:0},
  reviews:{list:[{review_id:'abc', star_level:1, review_time:Date.now()}], total:1},
  stats:{segments:[{timed_stats:[{stats:{negative_review_core_total_rate:0}}]}]}
};
const ok = data => ({ok:true, status:200, text:JSON.stringify({code:0, data})});
const failed = status => ({ok:false, status, text:''});
const denied = message => ({ok:true, status:200, text:JSON.stringify({code:1, message})});
const allRequests = ['violations', 'score', 'reviews', 'stats'];

let nextAccount = 0;
function fixture() {
  const accountScope = 'errors-' + (++nextAccount);
  const calls = [];
  const read = (override = {}, identity = () => seller) =>
    readShopHealth({}, page, null, async () => {}, async (_, {kind, body}) => {
      calls.push(kind);
      const reply = override[kind];
      if (typeof reply === 'function') return reply(body && JSON.parse(body));
      return reply ?? ok(responses[kind]);
    }, {accountScope, readIdentity:identity, pace:async () => {}});
  return {calls, read};
}

test('52: a failed primary request stops collection and leaves unavailable values unknown', async () => {
  const {calls, read} = fixture();
  const result = await read({violations:failed(500)});
  assert.deepEqual(calls, ['violations']);
  assert.equal(result.readStatus.violations.requestFailed, true);
  assert.match(result.readStatus.violations.error, /500/);
  assert.equal(result.shop.recent_records, null);
  assert.equal(result.shop.health_score, null);
  assert.equal(result.shop.recent_negative_reviews, null);
  assert.equal(result.shop.negative_review_stats, null);
  assert.equal(result.warnings.length, 1);
  assert.equal(result.readStatus.reviews.complete, false);
  assert.match(result.readStatus.reviews.error, /未读取/);
  await read();
  assert.deepEqual(calls, ['violations', ...allRequests]);
});

test('52: a later primary page failure marks the list as failed and preserves the earlier local rows', async () => {
  const {calls, read} = fixture();
  const records = Array.from({length:20}, (_, i) => ({record_id:String(i + 1)}));
  const result = await read({violations:({offset}) => offset ? denied('second page denied') : ok({records, total:21})});
  assert.deepEqual(calls, ['violations', 'violations']);
  assert.equal(result.shop.recent_records.length, 20);
  assert.equal(result.readStatus.violations.complete, false);
  assert.equal(result.readStatus.violations.requestFailed, true);
  assert.equal(result.readStatus.violations.error, 'second page denied');
  assert.equal(result.readStatus.reviews.pages, 0);
});

test('52: ordinary optional failures stay independent, including a failed second review page', async () => {
  const {calls, read} = fixture();
  const list = Array.from({length:50}, (_, i) => ({review_id:String(i + 1), star_level:1}));
  const result = await read({
    score:ok({}),
    reviews:({page}) => page === 1 ? ok({list, total:51}) : failed(500),
    stats:denied('stats unavailable')
  });
  assert.deepEqual(calls, ['violations', 'score', 'reviews', 'reviews', 'stats']);
  assert.equal(result.readStatus.violations.complete, true);
  assert.equal(result.readStatus.score, false);
  assert.match(result.readStatus.scoreError, /健康分响应缺失/);
  assert.equal(result.readStatus.reviews.requestFailed, true);
  assert.equal(result.readStatus.reviews.complete, false);
  assert.equal(result.shop.recent_negative_reviews.length, 50);
  assert.match(result.readStatus.reviews.error, /500/);
  assert.equal(result.readStatus.stats, false);
  assert.equal(result.readStatus.statsError, 'stats unavailable');
  assert.equal(result.readStatus.rateLimited, false);
  assert.equal(result.warnings.length, 3);
});

test('52: missing optional statistics and an explicit unknown score do not imply a request failure', async () => {
  const {calls, read} = fixture();
  const result = await read({score:ok({score:'--'}), stats:ok({segments:[]})});
  assert.deepEqual(calls, allRequests);
  assert.equal(result.readStatus.score, false);
  assert.equal(result.shop.health_score, null);
  assert.equal(result.readStatus.stats, false);
  assert.equal(result.shop.negative_review_stats, null);
  assert.deepEqual(result.warnings, []);
  assert.equal(result.readStatus.statsError, '');
});

test('52: optional throttling stops subsequent reads while retaining preceding successes', async () => {
  for (const field of ['score', 'reviews', 'stats']) {
    const {calls, read} = fixture();
    const result = await read({[field]:failed(429)});
    assert.deepEqual(calls, allRequests.slice(0, allRequests.indexOf(field) + 1));
    assert.equal(result.readStatus.rateLimited, true);
    assert.equal(result.readStatus.violations.complete, true);
    assert.equal(result.shop.recent_records[0].record_id, '1234567891234567890');
    assert.equal(result.shop.health_score, field === 'score' ? null : 0);
    assert.equal(result.shop.negative_review_count, field === 'stats' ? 1 : null);
    assert.equal(result.readStatus.stats, false);
    assert.match(result.readStatus.statsError, field === 'stats' ? /频繁/ : /限流/);
    assert.equal(result.warnings.length, 1);
  }
});

test('52: match the original rate-limit messages without treating unrelated numbers as 429', async () => {
  for (const message of ['error 429', 'RateLimit', 'rate_limit reached', 'TOO MANY REQUESTS', '请求过于频繁', '请求太频繁', '访问频繁']) {
    const {calls, read} = fixture();
    const result = await read({reviews:denied(message)});
    assert.deepEqual(calls, ['violations', 'score', 'reviews'], message);
    assert.equal(result.readStatus.rateLimited, true);
    assert.equal(result.readStatus.reviews.complete, false);
  }
  const {calls, read} = fixture();
  const result = await read({reviews:denied('record 14290 unavailable')});
  assert.deepEqual(calls, allRequests);
  assert.equal(result.readStatus.rateLimited, false);
  assert.equal(result.shop.negative_review_rate, 0);
});

test('52: primary throttling, manual challenges and changed identities stop the whole read', async () => {
  const {calls, read} = fixture();
  await assert.rejects(read({violations:denied('rate limit')}), error => error.rateLimited);
  await assert.rejects(read({score:{...failed(429), challenge:true}}), error => error.manualVerification);
  await assert.rejects(read({reviews:{ok:true, status:200, text:'{"code":10000}'}}), error => error.manualVerification);
  let identities = 0;
  await assert.rejects(read({score:failed(429)}, () =>
    ++identities === 1 ? seller : {...seller, bindingKey:'different'}), error => error.scopeChanged);
  assert.deepEqual(calls, [
    'violations', 'violations', 'score', 'violations', 'score', 'reviews', 'violations', 'score'
  ]);
});

test('52: pacing waits only for the remaining time in the original one-second gap', async () => {
  let time = 1000;
  const delays = [];
  const pace = shopHealthPacer({now:() => time, sleep:ms => { delays.push(ms); time += ms; }});
  await pace();
  time += 350;
  await pace();
  time += 1100;
  await pace();
  await pace();
  assert.deepEqual(delays, [650, 1000]);
});
