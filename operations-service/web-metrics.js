import {OPERATIONS_SECTIONS, operationsPending, operationsTimestamp} from '../src/operations-model.js';

const day = 86_400_000;

function observedAt(section) {
  const value = section?.observedAt;
  if (typeof value !== 'number' && typeof value !== 'string') return 0;
  const time = operationsTimestamp(value);
  return Number.isFinite(time) ? time : 0;
}

export function lastSync(shop) {
  return Math.max(...OPERATIONS_SECTIONS.map(type => observedAt(shop.snapshot?.[type])));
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
    closed: shops.filter(shop => shop.snapshot?.shop_status === 3).length,
    violations, negative, unreplied, due30, due3,
    reviewStores: new Set(unreplied.map(({shop}) => shop.key))
  };
}
