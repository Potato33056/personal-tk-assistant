import assert from 'node:assert/strict';
import test from 'node:test';
import {healthSyncBatches, operationsShopKey} from '../src/operations-model.js';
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

test('74/75/94: reading old review records filters both device and web results without rewriting stored history', async t => {
  const {db,initial,read,web,request,first,send}=await setup(t);
  const old=structuredClone(initial);
  const row={review_id:'r-88',star_level:'2',review_time:initial.reviews.observedAt,review_text:'内容',
    is_replied:false,review_image_urls:['https://images.invalid/ok'],product_id:'9007199254740994099'};
  const allowed={...initial.reviews,records:[row],review_count:6,cutoffTime:row.review_time-2592000000};
  old.reviews={...allowed,buyer_name:'discard',raw_review:{user:'discard'},records:[
    {...row,user_name:'discard',buyer_name:'discard',extra:{user:'discard'},reply_text:{buyer:'discard'},
      review_image_urls:[...row.review_image_urls,0,null,{buyer:'discard'}]},
    {review_id:'r-89',star_level:5,review_text:'discard'}]};
  const put=()=>db.query('UPDATE operations_shops SET snapshot=$1 WHERE shop_key=$2',[JSON.stringify(old),key]);
  await put();
  const mixed={...initial.reviews,records:[row],cutoffTime:allowed.cutoffTime};
  assert.deepEqual(await read(),{...initial,reviews:mixed});
  const result=(await request('overview',web)).data;
  assert.doesNotMatch(JSON.stringify(result),/discard/);
  assert.equal(result.shops[0].basic_negative_review_rate,undefined);
  assert.equal(result.summary?.basic_negative_review_rate,undefined);
  assert.deepEqual((await send(first,'shops/bind',{shop})).shop.snapshot.reviews,mixed);
  assert.deepEqual((await db.query('SELECT snapshot FROM operations_shops WHERE shop_key=$1',[key])).rows[0].snapshot,old);
  old.reviews.records.pop();
  await put();
  assert.equal((await request('overview',web)).data.shops[0].basic_negative_review_rate,1/6);
  Object.assign(old.reviews,{attempt:'failed',error:'读取失败',attemptedAt:row.review_time+100});
  await put();
  assert.deepEqual((await read()).reviews,{...allowed,attempt:'failed',error:'读取失败',attemptedAt:row.review_time+100});
});

function largeWindow(at, v = 245, r = 156) {
  const data = full(213);
  data.violations = {complete:true, total:v, records:Array.from({length:v}, (_,i) => ({
    record_id:'v-'+i, reason:'模拟', raw_record:'discard'
  }))};
  Object.assign(data.reviews, {total:3000, review_count:r+5, records:Array.from({length:r}, (_,i) => ({
    review_id:'r-'+i, review_time:at, star_level:i%2+1, user_name:'discard', raw_review:{value:'discard'}
  }))});
  return data;
}

async function openBatches(f, {client=f.first, site=shop, data=largeWindow(f.initial.score.observedAt)}={}) {
  const ticket = await f.send(client,'sync/start',{shop:site, force:true, batchSize:200});
  assert.equal(ticket.batchSize,200);
  assert.ok(ticket.batchId);
  const packets = healthSyncBatches(data).map(p => ({...p, key:operationsShopKey(site),
    batchId:ticket.batchId, sequence:ticket.sequence}));
  const post = (index, patch={}, status=200, sender=client) =>
    f.send(sender,'sync/batch',{...packets[index],...patch},status);
  return {post, packets};
}

test('61/65/75/94: readers see a single atomic update across a restart and duplicate receipts', async t => {
  const f = await setup(t);
  const pending = async () => (await f.db.query('SELECT sync_batch FROM operations_shops WHERE shop_key=$1',[key])).rows[0].sync_batch;
  const {post, packets} = await openBatches(f);
  const old = f.initial;
  const first = {received:1,saved:false};
  assert.deepEqual(await post(0),first);
  assert.equal((await pending()).pending.violations.records.length,200);
  assert.doesNotMatch(JSON.stringify(await pending()),/discard|user_name|raw_review/);
  assert.deepEqual(await f.read(),old);
  await f.restart();
  assert.deepEqual(await post(0),first);
  assert.deepEqual(await post(1),{received:2,saved:false});
  assert.deepEqual(await f.read(),old);
  assert.doesNotMatch(JSON.stringify(await f.send(f.first,'overview')),/batchId|sync_batch|pending|discard/);
  assert.deepEqual(await post(2),{received:3,saved:true});
  assert.equal((await pending()).pending,undefined);
  const saved = await f.read();
  assert.equal(saved.score.observedAt,old.score.observedAt);
  assert.equal(saved.score.value,213);
  assert.equal(saved.violations.records.length,245);
  assert.equal(saved.violations.records.at(-1).record_id,'v-244');
  assert.equal(saved.reviews.records.length,156);
  assert.equal(saved.reviews.records.at(-1).review_id,'r-155');
  assert.equal(saved.reviews.review_count,161);
  assert.equal(saved.reviews.total,3000);
  assert.equal((await f.send(f.other,'overview')).summary.basic_negative_review_rate,156/161);
  assert.doesNotMatch(JSON.stringify(saved),/discard|user_name|raw_review/);
  f.advance(10);
  assert.deepEqual(await post(2),{received:3,saved:true});
  assert.deepEqual(await post(0),first);
  await post(2,{snapshot:packets[1].snapshot},400);
  assert.deepEqual(await f.read(),saved);
  assert.equal((await f.send(f.first,'sync/start',{shop})).skipped,'interval');
});

test('75/94: reject gaps, mismatched retries, forged head data, duplicate IDs, invalid ratings and truncated lists', async t => {
  const f = await setup(t);
  const {post, packets} = await openBatches(f);
  await post(1,{},400);
  await post(0,{reviewsCount:1001},400);
  await post(0,{part:0},400);
  await post(0,{snapshot:{...packets[0].snapshot,violations:{records:[]}}},400);
  assert.deepEqual(await post(0),{received:1,saved:false});
  await post(0,{snapshot:{...packets[0].snapshot,shop_status:3}},400);
  await post(1,{violationsCount:246},400);
  await post(1,{snapshot:{...packets[1].snapshot,score:{complete:true,value:0}}},400);
  const invalid = structuredClone(packets[1].snapshot);
  invalid.violations.records[0].record_id = ' v-0 ';
  await post(1,{snapshot:invalid},400);
  invalid.violations.records[0].record_id = 'v-200';
  invalid.reviews.records[0].star_level = 4;
  await post(1,{snapshot:invalid},400);
  assert.deepEqual(await f.send(f.first,'sync/finish',packets[0]),{saved:false});
  assert.deepEqual(await post(1),{received:2,saved:false});
  await post(2,{snapshot:{violations:{records:[]},reviews:{records:[{review_id:'r-0',star_level:1}]}}},400);
  const data = largeWindow(f.initial.score.observedAt,201,0);
  data.violations.total++;
  const next = await openBatches(f,{data});
  assert.deepEqual(await post(2),{saved:false});
  await next.post(0);
  await next.post(1,{},400);
  assert.deepEqual(await f.read(),f.initial);
  const partial = largeWindow(f.initial.score.observedAt,201,0);
  partial.reviews = {complete:false,requestFailed:true,records:null,error:'模拟读取失败'};
  const final = await openBatches(f,{data:partial});
  await final.post(0);
  assert.deepEqual(await final.post(1),{received:2,saved:true});
  const saved = await f.read();
  assert.deepEqual(saved.reviews.records,f.initial.reviews.records);
  assert.equal(saved.reviews.attempt,'failed');
  assert.equal(saved.violations.records.length,201);
});

test('75/94: another device, site, login, disabled switch, ignore or revoked grant cannot continue a pending read', async t => {
  const f = await setup(t);
  const clear = async () => assert.equal((await f.db.query('SELECT sync_batch FROM operations_shops WHERE shop_key=$1',[key])).rows[0].sync_batch,null);
  const start = async (client = f.first) => {
    const batch = await openBatches(f,{client});
    await batch.post(0);
    return batch;
  };
  const {post,packets} = await start();
  assert.deepEqual(await post(1,{},200,f.other),{saved:false});
  assert.deepEqual(await post(1,{batchId:'invalid'}),{saved:false});
  await f.start(f.first,sister);
  const twin = await openBatches(f,{site:sister});
  assert.equal(twin.packets[0].sequence,packets[0].sequence);
  assert.deepEqual(await post(0,{key:siblingKey}),{saved:false});
  await f.send(f.other,'shops/ignore',{keys:[key],ignored:true});
  await clear();
  await f.send(f.other,'shops/ignore',{keys:[key],ignored:false});
  assert.deepEqual(await post(1),{saved:false});
  const before = await start();
  await f.send(f.other,'health',{enabled:false});
  await clear();
  await f.send(f.other,'health',{enabled:true});
  assert.deepEqual(await before.post(1),{saved:false});
  const browser = '81000000-0000-4000-8000-000000000000';
  const old = await start(await f.device(browser));
  const renewed = await f.device(browser);
  await clear();
  await old.post(1,{},401);
  assert.deepEqual(await old.post(1,{},200,renewed),{saved:false});
  const logout = await start(renewed);
  await f.send(renewed,'logout',{});
  await clear();
  await logout.post(1,{},401);
  assert.deepEqual(await f.read(),f.initial);
  const unlink = await start();
  const {revision} = (await f.send(f.other,'overview')).bindings[0];
  await f.send(f.other,'shops/unbind',{bindingKey:shop.bindingKey,revision});
  await clear();
  assert.deepEqual(await unlink.post(1),{saved:false});
});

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
