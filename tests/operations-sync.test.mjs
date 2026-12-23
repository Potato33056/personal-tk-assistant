import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperationsBridge} from '../src/operations-bridge.js';
import {healthReference, originalHealthClock} from './fixtures/operations-health-clock.mjs';
import {HEALTH_SYNC_INTERVAL, healthSyncBatches, operationsShopKey, operationsSnapshot, mergeOperationsSnapshot} from '../src/operations-model.js';

const sixHours = 6 * 60 * 60 * 1000;
const seller = {
  sellerId: '90071992547409932', bindingKey: '90071992547409931US',
  region: 'US', origin: 'https://seller-us.tiktok.com'
};

function fixture(t, startup) {
  const app = {url: 'chrome-extension://fixture/app.html', tab: {id: 1, url:seller.origin}};
  const page = {url: seller.origin, frameId: 0, documentId: 'test', tab: {id: 1}};
  const account = {username: 'owner', origin: 'https://fixture.invalid', credential: 'session-1'};
  const local = {operationsAccountSession: account};
  const storage = values => ({
    get: async key => ({[key]: structuredClone(values[key])}),
    set: async patch => Object.assign(values, structuredClone(patch)),
    remove: async key => {delete values[key];}
  });
  let alarm;
  const chrome = {
    storage: {local: storage(local), session: storage({})},
    runtime: {getURL: () => app.url, onStartup:startup?.listener},
    webNavigation: {getFrame: async () => page},
    alarms: {...startup?.alarms, onAlarm: {addListener: callback => {alarm = callback;}}}
  };
  const state = {
    shop: {...seller}, enabled: true, time: 1_800_000_000_000,
    starts: 0, finishes: 0, settings: 0, reads: 0, identityChecks: 0
  };
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const route = new URL(url).pathname.split('/device/')[1];
    if (route === 'health' && !init.body) {
      state.settings++;
      if (state.settingsError) return Response.json({error:'读取开关失败'}, {status:state.settingsError});
      if (state.malformed) return Response.json({});
    }
    if (route === 'health' && init.body) state.enabled = JSON.parse(init.body).enabled;
    if (route === 'overview' && state.overview) return state.overview();
    if (route === 'shops/status') return state.status();
    if (route === 'health' || route === 'overview') return Response.json({healthEnabled:state.enabled, shops:state.shops??[]});
    if (route === 'shops/bind' && state.bind) return state.bind();
    if (route === 'shops/bind' && state.boundShop) return Response.json({shop:state.boundShop});
    if (route === 'sync/start') {
      state.starts++;
      if (state.start) return state.start(JSON.parse(init.body));
      return Response.json(state.enabled ? {sequence: state.starts} : {skipped:'disabled'});
    }
    if (route === 'sync/batch') return state.batch(JSON.parse(init.body));
    assert.equal(route, 'sync/finish');
    state.snapshot = JSON.parse(init.body).snapshot;
    state.finishes++;
    if (state.finish) return state.finish();
    return Response.json({saved:true});
  });
  const bind = async () => {
    state.identityChecks++;
    if (state.noIdentity) throw new Error('无法确认卖家');
    return {shop: state.shop, url: page.url, assertCurrent() {state.check?.();}, assertPage() {state.onPageCheck?.();}};
  };
  const send = createOperationsBridge({
    chrome, now: () => state.time, isMerchant: url => url === page.url, bindSeller: bind,
    bindCachedSeller: async context => {
      await context.assertCurrent();
      return {...await bind(), assertCurrent: context.assertCurrent};
    },
    readHealth: async () => {
      state.reads++;
      if (state.failRead) throw new Error('模拟中断');
      await state.duringRead?.();
      if (state.readResult) return state.readResult;
      return {
        finishedAt: state.time, shop: {recent_records:[], recent_negative_reviews:[]},
        readStatus: {violations: {complete:true}, reviews: {complete:true}}
      };
    }
  });
  const request = (type, input) => send({
    type, accountUsername:account.username, accountOrigin:account.origin, ...input
  }, app);
  return Object.assign(state, {
    account, local, request,
    auto: () => send({type:'OPERATIONS_AUTO', contextEpoch:0}, page),
    manual: () => request('OPERATIONS_SYNC', {key:operationsShopKey(state.shop), bindingKey:state.shop.bindingKey}),
    alarm: () => alarm({name:'operations-health-sync'})
  });
}

test('74/75: old service responses are filtered before returning an overview to the plugin UI', async t => {
  const f=fixture(t);
  const kept={review_id:'old-1',star_level:'2',review_text:'保留内容',review_image_urls:['https://images.invalid/ok']};
  const stale={complete:true,attempt:'failed',observedAt:f.time-2000,attemptedAt:f.time,error:'读取失败',pages:1,
    neutral_review_count:1,positive_review_count:2,review_count:4,total:6,cutoffTime:f.time-2592000000};
  f.shops=[{key:'a',snapshot:{score:{value:205},reviews:{...stale,buyer_name:'discard',records:[
    {...kept,user_name:'discard',extra:{buyer:'discard'},sku_id:{user_name:'discard'},
      review_image_urls:[...kept.review_image_urls,42,true,null,{buyer:'discard'}]}]}}},
    {key:'b',snapshot:{}},{key:'c',snapshot:{reviews:{complete:false,records:null}}},
    {key:'d',snapshot:{reviews:{complete:true,records:[]}}}];
  const reply=await f.request('OPERATIONS_OVERVIEW');
  assert.doesNotMatch(JSON.stringify(reply),/discard/);
  assert.deepEqual(reply.shops,[{key:'a',snapshot:{score:{value:205},reviews:{...stale,records:[kept]}}},...f.shops.slice(1)]);
  assert.equal(f.reads,0);
  assert.equal(f.identityChecks,0);
  f.boundShop={...structuredClone(f.shops[0]),...f.shop,key:operationsShopKey(f.shop)};
  f.boundShop.snapshot.reviews.records.push({review_id:'old-2',star_level:3,review_text:'discard'});
  const bound=await f.request('OPERATIONS_BIND',{key:operationsShopKey(f.shop),bindingKey:f.shop.bindingKey});
  assert.doesNotMatch(JSON.stringify(bound),/discard/);
  assert.deepEqual(bound.shop.snapshot.reviews.records,[kept]);
  assert.equal(bound.shop.snapshot.reviews.review_count,undefined);
  assert.equal(f.reads,1);
});

test('74/117: plugin strips stale identity and review-case extras even without a review snapshot',async t=>{
  const f=fixture(t);
  const extra={buyer:'not-shared',ubo_region:'not-shared',base_region:'not-shared'};
  const row={record_id:'00900',label_code:'RiskControl_GroupControl_GroupRisk_L2_01',order_limited:true,appeal_status:3};
  const identity={shop_code:'TH-1',shop_status:2};
  f.shops=[{key:'shop',snapshot:{},summary:{
    identity:{observedAt:f.time,value:{...identity,...extra}},
    violations:{observedAt:f.time,value:{review_cases:[{...row,...extra}]}},
    unknown:extra,funds:extra,deposit:extra}}];
  const reply=await f.request('OPERATIONS_OVERVIEW');
  assert.doesNotMatch(JSON.stringify(reply),/not-shared|base_region|ubo_region/);
  assert.deepEqual(reply.shops[0].summary,{identity:{observedAt:f.time,value:identity},
    violations:{observedAt:f.time,value:{review_cases:[row]}}});
});

test('03/82/85: device overview held after a session change is not passed to an extension page',async t=>{
  const f=fixture(t);
  const reentered={...f.account,credential:'session-2'};
  let reads=0;
  f.overview=()=>{
    reads++;
    f.local.operationsAccountSession=reentered;
    return Response.json({shops:[{key:'previous-session'}],healthEnabled:true});
  };
  await assert.rejects(f.request('OPERATIONS_OVERVIEW'),{status:409});
  assert.equal(reads,1);
  assert.equal(Object.keys(f.local).some(k=>k.startsWith('operationsHealth:')),false);
  assert.deepEqual(f.local.operationsAccountSession,reentered);
  f.overview=()=>Response.json({shops:[{key:'current-session'}],healthEnabled:false});
  assert.equal((await f.request('OPERATIONS_OVERVIEW')).shops[0].key,'current-session');
  f.overview=()=>{
    delete f.local.operationsAccountSession;
    return Response.json({shops:[{key:'prior-login'}],healthEnabled:true});
  };
  await assert.rejects(f.request('OPERATIONS_OVERVIEW'),{status:401});
  assert.equal(f.reads+f.identityChecks,0);
  f.local.operationsAccountSession=reentered;
  f.overview=()=>Response.json({bindings:[{bindingKey:f.shop.bindingKey}],shops:[{key:'old-shop'}]});
  f.onPageCheck=()=>{f.local.operationsAccountSession={...f.account,credential:'session-3'};};
  await assert.rejects(f.request('OPERATIONS_OVERVIEW',{includeCurrentBinding:true}),{status:409});
  assert.equal(f.local.operationsAccountSession.credential,'session-3');
  assert.equal(f.reads,0);
  assert.equal(f.identityChecks,1);
});

function mixedRead(v, r) {
  return {finishedAt:1_800_000_000_000, shop:{
    health_score:216, neutral_review_count:0, positive_review_count:0, review_count:r,
    recent_records:Array.from({length:v}, (_, i) => ({record_id:'v'+i, raw_record:'discard'})),
    recent_negative_reviews:Array.from({length:r}, (_, i) => ({
      review_id:'r'+i, star_level:2, raw_review:'discard', user_name:'discard'
    }))
  }, readStatus:{score:true, stats:false, violations:{complete:true,total:v}, reviews:{complete:true,total:r}}};
}

const syncClock = f => Object.entries(f.local).find(([key])=>key.startsWith('operationsSync:'))?.[1];

test('44: missing authorization receipt never offers first binding or a sync', async t => {
  const f = fixture(t);
  for (const body of [null,{}, {bound:'false'}, {bound:true,error:'invalid'}]) {
    f.status = () => Response.json(body);
    await assert.rejects(f.request('OPERATIONS_CURRENT_SHOP'),/未能确认授权状态/);
  }
  f.status = () => {throw new DOMException('signal timed out','TimeoutError');};
  await assert.rejects(f.request('OPERATIONS_CURRENT_SHOP'),/未能确认授权状态/);
  assert.equal(f.starts + f.reads + f.finishes,0);
});

test('44: bind receipt must identify the confirmed shop before any health read', async t => {
  const f = fixture(t);
  const key = operationsShopKey(f.shop);
  const bind = () => f.request('OPERATIONS_BIND',{key,bindingKey:f.shop.bindingKey});
  for (const body of [{},null,{shop:{...f.shop,key:'other'}},{shop:{...f.shop,key,region:'TH'}},
      {shop:{...f.shop,key},error:'ambiguous'}]) {
    f.bind = () => Response.json(body);
    await assert.rejects(bind(), /未能确认店铺绑定.*刷新列表/);
  }
  f.bind = () => {throw new DOMException('signal timed out','TimeoutError');};
  await assert.rejects(bind(), /未能确认店铺绑定.*刷新列表/);
  f.bind = () => Response.json({error:'该授权已解除。'},{status:409});
  await assert.rejects(bind(), {status:409,message:'该授权已解除。'});
  assert.equal(f.starts + f.reads + f.finishes,0);
  assert.equal(syncClock(f), undefined);
  f.bind = () => Response.json({shop:{...f.shop,key}});
  f.finish = () => {throw new TypeError('Failed to fetch');};
  const result = await bind();
  assert.equal(result.shop.key,key);
  assert.match(result.sync.error,/未能确认本次同步结果.*刷新列表/);
  assert.equal(f.reads,1);
  assert.equal(f.finishes,1);
});

test('44: malformed start receipt cannot authorize a read or start a local timer', async t => {
  const f = fixture(t);
  for (const reply of [{},null,{sequence:'1'},{sequence:0},{sequence:1.5},{sequence:2,batchSize:200},
      {sequence:2,batchId:'test',batchSize:42},{sequence:2,batchId:' ',batchSize:200},
      {sequence:1,error:'invalid'},{sequence:1,skipped:'ignored'}]) {
    f.start = () => Response.json(reply);
    await assert.rejects(f.manual(), /未能确认同步请求/);
  }
  f.start = () => {throw new DOMException('signal timed out','TimeoutError');};
  await assert.rejects(f.manual(), /未能确认同步请求/);
  f.start = () => {
    f.local.operationsAccountSession={...f.account,credential:'session-2'};
    return Response.json({sequence:1});
  };
  await assert.rejects(f.manual(), {status:409});
  assert.equal(f.reads + f.finishes,0);
  assert.equal(syncClock(f), undefined);
});

test('44: no success receipt, last-sent time or automatic replay after ambiguous finish', async t => {
  const f = fixture(t);
  f.readResult = mixedRead(3,1);
  const initial = f.time;
  assert.equal((await f.manual()).recordCount,3);
  const replies = [
    ...[{saved:'false'}, {saved:1}, {}, null, {saved:true,skipped:'ignored'}, {saved:true,error:'ambiguous'}]
      .map(body => () => Response.json(body)),
    () => {throw new TypeError('Failed to fetch');},
    () => {throw new DOMException('signal timed out','TimeoutError');},
    () => new Response('not JSON'),
    () => Response.json({error:'网关错误'},{status:502})
  ];
  for (const [index,finish] of replies.entries()) {
    f.time+=1000;
    f.finish = finish;
    await assert.rejects(f.manual(), /未能确认本次同步结果.*刷新列表.*避免重复提交/);
    assert.deepEqual(syncClock(f),{lastSentAt:initial,nextSyncAt:f.time+HEALTH_SYNC_INTERVAL});
    assert.equal((await f.auto()).skipped,'interval');
    assert.deepEqual([f.reads,f.starts,f.finishes],Array(3).fill(index+2));
  }
  f.finish = () => Response.json({saved:false});
  const unsaved = await f.manual();
  assert.equal(unsaved.saved,false);
  assert.equal(unsaved.recordCount,null);
  assert.equal(syncClock(f).lastSentAt,initial);
});

test('44/75: incomplete, contradictory or lost final batch receipt cannot confirm the sync', async t => {
  const f = fixture(t);
  f.start = () => Response.json({sequence:f.starts,batchId:'test',batchSize:200});
  f.readResult = mixedRead(201,0);
  for (const last of [() => Response.json(null),
      () => Response.json({received:2,saved:true,skipped:'ignored'}),
      () => {throw new DOMException('signal timed out','TimeoutError');}]) {
    const parts=[];
    f.batch = body => {
      parts.push(body.part);
      return body.part===1 ? Response.json({received:1,saved:false}) : last();
    };
    await assert.rejects(f.manual(),/未能确认.*刷新列表/);
    assert.deepEqual(parts,[1,2]);
    assert.equal(syncClock(f).lastSentAt,0);
    assert.equal(f.finishes,0);
  }
});

test('61/65/75: one 200-row budget fills violations first with metadata on the head only', () => {
  for (const [v,r] of [[0,0],[199,0],[0,200],[201,0],[0,201],[150,80],[200,1],[199,202],[1000,1000]]) {
    const snapshot = operationsSnapshot(mixedRead(v,r));
    const before = structuredClone(snapshot);
    const batches = healthSyncBatches(snapshot);
    assert.equal(batches.length, Math.max(1, Math.ceil((v+r)/200)));
    assert.equal(batches[0].snapshot.reviews.review_count, r);
    assert.equal(batches[0].snapshot.score.value, 216);
    const merged = [];
    for (const [i, batch] of batches.entries()) {
      const {violations,reviews} = batch.snapshot;
      assert.equal(batch.part, i+1);
      assert.equal(violations.records.length + reviews.records.length, Math.min(200, v+r-i*200));
      if (i) {
        assert.deepEqual(Object.keys(batch.snapshot), ['violations','reviews']);
        for (const part of [violations,reviews]) assert.deepEqual(Object.keys(part), ['records']);
      }
      merged.push(...violations.records,...reviews.records);
    }
    assert.deepEqual(merged, [...snapshot.violations.records,...snapshot.reviews.records]);
    assert.doesNotMatch(JSON.stringify(batches), /discard/);
    assert.deepEqual(snapshot, before);
  }
  const failed = mixedRead(202,1);
  failed.readStatus.reviews.requestFailed = true;
  assert.equal(healthSyncBatches(operationsSnapshot(failed))[0].snapshot.reviews.records, null);
});

test('75: compatible service, negotiated short read and new mixed batches use the same receipt and sync interval', async t => {
  const f = fixture(t);
  f.readResult = mixedRead(245,156);
  assert.equal((await f.manual()).recordCount,245);
  assert.equal(f.snapshot.reviews.records.length,156);
  f.start = body => {
    assert.equal(body.batchSize,200);
    return Response.json({sequence:f.starts,batchSize:200,batchId:'test'});
  };
  const seen = [];
  f.batch = body => {
    assert.equal(body.batchId,'test');
    assert.equal(body.sequence,2);
    assert.equal(body.key,operationsShopKey(seller));
    seen.push([body.snapshot.violations.records.length,body.snapshot.reviews.records.length]);
    return Response.json({saved:body.part === 3,received:body.part});
  };
  assert.equal((await f.manual()).recordCount,245);
  assert.deepEqual(seen,[[200,0],[45,155],[0,1]]);
  assert.equal((await f.auto()).skipped,'interval');
  f.readResult = mixedRead(100,100);
  assert.equal((await f.manual()).recordCount,100);
  assert.equal(f.finishes,2);
  assert.equal(f.reads,3);
});

for (const mode of ['account','shop','invalid','rejected','timeout']) {
  test('61/75: stop without a success clock after interrupted batch '+mode, async t => {
    const f = fixture(t);
    f.readResult = mixedRead(245,156);
    f.start = () => Response.json({sequence:1,batchSize:200,batchId:'test'});
    let sent = 0;
    f.batch = () => {
      sent++;
      if (mode === 'account') f.local.operationsAccountSession = {...f.account,credential:'other'};
      if (mode === 'shop') f.check = () => {throw new Error('店铺已切换');};
      if (mode === 'timeout') throw new Error('模拟断线');
      if (mode === 'invalid') return Response.json({received:2,saved:true});
      if (mode === 'rejected') return Response.json({saved:false});
      return Response.json({received:1,saved:false});
    };
    if (mode === 'rejected') assert.equal((await f.manual()).saved,false);
    else await assert.rejects(f.manual(), /登录|店铺已切换|未能确认|模拟断线/);
    assert.equal(sent,1);
    assert.equal(f.finishes,0);
    const clock = Object.entries(f.local).find(([k])=>k.startsWith('operationsSync:'))[1];
    assert.deepEqual(clock,{lastSentAt:0,nextSyncAt:f.time+HEALTH_SYNC_INTERVAL});
  });
}

test('52, 61: a failed violation page sends only failure markers, never partial records or a success count', async t => {
  const f = fixture(t);
  f.readResult = {
    finishedAt:f.time, shop:{recent_records:[{record_id:'local-only'}]},
    readStatus:{violations:{complete:false, requestFailed:true, error:'违规列表第二页失败'}}
  };
  await assert.rejects(f.manual(), /违规列表第二页失败/);
  assert.equal(f.finishes, 1);
  assert.deepEqual(Object.keys(f.snapshot).sort(), ['reviews','score','stats','violations']);
  for (const part of Object.values(f.snapshot)) assert.deepEqual(part, {error:'违规列表第二页失败'});
  assert.equal((await f.auto()).skipped, 'interval');
});

test('an interrupted violation list does not suppress an independent score or a multi-batch review list', async t => {
  const f=fixture(t);
  f.readResult=mixedRead(2,205);
  f.readResult.readStatus.violations={complete:false,requestFailed:true,error:'违规列表第二页失败'};
  f.start=()=>Response.json({sequence:1,batchSize:200,batchId:'partial'});
  const chunks=[];
  f.batch=body=>{
    chunks.push(body);
    return Response.json({received:body.part,saved:body.part===2});
  };
  const receipt=await f.manual();
  assert.equal(receipt.saved,true);
  assert.equal(receipt.recordCount,null);
  assert.deepEqual(receipt.problems,['违规记录']);
  assert.deepEqual(chunks.map(item=>item.snapshot.reviews.records.length),[200,5]);
  assert.equal(chunks[0].snapshot.violations.records,null);
  assert.equal(chunks[0].snapshot.violations.requestFailed,true);
  assert.equal(chunks[0].snapshot.score.complete,true);
  assert.equal(chunks[1].violationsCount,0);
});

test('44, 52, 61: preserve complete sections on optional failures and report only actual errors', async t => {
  const f = fixture(t);
  const status = {violations:{complete:true}, score:false, scoreError:'分数读取失败',
    reviews:{complete:false, requestFailed:true, error:'评价翻页失败'}, stats:false, statsError:''};
  f.readResult = {
    finishedAt:f.time, readStatus:status,
    shop:{recent_records:[{record_id:'new'}], recent_negative_reviews:[{star_level:1, review_id:'local-only'}]}
  };
  const receipt = await f.manual();
  assert.deepEqual(receipt.problems, ['健康分','差评']);
  assert.equal(receipt.recordCount, 1);
  assert.equal(f.snapshot.reviews.records, null);
  assert.equal(f.snapshot.score.error, status.scoreError);
  const old = {complete:true, observedAt:f.time-1};
  const merged = mergeOperationsSnapshot({score:{...old, value:0}, reviews:{...old, records:[{review_id:'old'}]}}, f.snapshot);
  assert.equal(merged.reviews.attempt, 'failed');
  assert.equal(merged.reviews.records[0].review_id, 'old');
  assert.equal(merged.score.value, 0);
  assert.equal(merged.violations.records[0].record_id, 'new');
  Object.assign(status, {rateLimited:true, statsError:'限流，未读取'});
  const limit = await f.manual();
  assert.equal(limit.rateLimited, true);
  assert.deepEqual(limit.problems, ['健康分','差评','商责差评率']);
  assert.equal(f.snapshot.stats.error, status.statsError);
  assert.equal(limit.recordCount, 1);
});

test('39, 55: overview uses the observed tab identity only within its original account and page epoch', async t => {
  const f = fixture(t);
  const overview = contextEpoch => f.request('OPERATIONS_OVERVIEW', {includeCurrentShop:true, contextEpoch});
  assert.equal((await overview(0)).currentShopKey, '');
  f.enabled = false;
  await f.request('OPERATIONS_OVERVIEW');
  await f.auto();
  assert.equal((await overview(0)).currentShopKey, operationsShopKey(seller));
  assert.equal((await overview(1)).currentShopKey, '');
  f.account.username = 'other';
  assert.equal((await overview(0)).currentShopKey, '');
  assert.equal(f.identityChecks, 1);
  assert.equal(f.reads, 0);
});

test('40: reserve 15 hours before collection, retain the interval on failure and reset it on manual sync', async t => {
  const f = fixture(t);
  f.failRead = true;
  await assert.rejects(f.auto(), /模拟中断/);
  f.failRead = false;
  f.time += HEALTH_SYNC_INTERVAL - 1;
  assert.equal((await f.auto()).skipped, 'interval');
  assert.equal(f.starts, 1);
  f.time++;
  assert.equal((await f.auto()).saved, true);
  f.time += 1000;
  assert.equal((await f.manual()).recordCount, 0);
  f.time += HEALTH_SYNC_INTERVAL - 1;
  assert.equal((await f.auto()).skipped, 'interval');
  assert.equal(f.reads, 3);
});

test('40: account, grant, actual shop and region have independent local clocks across relogin', async t => {
  const f = fixture(t);
  await f.auto();
  for (const patch of [{bindingKey:'456GB'}, {sellerId:'123'}, {region:'GB'}]) {
    f.shop = {...seller, ...patch};
    assert.equal((await f.auto()).saved, true);
  }
  f.shop = {...seller, origin:'https://seller.tiktok.com'};
  f.account.credential = 'session-2';
  assert.equal((await f.auto()).skipped, 'interval');
  f.account.username = 'other';
  assert.equal((await f.auto()).saved, true);
  f.account.origin = 'https://another.invalid';
  assert.equal((await f.auto()).saved, true);
  assert.equal(f.settings, 3);
  assert.equal(f.starts, 6);
});

test('41: an alarm skips an absent, mismatched, stale or unavailable seller and never saves under a new shop', async t => {
  const f = fixture(t);
  await f.alarm();
  assert.equal(f.identityChecks, 0);
  await f.auto();
  f.time += HEALTH_SYNC_INTERVAL;
  f.shop = {...seller, bindingKey:'456GB'};
  await f.alarm();
  assert.equal(f.starts, 1);
  f.shop = seller;
  f.noIdentity = true;
  await f.alarm();
  assert.equal(f.starts, 1);
  f.noIdentity = false;
  f.duringRead = () => {delete f.local.operationsObservedSeller;};
  await f.alarm();
  assert.equal(f.starts, 2);
  assert.equal(f.finishes, 1);
});

test('41: losing the merchant session on the final check cannot mark the cached shop as failed', async t => {
  const f = fixture(t);
  await f.auto();
  f.time += HEALTH_SYNC_INTERVAL;
  f.duringRead = () => {throw Object.assign(new Error('身份失效'), {productReadMessage:'身份失效'});};
  await f.alarm();
  assert.equal(f.reads, 2);
  assert.equal(f.finishes, 1);
});

test('43: both enabled and disabled states expire at six hours, force and shared list refresh immediately', async t => {
  const f = fixture(t);
  f.enabled = false;
  assert.equal((await f.auto()).skipped, 'disabled');
  f.enabled = true;
  f.time += sixHours - 1;
  assert.equal((await f.auto()).skipped, 'disabled');
  assert.equal(f.starts, 0);
  assert.equal(f.settings, 1);
  f.time++;
  assert.equal((await f.auto()).saved, true);
  f.enabled = false;
  f.time += sixHours - 1;
  assert.equal((await f.auto()).skipped, 'interval');
  assert.equal(f.settings, 2);
  f.time++;
  assert.equal((await f.auto()).skipped, 'disabled');
  f.enabled = true;
  assert.equal((await f.manual()).saved, true);
  assert.equal(f.settings, 4);
  f.enabled = false;
  await f.request('OPERATIONS_OVERVIEW');
  assert.equal((await f.auto()).skipped, 'disabled');
  assert.equal(f.settings, 4);
});

test('43: settings errors preserve a previously verified state without renewing it, and the server can still veto', async t => {
  const f = fixture(t);
  f.malformed = true;
  await assert.rejects(f.auto(), /未能确认/);
  assert.equal(f.starts, 0);
  f.malformed = false;
  f.settingsError = 404;
  assert.equal((await f.auto()).saved, true);
  f.settingsError = 500;
  f.time += sixHours;
  assert.equal((await f.auto()).skipped, 'interval');
  assert.equal((await f.auto()).skipped, 'interval');
  assert.equal(f.settings, 4);
  f.enabled = false;
  f.time += HEALTH_SYNC_INTERVAL;
  assert.equal((await f.auto()).skipped, 'disabled');
  assert.equal((await f.auto()).skipped, 'disabled');
  assert.equal(f.settings, 5);
  assert.equal(f.reads, 1);
});

test('43: a late disabled start cannot supersede a newer settings change', async t => {
  const f = fixture(t);
  const started = Promise.withResolvers();
  const reply = Promise.withResolvers();
  f.start = () => {started.resolve(); return reply.promise;};
  const attempt = f.auto();
  await started.promise;
  await f.request('OPERATIONS_HEALTH', {enabled:true});
  reply.resolve(Response.json({skipped:'disabled'}));
  assert.equal((await attempt).skipped, 'disabled');
  f.start = null;
  assert.equal((await f.auto()).saved, true);
  assert.equal(f.settings, 1);
});

test('09/10/40: v3.3.2 reuses an existing alarm and otherwise creates one with both 900-minute fields', healthReference, async t=>{
  const current=[], original=[];
  let activate, registrations=0;
  const f=fixture(t,{
    listener:{addListener(fn){activate=fn;}},
    alarms:{get:async()=>current[0],create:async(_,spec)=>current.push(spec)}
  });
  const alarm={
    onAlarm:{addListener(){registrations++;}},
    get(_,reply){reply(original[0]);},
    create(_,spec){original.push(structuredClone(spec));}
  };
  const ref=originalHealthClock(f,alarm);
  assert.deepEqual(ref.periods,[sixHours,sixHours,HEALTH_SYNC_INTERVAL]);
  for(let n=0;n<2;n++){
    ref.register();
    activate();
    await new Promise(resolve=>setImmediate(resolve));
  }
  assert.equal(registrations,1);
  assert.deepEqual(original,[{delayInMinutes:900,periodInMinutes:900}]);
  assert.deepEqual(current,original);
  originalHealthClock(f,alarm).register();
  assert.equal(registrations,2);
  assert.equal(original.length,1);
  assert.equal(f.starts,0);
});

test('09/10/40/43: v3.3.2 checks a six-hour setting before the fifteen-hour interval and resets on manual sync',healthReference,async t=>{
  const f=fixture(t), ref=originalHealthClock(f);
  const {origin,username}=f.account;
  const setting='operationsHealth:'+JSON.stringify([origin,username]);
  const key='operationsSync:'+JSON.stringify([origin,username,seller.bindingKey,seller.sellerId,seller.region]);
  async function compare(expected,force=false){
    const original=await ref.probe(force);
    const response=await (force?f.manual():f.auto());
    assert.equal(original,expected);
    assert.equal(response.saved?f.local[key].nextSyncAt:response.skipped,original);
    assert.equal(f.settings,ref.lookups());
    assert.equal(f.local[setting]?.checkedAt,ref.checkedAt());
  }
  f.enabled=false;
  await compare('disabled');
  f.enabled=true;
  f.time+=sixHours-1;
  await compare('disabled');
  f.time++;
  const due=f.time+HEALTH_SYNC_INTERVAL;
  await compare(due);
  f.time+=sixHours-1;
  await compare('interval');
  f.time++;
  f.settingsError=500;
  await compare('interval');
  await compare('interval');
  f.settingsError=0;
  f.enabled=false;
  await compare('disabled');
  f.enabled=true;
  f.time=due-1;
  await compare('interval');
  f.time++;
  await compare(f.time+HEALTH_SYNC_INTERVAL);
  f.time+=1;
  await compare(f.time+HEALTH_SYNC_INTERVAL,true);
  await compare('interval');
  assert.equal(f.reads,3);
});
