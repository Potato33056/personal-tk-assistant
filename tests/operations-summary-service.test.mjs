import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import test from 'node:test';
import {operationsShopKey} from '../src/operations-model.js';
import {syncDueShopMetrics} from '../src/operations-summary-sync.js';
import {cleanShopSummary, mergeShopSummary} from '../operations-service/shop-summary.mjs';
import {publicShopSummary} from '../operations-service/finance-summary.mjs';
import {storeLabels} from '../operations-service/web-metrics.js';

const stamp = Date.UTC(2026, 11, 15);
const a = {bindingKey:'9007199254740994123SG', sellerId:'9007199254740993234',
  name:'模拟 A 店', region:'SG', origin:'https://seller-sg.tiktok.com'};
const b = {...a, name:'模拟 B 店', region:'TH', origin:'https://seller-th.tiktok.com'};
const key = operationsShopKey(a);
const secondKey = operationsShopKey(b);
const review = {record_id:'9007199254740993222', label_code:'RiskControl_GroupControl_GroupRisk_L2_01',
  order_limited:true, appeal_status:0};
const groups = {
  identity:{shop_name:'模拟名称', shop_code:'SG-0', shop_status:2, base_region:'SG', ubo_region:'TH'},
  sps:{sps_score:0},
  growth:{novice_status:0, order_limit:0},
  deposit:{deposit_balance:'0', deposit_currency:'USD', deposit_account:{opened:false}},
  funds:{funds:{statement:{currency:'USD', settled_amount:'100.0000', adjustment_amount:'-5.0000',
    paid_amount:'70.0000', unsettled_amount:'20.0000'}, payouts:[], payouts_since:stamp - 1}},
  health:{health_score:0},
  violations:{review_cases:[review]}
};

test('117–120,129: accept only normalized summary fields and distinguish zero, empty and invalid results', () => {
  for (const [group, value] of Object.entries(groups)) {
    assert.deepEqual(cleanShopSummary(group, {...value, raw:'private'}, true), value);
    assert.throws(() => cleanShopSummary(group, {}, true), {status:400});
  }
  for (const [group, value] of [
    ['sps',{sps_score:null}], ['sps',{sps_score:5}], ['health',{health_score:null}],
    ['growth',{order_limit:-1}], ['violations',{review_cases:[]}], ['count',{count:0}]
  ]) assert.deepEqual(cleanShopSummary(group, value), value);
  for (const [group, value] of [
    ['sps',{sps_score:5.01}], ['sps',{sps_score:'0'}], ['health',{health_score:-1}],
    ['count',{count:1.3}], ['count',{count:Number.MAX_SAFE_INTEGER+1}], ['count',{count:-1}],
    ['identity',{shop_status:1}], ['identity',{base_region:'SG'}], ['growth',{order_limit:-2}],
    ['violations',{review_cases:[{...review, record_id:''}]}],
    ['violations',{review_cases:[{...review, label_code:'unknown'}]}],
    ['deposit',{deposit_balance:'12.1234'}], ['funds',{funds:{...groups.funds.funds, payouts:[{}]}}],
    ['__proto__',{count:1}]
  ]) assert.throws(() => cleanShopSummary(group, value, true), {status:400});
  assert.deepEqual(cleanShopSummary('violations',{review_cases:[{...review, buyer:'private'}]}), groups.violations);
  assert.deepEqual(cleanShopSummary('identity', groups.identity), {shop_name:'模拟名称', shop_code:'SG-0', shop_status:2});
});

test('129: omitted fields retain their own dates across partial results, failures and recovery', () => {
  const first = mergeShopSummary(null, 'identity', 1, groups.identity);
  const second = mergeShopSummary(first, 'identity', 2, {shop_name:'新名称'});
  const failed = mergeShopSummary(second, 'identity', 3);
  assert.deepEqual(failed, {...second, failedAt:3});
  assert.equal(mergeShopSummary(failed, 'identity', 2, {shop_name:'旧名称'}), null);
  const last = mergeShopSummary(failed, 'identity', 4, {shop_code:'新代码'});
  assert.deepEqual(last, {value:{...groups.identity, shop_name:'新名称', shop_code:'新代码'},
    observedAt:4, fieldObservedAt:{shop_name:2, shop_status:1, base_region:1, ubo_region:1}});
  assert.deepEqual(mergeShopSummary(last, 'identity', 5, groups.identity), {value:groups.identity, observedAt:5});
});

// The extension-only CI checkout omits the separate operations service dependencies.
const serviceRequire = createRequire(new URL('../operations-service/package.json', import.meta.url));
let skip = false;
try {
  serviceRequire.resolve('pg');
  serviceRequire.resolve('@electric-sql/pglite');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  skip = 'Requires operations-service dependencies';
}

async function setup(t, options) {
  const {fixture} = await import('../operations-service/acceptance-fixture.mjs');
  const f = await fixture(t, options);
  const browser = randomUUID();
  const session = await f.device(browser);
  const web = await f.website();
  const send = async (path, body, status, headers = session) =>
    (await f.request('device/' + path, headers, body, status)).data;
  const read = async () => {
    const result = (await f.request('overview', web)).data;
    const deviceCopy = structuredClone(result);
    if(options?.fixtureMode===false&&result.shops.length)assert.match(result.ownerExport,/^[a-f0-9]{64}$/);
    else assert.equal(result.ownerExport,undefined);
    delete deviceCopy.ownerExport;
    for (const shop of deviceCopy.shops) {
      delete shop.shelvedAt;
      if(shop.depositMark)assert.ok(shop.summary?.deposit?.value);
      delete shop.depositMark;
      delete shop.summary?.deposit;
      delete shop.summary?.funds;
    }
    assert.deepEqual(await send('overview'), deviceCopy);
    assert.doesNotMatch(JSON.stringify(result), /summary_request|deviceDigest|secret|raw_data/);
    return result;
  };
  const get = async (id = key) => (await read()).shops.find(shop => shop.key === id);
  const start = async (shop = a, observedAt = stamp) => (await send('summary/start', {shop, observedAt})).sequence;
  const finish = (sequence, group, value, extra = {}, status, headers) => send('summary/finish',
    {key, sequence, group, observedAt:stamp, ...(value === undefined ? {failed:true} : {value}), ...extra}, status, headers);
  return {...f, web, browser, send, read, get, start, finish};
}

test('70,71,77: derive the unfiltered account from complete site histories without trusting uploaded totals', {skip}, async t => {
  const {send,read,advance,restart}=await setup(t);
  const save=async(shop,codes,extra={})=>{
    advance(1000);
    const {sequence}=await send('sync/start',{shop,force:true});
    const records=codes.map((appeal_status,i)=>({record_id:String(i+1),appeal_status,
      can_appeal:false,appeal_deadline:stamp-1}));
    await send('sync/finish',{key:operationsShopKey(shop),sequence,snapshot:{
      health_status:'healthy',actionable_record_count:888,summary:{actionable_record_count:888},
      violations:{complete:true,records,total:records.length,...extra}
    }});
    return read();
  };
  await send('health',{enabled:true});
  assert.equal((await read()).summary,undefined);
  await send('shops/bind',{shop:a});
  await send('shops/bind',{shop:b});
  const one=await save(a,[1,2,8,3]);
  assert.equal(one.summary,undefined);
  assert.equal(one.shops.find(s=>s.key===key).actionable_record_count,3);
  const both=await save(b,['1',4,5,6]);
  assert.deepEqual(both.summary,{actionable_record_count:4});
  assert.ok(both.shops.every(s=>s.health_status==='action_required'));
  assert.doesNotMatch(JSON.stringify(both.shops.map(s=>s.snapshot)),/actionable_record_count|health_status/);
  await send('shops/ignore',{keys:[key],ignored:true});
  assert.deepEqual((await read()).summary,both.summary);
  await restart();
  assert.deepEqual((await read()).summary,both.summary);
  const failed=await save(b,[3],{requestFailed:true});
  const retained=failed.shops.find(s=>s.key===secondKey);
  assert.equal(retained.snapshot.violations.records.length,4);
  assert.equal(retained.health_status,undefined);
  assert.equal(failed.summary,undefined);
  const watch=await save(b,[3,4,5,6]);
  assert.equal(watch.shops.find(s=>s.key===secondKey).health_status,'watch');
  assert.equal(watch.summary.actionable_record_count,3);
  const empty=await save(b,[]);
  assert.equal(empty.shops.find(s=>s.key===secondKey).health_status,'healthy');
  assert.equal(empty.summary.actionable_record_count,3);
  const unknown=await save(b,[0]);
  assert.equal(unknown.summary,undefined);
  assert.equal(unknown.shops.find(s=>s.key===secondKey).health_status,undefined);
});

test('125: verified labels survive the plugin and website read paths without carrying raw objects or synthetic facts', {skip},async t=>{
  const {send,get}=await setup(t);
  await send('health',{enabled:true});
  await send('shops/bind',{shop:a});
  const {sequence}=await send('sync/start',{shop:a,force:true});
  const records=['Listing_Non_Shippable_Products','other-label','__proto__',review.label_code].map((label_code,i)=>({
    record_id:String(30+i),label_code,appeal_status:2,can_appeal:true,object_id:'not-a-product',object_type:1,
    sampleObject:'商品',sampleLabel:'not-a-label',raw_record:{secret:true}
  }));
  await send('sync/finish',{key,sequence,snapshot:{violations:{complete:true,total:4,records}}});
  const result=await get();
  const rows=result.snapshot.violations.records;
  assert.deepEqual(rows.map(r=>r.label_code),['Listing_Non_Shippable_Products',undefined,undefined,undefined]);
  assert.deepEqual(rows.map(r=>r.group_risk_l2),[false,false,false,true]);
  assert.doesNotMatch(JSON.stringify(result),/other-label|__proto__|object_id|object_type|sampleLabel|sampleObject|raw_record/);
});

test('100,120–122: only the same site’s current case produces a second-review reminder across both read paths', {skip},async t=>{
  const {send,get,start,finish,advance}=await setup(t);
  await send('health',{enabled:true});
  await send('shops/bind',{shop:a});
  const sequence=await start();
  await finish(sequence,'count',{count:8});
  await finish(sequence,'identity',groups.identity);
  await finish(sequence,'growth',{novice_status:4,order_limit:-1});
  await finish(sequence,'violations',{review_cases:[{...review,appeal_status:2}]});
  assert.equal(storeLabels(await get()).second,true);
  async function readHealth(code){
    advance(1000);
    const {sequence}=await send('sync/start',{shop:a,force:true});
    const records=[{record_id:review.record_id,appeal_status:code,group_risk_l2:true},
      {record_id:'17',label_code:'unrelated-label',group_risk_l2:'true',appeal_status:1}];
    await send('sync/finish',{key,sequence,snapshot:{violations:{complete:true,total:2,records}}});
    const result=await get();
    assert.deepEqual(result.snapshot.violations.records.map(row=>row.group_risk_l2),[true,false]);
    assert.doesNotMatch(JSON.stringify(result),/unrelated-label/);
    return storeLabels(result);
  }
  assert.equal((await readHealth(3)).normal,true);
  const outstanding=await readHealth(1);
  assert.equal(outstanding.second,true);
  assert.equal(outstanding.limited,false);
  assert.equal((await readHealth(6)).second,false);
});

test('117–120,127–129: registered first page opens seven isolated writes without replacing the health history', {skip}, async t => {
  const {send, web, request, get, start, finish, advance, restart} = await setup(t);
  await request('device/summary/start', web, {shop:a}, 401);
  assert.deepEqual(await send('summary/start', {shop:a, observedAt:stamp}), {skipped:'unbound'});
  await send('shops/bind', {shop:a});
  await send('health', {enabled:true});
  const health = await send('sync/start', {shop:a});
  await send('sync/finish', {key, sequence:health.sequence, snapshot:{score:{value:204, complete:true}}});
  await send('health', {enabled:false});
  const initial = await get();
  assert.equal(initial.snapshot.score.value, 204);
  assert.ok(!Object.hasOwn(initial, 'summary'));
  for (const shop of [b, {...a, origin:b.origin}, {...a, region:'TH'}, {...a, bindingKey:'999SG'}, {...a, bindingKey:''}]) {
    assert.deepEqual(await send('summary/start', {shop, observedAt:stamp}), {skipped:'unbound'});
  }
  assert.equal(await get(secondKey), undefined);
  await send('shops/bind', {shop:b});
  const sequence = await start();
  const other = await start(b);
  assert.notEqual(sequence, other);
  assert.deepEqual(await finish(sequence, 'count', {count:5}, {key:secondKey}), {saved:false});
  assert.deepEqual(await finish(sequence, 'growth', groups.growth), {saved:false});
  await finish(sequence, 'count', {count:-1}, {}, 400);
  assert.deepEqual(await finish(sequence, 'count', {count:0, products:['secret']}), {saved:true});
  assert.deepEqual(await finish(sequence, 'count', {count:0}), {saved:true});
  assert.deepEqual(await finish(sequence, 'count', {count:23}), {saved:false});
  const observedAt = stamp + 32;
  advance(32);
  for (const [group, value] of Object.entries(groups)) {
    assert.deepEqual(await finish(sequence, group, {...value, raw_data:'secret'}, {observedAt}), {saved:true});
  }
  await restart();
  const expected = {count:{value:{count:0}, observedAt:stamp}};
  for (const [name, value] of Object.entries(groups)) expected[name] = {value, observedAt};
  assert.deepEqual(await get(), {...initial, summary:expected});
  assert.ok(!Object.hasOwn(await get(secondKey), 'summary'));
  assert.deepEqual(await finish(other, 'count', {count:100000}, {key:secondKey}), {saved:true});
  assert.equal((await get(secondKey)).summary.count.value.count, 100000);
  assert.deepEqual((await get()).summary, expected);

  advance(1);
  const later = {observedAt:observedAt + 1};
  const next = await start(a, later.observedAt);
  await finish(next, 'count', {count:1}, later);
  await finish(next, 'sps', {sps_score:7}, later, 400);
  await finish(next, 'sps', undefined, later);
  assert.deepEqual(await finish(next, 'identity', {shop_name:'旧'}, {observedAt}), {saved:false});
  await finish(next, 'growth', {order_limit:-1}, later);
  await finish(next, 'violations', {review_cases:[]}, later);
  const current = await get();
  assert.deepEqual(current.snapshot, initial.snapshot);
  assert.deepEqual(current.summary, {...expected, count:{value:{count:1}, ...later},
    growth:{value:{novice_status:0, order_limit:-1}, ...later, fieldObservedAt:{novice_status:observedAt}},
    sps:{...expected.sps, failedAt:later.observedAt}, violations:{value:{review_cases:[]}, ...later}});
});

test('127–129: session, generation, stale timestamps, future clocks, same millisecond and revoked grants', {skip}, async t => {
  const {send, start, finish, browser, device, read, get, db, advance} = await setup(t);
  await send('shops/bind', {shop:a});
  const [first, second] = await Promise.all([start(), start()]);
  const old = Math.min(first, second);
  const sequence = Math.max(first, second);
  assert.deepEqual(await finish(old, 'count', {count:9}), {saved:false});
  assert.deepEqual(await finish(sequence, 'count', {count:9}, {}, 200, await device()), {saved:false});
  await finish(sequence, 'count', {count:9}, {observedAt:Number.MAX_SAFE_INTEGER}, 400);
  assert.deepEqual(await finish(sequence, 'count', {count:1}), {saved:true});
  const future = {observedAt:stamp+100000000};
  await finish(sequence, 'identity', undefined, future);
  advance(10);
  await finish(sequence, 'sps', {sps_score:5}, future);
  assert.deepEqual((await get()).summary.identity, {failedAt:stamp});
  assert.deepEqual((await get()).summary.sps, {observedAt:stamp, value:{sps_score:5}});
  const fresh = await start();
  assert.deepEqual(await finish(fresh, 'count', {count:2}, {observedAt:stamp-1}), {saved:false});
  assert.deepEqual(await finish(fresh, 'count', {count:2}), {saved:true});
  assert.deepEqual(await finish(fresh, 'sps', {sps_score:null}), {saved:true});
  assert.deepEqual(await finish(sequence, 'sps', {sps_score:5}), {saved:false});
  assert.deepEqual((await get()).summary.sps, {observedAt:stamp, value:{sps_score:null}});
  const {bindings:[grant]} = await read();
  const before = (await get()).summary;
  const newSession = await device(browser);
  await finish(fresh, 'health', groups.health, {}, 401);
  assert.deepEqual(await finish(fresh, 'health', groups.health, {}, 200, newSession), {saved:false});
  const open = (await send('summary/start', {shop:a, observedAt:stamp}, 200, newSession)).sequence;
  await send('shops/unbind', grant, 200, newSession);
  assert.deepEqual(await finish(open, 'count', {count:0}, {}, 200, newSession), {saved:false});
  assert.deepEqual(await send('summary/start', {shop:a, observedAt:stamp}, 200, newSession), {skipped:'unbound'});
  await send('shops/bind', {shop:a}, 409, newSession);
  const {rows} = await db.query('SELECT summary, summary_request FROM operations_shops WHERE shop_key = $1', [key]);
  assert.deepEqual(rows[0], {summary:before, summary_request:null});
});

test('127: delayed first pages cannot interrupt a newer device before or after its count', {skip}, async t => {
  const {send, start, device, finish, advance} = await setup(t);
  await send('shops/bind', {shop:a});
  const other = await device();
  advance(20);
  const sequence = await start(a, stamp + 20);
  const delayed = () => send('summary/start', {shop:a, observedAt:stamp}, 200, other);
  assert.deepEqual(await delayed(), {skipped:'stale'});
  assert.deepEqual(await finish(sequence, 'count', {count:4}, {observedAt:stamp+20}), {saved:true});
  assert.deepEqual(await delayed(), {skipped:'stale'});
  assert.deepEqual(await finish(sequence, 'growth', groups.growth, {observedAt:stamp+20}), {saved:true});
});

test('129: unnegotiated service round refuses financial writes, never persists extra regional fields', {skip}, async t => {
  const {send, start, finish, get} = await setup(t, {fixtureMode:false});
  await send('shops/bind', {shop:a});
  const sequence = await start();
  await finish(sequence, 'count', {count:0});
  await finish(sequence, 'identity', groups.identity);
  for (const name of ['deposit','funds']) await finish(sequence, name, groups[name], {}, 403);
  assert.deepEqual((await get()).summary, {count:{observedAt:stamp, value:{count:0}}, identity:{observedAt:stamp,
    value:{shop_name:'模拟名称', shop_code:'SG-0', shop_status:2}}});
});

const pay = {payment_id:'9007199254740994129', paid_at:stamp, started_at:stamp-1250,
  currency:'CNY', amount:'1.2300', settle_currency:'USD', settle_amount:'0.1230', exchange_rate:'10'};
const cash = {funds:{...groups.funds.funds, payouts:[pay]}};
const deposit = {deposit_balance:'9.0000',deposit_currency:'USD', deposit_account:{opened:true,currency:'USD',sale_type:1},
  deposit_flows:[{flow_id:'fl-1',currency:'USD',quote_amount:'-90.0000',flow_type:4,status:'成功',create_time:stamp}],
  deposit_refunds:[{refund_id:'rf-1',currency:'USD',amount:'90.0000',create_time:stamp}]};

test('funds accept and expose only canonical statement diagnostics tied to their matching failure',()=>{
  const checked=funds=>cleanShopSummary('funds',{funds},false,true);
  const overview=funds=>publicShopSummary({funds:{failedAt:stamp,value:{funds}}},true).funds.value.funds;
  for(const part of ['settled','adjustment','paid','unsettled']){
    for(const [reason,statement_error] of Object.entries({request:'failed',missing:'incomplete',format:'failed',
      currency_missing:'failed',currency_invalid:'failed',currency_mismatch:'failed',denied:'denied',limited:'limited'})){
      const fields={statement_error,statement_issue:part+'_'+reason};
      assert.deepEqual(checked({...fields,raw:'private'}),{funds:fields});
      assert.deepEqual(overview(fields),fields);
    }
  }
  for(const fields of [
    {statement_issue:'paid_request'}, {statement_issue:'paid_request',statement_error:'limited'},
    {statement_issue:'paid_missing',statement_error:'failed'},
    {statement_issue:'paid_format',statement_error:'skipped'},
    ...['other_request','paid_private','paid_denied\n',null,['paid_denied'],{raw:'private'}].map(statement_issue=>
      ({statement_issue,statement_error:'denied'}))
  ]){
    assert.throws(()=>checked({...fields,payouts:[],payouts_since:stamp}),{status:400});
    assert.equal(overview(fields).statement_issue,undefined);
  }
  assert.throws(()=>checked({statement:cash.funds.statement,statement_issue:'settled_request',statement_error:'failed'}),{status:400});
});

test('130–146: capped, empty, failed and stale subgroups retain distinct timestamps and currency boundaries',()=>{
  const first=mergeShopSummary(null,'deposit',stamp,{...deposit,flows_capped:true});
  const changed={...deposit.deposit_account,flows_error:'failed'};
  const partial={deposit_balance:'10.0000',deposit_currency:'USD',deposit_account:changed,deposit_refunds:[]};
  const second=mergeShopSummary(first,'deposit',stamp+1,partial);
  assert.deepEqual(second.value.deposit_flows,deposit.deposit_flows);
  assert.deepEqual(second.value.deposit_refunds,[]);
  assert.equal(second.value.flows_capped,true);
  assert.deepEqual(second.fieldObservedAt,{deposit_flows:stamp});
  const third=mergeShopSummary(second,'deposit',stamp+2,partial);
  assert.deepEqual(third.fieldObservedAt,second.fieldObservedAt);
  assert.equal(mergeShopSummary(third,'deposit',stamp,partial),null);
  for(const edit of [{currency:'EUR'},{sale_type:2},{opened:false}]){
    const next={...partial,deposit_account:{...changed,...edit},deposit_currency:edit.currency??'USD'};
    assert.equal(mergeShopSummary(third,'deposit',stamp+3,next).value.deposit_flows,undefined);
  }
  const fresh=mergeShopSummary(third,'deposit',stamp+4,{...deposit,deposit_flows:[]});
  assert.deepEqual(fresh.value.deposit_flows,[]);
  assert.equal(fresh.fieldObservedAt,undefined);
  assert.equal(fresh.value.flows_capped,undefined);
  const old=mergeShopSummary(null,'funds',stamp,cash);
  const payoutFailed=mergeShopSummary(old,'funds',stamp+1,{funds:{statement:cash.funds.statement,payouts_error:'failed'}});
  assert.equal(payoutFailed.fieldObservedAt.payouts,stamp);
  assert.equal(payoutFailed.value.funds.payouts_since,stamp-1);
  assert.deepEqual(payoutFailed.value.funds.payouts,[pay]);
  const statementFailed=mergeShopSummary(payoutFailed,'funds',stamp+2,{
    funds:{statement_error:'failed',payouts:[],payouts_since:stamp}});
  assert.deepEqual(statementFailed.fieldObservedAt,{statement:stamp+1});
  assert.deepEqual(statementFailed.value.funds.payouts,[]);
  assert.equal(statementFailed.value.funds.payouts_error,undefined);
  assert.deepEqual(mergeShopSummary(statementFailed,'funds',stamp+3),{...statementFailed,failedAt:stamp+3});
});

test('131–146: reject malformed or mismatched amounts, duplicate identifiers and raw private attributes',()=>{
  for (const v of [
    {...deposit,deposit_balance:'foo'}, {...deposit,deposit_balance:'4.5'},
    {...deposit,deposit_currency:'CNY'}, {...deposit,deposit_account:{opened:false}},
    {...deposit,deposit_flows:[{flow_id:'x',currency:'SGD'}]},
    {...deposit,deposit_flows:[...deposit.deposit_flows,...deposit.deposit_flows]},
    {...deposit,deposit_account:{...deposit.deposit_account,flows_error:'failed'}},
    {...deposit,deposit_refunds:[{refund_id:'',amount:'-0.1234'}]}
  ]) assert.throws(()=>cleanShopSummary('deposit',v),{status:400});
  for (const v of [
    {payouts:[pay]}, {payouts:[pay,pay],payouts_since:stamp},
    {payouts:[{...pay,paid_at:-9}],payouts_since:stamp},
    {statement:{...cash.funds.statement,currency:null}},
    {statement:cash.funds.statement,payouts_error:'private'}, {statement_error:'failed',payouts_error:'limited'}
  ]) assert.throws(()=>cleanShopSummary('funds',{funds:v}),{status:400});
  const clean=cleanShopSummary('deposit',{...deposit,user_id:'private',
    deposit_account:{...deposit.deposit_account,cookie:'private'},
    deposit_refunds:[{...deposit.deposit_refunds[0],raw:{other:'private'}}]});
  assert.deepEqual(clean,deposit);
  assert.deepEqual(cleanShopSummary('funds',{funds:{...cash.funds,payouts:[{...pay,bank:'private'}]}}),cash);
});

test('74/117/121: normal website, plugin and rebind project only known metrics from a legacy shop',{skip},async t=>{
  const f=await setup(t,{fixtureMode:false});
  await f.send('shops/bind',{shop:a});
  const extra={raw_data:'old-private',buyer_name:'old-private'};
  const entry=value=>({observedAt:stamp,...extra,value:{...value,...extra}});
  const identity={shop_name:'模拟名称',shop_code:'SG-0',shop_status:2};
  const legacy={...extra,archived:{...extra},
    identity:{...entry({...identity,base_region:'old-private',ubo_region:'old-private'}),
      fieldObservedAt:{shop_status:stamp-1,ubo_region:stamp-2,...extra}},
    sps:entry({sps_score:null}),count:entry({count:0}),growth:{...entry(groups.growth),failedAt:stamp+1},
    health:entry(groups.health),violations:entry({review_cases:[{...review,...extra}]})};
  const save=async data=>f.db.query('UPDATE operations_shops SET summary=$1::jsonb WHERE shop_key=$2',[JSON.stringify(data),key]);
  await save(legacy);
  await f.restart();
  const shop=await f.get();
  for(const row of [shop,(await f.send('shops/bind',{shop:a})).shop]){
    assert.doesNotMatch(JSON.stringify(row),/old-private|buyer_name|base_region|ubo_region|archived/);
    assert.deepEqual(row.summary.identity,{value:identity,observedAt:stamp,fieldObservedAt:{shop_status:stamp-1}});
    assert.deepEqual(row.summary.violations.value,groups.violations);
    assert.deepEqual(row.summary.sps.value,{sps_score:null});
    assert.equal(row.summary.count.value.count,0);
    assert.equal(row.summary.growth.failedAt,stamp+1);
    assert.equal(storeLabels(row).second,null);
  }
  assert.deepEqual((await f.db.query('SELECT summary FROM operations_shops WHERE shop_key=$1',[key])).rows[0].summary,legacy);
  const unknown={...review,label_code:'old-private',order_limited:false};
  await save({...legacy,violations:entry({review_cases:[unknown]})});
  const uncertain=await f.get();
  assert.doesNotMatch(JSON.stringify(uncertain),/old-private/);
  assert.equal(storeLabels(uncertain).second,null);
});

test('94/133/137/140/145/154: old refund, flow and payout payloads stay out of web lists, details and device reads',{skip},async t=>{
  const f=await setup(t,{fixtureMode:false});
  await f.send('shops/bind',{shop:a});
  const extra={raw:{recipient:'old-private'},buyer_id:'old-private',bank_number:'old-private'};
  const prior=stamp-3600000;
  const legacy={
    deposit:{observedAt:stamp,first_frozen_at:prior-100,fieldObservedAt:{deposit_refunds:prior,...extra},...extra,
      value:{...deposit,...extra,
        deposit_account:{...deposit.deposit_account,refunds_error:'failed',frozen_at:prior,...extra},
        deposit_flows:[{...deposit.deposit_flows[0],...extra}],
        deposit_refunds:[{...deposit.deposit_refunds[0],...extra}],
        withdrawals:[{...extra,quote_amount:'79.0000'}]}},
    funds:{observedAt:stamp,...extra,value:{...extra,funds:{...cash.funds,...extra,
      statement:{...cash.funds.statement,...extra},payouts:[{...pay,...extra},
        {...pay,payment_id:'bad-state',payment_status:{...extra}},{...pay,payment_id:'waiting',payment_status:10}]}}}
  };
  const save=async data=>f.db.query('UPDATE operations_shops SET summary=$1::jsonb WHERE shop_key=$2',[JSON.stringify(data),key]);
  const stored=async()=> (await f.db.query('SELECT summary FROM operations_shops WHERE shop_key=$1',[key])).rows[0].summary;
  await save(legacy);
  await f.restart();
  const shop=await f.get();
  const detail=async group=>(await f.request('finance/details',f.web,{key,group,observedAt:stamp})).data.entry;
  const d=await detail('deposit'),p=await detail('funds');
  assert.deepEqual(await stored(),legacy);
  for(const result of [shop,d,p,await f.send('overview')]){
    assert.doesNotMatch(JSON.stringify(result),/old-private|buyer_id|bank_number|recipient|79\.0000/);
  }
  assert.deepEqual(shop.summary.deposit.value.withdrawals,[{status:'成功',create_time:stamp,quote_amount:'-90.0000'}]);
  assert.deepEqual(shop.summary.funds.value.funds.payouts,[{paid_at:stamp,amount:pay.amount,currency:'CNY'}]);
  assert.doesNotMatch(JSON.stringify(shop),/rf-1|fl-1|payment_id|refund_id|settle_currency/);
  assert.equal(shop.summary.deposit.first_frozen_at,prior-100);
  assert.equal(d.value.deposit_account.frozen_at,prior);
  assert.equal(d.value.deposit_account.refunds_error,'failed');
  assert.equal(d.fieldObservedAt.deposit_refunds,prior);
  assert.deepEqual(d.value.deposit_refunds,deposit.deposit_refunds);
  assert.deepEqual(d.value.deposit_flows,deposit.deposit_flows);
  assert.deepEqual(p.value.funds.statement,cash.funds.statement);
  assert.deepEqual(p.value.funds.payouts[0],pay);
  assert.equal(p.value.funds.payouts[1].payment_status,null);
  assert.equal(p.value.funds.payouts[2].payment_status,10);
  assert.equal(p.value.funds.payouts_since,stamp-1);
  await save({deposit:{failedAt:stamp,...extra},funds:{failedAt:stamp,...extra}});
  const failed=await f.get();
  assert.deepEqual(failed.summary.deposit,{failedAt:stamp});
  assert.deepEqual(failed.summary.funds,{failedAt:stamp});
});

test('130–154: paired service saves finance for a shelved site, website detail is session-only and pinned to the list', {skip},async t=>{
  const {send,web,request,finish,get,advance,read,restart}=await setup(t,{fixtureMode:false});
  await send('shops/bind',{shop:a});
  const [grant]=(await read()).bindings;
  await request('shops/shelve',web,{bindingKey:a.bindingKey,revision:grant.revision,shelved:true});
  const {sequence,financeVersion,payoutRateChars}=await send('summary/start',{shop:a,observedAt:stamp,financeVersion:1});
  assert.equal(financeVersion,1);
  assert.equal(payoutRateChars,32);
  const precise={funds:{...cash.funds,payouts:[{...pay,exchange_rate:'10.00000000000000000001'}]}};
  await finish(sequence,'count',{count:0});
  for(const [name,value] of [['deposit',deposit],['funds',precise]]){
    assert.deepEqual(await finish(sequence,name,value),{saved:true});
    assert.deepEqual(await finish(sequence,name,value),{saved:true});
  }
  await restart();
  const shop=await get();
  assert.equal(shop.shelved,true);
  assert.equal(shop.shelvedAt,Date.UTC(2026,11,15));
  assert.doesNotMatch(JSON.stringify(shop),/fl-1|rf-1|payment_id|9007199254740994129/);
  assert.equal(shop.summary.deposit.value.withdrawals[0].quote_amount,'-90.0000');
  assert.equal(shop.summary.funds.value.funds.payouts[0].amount,'1.2300');
  assert.doesNotMatch(JSON.stringify(await send('shops/bind',{shop:a})),/deposit|funds|fl-1|rf-1|payment_id/);
  const detail=(group,status=200,extra={})=>request('finance/details',web,{key,group,observedAt:stamp,...extra},status);
  await send('finance/details',{key,group:'deposit',observedAt:stamp},404);
  await request('finance/details',{origin:web.origin},{key,group:'deposit',observedAt:stamp},401);
  await detail('count',400);
  await detail('deposit',409,{key:secondKey});
  assert.deepEqual((await detail('deposit')).data.entry.value,deposit);
  assert.deepEqual((await detail('funds')).data.entry.value,precise);
  advance(9);
  const later={observedAt:stamp+9};
  const next=await send('summary/start',{shop:a,...later,financeVersion:1});
  await finish(next.sequence,'count',{count:2},later);
  const half={funds:{statement_error:'failed',payouts:[],payouts_since:stamp}};
  assert.deepEqual(await finish(next.sequence,'funds',half,later),{saved:true});
  assert.deepEqual(await finish(next.sequence,'funds',half,later),{saved:true});
  await detail('funds',409);
  const {entry}=(await detail('funds',200,later)).data;
  assert.deepEqual(entry.value.funds.payouts,[]);
  assert.equal(entry.fieldObservedAt.statement,stamp);
  assert.equal(entry.value.funds.statement.settled_amount,'100.0000');
  await request('logout',web,{});
  await detail('deposit',401);
});

test('94/152/154: simultaneous changed payouts require a fresh list even for the same timestamp', {skip},async t=>{
  const {send,web,request,finish,get,advance}=await setup(t,{fixtureMode:false});
  await send('shops/bind',{shop:a});
  const publish=async(amount,observedAt=stamp)=>{
    const {sequence}=await send('summary/start',{shop:a,observedAt,financeVersion:1});
    const value={funds:{...cash.funds,payouts:[{...pay,amount}]}};
    await finish(sequence,'count',{count:1},{observedAt});
    assert.equal((await finish(sequence,'funds',value,{observedAt})).saved,true);
    assert.equal((await finish(sequence,'funds',value,{observedAt})).saved,true);
    return (await get()).summary.funds;
  };
  const detail=({observedAt,readRevision},status=200)=>request('finance/details',web,{key,group:'funds',observedAt,readRevision},status);
  const old=await publish('1.0000');
  const edited=await publish('2.0000');
  await detail(old,409);
  assert.equal(edited.readRevision,1);
  assert.equal((await detail(edited)).data.entry.value.funds.payouts[0].amount,'2.0000');
  assert.deepEqual(await publish('2.0000'),edited);
  const restored=await publish('1.0000');
  assert.equal(restored.readRevision,2);
  await detail(old,409);
  await detail(edited,409);
  await detail(restored);
  advance(1);
  const later=await publish('3.0000',stamp+1);
  assert.equal(later.readRevision,undefined);
  await detail(restored,409);
  await detail(later);
});

test('128–129: a newer device keeps its funds while the throttled device waits for the remaining collectors', {skip}, async t => {
  const {send, finish, get, advance, device} = await setup(t);
  await send('shops/bind', {shop:a});
  const other = await device();
  const clocks = {}, reads = [], rejected = [];
  const local = {get:async () => structuredClone(clocks), set:async patch => Object.assign(clocks, structuredClone(patch))};
  let now = stamp;
  async function begin(headers, count) {
    const {sequence} = await send('summary/start', {shop:a, observedAt:now, financeVersion:1}, 200, headers);
    assert.deepEqual(await finish(sequence, 'count', {count}, {observedAt:now}, 200, headers), {saved:true});
    return sequence;
  }
  async function round() {
    const sequence = await begin(undefined, 17);
    await syncDueShopMetrics({
      bound:{assertPage() {}}, clockKey:'first', local, now:() => now, financeVersion:1,
      read:async (_, group) => {
        reads.push(group);
        if (group === 'funds' && now === stamp) {
          const newer = await begin(other, 23);
          assert.deepEqual(await finish(newer, 'funds', groups.funds, {}, 200, other), {saved:true});
          throw Object.assign(Error('限流'), {status:429});
        }
        return groups[group];
      },
      save:async patch => {
        const reply = await send('summary/finish', {key, sequence, ...patch});
        if (!reply.saved) rejected.push(patch);
        return reply;
      }
    });
  }
  await round();
  assert.deepEqual(rejected, [{group:'funds', observedAt:stamp, failed:true}]);
  const {summary} = await get();
  assert.equal(summary.count.value.count, 23);
  assert.deepEqual(summary.funds, {observedAt:stamp, value:groups.funds});
  assert.deepEqual(clocks.first.funds, {fails:1, retryAt:stamp+3600000});
  assert.deepEqual(clocks.first.health, {retryAt:stamp+3600000});
  assert.deepEqual(clocks.first.violations, {retryAt:stamp+3600000});
  advance(3599999);
  now+=3599999;
  await round();
  assert.deepEqual(reads, ['identity','sps','growth','deposit','funds']);
  assert.deepEqual((await get()).summary.funds, summary.funds);
  advance(1);
  now++;
  await round();
  assert.deepEqual(reads.slice(5), ['funds','health','violations']);
  assert.deepEqual(clocks.first.funds, {successAt:now});
  assert.equal((await get()).summary.funds.observedAt, now);
});

test('128–129: seven simulated collectors write through the scheduler and only the failed group retries', {skip}, async t => {
  const {send, start, finish, get, advance} = await setup(t);
  await send('shops/bind', {shop:a});
  const clocks = {};
  const local = {get:async () => structuredClone(clocks), set:async update => Object.assign(clocks, structuredClone(update))};
  const reads = [];
  let now = stamp;
  async function round() {
    const sequence = await start(a, now);
    assert.deepEqual(await finish(sequence, 'count', {count:17}, {observedAt:now}), {saved:true});
    await syncDueShopMetrics({
      bound:{assertPage() {}}, clockKey:'mock', local, now:() => now, financeVersion:1,
      read:async (_, group) => {
        reads.push(group);
        if (group === 'sps' && now === stamp) throw new Error('secret');
        return groups[group];
      },
      save:async patch => send('summary/finish', {key, sequence, ...patch})
    });
  }
  await round();
  assert.deepEqual(reads, Object.keys(groups));
  assert.deepEqual(clocks.mock.sps, {fails:1, retryAt:stamp + 300000});
  const {summary} = await get();
  assert.deepEqual(summary.sps, {failedAt:stamp});
  for (const [name, value] of Object.entries(groups)) {
    if (name !== 'sps') assert.deepEqual(summary[name], {observedAt:stamp, value});
  }
  now += 300000;
  advance(300000);
  await round();
  assert.deepEqual(reads, [...Object.keys(groups), 'sps']);
  assert.deepEqual(clocks.mock.sps, {successAt:now});
  assert.deepEqual((await get()).summary, {...summary,
    count:{observedAt:now, value:{count:17}}, sps:{observedAt:now, value:groups.sps}});
});
