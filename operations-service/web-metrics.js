import {GROUP_RISK_LABEL, OPERATIONS_SECTIONS, currentReading, distinctReading, operationsPending, operationsTimestamp, reviewWindowCount} from '../src/operations-model.js';
export {appealCoverage, completeViolations, replyCoverage, reviewReplyState} from '../src/operations-model.js';
import {lowHealthScore} from '../src/shop-health-model.js';

const day = 86_400_000;

function stamp(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return 0;
  const time = operationsTimestamp(value);
  return time > 0 && Number.isFinite(new Date(time).getTime()) ? time : 0;
}
const observedAt = section => stamp(section?.observedAt);
export const hasHealthRecords = ({snapshot}) => !!(observedAt(snapshot?.violations) || observedAt(snapshot?.reviews));

const webPercent=new Intl.NumberFormat('zh-CN',{style:'percent',maximumFractionDigits:1});
const rateValue=value=>{
  const rate=typeof value==='string'&&value.trim()?Number(value):value;
  return Number.isFinite(rate)&&rate>=0&&rate<=1?rate:null;
};

// A rolling list may have lost negative rows since the last read. Never
// pair a changed numerator with a historical pagination or window total.
export const windowReviewCount=reviewWindowCount;
export const formatReviewRate=rate=>rate==null?null:webPercent.format(rate);

// The website prefers the platform's rate on the individual row only.
// A value of zero takes precedence. The dashboard, aggregate card and
// plugin keep their independent rate fields.
export function reviewRow(shop,count,demo=false) {
  if(demo&&shop.sample)return {total:shop.sample.total,rate:shop.sample.rate+'%',source:'演示数据'};
  const {reviews,stats}=shop.snapshot||{};
  const merchant=rateValue(stats?.value?.total_rate);
  const ordinary=rateValue(shop.basic_negative_review_rate);
  const rate=merchant??ordinary;
  const total=windowReviewCount(reviews,count);
  return {total,rate:formatReviewRate(rate),
    source:merchant!==null?'商责差评率':ordinary!==null?'普通差评率':'',
    staleRate:merchant!==null&&['failed','partial'].includes(stats?.attempt),
    staleCount:total!==null&&['failed','partial'].includes(reviews.attempt)};
}

export function lastHealthSync(shop) {
  return Math.max(observedAt(shop.summary?.health), ...OPERATIONS_SECTIONS.map(type => observedAt(shop.snapshot?.[type])));
}

// The shop list compares its product and metric reads, independently of the
// deposit and settlement pages. Only a completed catalog has a product time.
// For local snapshots the link count is a shop metric, never a full catalog.
const shopMetrics = ['count','identity','growth','sps','violations'];
export function shopSyncTimes(shop) {
  const product = stamp(shop.productSyncedAt);
  const metrics = Object.hasOwn(shop,'metricsSyncedAt') ? stamp(shop.metricsSyncedAt) :
    Math.max(lastHealthSync(shop), ...shopMetrics.map(group => observedAt(shop.summary?.[group])));
  return {product,metrics,latest:Math.max(product,metrics)};
}
export const lastSync = shop => shopSyncTimes(shop).latest;

// The public dashboard compares the latest successful read with a cutoff
// in whole seconds. A failed attempt and a binding date are not reads.
export function syncAge(shop,now) {
  const latest = lastSync(shop);
  if (!latest) return 'never';
  return latest < Math.floor(now / 1000) * 1000 - 30 * day ? 'stale' : 'recent';
}

// A successful partial response can retain individual fields from an earlier read.
function statusReading(shop) {
  const identity = shop.summary?.identity;
  const status = identity?.value?.shop_status;
  const current = shop.snapshot?.shop_status;
  const snapshotTime = Math.max(...OPERATIONS_SECTIONS.map(type => observedAt(shop.snapshot?.[type])));
  const statusTime = operationsTimestamp(identity?.fieldObservedAt?.shop_status ?? identity?.observedAt);
  return [2,3].includes(status) && (![2,3].includes(current)||statusTime>=snapshotTime)
    ? {status,observedAt:statusTime,retained:!!(identity.failedAt||identity.fieldObservedAt?.shop_status)}
    : {status:current,observedAt:snapshotTime};
}
export const operatingStatus=shop=>statusReading(shop).status;

export function healthScore(shop) {
  const previous = shop.snapshot?.score;
  const latest = shop.summary?.health;
  const score = latest?.value?.health_score;
  if (Number.isFinite(score) && observedAt(latest) > observedAt(previous)) {
    return {value:score, observedAt:latest.observedAt,
      ...(latest.failedAt ? {attempt:'failed',attemptedAt:latest.failedAt} : {})};
  }
  return previous;
}

export function lowScore(shop,now) {
  const score=healthScore(shop);
  if(!observedAt(score)||!currentReading(score,now)||shop.summary?.health?.failedAt>=observedAt(score))return null;
  return lowHealthScore(shop.region,score.value);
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
  return shops.flatMap(shop => uniqueRecords(shop,type).map(record => ({shop, record})));
}

export function uniqueRecords(shop,type) {
  return distinctReading(shop.snapshot?.[type],type)?.records || [];
}

// Preserve the original snapshot for later reconciliation. A duplicate
// ticket cannot account for a second distinct row in a complete reading.
export function violationRead(shop){
  return distinctReading(shop.snapshot?.violations,'violations');
}

// The summary contains only L2 tickets. A full health read can supersede
// it, but earlier clients omitted the label completely. A missing signal
// from those clients must not turn a site into a confirmed normal shop.
function openReviewCases(shop) {
  const summary=shop.summary?.violations;
  const section=shop.snapshot?.violations;
  const lastRead=Math.max(observedAt(summary),observedAt(section));
  if (!lastRead || operationsTimestamp(summary?.failedAt)>=lastRead ||
      (['failed','partial'].includes(section?.attempt) &&
        operationsTimestamp(section.attemptedAt??section.observedAt)>=lastRead)) return null;
  const fromSummary=observedAt(summary)===lastRead && Array.isArray(summary?.value?.review_cases);
  const rows=fromSummary ? summary.value.review_cases : section?.records;
  if (!Array.isArray(rows) || (!fromSummary && (!section.complete || section.error || section.requestFailed ||
      rows.length!==section.total))) return null;
  let unknown=false;
  const seen=new Set();
  const active=[];
  for (const row of rows) {
    const id=typeof row?.record_id==='string' && row.record_id.trim();
    if (!id || seen.has(id)) return null;
    seen.add(id);
    const match=fromSummary ? (row.label_code===GROUP_RISK_LABEL ? true : null) : row.group_risk_l2;
    if (typeof match!=='boolean') {unknown=true;continue;}
    if (!match) continue;
    // The public badge is cleared by successful and no-appeal cases.
    const code=row.appeal_status;
    if (!/^[1-68]$/.test(String(code)))unknown=true;
    else if (![3,6,'3','6'].includes(code)) active.push(row);
  }
  return active.length || !unknown ? active : null;
}

function growthStage(shop) {
  const growth=shop.summary?.growth;
  const code=growth?.value?.novice_status;
  if (growth?.failedAt || growth?.fieldObservedAt?.novice_status || ![2,4].includes(code)) return null;
  return code===2;
}

export function storeLabels(shop,demo=false,now) {
  const identity=statusReading(shop);
  const banned=identity.status===3;
  const fresh=entry=>!now||currentReading(entry,now);
  const novice=fresh(shop.summary?.growth)?growthStage(shop):null;
  const latest=observedAt(shop.summary?.violations)>observedAt(shop.snapshot?.violations)?
    shop.summary.violations:shop.snapshot?.violations;
  const cases=fresh(latest)?openReviewCases(shop):null;
  const second=cases===null ? null : cases.length>0;
  // A quota, probation or a pending L2 case alone proves no order restriction.
  const limited=cases===null ? null : cases.some(row=>row.order_limited===true);
  const attention=banned || second===true || limited===true;
  const normal=attention ? false : identity.status===2 && !identity.retained && fresh(identity) &&
    second===false && novice!==null ? true : null;
  return {banned,limited,second,novice,normal,accu:demo && shop.sample?.accu===true,attention,cases};
}

// Retain the quota/history view for legacy accounts that have no stage or
// review data. With current data only confirmed cases use the limit badge.
export function hasOperatingLabels(shops) {
  return shops.some(shop=>{
    const cases=shop.summary?.violations?.value?.review_cases;
    const records=shop.snapshot?.violations?.records;
    // Keep a selected limit filter narrow when the latest refresh clears
    // a case, omits the stage or fails. History remains a separate option.
    return [2,4].includes(shop.summary?.growth?.value?.novice_status) ||
      (Array.isArray(cases) && cases.every(row=>row?.label_code===GROUP_RISK_LABEL)) ||
      (Array.isArray(records) && records.some(row=>typeof row?.group_risk_l2==='boolean'));
  });
}

export function shopBoard(shops,demo=false,now=Date.now()) {
  const active = shops.filter(s=>!s.shelved);
  const tags = active.map(s=>storeLabels(s,demo,now));
  const count = name=>tags.filter(tag=>tag[name]===true).length;
  const all = name=>count(name) || (tags.length && tags.every(tag=>typeof tag[name]==='boolean') ? 0 : null);
  const scores = active.map(s=>lowScore(s,now)).filter(value=>value!=null);
  const attention = count('attention');
  const reminders=tags.filter((tag,i)=>!active[i].ignored);
  const ages = active.map(shop=>syncAge(shop,now));
  const never = ages.filter(age=>age==='never').length;
  return {active:active.length,synced:active.length-never,shelved:shops.length-active.length,
    stale:ages.filter(age=>age==='stale').length,never,
    normal:all('normal'),second:all('second'),novice:all('novice'),attention:attention || (tags.length && tags.every(t=>t.normal===true) ? 0 : null),
    limited:reminders.filter(t=>t.limited).length || (reminders.length && reminders.every(t=>t.limited!==null) ? 0 : null),
    low:scores.length ? scores.filter(Boolean).length : null, knownScores:scores.length, links:linkTotals(active)};
}

export function webMetrics(shops, now = Date.now()) {
  // Shelving is a property of a binding. Ignoring health data and a platform
  // closure are separate states. Keep historical records in the full lists.
  const active = shops.filter(shop => shop.shelved !== true);
  const violations = recordsFor(shops, 'violations');
  // Shared review snapshots contain only one- and two-star records.
  const negative = recordsFor(shops, 'reviews').filter(({record}) => {
    const time = operationsTimestamp(record.review_time);
    return [1,2,'1','2'].includes(record.star_level) && time > 0 && time >= now - 30 * day && time <= now;
  });
  const unreplied = operationsPending(active,'reviews',now);
  const pending = operationsPending(active,'violations',now,Infinity);
  const due30 = pending.filter(({record})=>operationsTimestamp(record.appeal_deadline)<=now+30*day);
  const due3 = due30.filter(({record}) => operationsTimestamp(record.appeal_deadline) <= now + 3 * day);
  return {
    bound: shops.length,
    active: active.length,
    synced: shops.filter(shop => lastSync(shop) > 0).length,
    withHealth: shops.filter(hasHealthRecords).length,
    closed: shops.filter(shop => operatingStatus(shop) === 3).length,
    violations, negative, unreplied, pending, due30, due3,
    reviewStores: new Set(unreplied.map(({shop}) => shop.key))
  };
}
