// Set only in a fixed-address extension build. The self-hosted build stays configurable.
export const packagedOrigin = '';
// After a same-path update Chrome may still dispatch messages to the preceding worker.
export const reloadOperations = '扩展后台仍是旧版本。请在扩展管理中重新加载星轨，再打开工作台。';
export const matchesOperationsProfile = value => !packagedOrigin ||
  (value?.origin === packagedOrigin && value.fixedOrigin === true);
// A worker cached before automatic sync can see the new manifest. Check its reply, not stored credentials.
export const operationsProtocol = 1;
export const matchesOperationsBuild = value => !packagedOrigin ||
  (matchesOperationsProfile(value) && value.operationsProtocol === operationsProtocol);
export const HEALTH_SYNC_INTERVAL = 15 * 60 * 60 * 1000;
export const HEALTH_BATCH_SIZE = 200;
export const isLocalShop = shop => shop?.sellerType === 2;
export const localDepositNote = '本土店无需缴纳保证金';
export const UNCONFIRMED_HEALTH_SYNC = '未能确认本次同步结果，请先刷新列表核对，避免重复提交。';
export const UNCONFIRMED_BIND = '未能确认店铺绑定，请先刷新列表核对，避免重复提交。';
export const OPERATIONS_SECTIONS = ['violations', 'reviews', 'score', 'stats'];
export const GROUP_RISK_LABEL = 'RiskControl_GroupControl_GroupRisk_L2_01';
// The source label identifies an observed violation, not its object, a
// callback target, or a permission to appeal. Retain only fixed public codes.
export const VIOLATION_LABELS=Object.freeze({
  feedback:'Service_Negative_Feedback_Rate',
  misleading:'Listing_Misleading_Information',
  address:'Account_Return_Address_Incomplete',
  mark:'IPR_Trademark_Infringement',
  deposit:'Account_Deposit_Insufficient',
  linked:GROUP_RISK_LABEL,
  embargo:'Listing_Non_Shippable_Products',
  reply:'Service_IM_Response_Rate',
  shipment:'Fulfillment_Fake_Tracking_Number',
  late:'Fulfillment_Late_Dispatch_Rate',
  category:'Listing_Wrong_Category_High_Risk',
  price:'Listing_Abnormal_Low_Price',
  fake:'IPR_Counterfeit_Goods',
  cancel:'Fulfillment_Seller_Fault_Cancellation_Rate',
  logistics:'Fulfillment_Invalid_Tracking',
  copyright:'IPR_IPPC_Copyright_Content_Infringement',
  banned:'Listing_Prohibited_Products',
  auth:'IPR_Brand_Governance_Missing_Brand_Authorization'
});
const knownLabels=new Set(Object.values(VIOLATION_LABELS));
export function violationLabel(record) {
  if(record.label_code!=null){
    const code=record.label_code;
    if(!knownLabels.has(code))return '';
    if(typeof record.group_risk_l2==='boolean' && record.group_risk_l2!==(code===GROUP_RISK_LABEL))return '';
    return code;
  }
  return record.group_risk_l2===true ? GROUP_RISK_LABEL : '';
}
const listFields = new Set(['affected_countries', 'punishment_types']);
const scalar = value => value === null || ['string', 'number', 'boolean'].includes(typeof value);
function pick(value, keys) {
  const selected = {};
  for (const key of keys) {
    if (!Object.hasOwn(value || {}, key)) continue;
    const item = value[key];
    if (key === 'review_image_urls') {
      if (Array.isArray(item)) selected[key] = item.filter(url => typeof url === 'string');
    } else if (listFields.has(key) && Array.isArray(item)) selected[key] = item.filter(scalar);
    else if (scalar(item)) selected[key] = item;
  }
  return selected;
}
const readFields = ['complete', 'pages', 'total', 'error', 'requestFailed', 'cutoffTime'];
const violationFields = ['record_id', 'type', 'reason', 'punishment', 'suggestion', 'appeal_status', 'appeal_status_label', 'can_appeal', 'appeal_deadline', 'create_time', 'enforcement_plan_id', 'affected_countries', 'punishment_types', 'order_limited'];
const reviewFields = ['review_id', 'star_level', 'review_text', 'reply_text', 'is_replied', 'can_reply', 'review_time', 'product_id', 'product_name', 'sku_id', 'sku_specification', 'order_id', 'product_image_url', 'review_image_urls'];

const sharedReviewFields = [...readFields, 'observedAt', 'attemptedAt', 'attempt',
  'neutral_review_count', 'positive_review_count', 'review_count'];
const negativeReview = row => [1, 2, '1', '2'].includes(row?.star_level);
export function reviewReplyText(record) {
  if (record.is_replied===true || String(record.reply_text??'').trim()) return '已回复';
  if (record.is_replied!==false) return '回复状态未知';
  return record.can_reply===true ? '未回复' : record.can_reply===false ? '未回复 · 不可回复' : '未回复 · 权限待核';
}
function sharedReviewRecords(records) {
  if (!Array.isArray(records)) return null;
  return records.filter(negativeReview).map(row => pick(row, reviewFields));
}

// Old database rows and responses from older servers did not necessarily go
// through the current uploader. Apply the same field and rating limits on read.
export function sharedReviewSection(section) {
  if (section == null) return section;
  const copy = pick(section, sharedReviewFields);
  if (Object.hasOwn(section, 'records')) {
    copy.records = sharedReviewRecords(section.records);
    // Removing unrelated rows must not make an inconsistent denominator valid.
    if (copy.records && copy.records.length !== section.records.length) delete copy.review_count;
  }
  return copy;
}

export function sharedHealthSnapshot(snapshot) {
  if (snapshot?.reviews == null) return snapshot;
  return {...snapshot, reviews: sharedReviewSection(snapshot.reviews)};
}

// Apply the same boundary to existing database rows and to devices talking
// to an older service. Finance has a separate, website-only projection.
const metricKeys = {
  count:['count'], identity:['shop_name','shop_code','shop_status'],
  growth:['novice_status','order_limit'], sps:['sps_score'], health:['health_score'], violations:[]
};
export function sharedShopMetrics(summary,fixtureMode=false) {
  const result={};
  for(const [group,fields] of Object.entries(metricKeys)){
    const entry=summary?.[group];
    if(!entry || typeof entry!=='object' || Array.isArray(entry))continue;
    const value=entry.value;
    const paired=fixtureMode && group==='identity' &&
      typeof value?.base_region==='string' && typeof value?.ubo_region==='string';
    const keys=paired?[...fields,'base_region','ubo_region']:fields;
    const safe=pick(entry,['observedAt','failedAt']);
    const retained=pick(entry.fieldObservedAt,keys);
    if(Object.keys(retained).length)safe.fieldObservedAt=retained;
    if(value && typeof value==='object' && !Array.isArray(value)){
      safe.value=pick(value,keys);
      if(group==='violations' && Array.isArray(value.review_cases)){
        // Keep an incomplete row unknown. Dropping it could instead confirm
        // that the shop has no open case.
        safe.value.review_cases=value.review_cases.map(row=>{
          const item=pick(row,['record_id','order_limited','appeal_status']);
          if(row?.label_code===GROUP_RISK_LABEL)item.label_code=GROUP_RISK_LABEL;
          return item;
        });
      }
    }
    result[group]=safe;
  }
  return result;
}

export function normalizeOperationsOrigin(value) {
  const message = '请输入星轨运营中心的 HTTPS 地址。';
  let address;
  try {address = new URL(value);} catch {throw new Error(message);}
  const host = address.hostname.replace(/\.+$/, ''), retired = '91jiguang.com';
  if (host === retired || host.endsWith('.' + retired)) throw new Error('请使用自己的星轨运营中心地址。');
  const localhost = ['127.0.0.1', 'localhost'].includes(address.hostname);
  if (address.username || address.password || address.pathname !== '/' || address.search || address.hash ||
      (address.protocol !== 'https:' && !(address.protocol === 'http:' && localhost))) throw new Error(message);
  if (packagedOrigin && (address.protocol !== 'https:' || address.origin !== packagedOrigin))
    throw new Error('请使用当前扩展预设的运营中心地址。');
  return address.origin;
}

export function operationsShopKey({sellerId, region, origin}) {
  return JSON.stringify([String(sellerId), region, origin]);
}

// The health list and the independently read shop summary can finish in
// either order. Keep the existing boolean representation for the L2 case.
function violationSnapshot(record) {
  const row=pick(record,violationFields);
  if (typeof record?.label_code==='string' && record.label_code.trim()) {
    row.group_risk_l2=record.label_code===GROUP_RISK_LABEL;
    if(!row.group_risk_l2 && knownLabels.has(record.label_code))row.label_code=record.label_code;
  } else if (typeof record?.group_risk_l2==='boolean') {
    row.group_risk_l2=record.group_risk_l2;
  }
  return row;
}

export function operationsSnapshot({shop, readStatus, finishedAt}) {
  // Keep counts with the review read that produced them. Only the 1–2 star
  // records cross the wire, never the other reviews or their buyer identities.
  const counts = {};
  if (readStatus.reviews.complete && Array.isArray(shop.recent_negative_reviews)) {
    for (const key of ['neutral_review_count', 'positive_review_count']) {
      if (Number.isSafeInteger(shop[key]) && shop[key] >= 0) counts[key] = shop[key];
    }
    // v3.3.2 counts the deduplicated rows after the 30-day cutoff. The
    // pagination total can include older reviews. Neither is a supplied rate.
    const rows=shop.recent_negative_reviews;
    const count=shop.review_count;
    if(!readStatus.reviews.requestFailed&&Number.isSafeInteger(count)&&count<=1000&&
        count===rows.length+counts.neutral_review_count+counts.positive_review_count&&
        rows.every(r=>negativeReview(r)&&typeof r.review_id==='string'&&r.review_id.trim())&&
        new Set(rows.map(r=>r.review_id.trim())).size===rows.length)counts.review_count=count;
  }
  return {
    observedAt: finishedAt,
    ...(Object.hasOwn(shop, 'shop_status') ? {shop_status: [2, 3].includes(shop.shop_status) ? shop.shop_status : null} : {}),
    violations: {records: readStatus.violations.requestFailed ? null : shop.recent_records?.map(violationSnapshot) ?? null,
      ...pick(readStatus.violations, readFields)},
    // Failed review pages are inspectable locally, but never sync a subset as the latest reviews.
    reviews: {records: readStatus.reviews.requestFailed ? null : sharedReviewRecords(shop.recent_negative_reviews),
      ...pick(readStatus.reviews, readFields), ...counts},
    score: {value: shop.health_score, complete: readStatus.score === true && Number.isFinite(shop.health_score) && shop.health_score >= 0,
      ...(readStatus.scoreError ? {error: readStatus.scoreError} : {})},
    stats: {value: shop.negative_review_stats, complete: readStatus.stats === true &&
      Object.entries(shop.negative_review_stats || {}).some(([key,n])=>/_(count|rate)$/.test(key)&&Number.isFinite(n)),
      ...(readStatus.statsError ? {error: readStatus.statsError} : {})}
  };
}

// Both record lists share one limit. A page can end in the middle of either
// list, and a read without records still carries its status and score once.
export function healthBatchLayout(violationsCount, reviewsCount, part) {
  const start = (part - 1) * HEALTH_BATCH_SIZE;
  const violations = Math.min(HEALTH_BATCH_SIZE, Math.max(0, violationsCount - start));
  const reviewStart = Math.max(0, start - violationsCount);
  return {start, violations, reviewStart,
    reviews: Math.min(HEALTH_BATCH_SIZE - violations, Math.max(0, reviewsCount - reviewStart)),
    parts: Math.max(1, Math.ceil((violationsCount + reviewsCount) / HEALTH_BATCH_SIZE))};
}

export function healthSyncBatches(snapshot) {
  const violationsCount = snapshot.violations.records?.length ?? 0;
  const reviewsCount = snapshot.reviews.records?.length ?? 0;
  const {parts} = healthBatchLayout(violationsCount, reviewsCount, 1);
  return Array.from({length: parts}, (_, index) => {
    const part = index + 1;
    const {start, violations, reviewStart, reviews} = healthBatchLayout(violationsCount, reviewsCount, part);
    const head = index === 0 ? snapshot : null;
    const section = (type, offset, length) => ({
      ...head?.[type],
      records: snapshot[type].records?.slice(offset, offset + length) ?? (head ? null : [])
    });
    return {part, violationsCount, reviewsCount, snapshot: {
      ...head,
      violations: section('violations', start, violations),
      reviews: section('reviews', reviewStart, reviews)
    }};
  });
}

export function mergeOperationsSnapshot(previous, observed, {newerSequence = false} = {}) {
  const now = observed.observedAt;
  const next = {...previous};
  // Only the service can establish a strictly newer sequence at an identical timestamp.
  const canApply = type => {
    const last = previous?.[type]?.attemptedAt ?? previous?.[type]?.observedAt ?? 0;
    return now > last || (newerSequence && now === last);
  };
  // Identity is independent of the health score. An interrupted attempt or a
  // legacy client has no status field and must not erase the last known state.
  if (Object.hasOwn(observed, 'shop_status') && OPERATIONS_SECTIONS.every(canApply)) {
    next.shop_status = observed.shop_status;
  }
  for (const type of OPERATIONS_SECTIONS) {
    const section = observed[type];
    const older = previous[type];
    if (!canApply(type)) continue;
    const hasData = type === 'violations' || type === 'reviews' ? Array.isArray(section.records) : section.complete;
    const preserve = !hasData || (!section.complete && older?.complete);
    next[type] = {
      ...(preserve ? older : {...section, observedAt: now}),
      attemptedAt: now,
      attempt: section.complete ? 'complete' : hasData ? 'partial' : 'failed',
      error: section.error || ''
    };
  }
  return next;
}

export function operationsTimestamp(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return 0;
  const number = Number(value);
  const ms = number < 1e12 ? number * 1000 : number;
  return ms > 0 && ms <= 8.64e15 ? ms : 0;
}

// The merchant pagination total may include earlier months. A complete
// snapshot has its own count after deduplication and the 30-day cutoff.
export function reviewWindowCount(section,negative) {
  if(section?.complete!==true || !Array.isArray(section.records) || section.records.length!==negative)return null;
  const {review_count:total,neutral_review_count:neutral,positive_review_count:positive}=section;
  return [total,neutral,positive].every(n=>Number.isSafeInteger(n)&&n>=0)&&
    total<=1000 && total===negative+neutral+positive ? total : null;
}

// Keep the numerator and denominator from one successful read. An older
// snapshot can still be inspected after its count window has expired.
function reviewCounts(section,now) {
  const count=section?.records?.length;
  const total=reviewWindowCount(section,count);
  if(total===null || section.requestFailed || section.error ||
     (section.attempt!=null && section.attempt!=='complete') || !Number.isSafeInteger(now))return null;
  const cutoff=now-30*86400000;
  const observed=operationsTimestamp(section.observedAt);
  if(!observed || observed<cutoff || observed>now)return null;
  const ids=new Set();
  for(const row of section.records) {
    const id=typeof row?.review_id==='string' && row.review_id.trim();
    const time=operationsTimestamp(row?.review_time);
    if(!id || ids.has(id) || !negativeReview(row) ||
       !time || time<cutoff || time>now)return null;
    ids.add(id);
  }
  return {count,total};
}

// The public dashboard and health group divide after adding the counts.
// Never average percentages or substitute the merchant-fault indicator.
export function accountReviewHealth(shops,now) {
  let count=0,total=0;
  const seen=new Set();
  for(const shop of shops) {
    if(!shop.key || seen.has(shop.key))return null;
    seen.add(shop.key);
    const values=reviewCounts(shop.snapshot?.reviews,now);
    if(!values)return null;
    count+=values.count;
    total+=values.total;
  }
  return total>0 ? {basic_negative_review_rate:count/total} : null;
}

// The public demo pairs these seven codes with labels across 42 records.
// Keep the original field and any seller-supplied wording intact.
const appealLabels = new Map([
  [1,'未申诉'],[2,'申诉中'],[3,'申诉成功'],[4,'申诉失败（无法再次申诉）'],
  [5,'已过期'],[6,'无需申诉'],[8,'申诉失败（可以再次申诉）']
]);
function appealCode(record) {
  const raw=record.appeal_status;
  const n=typeof raw==='string' && /^[1-8]$/.test(raw) ? Number(raw) : raw;
  return appealLabels.has(n) ? n : null;
}
export function appealStatusText(record) {
  return record.appeal_status_label || appealLabels.get(appealCode(record));
}

// The account and shop badges count pending cases, including appeals already
// under review. A deadline or permission to start a new appeal is a different
// question. Require a full, current list before reporting even a zero.
export function violationHealth(section) {
  const records=section?.records;
  if (section?.complete!==true || section.error || section.requestFailed ||
      (section.attempt!=null && section.attempt!=='complete') ||
      !Array.isArray(records) || records.length!==section.total) return null;
  const seen=new Set();
  let pending=0;
  for (const record of records) {
    const id=typeof record?.record_id==='string' && record.record_id.trim();
    if (!id || seen.has(id)) return null;
    seen.add(id);
    const code=appealCode(record);
    if (code===null) return null;
    if (code===1 || code===2 || code===8) pending++;
  }
  return {
    actionable_record_count:pending,
    health_status:records.length===0?'healthy':pending?'action_required':'watch'
  };
}

// Overview is the unfiltered account, before a plugin chooses a country,
// pin, ignore filter or page. Never report a subtotal as the account total.
export function accountViolationHealth(shops) {
  if (!shops.length) return null;
  let total=0;
  for (const shop of shops) {
    if (!Number.isSafeInteger(shop.actionable_record_count) || shop.actionable_record_count<0) return null;
    total+=shop.actionable_record_count;
  }
  return {actionable_record_count:total};
}

// Status 2 is pending, but is already in review. A deadline by itself
// grants no eligibility. Preserve explicit permissions on legacy records.
export function canStartAppeal(record) {
  const code=appealCode(record), label=appealStatusText(record);
  if (record.can_appeal===false || (code!=null && code!==1 && code!==8) ||
      ['申诉中','申诉成功','申诉失败（无法再次申诉）','申诉失败（不可再申诉）','已过期','无需申诉'].includes(label)) return false;
  if (typeof record.can_appeal==='boolean') return record.can_appeal;
  if (record.can_appeal==null && (code===1 || code===8) && label===appealLabels.get(code)) return true;
}

// Match the uploader's ID comparison. Keep the first occurrence in the
// original order and leave the source intact. An incomplete reading cannot
// confirm a rate or an all-replied state. Missing IDs do not prove equality.
export function distinctReading(section,type) {
  if(!Array.isArray(section?.records)||section.records.length<2)return section;
  const key=type==='violations'?'record_id':'review_id';
  const seen=new Set();
  const records=section.records.filter(row=>{
    const id=String(row?.[key]??'').trim();
    if(!id)return true;
    if(seen.has(id))return false;
    seen.add(id);
    return true;
  });
  return records.length===section.records.length?section:{...section,records,complete:false};
}

// A failed or partial retry can leave an older, complete list in place.
// Old direct readers may have record times only. Coverage still needs observedAt.
export function currentReading(section, now = Date.now()) {
  if (!section || section.requestFailed || section.attempt === 'failed' ||
      (section.complete && (section.attempt === 'partial' || section.error))) return false;
  if (!Object.hasOwn(section,'observedAt')) return true;
  const at = operationsTimestamp(section.observedAt);
  return at > 0 && at >= now - 30 * 86400000 && at <= now &&
    operationsTimestamp(section.attemptedAt) <= at;
}

// A filtered list can be empty even with unresolved, ignored or old reviews.
// Require a complete read to confirm a zero, but keep individual proven tasks.
const validId=id=>typeof id==='string' && !!id.trim();
function completeReading(section,now) {
  return section?.complete===true && !!operationsTimestamp(section.observedAt) &&
    currentReading(section,now) && (section.attempt==null || section.attempt==='complete') &&
    Array.isArray(section.records) && Number.isSafeInteger(section.total) && section.records.length<=section.total;
}

export function reviewReplyState(shop,now=Date.now()) {
  const section=distinctReading(shop.snapshot?.reviews,'reviews');
  if(!Array.isArray(section?.records))return 'missing';
  const rows=section.records;
  if(!completeReading(section,now) || (section.review_count!=null &&
    (reviewWindowCount(section,rows.length)===null || section.review_count>section.total)))return 'unknown';
  for(const row of rows) {
    const time=operationsTimestamp(row?.review_time);
    if(!validId(row?.review_id)||!negativeReview(row)||!time||time<now-30*86400000||time>now||
       typeof row.is_replied!=='boolean' ||
       (!row.is_replied && (typeof row.can_reply!=='boolean'||String(row.reply_text??'').trim())))return 'unknown';
  }
  if(!rows.length)return 'none';
  if(rows.every(r=>r.is_replied))return 'replied';
  return rows.some(r=>!r.is_replied && r.can_reply)?'pending':'blocked';
}

export function completeViolations(shop,now=Date.now()) {
  const section=distinctReading(shop.snapshot?.violations,'violations');
  return completeReading(section,now) && section.records.length===section.total &&
    section.records.every(row=>validId(row?.record_id));
}

export function appealCoverage(shop,now) {
  return completeViolations(shop,now) && shop.snapshot.violations.records.every(row=>{
    const eligible=canStartAppeal(row);
    return eligible===false || (eligible===true && !!operationsTimestamp(row.appeal_deadline));
  });
}

export function replyCoverage(shop,now) {
  return !['unknown','missing'].includes(reviewReplyState(shop,now));
}

export function operationsPending(shops, type, now = Date.now(), days = 30) {
  const day = 86400000;
  return shops.filter(shop => !shop.ignored && !shop.shelved).flatMap(shop => {
    const section = shop.snapshot?.[type];
    if (!currentReading(section,now) || !Array.isArray(section.records)) return [];
    const reviews = type === 'reviews';
    const idKey = reviews ? 'review_id' : 'record_id';
    const timeKey = reviews ? 'review_time' : 'appeal_deadline';
    const pending = new Map();
    for (const record of section.records) {
      if (!validId(record?.[idKey])) continue;
      const id = record[idKey].trim();
      const time = operationsTimestamp(record[timeKey]);
      const eligible = reviews
        ? negativeReview(record) && record.is_replied === false && record.can_reply === true &&
          !String(record.reply_text ?? '').trim() && time > 0 && time >= now - 30 * day && time <= now
        : canStartAppeal(record) === true && Number.isSafeInteger(time) && time > now && time <= now + days * day;
      // Every copy must agree on eligibility and timing. A later duplicate
      // cannot restore a conflicting ID, regardless of the original order.
      const prior = pending.get(id);
      if (!eligible || (prior && operationsTimestamp(prior[timeKey]) !== time)) pending.set(id,null);
      else if (prior === undefined) pending.set(id,record);
    }
    return [...pending.values()].filter(Boolean).map(record => ({shop, record}));
  }).sort((a, b) => type === 'violations'
    ? operationsTimestamp(a.record.appeal_deadline) - operationsTimestamp(b.record.appeal_deadline)
    : operationsTimestamp(b.record.review_time) - operationsTimestamp(a.record.review_time));
}
