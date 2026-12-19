import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {operationsShopKey} from '../src/operations-model.js';
import {fixture} from './acceptance-fixture.mjs';

const firstGrant = '9007199254740994101SG';
const otherGrant = '9007199254740994102TH';
const a = {bindingKey:firstGrant, sellerId:'9007199254740993101', region:'SG',
  name:'模拟店', origin:'https://seller-sg.tiktok.com'};
const b = {...a, sellerId:'9007199254740993102', region:'MY', origin:'https://seller-my.tiktok.com'};
const c = {...a, bindingKey:otherGrant, region:'TH', origin:'https://seller-th.tiktok.com'};
const grant = (data, key = firstGrant) => data.bindings.find(row => row.bindingKey === key);
const site = (data, shop) => data.shops.find(row => row.key === operationsShopKey(shop));
const target = ({bindingKey, revision}) => ({bindingKey, revision});

async function setup(t, options) {
  const f = await fixture(t, options);
  const web = await f.website();
  const device = await f.device();
  const send = async (path, data, status) => (await f.request('device/' + path, device, data, status)).data;
  const read = async () => {
    const result = (await f.request('overview', web)).data;
    // Only the website shows the time. All other fields in these samples
    // should still agree, including the device's shelving and ignore flags.
    const deviceData=await send('overview');
    const {ownerExport,...shared}=result;
    assert.equal(deviceData.ownerExport,undefined);
    assert.deepEqual(deviceData,{...shared,shops:result.shops.map(({shelvedAt,...row})=>row)});
    return result;
  };
  const shelve = (binding, shelved, status) =>
    f.request('shops/shelve', web, {...target(binding), shelved}, status);
  const unbind = (binding, status) => send('shops/unbind', target(binding), status);
  const finish = (shop, sequence, value) => send('sync/finish', {
    key:operationsShopKey(shop), sequence, snapshot:{
      violations:{complete:true, records:[{record_id:'v-' + value}]},
      reviews:{complete:true, records:[{review_id:'r-' + value, star_level:1}]},
      score:{complete:true, value}, stats:{complete:true, value:{total_count:1}}
    }
  });
  async function sync(shop, score) {
    f.advance(1);
    const {sequence} = await send('sync/start', {shop, force:true});
    assert.ok(Number.isSafeInteger(sequence));
    assert.deepEqual(await finish(shop, sequence, score), {saved:true});
  }
  return {...f, web, send, read, shelve, unbind, finish, sync};
}

test('79: shelving one grant applies to its sites without changing ignore flags or stopping health sync', async t => {
  const {send, read, shelve, unbind, sync, restart, request, website} = await setup(t);
  await send('shops/bind', {shop:a});
  await send('shops/bind', {shop:c});
  await send('health', {enabled:true});
  assert.deepEqual(await send('shops/status', {shop:b}), {bound:true});
  await sync(a, 201);
  const single = grant(await read());
  await sync(b, 202); // New site identified by sync under the existing seller grant.
  await shelve(single, true, 409);
  await unbind(single, 409);
  await send('shops/ignore', {keys:[operationsShopKey(a)], ignored:true});
  const before = await read();
  assert.equal(before.bindings.length, 2);
  const initial = grant(before);
  assert.equal(initial.manageable, true);
  assert.equal(initial.canUnbind, true);
  assert.equal(initial.shelved, false);
  assert.ok(Number.isSafeInteger(initial.revision));
  assert.equal(initial.boundAt, site(before, a).boundAt);
  assert.deepEqual([...initial.siteKeys].sort(), [a,b].map(operationsShopKey).sort());
  assert.deepEqual(grant(before, otherGrant).siteKeys, [operationsShopKey(c)]);
  assert.equal(site(before, a).ignored, true);
  assert.ok(before.shops.every(shop => shop.shelved === false));

  const secondWeb = await website();
  const race = await Promise.all([
    shelve(initial, true, [200,409]),
    request('shops/shelve', secondWeb, {...target(initial), shelved:true}, [200,409])
  ]);
  assert.deepEqual(race.map(r => r.status).sort(), [200,409]);
  assert.deepEqual(race.find(r => r.status === 200).data, {ok:true});
  await restart();
  const paused = await read();
  const current = grant(paused);
  assert.notEqual(current.revision, initial.revision);
  assert.equal(current.shelved, true);
  assert.equal(current.manageable, true);
  assert.equal(current.canUnbind, false);
  for (const shop of [a,b]) assert.deepEqual(site(paused, shop), {...site(before, shop), shelved:true,
    shelvedAt:Date.UTC(2026,11,15)+2});
  assert.deepEqual(site(paused, c), site(before, c));
  await shelve(initial, false, 409);
  await shelve(current, true, 409);
  await unbind(current, 409);
  assert.deepEqual(await send('sync/start', {shop:a, force:true}), {skipped:'ignored'});
  await sync(b, 203);
  assert.equal(site(await read(), b).snapshot.score.value, 203);
  assert.equal(site(await read(), b).shelvedAt,site(paused,b).shelvedAt);

  assert.deepEqual((await shelve(current, false)).data, {ok:true});
  const restored = await read();
  assert.equal(grant(restored).shelved, false);
  assert.equal(grant(restored).canUnbind, true);
  assert.notEqual(grant(restored).revision, current.revision);
  assert.deepEqual(site(restored, a), site(before, a));
  assert.equal(site(restored, b).shelved, false);
  assert.equal(site(restored, b).snapshot.score.value, 203);
  await unbind(initial, 409);
  assert.deepEqual(await read(), restored);
});

test('79: upgraded shelves have no inferred time, restoration clears it and a new pause uses the server clock',async t=>{
  const {send,read,shelve,advance,restart,request,web,db}=await setup(t,{fixtureMode:false});
  await send('shops/bind',{shop:a});
  await send('shops/bind',{shop:c});
  const before=await read();
  await shelve(grant(before),true);
  // Simulate the schema used before the timestamp existed.
  await db.exec('ALTER TABLE operations_bindings DROP COLUMN shelved_at');
  await restart();
  const legacy=await read();
  assert.deepEqual(site(legacy,a),{...site(before,a),shelved:true});
  assert.equal(grant(legacy).manageable,true);
  await shelve(grant(legacy),false);
  advance(45678);
  const current=grant(await read());
  await request('shops/shelve',web,{...target(current),shelved:true,shelvedAt:1});
  const first=await read();
  assert.equal(site(first,a).shelvedAt,Date.UTC(2026,11,15)+45678);
  assert.deepEqual(site(first,c),site(before,c));
  advance(1000);
  await shelve(current,true,409);
  assert.deepEqual(await read(),first);
  await shelve(grant(first),false);
  await restart();
  const restored=await read();
  assert.deepEqual(restored.shops,before.shops);
  assert.equal((await db.query('SELECT shelved_at FROM operations_bindings WHERE binding_key=$1',[firstGrant])).rows[0].shelved_at,null);
  advance(5000);
  await shelve(grant(restored),true);
  const final=await read();
  assert.equal(site(final,a).shelvedAt,site(first,a).shelvedAt+6000);
  assert.deepEqual(site(final,c),site(before,c));
});

test('79/87: website totals exclude a shelved grant, device totals and pinned history survive until restore',async t=>{
  const {send,web,request,shelve,advance}=await setup(t);
  const overview=async()=>(await request('overview',web)).data;
  await send('health',{enabled:true});
  for(const shop of [a,c]){
    await send('shops/bind',{shop});
    advance(1);
    const {sequence}=await send('sync/start',{shop,force:true});
    const records=[{record_id:'123456789',appeal_status:1}];
    const snapshot={violations:{complete:true,records,total:records.length},
      reviews:{complete:true,records:[{review_id:'same',star_level:2,review_time:Date.UTC(2026,11,14)}],
        total:2000,review_count:shop===a?4:96,neutral_review_count:1,positive_review_count:shop===a?2:94},
      basic_negative_review_rate:0.98,score:{complete:true,value:201},stats:{complete:true,value:{total_count:0,total_rate:0}}};
    assert.deepEqual(await send('sync/finish',{key:operationsShopKey(shop),sequence,snapshot}),{saved:true});
  }
  const before=await overview();
  assert.equal(before.summary.actionable_record_count,2);
  assert.equal(before.summary.basic_negative_review_rate,.02);
  assert.equal(site(before,a).basic_negative_review_rate,.25);
  assert.equal(site(before,c).basic_negative_review_rate,1/96);
  assert.equal(site(before,a).snapshot.basic_negative_review_rate,undefined);
  await shelve(grant(before),true);
  const hidden=await overview();
  assert.equal(hidden.summary.actionable_record_count,1);
  assert.equal(hidden.summary.basic_negative_review_rate,1/96);
  assert.equal((await send('overview')).summary.basic_negative_review_rate,.02);
  assert.equal((await send('overview')).summary.actionable_record_count,2);
  assert.deepEqual(site(hidden,a).snapshot,site(before,a).snapshot);
  assert.deepEqual(site(hidden,c),site(before,c));
  await shelve(grant(hidden,otherGrant),true);
  const none=await overview();
  assert.equal(none.summary,undefined);
  assert.equal((await send('overview')).summary.actionable_record_count,2);
  await shelve(grant(none),false);
  await shelve(grant(none,otherGrant),false);
  const restored=await overview();
  assert.deepEqual(restored.summary,before.summary);
  assert.deepEqual(restored.shops,before.shops);
});

test('80/83/206: a fixture removal receipt belongs to one login, operation, revision and complete grant',async t=>{
  const f=await setup(t);
  const browser=randomUUID(),client=await f.device(browser);
  await f.send('shops/bind',{shop:a});
  await f.send('shops/bind',{shop:b});
  await f.send('shops/bind',{shop:c});
  const before=await f.read(),grantA=grant(before);
  const input={...target(grantA),requestId:randomUUID()};
  const receipt=(patch={},headers=client,status=200)=>f.request('device/shops/unbind-receipt',headers,{...input,...patch},status).then(r=>r.data);
  assert.deepEqual(await receipt(),{ok:false});
  await receipt({},f.web,401);
  await receipt({requestId:null},client,400);
  await receipt({bindingKey:1},client,400);
  await receipt({revision:'2'},client,400);
  await f.request('device/shops/unbind',client,{...input,requestId:''},400);
  assert.deepEqual(await f.read(),before);
  const competing={...input,requestId:randomUUID()};
  const attempts=await Promise.all([input,competing].map(data=>f.request('device/shops/unbind',client,data,[200,409])));
  const winner=attempts.findIndex(response=>response.status===200);
  assert.deepEqual(attempts.map(result=>result.status).sort(),[200,409]);
  const saved=[input,competing][winner],lost=[competing,input][winner];
  assert.deepEqual(attempts[winner].data,{...saved,ok:true});
  assert.deepEqual(await receipt(lost),{ok:false});
  assert.deepEqual(await receipt(saved),{ok:true,...saved});
  assert.deepEqual(await f.send('shops/unbind-receipt',saved),{ok:false});
  assert.deepEqual(await receipt({...saved,bindingKey:otherGrant}),{ok:false});
  assert.deepEqual(await receipt({...saved,revision:saved.revision-1}),{ok:false});
  await f.restart();
  assert.deepEqual(await receipt(saved),{ok:true,...saved});
  const current=await f.read();
  assert.deepEqual(current.shops,[site(before,c)]);
  assert.ok(!JSON.stringify(current).includes(saved.requestId));
  const next=await f.device(browser);
  await receipt(saved,client,401);
  assert.deepEqual(await receipt(saved,next),{ok:false});
  assert.deepEqual(await f.read(),current);
});

test('80: competing unbinds revoke only one grant, retain its snapshots and invalidate outstanding writes', async t => {
  const {send, read, request, device, unbind, sync, finish, restart, db} = await setup(t);
  await send('health', {enabled:true});
  await send('shops/bind', {shop:a});
  await send('shops/bind', {shop:c});
  await sync(a, 210);
  await sync(b, 211);
  await sync(c, 212);
  const before = await read();
  const pending = await send('sync/start', {shop:a, force:true});
  assert.ok(Number.isSafeInteger(pending.sequence));
  const binding = grant(before);
  const clients = await Promise.all([device(), device()]);
  const responses = await Promise.all(clients.map(client =>
    request('device/shops/unbind', client, target(binding), [200,409])));
  assert.deepEqual(responses.map(r => r.status).sort(), [200,409]);
  assert.deepEqual(responses.find(r => r.status === 200).data, {ok:true});
  const after = await read();
  assert.deepEqual(after.shops, [site(before, c)]);
  assert.deepEqual(after.bindings, [grant(before, otherGrant)]);
  // Session logout is a separate action in the client.
  for (const client of clients) assert.deepEqual((await request('device/overview', client)).data, after);
  await restart();
  assert.deepEqual(await read(), after);
  await unbind(binding, 409);
  assert.deepEqual(await finish(a, pending.sequence, 999), {saved:false});
  await send('shops/ignore', {keys:[operationsShopKey(a), operationsShopKey(c)], ignored:true}, 409);
  for (const shop of [a,b]) {
    assert.deepEqual(await send('shops/status', {shop}), {bound:false, revoked:true});
    assert.deepEqual(await send('sync/start', {shop, force:true}), {skipped:'unbound'});
    await send('shops/bind', {shop}, 409);
    const alternate = {...shop, bindingKey:otherGrant, name:'不能继承原授权记录'};
    await send('shops/bind', {shop:alternate}, 409);
    await send('sync/start', {shop:alternate, force:true}, 409);
    const {rows} = await db.query('SELECT snapshot, ignored FROM operations_shops WHERE shop_key = $1', [operationsShopKey(shop)]);
    assert.deepEqual(rows, [{snapshot:site(before, shop).snapshot, ignored:false}]);
  }
  assert.deepEqual(await read(), after);
  assert.deepEqual(await send('shops/status', {shop:c}), {bound:true});
});

test('45: an incomplete site selection or invalid action cannot change just the surviving shops',async t=>{
  const {send,read}=await setup(t);
  await send('shops/bind',{shop:a});
  await send('shops/bind',{shop:c});
  const key=operationsShopKey(a),another=operationsShopKey(c);
  const before=await read();
  for(const keys of [[],[key,key],[key,7],[key,null],[key,''],key]){
    await send('shops/ignore',{keys,ignored:true},400);
  }
  for(const ignored of [null,undefined,'true',1])await send('shops/ignore',{keys:[key],ignored},400);
  await send('shops/ignore',{keys:[key,operationsShopKey(b)],ignored:true},409);
  assert.deepEqual(await read(),before);
  assert.deepEqual(await send('shops/ignore',{keys:[key],ignored:true}),{ok:true});
  await send('shops/ignore',{keys:[key,another],ignored:true});
  assert.ok((await read()).shops.every(s=>s.ignored));
  await send('shops/ignore',{keys:[key,another],ignored:false});
  assert.deepEqual(await read(),before);
});

test('45,79,80: expiry while waiting for a site lock rolls back the action and authorization revision',async t=>{
  const start=Date.UTC(2026,11,15);
  let stamp=start,waits=0;
  const {send,read,db,unbind,shelve}=await setup(t,{now:()=>stamp});
  await send('shops/bind',{shop:a});
  const before=await read(),current=grant(before);
  const input={...target(current),requestId:randomUUID()};
  const transaction=db.transaction.bind(db);
  const wrapped=t.mock.method(db,'transaction',fn=>transaction(tx=>fn({
    async query(sql,args){
      const result=await tx.query(sql,args);
      if(/FROM operations_shops\b[\s\S]*FOR UPDATE/.test(sql)){
        stamp+=8*86400000;
        waits++;
      }
      return result;
    }
  })));
  try{
    for(const run of [()=>send('shops/ignore',{keys:[operationsShopKey(a)],ignored:true},401),
      ()=>shelve(current,true,401),()=>unbind(current,401),()=>send('shops/unbind',input,401)]){
      stamp=start;
      await run();
    }
  }finally{wrapped.mock.restore();stamp=start;}
  assert.equal(waits,4);
  assert.deepEqual(await send('shops/unbind-receipt',input),{ok:false});
  assert.deepEqual(await read(),before);
});

test('79–80: wrong session type, invalid inputs and unknown grants never change the active site', async t => {
  const {send, read, web, request, device, shelve, unbind} = await setup(t);
  await send('shops/bind', {shop:a});
  const before = await read();
  const binding = grant(before);
  await request('device/shops/unbind', web, target(binding), 401);
  await request('shops/shelve', {...(await device()), origin:web.origin}, {...target(binding), shelved:true}, 401);
  for (const input of [{revision:binding.revision}, {bindingKey:firstGrant}, {bindingKey:firstGrant, revision:1.5}]) {
    await request('shops/shelve', web, {...input, shelved:true}, 400);
    await send('shops/unbind', input, 400);
  }
  await shelve(binding, 'true', 400);
  await request('shops/shelve', web, target(binding), 400);
  const unknown = {...target(binding), bindingKey:otherGrant};
  await shelve(unknown, true, 409);
  await unbind(unknown, 409);
  assert.deepEqual(await read(), before);
});

test('79–80: two seller grants associated with the same site cannot manage it by either key', async t => {
  const {send, read, shelve, unbind, restart} = await setup(t);
  await send('shops/bind', {shop:a});
  await send('shops/bind', {shop:{...a, bindingKey:otherGrant}});
  await restart();
  const before = await read();
  assert.equal(before.shops.length, 1);
  for (const key of [firstGrant, otherGrant]) {
    const binding = grant(before, key);
    assert.equal(binding.manageable, false);
    assert.equal(binding.canUnbind, false);
    await shelve(binding, true, 409);
    await unbind(binding, 409);
  }
  assert.deepEqual(await read(), before);
});

test('79–80: a matching region, name and binding time cannot assign a legacy site to a grant', async t => {
  const {send, read, db, restart, shelve, unbind} = await setup(t);
  await send('shops/bind', {shop:c});
  const stamp = grant(await read(), otherGrant).boundAt;
  await db.query('INSERT INTO operations_bindings (binding_key, bound_at) VALUES ($1, $2)', [firstGrant, stamp]);
  await db.query('INSERT INTO operations_shops (shop_key, seller_id, region, origin, name, bound_at) VALUES ($1,$2,$3,$4,$5,$6)',
    [operationsShopKey(a), a.sellerId, a.region, a.origin, a.name, stamp]);
  await restart();
  const before = await read();
  assert.deepEqual(grant(before, otherGrant).siteKeys, [operationsShopKey(c)]);
  assert.ok(site(before, a));
  assert.ok(before.bindings.every(row => !row.siteKeys.includes(operationsShopKey(a))));
  const legacy = grant(before);
  assert.equal(legacy.manageable, false);
  assert.equal(legacy.canUnbind, false);
  await shelve(legacy, true, 409);
  await unbind(legacy, 409);
  assert.deepEqual(await read(), before);
});

test('80/94/206: owner can stop and explicitly restore the same authorization and retained sites', async t => {
  const {send,read,sync,request,device,advance,finish}=await setup(t,{fixtureMode:false});
  await send('health',{enabled:true});
  for(const shop of [a,b])await send('shops/bind',{shop});
  await sync(a,202);
  const before=await read(), old=grant(before);
  assert.equal(old.canUnbind,true);
  const {sequence}=await send('sync/start',{shop:a,force:true});
  const removal={...target(old),requestId:randomUUID()};
  await send('shops/unbind',removal);
  assert.equal((await send('shops/unbind-receipt',removal)).ok,true);
  assert.deepEqual((await read()).shops,[]);
  await send('shops/bind',{shop:a},409);
  const status=async shop=>send('shops/status',{shop,reconnect:true});
  const confirmation=(await status(a)).rebind;
  assert.equal(confirmation.count,2);
  assert.equal((await status({...c,bindingKey:firstGrant})).rebind,undefined);
  const body={shop:a,rebindTicket:confirmation.ticket};
  await send('shops/bind',{...body,shop:b},409);
  await request('device/shops/bind',await device(),body,409);
  assert.deepEqual((await read()).shops,[]);
  advance(100);
  await send('shops/bind',body);
  assert.deepEqual(await finish(a,sequence,10),{saved:false});
  const after=await read();
  assert.deepEqual(site(after,a).snapshot,site(before,a).snapshot);
  assert.deepEqual(site(after,b).snapshot,site(before,b).snapshot);
  assert.equal(grant(after).revision,old.revision+2);
  assert.equal((await send('shops/unbind-receipt',removal)).ok,false);
  await send('shops/unbind',removal,409);
  await send('shops/unbind',target(grant(after)));
  await send('shops/bind',body,409);
  assert.deepEqual((await read()).shops,[]);
});

test('79–80: a legacy site key is not proof of a global seller grant', async t => {
  const {send, read, shelve, unbind} = await setup(t);
  await send('shops/bind', {shop:{...a, bindingKey:''}});
  const before = await read();
  const [fallback] = before.bindings;
  assert.equal(fallback.manageable, false);
  assert.equal(fallback.canUnbind, false);
  await shelve(fallback, true, 409);
  await unbind(fallback, 409);
  assert.deepEqual(await read(), before);
});

test('79–80: upgrading a pre-shelving database preserves the old site until an explicit sync identifies its grant', async t => {
  const original = {score:{value:208, observedAt:1_800_000_000_000}};
  const {read, send, restart} = await setup(t, {prepare:async db => {
    await db.exec(`CREATE TABLE operations_bindings (binding_key text PRIMARY KEY, bound_at bigint NOT NULL);
      CREATE TABLE operations_shops (
        shop_key text PRIMARY KEY, seller_id text NOT NULL, region text NOT NULL, origin text NOT NULL, name text NOT NULL,
        bound_at bigint NOT NULL, ignored boolean NOT NULL DEFAULT false, snapshot jsonb NOT NULL DEFAULT '{}',
        sync_sequence integer NOT NULL DEFAULT 0, sync_device text, started_at bigint, finished_at bigint
      );`);
    await db.query('INSERT INTO operations_bindings VALUES ($1, 1234)', [a.bindingKey]);
    await db.query(`INSERT INTO operations_shops (shop_key,seller_id,region,origin,name,bound_at,ignored,snapshot)
      VALUES ($1,$2,$3,$4,$5,1234,true,$6)`, [operationsShopKey(a),a.sellerId,a.region,a.origin,a.name,JSON.stringify(original)]);
  }});
  const before = await read();
  assert.equal(grant(before).manageable, false);
  assert.deepEqual(grant(before).siteKeys, []);
  assert.deepEqual(site(before,a).snapshot, original);
  assert.equal(site(before,a).ignored, true);
  assert.deepEqual(await send('shops/status', {shop:a}), {bound:true});
  assert.deepEqual(await send('sync/start', {shop:a}), {skipped:'disabled'});
  assert.deepEqual(await read(), before);
  await send('health', {enabled:true});
  assert.deepEqual(await send('sync/start', {shop:a}), {skipped:'ignored'});
  await restart();
  const after = await read();
  assert.deepEqual(after.shops, before.shops);
  assert.equal(grant(after).manageable, true);
  assert.deepEqual(grant(after).siteKeys, [operationsShopKey(a)]);
});
