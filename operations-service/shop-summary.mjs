import {isDeepStrictEqual} from 'node:util';
import {GROUP_RISK_LABEL} from '../src/operations-model.js';
import {cleanFinance, mergeFinance} from './finance-summary.mjs';
import {liveAuto} from './auto-sync.mjs';

const groups = new Set(['count', 'identity', 'sps', 'growth', 'deposit', 'funds', 'health', 'violations']);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const timestamp = value => Number.isSafeInteger(value) && value > 0 && Number.isFinite(new Date(value).getTime());

function invalid() {
  throw Object.assign(new Error('店铺指标或观察时间无效，本次未保存。'), {status:400});
}

// Accept only the normalized subset. No raw seller responses, product lists,
// buyer data or upstream errors belong in the shared overview.
export function cleanShopSummary(group, value, fixtureMode = false) {
  if (!object(value)) invalid();
  const result = {};
  switch (group) {
    case 'count':
      if (!Number.isSafeInteger(value.count) || value.count < 0) invalid();
      return {count:value.count};
    case 'identity':
      for (const field of ['shop_name','shop_code']) {
        if (typeof value[field] === 'string' && value[field].trim()) result[field] = value[field].trim();
      }
      if ([2,3].includes(value.shop_status)) result.shop_status = value.shop_status;
      if (fixtureMode && typeof value.base_region === 'string' && typeof value.ubo_region === 'string') {
        result.base_region = value.base_region;
        result.ubo_region = value.ubo_region;
      }
      break;
    case 'sps':
      if (value.sps_score !== null && !(Number.isFinite(value.sps_score) && value.sps_score >= 0 && value.sps_score <= 5)) invalid();
      return {sps_score:value.sps_score};
    case 'growth':
      if (Number.isSafeInteger(value.novice_status)) result.novice_status = value.novice_status;
      if (Number.isSafeInteger(value.order_limit) && value.order_limit >= -1) result.order_limit = value.order_limit;
      break;
    case 'health':
      if (value.health_score !== null && !(Number.isFinite(value.health_score) && value.health_score >= 0)) invalid();
      return {health_score:value.health_score};
    case 'violations':
      if (!Array.isArray(value.review_cases)) invalid();
      return {review_cases:value.review_cases.map(row => {
        if (row?.label_code !== GROUP_RISK_LABEL ||
            typeof row.record_id !== 'string' || !row.record_id.trim()) invalid();
        return {record_id:row.record_id, label_code:row.label_code,
          ...(row.order_limited === true ? {order_limited:true} : {}),
          ...(Number.isSafeInteger(row.appeal_status) ? {appeal_status:row.appeal_status} : {})};
      })};
    case 'deposit':
    case 'funds':
      return cleanFinance(group,value);
  }
  if (!Object.keys(result).length) invalid();
  return result;
}

// Partial identity/growth responses can omit individual fields. Keep the
// original timestamps of those fields, even through several partial rounds.
export function mergeShopSummary(previous, group, observedAt, value) {
  if (observedAt < (previous?.failedAt ?? previous?.observedAt ?? 0)) return null;
  if (value === undefined || (group==='health' && value.health_score===null)) return {...previous, failedAt:observedAt};
  if (group === 'deposit' || group === 'funds') {
    const next=mergeFinance(previous,group,observedAt,value);
    // Distinct device rounds can share the same millisecond (including
    // clamped clocks). Keep the real time and distinguish only changed
    // snapshots within it. Identical retries must remain idempotent.
    if(previous?.observedAt===observedAt && previous.value) {
      if(Number.isSafeInteger(previous.readRevision) && previous.readRevision>0)next.readRevision=previous.readRevision;
      if(!isDeepStrictEqual(previous,next))next.readRevision=(next.readRevision||0)+1;
    }
    return next;
  }
  if (!previous?.value || (group !== 'identity' && group !== 'growth')) return {value, observedAt};
  const fieldObservedAt = {};
  for (const field of Object.keys(previous.value)) {
    if (!Object.hasOwn(value, field)) fieldObservedAt[field] = previous.fieldObservedAt?.[field] ?? previous.observedAt;
  }
  return {value:{...previous.value, ...value}, observedAt, ...(Object.keys(fieldObservedAt).length ? {fieldObservedAt} : {})};
}

export async function startShopSummary(tx, key, bindingKey, deviceDigest, observedAt, now, financeVersion, productVersion, {autoId,autoSyncVersion}={}) {
  if (!timestamp(observedAt)) invalid();
  // Unlike a confirmed binding or health sync, a product read must never
  // create a site or link it to a grant. Lock grant before site as in unbind.
  const grant = await tx.query('SELECT 1 FROM operations_bindings WHERE binding_key = $1 AND NOT revoked FOR SHARE', [bindingKey]);
  if (!grant.rows.length) return {skipped:'unbound'};
  const negotiated=autoId!==undefined||autoSyncVersion===1;
  const flags=negotiated&&(await tx.query('SELECT health_enabled,product_auto_sync_enabled FROM operations_owner WHERE singleton=1 FOR SHARE')).rows[0];
  // A delayed first page from another device must not cancel a newer round,
  // even while that round is between reserving its sequence and saving count.
  const {rows:[site]} = await tx.query(`SELECT summary->'count' AS count, summary_request->'countTime' AS pending,ignored,auto_sync
    FROM operations_shops
    WHERE shop_key = $1 AND EXISTS (SELECT 1 FROM operations_binding_sites WHERE shop_key = $1 AND binding_key = $2)
    FOR UPDATE`, [key, bindingKey]);
  if (!site) return {skipped:'unbound'};
  if(autoId!==undefined && (!flags.product_auto_sync_enabled ||
      !liveAuto(site.auto_sync,autoId,deviceDigest,now(),'productEnabled',bindingKey)))return {skipped:'disabled'};
  const healthEnabled=flags.health_enabled && !site.ignored && (autoId===undefined||site.auto_sync.healthAllowed===true);
  const permission=negotiated?{healthEnabled,...(autoId===undefined?{}:{autoId})}:{};
  const effective = Math.min(now(), observedAt);
  if (effective < Math.max(site.count?.failedAt || site.count?.observedAt || 0, site.pending?.effective || 0)) {
    return {skipped:'stale'};
  }
  const {rows} = await tx.query(`UPDATE operations_shops SET summary_request = jsonb_build_object(
      'sequence', nextval('operations_summary_sequence'), 'bindingKey', $2::text, 'deviceDigest', $3::text,
      'countTime', $4::jsonb, 'groups', '[]'::jsonb, 'financeVersion', $5::integer, 'productVersion', $6::integer) || $7::jsonb
    WHERE shop_key = $1 RETURNING summary_request`,
    [key, bindingKey, deviceDigest, JSON.stringify({reported:observedAt, effective}), financeVersion === 1 ? 1 : 0,
      productVersion===1?1:0,JSON.stringify(negotiated?{...permission,autoSyncVersion:1}:{})]);
  return {sequence:rows[0].summary_request.sequence,...permission,...(financeVersion === 1 ? {financeVersion:1,payoutRateChars:32} : {})};
}

export async function finishShopSummary(tx, input, deviceDigest, now, fixtureMode) {
  const {key, sequence, group, observedAt, failed = false, value} = input || {};
  if (typeof key !== 'string' || !Number.isSafeInteger(sequence) || sequence < 1 || !groups.has(group) ||
      !timestamp(observedAt) || typeof failed !== 'boolean' || failed !== (value === undefined)) invalid();
  const {rows:[shop]} = await tx.query(`SELECT summary, summary_request, auto_sync FROM operations_shops s
    WHERE shop_key = $1 AND EXISTS (
      SELECT 1 FROM operations_binding_sites l JOIN operations_bindings b USING (binding_key)
      WHERE l.shop_key = s.shop_key AND l.binding_key = s.summary_request->>'bindingKey' AND NOT b.revoked
    ) FOR UPDATE`, [key]);
  const request = shop?.summary_request;
  if (!request || request.sequence !== sequence || request.deviceDigest !== deviceDigest) return {saved:false};
  if(request.autoId&&!liveAuto(shop.auto_sync,request.autoId,deviceDigest,now(),'productEnabled',request.bindingKey))return {saved:false};
  if(request.autoSyncVersion===1 && !request.healthEnabled && (group==='health'||group==='violations'))return {saved:false};
  if (!fixtureMode && request.financeVersion !== 1 && (group === 'deposit' || group === 'funds')) {
    throw Object.assign(new Error('本轮插件与服务未确认资金指标版本。'), {status:403});
  }
  const summary = shop.summary || {};
  const count = group === 'count';
  if (!count && (!request.groups.includes('count') || summary.count?.failedAt)) return {saved:false};
  const cleaned = failed ? undefined : cleanShopSummary(group, value, fixtureMode);
  const previous = summary[group];
  // Cap future client clocks at the first receipt so an invalid date cannot
  // lock a site out of later updates. All seven metrics share that cap.
  const timeKey = count ? 'countTime' : 'metricTime';
  request[timeKey] ??= {reported:observedAt, effective:Math.min(now(), observedAt)};
  const {reported, effective} = request[timeKey];
  if (reported !== observedAt) return {saved:false};
  if (request.groups.includes(group)) {
    const saved = failed ? previous.failedAt === effective :
      !previous.failedAt && isDeepStrictEqual(previous, mergeShopSummary(previous, group, effective, cleaned));
    return {saved};
  }
  const next = mergeShopSummary(previous, group, effective, cleaned);
  if (!next) return {saved:false};
  summary[group] = next;
  request.groups.push(group);
  await tx.query('UPDATE operations_shops SET summary = $1, summary_request = $2 WHERE shop_key = $3',
    [JSON.stringify(summary), JSON.stringify(request), key]);
  return {saved:true};
}
