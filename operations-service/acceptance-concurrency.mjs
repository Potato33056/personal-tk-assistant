import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {operationsShopKey} from '../src/operations-model.js';
import {createOperationsService} from './server.mjs';

function fixtureShop(index) {
  return {
    sellerId:'900719925474099410' + index, bindingKey:'900719925474099510' + index + 'SG',
    region:'SG', origin:'https://seller-sg.tiktok.com', name:'模拟店 ' + index
  };
}

function result(shop, sequence, marker) {
  return {key:operationsShopKey(shop), sequence, snapshot:{
    violations:{complete:true, records:[{record_id:'V-' + marker}]},
    reviews:{complete:true, records:[{review_id:'R-' + marker, star_level:1}]},
    score:{complete:true, value:marker}, stats:{complete:true, value:{total_count:marker}}
  }};
}

function checkSnapshot(shops, shop, marker) {
  const rows = shops.filter(row => row.key === operationsShopKey(shop));
  assert.equal(rows.length, 1);
  const {snapshot} = rows[0];
  assert.deepEqual(snapshot.violations.records, [{record_id:'V-' + marker}]);
  assert.deepEqual(snapshot.reviews.records, [{review_id:'R-' + marker, star_level:1}]);
  assert.equal(snapshot.score.value, marker);
  assert.equal(snapshot.stats.value.total_count, marker);
}

test('five simulated device sessions share bindings and snapshots on one in-memory service', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const epoch = Date.UTC(2026, 11, 15);
  let clock = epoch;
  const account = {username:'local-fixture', password:randomUUID()};
  const origin = 'https://operations.invalid';
  const server = await createOperationsService({db, ...account, webOrigin:origin, now:() => clock, fixtureMode:true});

  // Dispatch to the service directly. No listening socket, remote store or persisted session.
  async function request(route, headers, input, expected = 200) {
    const req = Readable.from(input === undefined ? [] : [Buffer.from(JSON.stringify(input))]);
    Object.assign(req, {url:'/api/v1/' + route, method:input === undefined ? 'GET' : 'POST', headers});
    let status, responseHeaders;
    const body = await new Promise(resolve => server.emit('request', req, {
      writeHead(code, values) {status = code; responseHeaders = new Headers(values);},
      end:resolve
    }));
    assert.equal(status, expected, route + ' HTTP status');
    return {data:JSON.parse(body), headers:responseHeaders};
  }
  const device = async (token, route, input, expected) =>
    (await request('device/' + route, {authorization:'Bearer ' + token}, input, expected)).data;
  async function login(browserId) {
    const {data} = await request('device/login', {}, {...account, browserId});
    assert.equal(data.username, account.username);
    assert.ok(data.credential);
    return data.credential;
  }
  async function webLogin() {
    const {headers} = await request('login', {origin}, account);
    return {origin, cookie:headers.get('set-cookie').split(';')[0]};
  }
  const browsers = Array.from({length:5}, () => randomUUID());
  const devices = await Promise.all(browsers.map(login));
  assert.equal(new Set(devices).size, 5);
  let web = await webLogin();
  const all = action => Promise.all(devices.map(action));
  async function readShared() {
    const [website, ...clients] = await Promise.all([
      request('overview', web).then(response => response.data),
      ...devices.map(token => device(token, 'overview'))
    ]);
    for (const client of clients) assert.deepEqual(client, website);
    return website;
  }

  assert.deepEqual(await readShared(), {healthEnabled:false, shops:[]});
  const shops = browsers.map((_, index) => fixtureShop(index));
  await all(async (token, i) => {
    const shop = shops[i];
    assert.deepEqual(await device(token, 'shops/status', {shop}), {bound:false});
    assert.deepEqual(await device(token, 'sync/start', {shop}), {skipped:'unbound'});
    const bound = await device(token, 'shops/bind', {shop});
    assert.equal(bound.shop.key, operationsShopKey(shop));
    assert.deepEqual(await device(token, 'sync/start', {shop}), {skipped:'disabled'});
  });
  await request('health', web, {enabled:true});
  await all(async (token, i) => {
    assert.deepEqual(await device(token, 'shops/status', {shop:shops[(i + 1) % 5]}), {bound:true});
    const {sequence} = await device(token, 'sync/start', {shop:shops[i]});
    assert.equal(sequence, 1);
    assert.deepEqual(await device(token, 'sync/finish', result(shops[i], sequence, 100 + i)), {saved:true});
  });
  const first = await readShared();
  assert.equal(first.healthEnabled, true);
  assert.equal(first.shops.length, 5);
  shops.forEach((shop, i) => checkSnapshot(first.shops, shop, 100 + i));
  t.diagnostic('Five distinct first bindings and four-section snapshots agree across all devices and the website.');

  // Race on a sixth, initially unbound site. Two automatic starts per device
  // should issue one sequence per device, and only the latest sequence may save.
  clock += 1000;
  const shared = fixtureShop(5);
  const key = operationsShopKey(shared);
  const binds = await all(token => device(token, 'shops/bind', {shop:shared}));
  for (const binding of binds) assert.equal(binding.shop.key, key);
  const sequences = await all(async token => {
    const start = () => device(token, 'sync/start', {shop:shared});
    const attempts = await Promise.all([start(), start()]);
    assert.equal(attempts.filter(attempt => attempt.skipped === 'interval').length, 1);
    return attempts.find(attempt => attempt.sequence)?.sequence;
  });
  assert.deepEqual([...sequences].sort((a,b) => a - b), [1,2,3,4,5]);
  const winner = sequences.indexOf(5);
  const other = (winner + 1) % 5;
  assert.deepEqual(await device(devices[other], 'sync/finish', result(shared, 5, 190)), {saved:false});
  const finishes = await all((token, i) => device(token, 'sync/finish', result(shared, sequences[i], 110 + i)));
  finishes.forEach(({saved}, i) => assert.equal(saved, i === winner));
  const merged = await readShared();
  assert.equal(merged.shops.length, 6);
  assert.deepEqual(merged.shops.filter(shop => shop.key !== key), first.shops);
  checkSnapshot(merged.shops, shared, 110 + winner);
  clock += 1000;
  assert.deepEqual(await device(devices[winner], 'sync/finish', result(shared, 5, 191)), {saved:true});
  assert.deepEqual(await device(devices[other], 'sync/finish', result(shared, sequences[other], 192)), {saved:false});
  assert.deepEqual(await readShared(), merged);
  t.diagnostic('Five concurrent binds produced one shared site. Ten starts issued five sequences and one stored result.');

  const force = token => device(token, 'sync/start', {shop:shared, force:true});
  const pending = await force(devices[0]);
  await device(devices[1], 'shops/ignore', {keys:[key], ignored:true});
  for (const skipped of await all(force)) assert.deepEqual(skipped, {skipped:'ignored'});
  assert.deepEqual(await device(devices[0], 'sync/finish', result(shared, pending.sequence, 193)), {saved:false});
  const ignored = await readShared();
  assert.deepEqual(ignored.shops, merged.shops.map(shop => shop.key === key ? {...shop, ignored:true} : shop));
  await device(devices[2], 'shops/ignore', {keys:[key], ignored:false});
  assert.deepEqual(await readShared(), merged);
  const resumed = await force(devices[3]);
  assert.deepEqual(await device(devices[3], 'sync/finish', result(shared, resumed.sequence, 120)), {saved:true});
  const restored = await readShared();
  checkSnapshot(restored.shops, shared, 120);
  t.diagnostic('Ignoring blocked queued and new writes. Restoration preserved the snapshot and allowed a new sync.');

  const loggedOut = devices[0];
  await device(loggedOut, 'logout', {});
  await device(loggedOut, 'overview', undefined, 401);
  await device(loggedOut, 'shops/ignore', {keys:[key], ignored:true}, 401);
  for (const token of devices.slice(1)) assert.deepEqual(await device(token, 'overview'), restored);
  devices[0] = await login(browsers[0]);
  await device(loggedOut, 'overview', undefined, 401);
  assert.deepEqual(await device(devices[0], 'sync/start', {shop:shared}), {skipped:'interval'});
  assert.deepEqual(await readShared(), restored);

  clock = epoch + 7 * 86_400_000 - 1;
  for (const overview of await all(token => device(token, 'overview'))) assert.deepEqual(overview, restored);
  clock++;
  await Promise.all(devices.slice(1).map(token => device(token, 'overview', undefined, 401)));
  assert.deepEqual(await device(devices[0], 'overview'), restored);
  web = await webLogin();
  await Promise.all(browsers.slice(1).map(async (id, i) => {devices[i + 1] = await login(id);}));
  assert.deepEqual(await readShared(), restored);
  t.diagnostic('Logout and seven-day expiry isolated individual sessions. All five reauthenticated devices read the same data.');

  // A UI page size is not an ingestion limit. Verify a full list survives a
  // later, invalid upload without losing the last rows or fields in other sections.
  const send = (route, input, status) => device(devices[0], route, input, status);
  const begin = async () => (await send('sync/start', {shop:shared, force:true})).sequence;
  const full = result(shared, await begin(), 130);
  full.snapshot.violations.records = Array.from({length:51}, (_,i)=>({record_id:String(i+1)}));
  full.snapshot.reviews.records = Array.from({length:1000}, (_,i)=>({review_id:String(i+1),star_level:2}));
  assert.deepEqual(await send('sync/finish',full),{saved:true});
  const large = await readShared();
  const snapshot = large.shops.find(shop=>shop.key===key).snapshot;
  assert.equal(snapshot.reviews.records.at(-1).review_id,'1000');
  assert.equal(snapshot.violations.records.at(-1).record_id,'51');
  clock++;
  const invalid = result(shared, await begin(), 131);
  invalid.snapshot.reviews.records = [...full.snapshot.reviews.records, {review_id:'1001',star_level:1}];
  assert.match((await send('sync/finish',invalid,413)).error,/未保存/);
  invalid.snapshot.reviews.records = [{star_level:1}];
  assert.match((await send('sync/finish',invalid,400)).error,/有效编号/);
  assert.deepEqual(await readShared(),large);
  t.diagnostic('76: all clients retain 51 violations and 1000 reviews after oversized or unidentified lists.');
});
