import assert from 'node:assert/strict';
import test from 'node:test';
import {operationsShopKey} from '../src/operations-model.js';
import {fixture} from './acceptance-fixture.mjs';

const shop = {sellerId:'9007199254740993101', bindingKey:'9007199254740994101SG',
  region:'SG', name:'模拟店', origin:'https://seller-sg.tiktok.com'};
const key = operationsShopKey(shop);
const sister = {...shop, region:'MY', origin:'https://seller-my.tiktok.com'};
const siblingKey = operationsShopKey(sister);

function full(score) {
  return {
    shop_status:2,
    violations:{complete:true, total:2, records:[{record_id:'v-' + score}, {record_id:'v-next'}]},
    // The source total includes all ratings. Only negative reviews have shared records.
    reviews:{complete:true, total:6, neutral_review_count:2, positive_review_count:3,
      records:[{review_id:'r-' + score, star_level:1}]},
    score:{complete:true, value:score},
    stats:{complete:true, value:{total_count:1, product_count:1}}
  };
}

async function setup(t) {
  const f = await fixture(t);
  const web = await f.website();
  const first = await f.device();
  const other = await f.device();
  const send = async (client, route, input, status) =>
    (await f.request('device/' + route, client, input, status)).data;
  await send(first, 'shops/bind', {shop});
  await send(first, 'health', {enabled:true});
  const read = async (site = key) => {
    const website = (await f.request('overview', web)).data;
    assert.deepEqual(await send(first, 'overview'), website);
    assert.deepEqual(await send(other, 'overview'), website);
    const matches = website.shops.filter(row => row.key === site);
    assert.equal(matches.length, 1);
    return matches[0].snapshot;
  };
  async function start(client = first, site = shop) {
    const {sequence} = await send(client, 'sync/start', {shop:site, force:true});
    assert.ok(Number.isSafeInteger(sequence));
    return sequence;
  }
  const finish = (client, sequence, snapshot, {status = 200, site = key} = {}) =>
    send(client, 'sync/finish', {key:site, sequence, snapshot}, status);
  async function save(snapshot) {
    f.advance(1);
    assert.deepEqual(await finish(first, await start(), snapshot), {saved:true});
    return read();
  }
  const initial = await save(full(201));
  assert.equal(initial.score.value, 201);
  return {...f, web, first, other, send, read, start, finish, save, initial};
}

test('68/75/77: project complete counts at read time, decline stale or invalid windows and keep older detail through a failure',async t=>{
  const {send,first,save,initial,restart,advance}=await setup(t);
  const window=async()=>{
    const {shops,summary}=await send(first,'overview');
    assert.equal(shops[0].basic_negative_review_rate,summary?.basic_negative_review_rate);
    return shops[0].basic_negative_review_rate;
  };
  assert.equal(await window(),undefined);
  const at=initial.reviews.observedAt, day=86400000;
  const snapshot=full(205);
  const review=snapshot.reviews;
  const record=review.records[0];
  Object.assign(review,{review_count:6,total:2001});
  Object.assign(record,{review_time:at-30*day+3});
  snapshot.basic_negative_review_rate=.7;
  snapshot.stats.value.total_rate=0;
  const saved=await save(snapshot);
  assert.equal(saved.reviews.review_count,6);
  assert.equal(saved.basic_negative_review_rate,undefined);
  assert.equal(await window(),1/6);
  await restart();
  advance(2);
  assert.equal(await window(),1/6);
  advance(1);
  assert.equal(await window(),undefined);
  record.review_time=at;
  await save(snapshot);
  assert.equal(await window(),1/6);
  const failed=await save({...snapshot,reviews:{...review,requestFailed:true,records:[],review_count:5}});
  assert.equal(failed.reviews.attempt,'failed');
  assert.deepEqual(failed.reviews.records,[record]);
  assert.equal(await window(),undefined);
  await save({...snapshot,reviews:{...review,records:[],review_count:5}});
  assert.equal(await window(),0);
  await save({...snapshot,reviews:{...review,records:[record,record],review_count:7}});
  assert.equal(await window(),undefined);
  await save({...snapshot,reviews:{...review,review_count:2001}});
  assert.equal(await window(),undefined);
});

test('94: a late or repeated receipt cannot overwrite the winning snapshot, even after service restart', async t => {
  const {first, other, read, start, finish, initial, restart, advance} = await setup(t);
  const old = await start(first);
  const latest = await start(other);
  assert.ok(latest > old);
  advance(1);
  assert.deepEqual(await finish(first, old, full(202)), {saved:false});
  assert.deepEqual(await finish(first, latest, full(203)), {saved:false});
  assert.deepEqual(await read(), initial);
  assert.deepEqual(await finish(other, latest, full(204)), {saved:true});
  const winner = await read();
  assert.equal(winner.score.value, 204);
  assert.equal(winner.violations.records[0].record_id, 'v-204');
  await restart();
  advance(1);
  assert.deepEqual(await finish(first, old, full(205)), {saved:false});
  assert.deepEqual(await finish(other, latest, full(206)), {saved:true});
  assert.deepEqual(await read(), winner);
});

test('94: errors and partial reads retain prior sections and timestamps, complete empty reads replace them', async t => {
  const {save, initial, read, restart} = await setup(t);
  const error = {error:'模拟读取失败'};
  const failed = await save({violations:error, reviews:error, score:error, stats:error});
  for (const name of ['violations','reviews','score','stats']) {
    const {attemptedAt} = failed[name];
    assert.ok(attemptedAt > initial[name].observedAt);
    assert.deepEqual(failed[name], {...initial[name], attemptedAt, attempt:'failed', error:error.error});
  }
  const partial = await save({
    violations:{complete:false, total:2, records:[{record_id:'partial'}]},
    reviews:{complete:false, records:[]},
    score:{complete:true, value:0},
    stats:error
  });
  for (const name of ['violations','reviews']) {
    const {attemptedAt} = partial[name];
    assert.ok(attemptedAt > failed[name].attemptedAt);
    assert.deepEqual(partial[name], {...initial[name], attemptedAt, attempt:'partial'});
  }
  assert.equal(partial.score.value, 0);
  assert.deepEqual(partial.stats.value, initial.stats.value);
  assert.equal(partial.shop_status, initial.shop_status);
  await restart();
  assert.deepEqual(await read(), partial);
  const empty = await save({
    violations:{complete:true, records:[], total:0},
    reviews:{complete:true, records:[], total:3, neutral_review_count:1, positive_review_count:2},
    score:{complete:true, value:202}, stats:{complete:true, value:{total_count:0}}
  });
  for (const name of ['violations','reviews']) {
    assert.equal(empty[name].attempt, 'complete');
    assert.ok(empty[name].observedAt > partial[name].attemptedAt);
    assert.deepEqual(empty[name].records, []);
  }
  assert.equal(empty.reviews.neutral_review_count, 1);
  assert.equal(empty.reviews.positive_review_count, 2);
  assert.equal(empty.stats.value.total_count, 0);
  await restart();
  assert.deepEqual(await read(), empty);
});

test('94: an ignore and restore cycle permanently cancels the prior in-flight read', async t => {
  const {first, other, start, send, finish, initial, advance, read, save, restart} = await setup(t);
  const old = await start();
  const pending = await start(first, sister);
  const ignore = ignored => send(other, 'shops/ignore', {keys:[key], ignored});
  await ignore(true);
  assert.deepEqual(await send(first, 'sync/start', {shop, force:true}), {skipped:'ignored'});
  await restart();
  await ignore(false);
  advance(1);
  // No newer start has superseded this request. The ignore itself must have canceled it.
  assert.deepEqual(await finish(first, old, full(202)), {saved:false});
  assert.deepEqual(await read(), initial);
  // A different site on the same seller grant and device keeps its in-flight sequence.
  assert.deepEqual(await finish(first, pending, full(204), {site:siblingKey}), {saved:true});
  assert.equal((await read(siblingKey)).score.value, 204);
  assert.equal((await save(full(203))).score.value, 203);
});

test('94: toggling account health statistics off and on cancels pending writes across sites and devices', async t => {
  const {first, other, web, request, send, start, finish, initial, advance, read, save} = await setup(t);
  assert.deepEqual(await finish(other, await start(other, sister), full(204), {site:siblingKey}), {saved:true});
  const siblingInitial = await read(siblingKey);
  assert.equal(siblingInitial.score.value, 204);
  const old = await start();
  const pending = await start(other, sister);
  await send(other, 'health', {enabled:false});
  assert.deepEqual(await send(first, 'sync/start', {shop, force:true}), {skipped:'disabled'});
  await request('health', web, {enabled:true});
  advance(1);
  assert.deepEqual(await finish(first, old, full(202)), {saved:false});
  assert.deepEqual(await finish(other, pending, full(205), {site:siblingKey}), {saved:false});
  assert.deepEqual(await read(), initial);
  assert.deepEqual(await read(siblingKey), siblingInitial);
  assert.equal((await save(full(203))).score.value, 203);
});

test('94: a violation list contradicting its own total cannot clear the last complete records', async t => {
  const {start, first, finish, read, initial, advance} = await setup(t);
  const row = {record_id:'v-repeated'};
  for (const records of [[], [row], [row, row]]) {
    advance(1);
    const snapshot = full(202);
    snapshot.violations.records = records;
    await finish(first, await start(), snapshot, {status:400});
    assert.deepEqual(await read(), initial);
  }
});

test('94: a later sequence wins a timestamp tie without changing the clock or accepting a replay', async t => {
  const {start, first, finish, read, initial} = await setup(t);
  const latest = await start();
  const snapshot = full(202);
  snapshot.shop_status = 3;
  snapshot.stats.value.total_count = 2;
  assert.deepEqual(await finish(first, latest, snapshot), {saved:true});
  const after = await read();
  assert.equal(after.score.value, 202);
  assert.equal(after.shop_status, 3);
  assert.equal(after.stats.value.total_count, 2);
  assert.deepEqual(after.violations.records, snapshot.violations.records);
  assert.deepEqual(after.reviews.records, snapshot.reviews.records);
  for (const name of ['violations','reviews','score','stats']) {
    assert.equal(after[name].observedAt, initial[name].observedAt);
    assert.equal(after[name].attemptedAt, initial[name].attemptedAt);
  }
  assert.deepEqual(await finish(first, latest, full(203)), {saved:true});
  assert.deepEqual(await read(), after);
});

test('94: a backward clock rejects even a newer sequence and leaves every saved section intact', async t => {
  const {db, start, first, finish, read, initial, advance, restart, save} = await setup(t);
  const latest = await start();
  advance(-1);
  const snapshot = full(202);
  snapshot.shop_status = 3;
  assert.deepEqual(await finish(first, latest, snapshot), {saved:false});
  await restart();
  assert.deepEqual(await read(), initial);
  const legacy = {score:{value:initial.score.value, observedAt:initial.score.observedAt}};
  await db.query('UPDATE operations_shops SET snapshot = $1 WHERE shop_key = $2', [JSON.stringify(legacy), key]);
  assert.deepEqual(await finish(first, await start(), snapshot), {saved:false});
  assert.deepEqual(await read(), legacy);
  advance(1);
  assert.equal((await save(full(203))).score.value, 203);
});
