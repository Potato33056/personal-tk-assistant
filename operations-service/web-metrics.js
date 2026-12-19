import {GROUP_RISK_LABEL, OPERATIONS_SECTIONS, operationsPending, operationsTimestamp, reviewWindowCount} from '../src/operations-model.js';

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
  return Number.isFinite(rate)&&rate>=0?rate:null;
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
  return shops.flatMap(shop => uniqueRecords(shop,type).map(record => ({shop, record})));
}

export function uniqueRecords(shop,type) {
  const rows = shop.snapshot?.[type]?.records || [];
  const seen = new Set();
  const key = type==='violations' ? 'record_id' : 'review_id';
  return rows.filter(row=>{
    const id = String(row[key] ?? '');
    if (!id) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

// Preserve the original snapshot for later reconciliation. A duplicate
// ticket cannot account for a second distinct row in a complete reading.
export function violationRead(shop){
  const section=shop.snapshot?.violations;
  if(!section?.records?.length)return section;
  const records=uniqueRecords(shop,'violations');
  return records.length===section.records.length?section:{...section,records,complete:false};
}

// A filtered list can be empty even with unresolved, ignored or old reviews.
// Only a successful, internally consistent reading can confirm a zero.
export function reviewReplyState(shop,now) {
  const section=shop.snapshot?.reviews;
  if(!Array.isArray(section?.records))return 'missing';
  const at=observedAt(section);
  const cutoff=now-30*day;
  if(!at||at<cutoff||at>now||section.complete!==true||section.requestFailed||section.error||
    (section.attempt!=null&&section.attempt!=='complete'))return 'unknown';
  const rows=uniqueRecords(shop,'reviews');
  if(rows.length!==section.records.length||
    (section.review_count!=null&&reviewWindowCount(section,rows.length)===null))return 'unknown';
  for(const row of rows) {
    const time=stamp(row.review_time);
    if(!String(row.review_id??'').trim()||![1,2].includes(Number(row.star_level))||
      !time||time<cutoff||time>now||typeof row.is_replied!=='boolean')return 'unknown';
  }
  if(!rows.length)return 'none';
  return rows.every(r=>r.is_replied)?'replied':'pending';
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
    if (![3,6,'3','6'].includes(code)) active.push(row);
  }
  return active.length || !unknown ? active : null;
}

function growthStage(shop) {
  const growth=shop.summary?.growth;
  const code=growth?.value?.novice_status;
  if (growth?.failedAt || growth?.fieldObservedAt?.novice_status || ![2,4].includes(code)) return null;
  return code===2;
}

export function storeLabels(shop,demo=false) {
  const status=operatingStatus(shop), banned=status===3;
  const novice=growthStage(shop);
  const cases=openReviewCases(shop);
  const second=cases===null ? null : cases.length>0;
  const {quota}=orderLimits(shop);
  const capped=novice===false ? false :
    novice===true && quota!==null && !shop.summary.growth.fieldObservedAt?.order_limit ? quota<50 : null;
  const limited=second || capped ? true : second===false && capped===false ? false : null;
  const attention=banned || limited===true;
  const normal=attention ? false : status===2 && limited===false ? true : null;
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
  const tags = active.map(s=>storeLabels(s,demo));
  const count = name=>tags.filter(tag=>tag[name]===true).length;
  const all = name=>tags.length && tags.every(tag=>typeof tag[name]==='boolean') ? count(name) : null;
  const scores = active.map(s=>healthScore(s)?.value).filter(Number.isFinite);
  const attention = count('attention');
  const reminders=tags.filter((tag,i)=>!active[i].ignored);
  const ages = active.map(shop=>syncAge(shop,now));
  const never = ages.filter(age=>age==='never').length;
  return {active:active.length,synced:active.length-never,shelved:shops.length-active.length,
    stale:ages.filter(age=>age==='stale').length,never,
    normal:all('normal'),second:all('second'),novice:all('novice'),attention:attention || (all('normal')!=null ? 0 : null),
    limited:reminders.length && reminders.every(t=>t.limited!==null) ? reminders.filter(t=>t.limited).length : null,
    low:scores.length ? scores.filter(n=>n<90).length : null, knownScores:scores.length, links:linkTotals(active)};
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
  const pending = type=>{
    const ready = new Map(active.map(shop=>[shop, new Set(uniqueRecords(shop,type))]));
    return operationsPending(active,type,now).filter(({shop,record})=>ready.get(shop).delete(record));
  };
  const unreplied = pending('reviews')
    .filter(({record}) => record.is_replied === false);
  const due30 = pending('violations');
  const due3 = due30.filter(({record}) => operationsTimestamp(record.appeal_deadline) <= now + 3 * day);
  return {
    bound: shops.length,
    active: active.length,
    synced: shops.filter(shop => lastSync(shop) > 0).length,
    withHealth: shops.filter(hasHealthRecords).length,
    closed: shops.filter(shop => operatingStatus(shop) === 3).length,
    violations, negative, unreplied, due30, due3,
    reviewStores: new Set(unreplied.map(({shop}) => shop.key))
  };
}
