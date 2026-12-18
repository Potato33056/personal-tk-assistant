import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {syncDueShopMetrics} from '../src/operations-summary-sync.js';

// P2. Run the released collector with an in-memory shop, stubbed normalized
// observations and no platform, browser, account or HTTP implementation.
const original = path => new URL('../../tk-aurora-3.3.2-audit/recovered/' + path, import.meta.url);
const collector = original('modules/be82cd4e40ea18ff6f83.js');
const pacing = original('project/common/tiktokRequestPacing__background__atc4f.js');
const parity = {skip: [collector, pacing].every(existsSync) ? false : '未配置极光 v3.3.2 本地分项采集和退避模块'};
const minute = 60_000, hour = 60 * minute, start = Date.UTC(2026, 11, 18);
const noop = () => {};
const scope = {user_id:'fixture-user', seller_key:'fixture-owner', shop_id:'12345', region_code:'LOCAL-TH'};
const values = {
  identity:{shop_code:'test'}, sps:{sps_score:0}, growth:{order_limit:0},
  deposit:{deposit_account:{currency:'THB'}}, funds:{funds:{payouts:[]}},
  health:{health_score:205}, violations:{review_cases:[]}
};
const all = Object.keys(values);

function moduleExports(file, deps = {}) {
  const out = {};
  const interop = {defineInteropFlag:noop, export(obj, key, get) { Object.defineProperty(obj, key, {get}); }};
  const factory = runInNewContext(readFileSync(file, 'utf8'), {
    _0x503239:noop, _0x3814db:noop, a0_0x3997:noop
  }, {timeout:1000, contextCodeGeneration:{strings:false, wasm:false}});
  factory(name => name.endsWith('esmodule-helpers.js') ? interop : deps[name] ?? {}, {}, out);
  return out;
}

function sample(at, {fail, throttle, empty, failWrite} = {}) {
  const reads = [], writes = [], notices = [];
  let time = at;
  const read = name => {
    assert.ok(Object.hasOwn(values, name));
    reads.push(name);
    time += 127; // Different completion times in a single observation.
    if (name === throttle) throw Object.assign(new Error('Too many requests'), {status:429});
    if (name === fail) throw new Error('unavailable');
    return name === empty ? {} : structuredClone(values[name]);
  };
  const save = (data, observedAt) => {
    writes.push({data:structuredClone(data), observedAt});
    if (failWrite && Object.hasOwn(data, failWrite)) throw new Error('missing receipt');
  };
  return {now:()=>time, read, save, reads, writes, notices};
}

async function reference(clock, run) {
  let state = structuredClone(clock);
  const pass = value => value;
  const ref = moduleExports(collector, {
    '~common/tiktokRequestPacing':moduleExports(pacing),
    '~common/utils':{
      storageLocalGet:async()=>({user_id:scope.user_id, seller_ids:[scope.seller_key]}),
      storageLocal:{
        get:async()=>structuredClone(state),
        set:async(_, v)=>{ state = structuredClone(v); }
      }
    },
    '~common/pluginShopSummary':{
      normalizeShopIdentity:pass, normalizeShopSps:pass, normalizeShopGrowth:pass,
      normalizeShopDeposit:pass, normalizeShopFunds:pass, shopReviewCases:pass
    },
    './pluginShopMetricsFetch':{
      async fetchPluginShopMetric(name) {
        const value = run.read(name);
        return name === 'sps' ? {release:value} : value;
      }
    },
    '~common/tiktokApi':{fetchShopHealthScore:async()=>({score:run.read('health').health_score})},
    '../messages/shopHealth':{fetchAllTikTokShopViolationRecords:async()=>({records:run.read('violations').review_cases})},
    '~api':{async syncTkPluginShopSummary(_, operation, {observed_at, ...data}) {
      assert.equal(operation, 'sync');
      run.save(data, observed_at);
    }}
  });
  await ref.collectPluginShopMetrics(scope, {now:run.now, pace:noop});
  return state;
}

async function current(clock, run) {
  const data = {clock:structuredClone(clock)};
  await syncDueShopMetrics({
    clockKey:'clock', local:{get:async()=>structuredClone(data), set:async v=>Object.assign(data,structuredClone(v))},
    now:run.now, bound:{assertPage:noop}, financeVersion:1, pace:noop,
    read:async(_, name)=>run.read(name),
    save:async({group, value, failed, observedAt})=>{
      // The paired service also records explicit failure receipts. They must
      // not include replacement values, change successful stamps or cause retries.
      if (failed) {
        assert.equal(value, undefined);
        run.notices.push({group, observedAt});
      } else run.save(value, observedAt);
      return {saved:true};
    }
  });
  return data.clock;
}

function flatten(clock) {
  const out = {};
  for (const [name, record] of Object.entries(clock)) {
    if (record.successAt != null) out[name] = record.successAt;
    if (record.retryAt != null) out[name + ':retry_at'] = record.retryAt;
    if (record.fails != null) out[name + ':fails'] = record.fails;
  }
  return out;
}

function compare(initial = {}) {
  let ref = flatten(initial), actual = structuredClone(initial);
  return async (at, names, options = {}) => {
    const a = sample(at, options), b = sample(at, options);
    ref = await reference(ref, a);
    actual = await current(actual, b);
    assert.deepEqual(a.reads, names, 'expected v3.3.2 reads');
    assert.deepEqual(b.reads, a.reads, 'same groups in the same order');
    assert.deepEqual(b.writes, a.writes, 'only non-empty values have a shared observation stamp');
    assert.ok(b.writes.every(w=>w.observedAt===at));
    const failed = options.fail ?? options.throttle;
    assert.deepEqual(b.notices, failed ? [{group:failed, observedAt:at}] : []);
    assert.deepEqual(flatten(actual), ref, 'success, failure count and next retry per group');
    return {clock:structuredClone(actual), writes:b.writes};
  };
}

test('128/129: v3.3.2 empty group, zero scores, seven distinct 15-hour boundaries and one observation time', parity, async()=>{
  const step = compare();
  const {clock, writes} = await step(start, all, {empty:'growth'});
  assert.equal(writes.length, 6);
  assert.equal(writes[1].data.sps_score, 0);
  for (const group of all) {
    const due = clock[group].successAt + 15 * hour;
    await step(due - 1, []);
    await step(due, [group]);
  }
});

test('128/129: v3.3.2 ordinary failures reach the one-hour cap, recover once and reset the next failure', parity, async()=>{
  const step = compare();
  let at = start;
  for (const [index, delay] of [5,15,30,60,60].entries()) {
    const {clock} = await step(at, index ? ['sps'] : all, {fail:'sps'});
    assert.equal(clock.sps.fails, index + 1);
    assert.equal(clock.sps.retryAt, at + (index ? 1 : 2) * 127 + delay * minute);
    at = clock.sps.retryAt;
    await step(at - 1, []);
  }
  const {clock} = await step(at, ['sps']);
  assert.deepEqual(clock.sps, {successAt:at+127});
  const next = clock.sps.successAt + 15 * hour;
  const repeated = await step(next, all, {fail:'sps'});
  assert.equal(repeated.clock.sps.retryAt, next + 254 + 5 * minute);
  assert.equal(repeated.clock.sps.successAt, clock.sps.successAt);
});

test('128: v3.3.2 throttling at any of seven positions defers only the remaining due groups', parity, async()=>{
  for (const [pos, throttle] of all.entries()) {
    const fresh = all[(pos+1) % all.length];
    const step = compare({[fresh]:{successAt:start-minute}});
    const due = all.filter(group=>group!==fresh);
    const cut = due.indexOf(throttle);
    const {clock} = await step(start, due.slice(0,cut+1), {throttle});
    assert.deepEqual(clock[fresh], {successAt:start-minute});
    const resume = clock[throttle].retryAt;
    assert.equal(resume, start + (cut+1)*127 + hour);
    await step(resume - 1, []);
    await step(resume, due.slice(cut));
    await step(resume+hour, []);
  }
});

test('129: v3.3.2 a failed upload does not report a second value and keeps the prior success time', parity, async()=>{
  const previous = start - 15 * hour;
  const step = compare({funds:{successAt:previous}});
  const {clock, writes} = await step(start, all, {failWrite:'funds'});
  assert.equal(writes.length,7);
  assert.deepEqual(clock.funds,{successAt:previous, fails:1, retryAt:start+5*127+5*minute});
  await step(clock.funds.retryAt-1, []);
  await step(clock.funds.retryAt, ['funds']);
});
