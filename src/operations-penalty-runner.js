import {parsePenaltyDetail, planPenaltyDetails} from './operations-penalty-details.js';
import {isRateLimited} from './shop-health-adapter.js';
import {PRODUCT_FP_ALGO} from './operations-product-fingerprint.js';

const day = 86400000;
const region = value => value.replace(/^LOCAL-/, '');
const skip = reason => ({status: 'skipped', reason});
const asId = value => Number.isSafeInteger(value) ? String(value) :
  typeof value === 'string' && value.trim() === value ? value : '';

function identity(input) {
  const scope = {};
  for (const key of ['user_id', 'seller_key', 'shop_id', 'region_code']) {
    scope[key] = asId(input?.[key]);
    if (!scope[key]) return null;
  }
  const site = region(scope.region_code);
  if (!site) return null;
  return {scope: Object.freeze(scope), key: 'operationsPenaltyDetails:' +
    JSON.stringify([scope.user_id, scope.seller_key, scope.shop_id, site])};
}

function recent(tried, at) {
  return Object.fromEntries(Object.entries(tried || {})
    .filter(([id, until]) => /^\d{6,32}$/.test(id) && Number.isFinite(until) && until > at)
    .sort((a, b) => b[1] - a[1]).slice(0, 3000));
}

// These are inert descriptions for a supplied fixture adapter. No host, credentials,
// missing-list generation, merchant transport or background task is registered here.
function detailRequest({shop_id, region_code}, record_id) {
  return {method: 'POST', path: '/v1/seller/growth_center/shop/violation/record/query',
    region: region_code, query: {oec_seller_id: shop_id, seller_id: shop_id}, body: {record_id, view_source: 0}};
}

function reportRequest({seller_key, shop_id, region_code}, items) {
  return {method: 'POST', path: '/api/tk-plugin/penalty-products/details',
    query: {seller_key, shop_id, region_code: region(region_code)}, body: {items}};
}

async function addFingerprints(items, compute, isCurrent) {
  if (!compute) return;
  const queue = items.filter(item => item.image_url);
  const valid = hash => typeof hash === 'string' && /^[0-9a-f]{16}$/.test(hash);
  let next = 0;
  await Promise.all(Array.from({length: Math.min(4, queue.length)}, async () => {
    while (next < queue.length) {
      const item = queue[next++];
      if (!await isCurrent()) return;
      try {
        const fp = await compute(item.image_url);
        if (fp?.algo === PRODUCT_FP_ALGO && valid(fp.hash) && (fp.trimHash == null || valid(fp.trimHash)) &&
            typeof fp.lowInformation === 'boolean') {
          item.fingerprint = {algo: fp.algo, hash: fp.hash, cropped_hash: fp.trimHash ?? null,
            low_information: fp.lowInformation};
        }
      } catch { /* A missing image does not invalidate a matched product. */ }
    }
  }));
}

function writtenCount(receipt, pending) {
  const count = receipt?.data?.written;
  return receipt?.ok === true && [0, '0'].includes(receipt.code) && Number.isSafeInteger(count) &&
    count >= 0 && count <= pending.matched.length ? count : null;
}

function markTried(state, attempted, at) {
  for (const id of attempted) state.tried[id] = Math.max(state.tried[id] || 0, at + 7 * day);
  delete state.pending;
}

// Aurora 3.3.2 pluginPenaltyDetails. All I/O is injected. The caller must supply the
// missing list for this exact scope and the result of the primary health sync.
// The local pending journal is a Xinggui safeguard. Its ID is never sent as a server field.
export function createPenaltyRunner({storageGet, storageSet, isCurrent, fetchMissing, readDetail, upload,
    computeFingerprint, pace, sleep, now = Date.now}) {
  const active = new Map();
  const load = async key => {
    const state = structuredClone(await storageGet(key) ?? {});
    state.tried = recent(state.tried, now());
    return state;
  };
  const save = (key, state) => storageSet(key, structuredClone({...state, tried: recent(state.tried, now())}));

  async function execute({scope, key, task}, missing) {
    const state = await load(key);
    if (await isCurrent(scope) !== true) return skip('account_changed');
    if (state.pending) return {...skip('unconfirmed'), pendingId: state.pending.id};
    if (state.cooldownUntil > now()) return skip('cooldown');
    // Load only after cooldown, deduplication and the pending journal. Never
    // derive missing products from a local ticket, a title or a catalog.
    if (missing === undefined && fetchMissing) {
      if (task.yield) return skip('yielded');
      missing = await fetchMissing(scope);
      if (await isCurrent(scope) !== true) return skip('account_changed');
    }
    if (missing?.enabled === false) return skip('disabled');
    const plan = planPenaltyDetails(missing, {scope, recentProductIds: new Set(Object.keys(state.tried))});
    if (!plan) return skip(planPenaltyDetails(missing, {scope}) ? 'all_recent' : 'nothing_missing');

    const counts = {queried: 0, found: 0, written: 0, failed: 0};
    const verified = {scope, records: []};
    let reason, lastStart, consecutive = 0, failedIds = [];
    const current = async () => {
      if (reason === 'account_changed') return false;
      if (await isCurrent(scope) === true) return true;
      reason = 'account_changed';
      return false;
    };
    async function finishBatch(matched, attempted) {
      const items = [...matched.values()];
      counts.found += items.length;
      await addFingerprints(items, computeFingerprint, current);
      const failures = reason === 'failures';
      function cooldown() {
        if (!failures) return;
        state.cooldownUntil = now() + 3 * day;
        for (const id of failedIds) state.tried[id] = state.cooldownUntil + 7 * day;
      }
      cooldown();
      if (!await current()) return save(key, state);
      if (!items.length) {
        markTried(state, attempted, now());
        return save(key, state);
      }

      const pending = {id: crypto.randomUUID(), at: now(), attempted: [...attempted], matched: [...matched.keys()]};
      state.pending = pending;
      // Never submit unless the attempt survived a local write first.
      await save(key, state);
      if (!await current()) {
        delete state.pending;
        return save(key, state);
      }
      try {
        const written = writtenCount(await upload(reportRequest(scope, items)), pending);
        if (written != null) {
          markTried(state, attempted, now());
          cooldown();
          await save(key, state);
          counts.written += written;
          return;
        }
      } catch { /* A lost response or local write cannot be treated as permission to replay. */ }
      state.pending = pending;
      reason = 'unconfirmed';
    }

    for (const batch of plan.batches) {
      const matched = new Map(), attempted = new Set();
      for (const query of batch) {
        if (task.yield) {reason = 'yielded'; break;}
        if (!await current()) break;
        await pace(scope);
        const delay = lastStart == null ? 0 : lastStart + plan.gapMs - now();
        if (delay > 0) await sleep(delay);
        if (!await current()) break;
        if (task.yield) {reason = 'yielded'; break;}
        lastStart = now();
        counts.queried++;
        let detail;
        try {
          const text = await readDetail(detailRequest(scope, query.recordId));
          detail = parsePenaltyDetail(text, query, scope);
        } catch (error) {
          if (!await current()) break;
          counts.failed++;
          if (isRateLimited(error)) {reason = 'rate_limited'; break;}
          for (const id of query.productIds) {
            state.tried[id] = now() + day;
            failedIds.push(id);
          }
          if (++consecutive >= 3) {reason = 'failures'; break;}
          continue;
        }
        if (!await current()) break;
        consecutive = 0;
        failedIds = [];
        for (const id of query.productIds) attempted.add(id);
        // Keep exact record associations separate from the per-chunk product report.
        if (detail.products.length) verified.records.push(detail);
        for (const item of detail.products) matched.set(item.product_id, {...item});
      }

      await finishBatch(matched, attempted);
      await current();
      if (reason) break;
    }
    if (reason === 'account_changed') return {status: 'stopped', reason, ...counts};
    return {
      ...(reason ? {status: 'stopped', reason} : {status: 'done'}), ...counts, verified,
      ...(state.pending ? {pendingId: state.pending.id} : {})
    };
  }

  function start(input, operation, share) {
    const id = identity(input);
    if (!id) return Promise.resolve(skip('invalid_scope'));
    const prior = active.get(id.key);
    if (prior) return share && prior.share ? prior.promise : Promise.resolve(skip('busy'));
    const task = {share, yield: false};
    task.promise = operation({...id, task}).finally(() => active.delete(id.key));
    active.set(id.key, task);
    return task.promise;
  }

  return {
    run({scope, missing, primary}) {
      if (primary?.saved !== true || primary.ignored !== false || primary.rateLimited !== false) {
        return Promise.resolve(skip('primary_ineligible'));
      }
      return start(scope, id => execute(id, structuredClone(missing)), true);
    },
    async yieldToHealth(scope) {
      const task = active.get(identity(scope)?.key);
      if (!task?.share) return false;
      task.yield = true;
      await task.promise.catch(() => {});
      return true;
    },
    // Only an explicit, matching confirmation may settle an ambiguous report.
    confirm({scope, pendingId, receipt}) {
      return start(scope, async ({scope, key}) => {
        const state = await load(key);
        if (await isCurrent(scope) !== true) return skip('account_changed');
        if (!pendingId || state.pending?.id !== pendingId) return skip('no_match');
        const written = writtenCount(receipt, state.pending);
        if (written == null) return skip('unconfirmed');
        markTried(state, state.pending.attempted, now());
        await save(key, state);
        return {status: 'confirmed', written};
      }, false);
    }
  };
}
