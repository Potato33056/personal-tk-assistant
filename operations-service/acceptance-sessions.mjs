import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {extension, fixture} from './acceptance-fixture.mjs';

const day = 86_400_000;

// Complete the data read on an in-memory shop, then change only the session
// that issued it. No browser wall clock, network or real credentials needed.
async function whileReading(t,options,identity={}) {
  const f=await fixture(t,options);
  const id=randomUUID();
  const web=await f.website();
  const direct=await f.device(id);
  const paired=await f.device(randomUUID(),await f.issue(web));
  const shop={sellerId:'9007199254740993107',region:'TH',origin:'https://seller-th.tiktok.com',name:'模拟迟到店',...identity};
  const {data:bound}=await f.request('device/shops/bind',direct,{shop});
  const query=f.db.query.bind(f.db);
  let change,match;
  t.mock.method(f.db,'query',async (...args)=>{
    const result=await query(...args);
    if (change && String(args[0]).includes(match)) {
      const run=change;
      change=null;
      await run();
    }
    return result;
  });
  const read=async (route,session,input,sql,during)=>{
    match=sql;
    change=during;
    const result=await f.request(route,session,input,[200,401,409]);
    if(during)assert.equal(change,null,'the change must occur during '+route);
    if(result.status===401||result.status===409){
      assert.deepEqual(Object.keys(result.data),['error']);
      assert.doesNotMatch(JSON.stringify(result.data),/模拟迟到店|late-payment|late-refund/);
    }
    return result;
  };
  const overview=async (session,during)=>{
    const route=session.cookie?'overview':'device/overview';
    const result=await read(route,session,undefined,'SELECT o.health_enabled',during);
    if(result.status===200)assert.equal(result.data.shops[0].name,shop.name);
    return result.status;
  };
  return {...f,id,web,direct,paired,overview,read,shop,key:bound.shop.key,bindingKey:shop.bindingKey??bound.shop.key};
}

test('79/80/90/206: a delayed overview, product list or payment cannot return a stale shop scope',async t=>{
  const f=await whileReading(t,{}, {bindingKey:'9007199254740994101TH'});
  const {key,bindingKey,web,direct,paired,shop}=f;
  const observedAt=Date.UTC(2026,11,14);
  const summary={funds:{observedAt,value:{funds:{payouts:[{payment_id:'late-payment',amount:'7.0000',currency:'THB'}]}}}};
  await f.db.query('UPDATE operations_shops SET summary=$1::jsonb WHERE shop_key=$2',[JSON.stringify(summary),key]);
  let revision=(await f.request('overview',web)).data.bindings[0].revision;
  const change=shelved=>f.request('shops/shelve',web,{bindingKey,revision:revision++,shelved});
  const reverse=async()=>{await change(true);await change(false);};
  const payment=during=>f.read('finance/details',web,{key,group:'funds',observedAt},'SELECT summary ->',during);
  assert.equal(await f.overview(web,reverse),409);
  assert.equal(await f.overview(direct,()=>f.request('device/shops/ignore',paired,{keys:[key],ignored:true})),409);
  await f.request('device/shops/ignore',paired,{keys:[key],ignored:false});
  assert.equal((await f.read('products',web,{page:'products',tab:'all'},'FROM operations_products p',reverse)).status,409);
  const other={...shop,sellerId:'9007199254740993108',bindingKey:'9007199254740994102TH'};
  await f.request('device/shops/bind',paired,{shop:other});
  const otherGrant=(await f.request('overview',web)).data.bindings.find(b=>b.bindingKey===other.bindingKey);
  assert.equal((await payment(()=>f.request('shops/shelve',web,{...otherGrant,shelved:true}))).status,200);
  assert.equal((await payment(()=>f.request('device/shops/unbind',paired,{bindingKey,revision}))).status,409);
  const refreshed=await f.request('overview',web);
  assert.ok(!refreshed.data.shops.some(s=>s.key===key));
});

test('81/84/140/152: refund and payout details recheck their own session before returning',async t=>{
  const f=await whileReading(t);
  const {key,web}=f, observedAt=Date.UTC(2026,11,14);
  const second=await f.website();
  const summary={
    deposit:{observedAt,value:{deposit_refunds:[{refund_id:'late-refund',amount:'9.0000',currency:'USD'}]}},
    funds:{observedAt,value:{funds:{payouts:[{payment_id:'late-payment',amount:'7.0000',currency:'THB'}]}}}
  };
  await f.db.query('UPDATE operations_shops SET summary=$1::jsonb WHERE shop_key=$2',[JSON.stringify(summary),key]);
  const details=(group,session,during)=>f.read('finance/details',session,{key,group,observedAt},'SELECT summary ->',during);
  assert.equal((await details('deposit',web,()=>f.request('logout',web,{}))).status,401);
  f.advance(day-1);
  assert.equal((await details('deposit',second)).data.entry.value.deposit_refunds[0].refund_id,'late-refund');
  const fresh=await f.website();
  assert.equal((await details('funds',second,()=>f.advance(1))).status,401);
  assert.equal((await details('funds',fresh)).data.entry.value.funds.payouts[0].payment_id,'late-payment');
  assert.equal(await f.overview(f.paired),200);
});

test('81/83/159/169/172: product, word and penalty lists cannot outlast a web logout',async t=>{
  const f=await whileReading(t);
  for(const [view,sql] of [
    [{page:'products',tab:'all'},'FROM operations_products p'],
    [{page:'keywords',audience:'self'},'FROM operations_keywords'],
    [{page:'penalty-library'},'FROM operations_brands']
  ]){
    const web=await f.website();
    const result=await f.read('products',web,view,sql,()=>f.request('logout',web,{}));
    assert.equal(result.status,401,view.page);
    await f.request('products',f.web,view);
  }
  assert.equal(await f.overview(f.direct),200);
});

test('03/82/85/159: plugin flags, badges and health require the original device session',async t=>{
  const f=await whileReading(t);
  const {key,bindingKey}=f;
  const flags=await f.request('device/product-flags',f.direct,{name:'risk_badges_enabled',enabled:true});
  assert.equal(flags.data.risk_badges_enabled,true);
  const badges=(session,during)=>f.read('device/products/risks',session,{key,bindingKey},'FROM operations_products p',during);
  let renewed;
  assert.equal((await badges(f.direct,async()=>{renewed=await f.device(f.id);})).status,401);
  assert.equal((await badges(renewed)).data.enabled,true);
  const logout=()=>f.request('device/logout',renewed,{});
  assert.equal((await f.read('device/product-flags',renewed,undefined,'SELECT product_auto_sync_enabled',logout)).status,401);
  f.advance(7*day-1);
  const fresh=await f.device();
  assert.equal((await badges(f.paired)).data.enabled,true);
  assert.equal((await f.read('device/health',f.paired,undefined,'SELECT * FROM operations_owner',()=>f.advance(1))).status,401);
  assert.equal((await badges(fresh)).data.enabled,true);
});

test('04/85/159: a late site permission must not enable the next device session',async t=>{
  const f=await whileReading(t);
  const input={shop:f.shop,productSite:true};
  await f.request('device/product-flags',f.direct,{name:'risk_badges_enabled',enabled:true});
  const status=(session,during)=>f.read('device/shops/status',session,input,'SELECT binding_key FROM operations_binding_sites',during);
  const stale=await status(f.direct,()=>f.request('device/logout',f.direct,{}));
  assert.equal(stale.status,401);
  assert.deepEqual((await status(f.paired)).data,{bound:true,productSite:true});
});

test('83/85/175/179: embedded reads require the same plugin login even if the website remains open',async t=>{
  const f=await whileReading(t,{origin:'http://127.0.0.1:18703',selectionSamples:true,selectionEmbed:true});
  for(const [route,input] of [['selection/list',{site:'MX'}],['selection/sources',{site:'MX',id:'demo-01'}]]){
    const original=await f.device(f.id);
    const result=await f.read('device/'+route,original,input,'FROM operations_devices',()=>f.device(f.id));
    assert.equal(result.status,401);
    const website=await f.request(route,f.web,input);
    const linked=await f.request('device/'+route,f.paired,input);
    assert.deepEqual(website.data,linked.data);
    await f.request('device/'+route,f.web,input,401);
  }
});

test('84/176/182/194/203: simulated selection, ad and video reads cannot finish after logout',async t=>{
  const f=await whileReading(t,{origin:'http://127.0.0.1:18703',publishSamples:true,adsSamples:true,selectionSamples:true});
  for(const [route,input,sql='FROM operations_sessions'] of [
    ['publishing/accounts',undefined,'FROM operations_publish_samples'],
    ['publishing/records',undefined,'FROM operations_publish_receipts'],
    ['publishing/times',undefined,'FROM operations_publish_time_samples'],
    ['publishing/videos',{account:'all',offset:0},'FROM operations_publish_samples'],
    ['selection/list',{site:'TH'}],
    ['selection/sources',{site:'TH',id:'demo-01'}],
    ['advertising/report',{period:'14',account:''}],
    ['advertising/center',{center:'9101'}]
  ]){
    const web=await f.website();
    const result=await f.read(route,web,input,sql,()=>f.request('logout',web,{}));
    assert.equal(result.status,401,route);
    await f.request(route,f.web,input);
  }
});

for(const [route,input,type] of [
  ['advertising/connection',{action:'begin',revision:0}],
  ['publishing/video',{},'video/mp4'],
  ['publishing/cover',{},'image/jpeg']
]){
  test('84/182/196/199: expiry during the final login check blocks '+route,async t=>{
    const f=await fixture(t,{origin:'http://127.0.0.1:18704',publishSamples:true,adsSamples:true});
    const first=await f.website();
    f.advance(day-1);
    const other=await f.website();
    // The loopback receiver counts bytes only. The fixture encodes {} as two bytes.
    const headers=web=>type?{...web,'content-type':type,'content-length':'2'}:web;
    const query=f.db.query.bind(f.db);
    let checks=0;
    t.mock.method(f.db,'query',async (...args)=>{
      const result=await query(...args);
      if(String(args[0]).includes('FROM operations_sessions')&&++checks===2)f.advance(1);
      return result;
    });
    const old=await f.request(route,headers(first),input,[200,401]);
    assert.equal(checks,2);
    assert.equal(old.status,401);
    assert.deepEqual(Object.keys(old.data),['error']);
    const {data}=await f.request(route,headers(other),input);
    if(type)assert.deepEqual(data,{sample:true,received:2,type});
    else assert.equal(data.choices.length,5);
  });
}

test('84/93/142/153: the last in-memory file check can expire while waiting for its result',async t=>{
  let prepared=false;
  const bytes=Buffer.from('test-data');
  const f=await fixture(t,{origin:'http://127.0.0.1:18702',csvSample:()=>{prepared=true;return {bytes};}});
  const shop={sellerId:'9007199254740993123',region:'SG',origin:'https://seller-sg.tiktok.com',name:'模拟店'};
  await f.request('device/shops/bind',await f.device(),{shop});
  const web=await f.website();
  const query=f.db.query.bind(f.db);
  f.advance(day-1);
  const second=await f.website();
  let crossed=false;
  t.mock.method(f.db,'query',async (...args)=>{
    const result=await query(...args);
    if(prepared&&!crossed&&String(args[0]).includes('FROM operations_sessions')){
      crossed=true;
      f.advance(1);
    }
    return result;
  });
  const route='export/deposits?sort=withdrawable_asc';
  const old=await f.request(route,web,undefined,[200,401]);
  assert.ok(crossed);
  assert.equal(old.status,401);
  assert.deepEqual(Object.keys(old.data),['error']);
  assert.deepEqual((await f.request(route,second)).data,bytes);
});

test('81/83/84: web overview held across logout never returns shops and leaves other sessions active',async t=>{
  const f=await whileReading(t);
  const second=await f.website();
  assert.equal(await f.overview(f.web,()=>f.request('logout',f.web,{})),401);
  for(const session of [second,f.direct,f.paired])assert.equal(await f.overview(session),200);
});

test('03/82/85: device overview held across a new login cannot use the replacement session',async t=>{
  const f=await whileReading(t);
  let current;
  assert.equal(await f.overview(f.direct,async()=>{current=await f.device(f.id);}),401);
  for(const session of [current,f.web,f.paired])assert.equal(await f.overview(session),200);
  assert.equal(await f.overview(f.paired,()=>f.request('device/logout',f.paired,{})),401);
  assert.equal(await f.overview(current),200);
});

test('84/85: web overview held over 24 hours and exchanged and direct devices over seven days',async t=>{
  const f=await whileReading(t);
  f.advance(day-1);
  assert.equal(await f.overview(f.web),200);
  assert.equal(await f.overview(f.web,()=>f.advance(1)),401);
  f.advance(6*day-1);
  const other=await f.website();
  assert.equal(await f.overview(f.paired),200);
  assert.equal(await f.overview(f.direct),200);
  assert.equal(await f.overview(f.paired,()=>f.advance(1)),401);
  assert.equal(await f.overview(f.direct),401);
  assert.equal(await f.overview(other),200);
});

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

function pauseSessionQuery(t,f) {
  const transaction=f.db.transaction.bind(f.db);
  const query=f.db.query.bind(f.db);
  let pending;
  const instrument=execute=>async (...args)=>{
    const result=await execute(...args);
    if(pending && args[0].includes(pending.sql)){
      f.advance(pending.delay);
      pending=null;
    }
    return result;
  };
  t.mock.method(f.db,'query',instrument(query));
  t.mock.method(f.db,'transaction',fn=>transaction(tx=>fn({query:instrument(tx.query.bind(tx))})));
  return async (sql,delay,operation)=>{
    pending={sql,delay};
    const result=await operation();
    assert.equal(pending,null,'Did not reach '+sql);
    return result;
  };
}

test('37/84: a handoff that expires while being issued is not returned or saved',async t=>{
  const f=await fixture(t);
  const pause=pauseSessionQuery(t,f);
  for(const delay of [60000,1]){
    const web=await f.website();
    if(delay===1)f.advance(day-1);
    const result=await pause('SET handoff_digest = $1',delay,()=>f.request('handoff',web,{},[200,401]));
    assert.equal(result.status,401);
    assert.deepEqual(Object.keys(result.data),['error']);
    const active=await f.db.query('SELECT 1 FROM operations_sessions WHERE handoff_digest IS NOT NULL');
    assert.equal(active.rows.length,0);
  }
});

for(const until of ['code','website']){
  test('37/82–85: '+until+' expiry during exchange keeps the original login and unfinished shop read',async t=>{
    const f=await fixture(t);
    const browserId=randomUUID(),first=await f.device(browserId),other=await f.device();
    const shop={sellerId:'9007199254740993109',bindingKey:'9007199254740993110TH',region:'TH',origin:'https://seller-th.tiktok.com',name:'模拟交接店'};
    await f.request('device/shops/bind',first,{shop});
    await f.request('device/health',first,{enabled:true});
    const web=await f.website();
    if(until==='website')f.advance(day-1);
    const handoff=await f.issue(web);
    if(until==='code')f.advance(59999);
    const {data}=await f.request('device/sync/start',first,{shop,force:true});
    assert.ok(data.sequence);
    const state=async()=> (await f.db.query('SELECT sync_device,sync_sequence,started_at FROM operations_shops')).rows;
    const before=await state();
    assert.ok(before[0].sync_device);
    const pause=pauseSessionQuery(t,f);
    const response=await pause('UPDATE operations_shops SET sync_device = NULL',1,
      ()=>f.request('device/handoff',extension,{browserId,handoff},[200,401]));
    assert.equal(response.status,401);
    assert.deepEqual(Object.keys(response.data),['error']);
    assert.deepEqual(await state(),before);
    await f.request('device/overview',first);
    await f.request('device/overview',other);
    await f.request('device/handoff',extension,{browserId,handoff},401);
    const newWeb=await f.website();
    const valid=await f.issue(newWeb);
    const attempts=await Promise.all([1,2].map(()=>f.request('device/handoff',extension,{browserId,handoff:valid},[200,401])));
    assert.deepEqual(attempts.map(x=>x.status).sort(),[200,401]);
    await f.request('device/overview',first,undefined,401);
    assert.equal((await state())[0].sync_device,null);
    await f.request('device/overview',other);
  });
}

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
