import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {extension, fixture} from './acceptance-fixture.mjs';

const day = 86_400_000;

test('81–83: the website can read a saved shop independently and logout affects only the current session', async t => {
  const {request, website, device, restart} = await fixture(t);
  const id = randomUUID();
  const first = await device(id);
  const shop = {sellerId:'9007199254740993123', region:'SG', origin:'https://seller-sg.tiktok.com', name:'模拟店'};
  const binding = await request('device/shops/bind', first, {shop});
  assert.equal(binding.data.shop.sellerId, shop.sellerId);
  const saved = (await request('device/overview', first)).data;
  assert.deepEqual(saved.shops, [{...binding.data.shop, shelved:false}]);
  await request('overview', {}, undefined, 401);
  await request('overview', first, undefined, 401);

  const web = await website();
  const another = await website();
  await request('device/overview', web, undefined, 401);
  const other = await device();
  await restart();
  assert.deepEqual((await request('overview', web)).data, saved);
  assert.deepEqual((await request('device/overview', first)).data, saved);
  const logout = await request('logout', web, {});
  assert.match(logout.cookie, /(?:^|; )Max-Age=0(?:;|$)/);
  await request('overview', web, undefined, 401);
  assert.deepEqual((await request('overview', another)).data, saved);
  assert.deepEqual((await request('device/overview', first)).data, saved);

  const renewed = await device(id);
  await request('device/overview', first, undefined, 401);
  await request('device/logout', renewed, {});
  await request('device/overview', renewed, undefined, 401);
  assert.deepEqual((await request('device/overview', other)).data, saved);
  await request('device/logout', other, {});
  await restart();
  await request('device/overview', other, undefined, 401);
  await request('overview', web, undefined, 401);
  assert.deepEqual((await request('overview', another)).data, saved);
  assert.deepEqual((await request('overview', await website())).data, saved);
});

test('37, 82–83: only the latest handoff per website session works, once and strictly before 60 seconds', async t => {
  const {request, website, device, issue, advance, restart} = await fixture(t);
  const web = await website();
  const other = await website();
  const revoked = await issue(other);
  const stale = await issue(web);
  const current = await issue(web);
  const reject = handoff => request('device/handoff', extension, {handoff, browserId:randomUUID()}, 401);
  await reject(stale);
  await request('logout', other, {});
  await reject(revoked);
  await request('device/handoff', web, {handoff:current, browserId:randomUUID()}, 403);
  await restart();
  advance(59_999);
  const active = await device(randomUUID(), current);
  await reject(current);
  const expired = await issue(web);
  advance(60_000);
  await reject(expired);
  await request('logout', web, {});
  await request('handoff', web, {}, 401);
  await request('device/overview', active);
});

test('84–85: reads do not extend 24-hour web or 7-day plugin sessions, including exchanged sessions', async t => {
  const {request, website, device, issue, advance, restart} = await fixture(t);
  const web = await website();
  const direct = await device();
  advance(1);
  const exchanged = await device(randomUUID(), await issue(web));
  advance(day - 2);
  await request('overview', web);
  const late = await issue(web);
  await restart();
  advance(1);
  await request('overview', web, undefined, 401);
  await request('handoff', web, {}, 401);
  // The website session expires first even though the code itself is just 1 ms old.
  await request('device/handoff', extension, {handoff:late, browserId:randomUUID()}, 401);
  await request('device/overview', direct);
  await request('device/overview', exchanged);

  advance(6 * day - 1);
  const fresh = await website();
  await request('device/overview', direct);
  await request('device/health', direct);
  advance(1);
  await request('device/overview', direct, undefined, 401);
  await request('device/health', direct, {enabled:true}, 401);
  await request('device/overview', exchanged);
  advance(1);
  await request('device/overview', exchanged, undefined, 401);
  assert.deepEqual((await request('overview', fresh)).data, {healthEnabled:false, shops:[]});
});
