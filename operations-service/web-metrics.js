import {OPERATIONS_SECTIONS, operationsPending, operationsTimestamp} from '../src/operations-model.js';

const day = 86_400_000;

function observedAt(section) {
  const value = section?.observedAt;
  if (typeof value !== 'number' && typeof value !== 'string') return 0;
  const time = operationsTimestamp(value);
  return Number.isFinite(time) ? time : 0;
}

export function lastHealthSync(shop) {
  return Math.max(observedAt(shop.summary?.health), ...OPERATIONS_SECTIONS.map(type => observedAt(shop.snapshot?.[type])));
}

export function lastSync(shop) {
  return Math.max(lastHealthSync(shop), ...Object.values(shop.summary || {}).map(observedAt));
}

// A successful partial response can retain individual fields from an earlier read.
export function operatingStatus(shop) {
  const identity = shop.summary?.identity;
  const status = identity?.value?.shop_status;
  const current = shop.snapshot?.shop_status;
  if (![2,3].includes(status)) return current;
  const snapshotTime = Math.max(...OPERATIONS_SECTIONS.map(type => observedAt(shop.snapshot?.[type])));
  const statusTime = operationsTimestamp(identity.fieldObservedAt?.shop_status ?? identity.observedAt);
  return ![2,3].includes(current) || statusTime >= snapshotTime ? status : current;
}

export function healthScore(shop) {
  const previous = shop.snapshot?.score;
  const latest = shop.summary?.health;
  const score = latest?.value?.health_score;
  if ((score === null || Number.isFinite(score)) && observedAt(latest) > observedAt(previous)) {
    return {value:score, observedAt:latest.observedAt,
      ...(latest.failedAt ? {attempt:'failed',attemptedAt:latest.failedAt} : {})};
  }
  return previous;
}

export function linkCount(shop) {
  const count = shop.summary?.count?.value?.count;
  return Number.isSafeInteger(count) && count >= 0 ? count : null;
}

export function linkTotals(rows) {
  let total = 0n, known = 0, retained = 0;
  for (const shop of rows) {
    const count = linkCount(shop);
    if (count === null) continue;
    total += BigInt(count);
    known++;
    if (shop.summary.count.failedAt) retained++;
  }
  return {total:known ? String(total) : null, known, retained};
}

// A numeric quota and a historical enforcement record are separate facts.
// Neither the novice status codes nor a -1 sentinel identify a current penalty.
export function orderLimits(shop) {
  const raw = shop.summary?.growth?.value?.order_limit;
  const quota = Number.isSafeInteger(raw) && raw >= 0 ? raw : null;
  const summary = shop.summary?.violations;
  const snapshot = shop.snapshot?.violations;
  const flagged = records => Array.isArray(records) && records.some(record => record?.order_limited === true);
  const hasRecord = flagged(snapshot?.records) || (flagged(summary?.value?.review_cases) &&
    !(snapshot?.complete && observedAt(snapshot) > observedAt(summary)));
  return {quota, hasRecord, relevant:quota !== null || hasRecord};
}

function recordsFor(shops, type) {
  return shops.flatMap(shop => (shop.snapshot?.[type]?.records || []).map(record => ({shop, record})));
}

export function webMetrics(shops, now = Date.now()) {
  // Shelving is a property of a binding. Ignoring health data and a platform
  // closure are separate states. Keep historical records in the full lists.
  const active = shops.filter(shop => shop.shelved !== true);
  const violations = recordsFor(shops, 'violations');
  // Shared review snapshots contain only one- and two-star records.
  const negative = recordsFor(shops, 'reviews').filter(({record}) => {
    const time = operationsTimestamp(record.review_time);
    return time > 0 && time >= now - 30 * day && time <= now;
  });
  const unreplied = operationsPending(active, 'reviews', now)
    .filter(({record}) => record.is_replied === false);
  const due30 = operationsPending(active, 'violations', now);
  const due3 = due30.filter(({record}) => operationsTimestamp(record.appeal_deadline) <= now + 3 * day);
  return {
    bound: shops.length,
    active: active.length,
    synced: shops.filter(shop => lastSync(shop) > 0).length,
    withHealth: shops.filter(({snapshot}) => observedAt(snapshot?.violations) || observedAt(snapshot?.reviews)).length,
    closed: shops.filter(shop => operatingStatus(shop) === 3).length,
    violations, negative, unreplied, due30, due3,
    reviewStores: new Set(unreplied.map(({shop}) => shop.key))
  };
}
