import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import {GROUP_RISK_LABEL} from '../src/operations-model.js';
import {cleanFinance, mergeFinance} from './finance-summary.mjs';
import {applySellerType,automaticCount,liveAuto,pauseMetrics} from './auto-sync.mjs';

const groups = new Set(['count', 'identity', 'sps', 'growth', 'deposit', 'funds', 'health', 'violations']);
export const depositIssues = ['seller_type','denied','request','subject'];
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const timestamp = value => Number.isSafeInteger(value) && value > 0 && Number.isFinite(new Date(value).getTime());

function invalid() {
  throw Object.assign(new Error('店铺指标或观察时间无效，本次未保存。'), {status:400});
}

// Accept only the normalized subset. No raw seller responses, product lists,
// buyer data or upstream errors belong in the shared overview.
export function cleanShopSummary(group, value, fixtureMode = false, independent = false) {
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
      return cleanFinance(group,value,independent);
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

export async function startShopSummary(tx, key, bindingKey, deviceDigest, observedAt, now, financeVersion, productVersion, {autoId,autoSyncVersion,metricVersion}={}) {
  if (!timestamp(observedAt)) invalid();
  // Unlike a confirmed binding or health sync, a product read must never
  // create a site or link it to a grant. Lock grant before site as in unbind.
  const grant = await tx.query('SELECT 1 FROM operations_bindings WHERE binding_key = $1 AND NOT revoked FOR SHARE', [bindingKey]);
  if (!grant.rows.length) return {skipped:'unbound'};
  const negotiated=autoId!==undefined||autoSyncVersion===1;
  const flags=negotiated&&(await tx.query('SELECT health_enabled,product_auto_sync_enabled FROM operations_owner WHERE singleton=1 FOR SHARE')).rows[0];
  // A delayed first page from another device must not cancel a newer round,
  // even while that round is between reserving its sequence and saving count.
  const {rows:[site]} = await tx.query(`SELECT summary->'count' AS count, summary_request,ignored,auto_sync
    FROM operations_shops
    WHERE shop_key = $1 AND EXISTS (SELECT 1 FROM operations_binding_sites WHERE shop_key = $1 AND binding_key = $2)
    FOR UPDATE`, [key, bindingKey]);
  if (!site) return {skipped:'unbound'};
  if(autoId!==undefined && (!flags.product_auto_sync_enabled ||
      !liveAuto(site.auto_sync,autoId,deviceDigest,now(),'productEnabled',bindingKey)))return {skipped:'disabled'};
  const healthEnabled=flags.health_enabled && !site.ignored && (autoId===undefined||site.auto_sync.healthAllowed===true);
  const permission=negotiated?{healthEnabled,...(autoId===undefined?{}:{autoId})}:{};
  if(metricVersion===1||(autoId!==undefined&&site.auto_sync.metricVersion===1))permission.metricVersion=1;
  const effective = Math.min(now(), observedAt);
  if (effective < Math.max(site.count?.failedAt || site.count?.observedAt || 0, site.summary_request?.countTime?.effective || 0)) {
    return {skipped:'stale'};
  }
  const {rows} = await tx.query(`UPDATE operations_shops SET summary_request = jsonb_build_object(
      'sequence', nextval('operations_summary_sequence'), 'bindingKey', $2::text, 'deviceDigest', $3::text,
      'countTime', $4::jsonb, 'groups', '[]'::jsonb, 'financeVersion', $5::integer, 'productVersion', $6::integer) || $7::jsonb
    WHERE shop_key = $1 RETURNING summary_request`,
    [key, bindingKey, deviceDigest, JSON.stringify({reported:observedAt, effective}), financeVersion === 1 ? 1 : 0,
      productVersion===1?1:0,JSON.stringify({...permission,autoSyncVersion:negotiated?1:undefined,
        previousAutomaticCount:automaticCount(site.summary_request)})]);
  return {sequence:rows[0].summary_request.sequence,...permission,...(financeVersion === 1 ? {financeVersion:1,payoutRateChars:32} : {})};
}

export async function finishShopSummary(tx, input, deviceDigest, now, fixtureMode) {
  const {key, sequence, group, observedAt, failed = false, value, sellerType, depositIssue} = input || {};
  if (typeof key !== 'string' || !Number.isSafeInteger(sequence) || sequence < 1 || !groups.has(group) ||
      !timestamp(observedAt) || typeof failed !== 'boolean') invalid();
  if((sellerType!==undefined||depositIssue!==undefined)&&input.autoId===undefined)invalid();
  if(sellerType!==undefined&&![1,2].includes(sellerType))invalid();
  if(depositIssue!==undefined){
    if(group!=='deposit'||!depositIssues.includes(depositIssue))invalid();
    if(depositIssue==='subject'&&input.retry!==undefined)invalid();
    if(depositIssue==='seller_type'?sellerType!==undefined:!failed)invalid();
  }
  const typeOnly=group==='deposit'&&(sellerType===2||depositIssue==='seller_type');
  if(typeOnly){
    if(value!==undefined||input.failed!==undefined||input.retry!==undefined)invalid();
  }else if(failed!==(value===undefined))invalid();
  if(input.autoId!==undefined)return finishMetric(tx,input,deviceDigest,now,fixtureMode,typeOnly);
  const {rows:[shop]} = await tx.query(`SELECT summary, summary_request, auto_sync, metric_sync FROM operations_shops s
    WHERE shop_key = $1 AND EXISTS (
      SELECT 1 FROM operations_binding_sites l JOIN operations_bindings b USING (binding_key)
      WHERE l.shop_key = s.shop_key AND l.binding_key = s.summary_request->>'bindingKey' AND NOT b.revoked
    ) FOR UPDATE`, [key]);
  const request = shop?.summary_request;
  if(group==='deposit'&&shop?.metric_sync?.sellerType===2)return {saved:false};
  if (!request || request.sequence !== sequence || request.deviceDigest !== deviceDigest) return {saved:false};
  if(request.autoId&&!liveAuto(shop.auto_sync,request.autoId,deviceDigest,now(),'productEnabled',request.bindingKey))return {saved:false};
  if(request.autoSyncVersion===1 && !request.healthEnabled && (group==='health'||group==='violations'))return {saved:false};
  if (!fixtureMode && request.financeVersion !== 1 && (group === 'deposit' || group === 'funds')) {
    throw Object.assign(new Error('本轮插件与服务未确认资金指标版本。'), {status:403});
  }
  const summary = shop.summary || {};
  const count = group === 'count';
  // A newer independent round must not be overwritten by late product
  // reads. A negotiated product ticket authorizes count/catalog only.
  if(!count && (request.metricVersion===1 || shop.metric_sync?.request?.sequence>sequence ||
    (shop.auto_sync?.metricVersion===1&&shop.auto_sync.expiresAt>now()) ||
    (financial[group]??[group]).some(part=>shop.metric_sync?.clocks?.[part]?.updatedAt+interval>now())))return {saved:false};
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

const financial={deposit:['deposit','deposit_flows','deposit_refunds'],funds:['statement','payouts']};
const retryMinutes=[5,15,30,60];
const interval=15*3600000;
function clock(previous,failed,retry,at){
  if(!failed||retry==='denied')return {updatedAt:at,at:at+interval,...(failed?{denied:true}:{})};
  if(retry==='blocked')return {updatedAt:at,at};
  const failures=Math.min((previous?.failures??0)+1,retryMinutes.length);
  return {updatedAt:at,at:at+retryMinutes[failures-1]*60000,failures};
}

// A detail retry must re-read the current deposit account, but cannot
// refresh another list's clock or import data from a different currency.
function updateParts(state,group,parts,previous,value,retry,at){
  const clocks=state.clocks??={};
  const deposit=group==='deposit',funds=group==='funds';
  const old=previous?.value,account=value?.deposit_account;
  const data=funds?value?.funds:value;
  const issues=funds?data:account;
  let partial=false,nextSyncAt=Infinity;
  for(const part of financial[group]??[group]){
    const detail=(deposit&&part!=='deposit')||funds;
    const name=part.replace('deposit_','');
    const error=name+'_error',cap=name+'_capped';
    if(!parts.includes(part)&&!(deposit&&value&&(part==='deposit'||!account.opened))){
      if(data?.[part]!==undefined||issues?.[error])return null;
      if(deposit&&account&&(old?.deposit_currency!==value.deposit_currency ||
          old?.deposit_account?.sale_type!==account.sale_type || !old?.deposit_account?.opened)){
        delete clocks[part];
        partial=true;
      }
      continue;
    }
    const capped=detail&&data?.[cap]===true;
    const failed=!value || (detail&&data[part]===undefined) || (group==='health'&&value.health_score===null);
    if(detail&&failed&&value)issues[error]??='failed';
    partial ||= failed||capped;
    const reason=issues?.[error]==='denied'?'denied':retry;
    clocks[part]=clock(clocks[part],failed,reason,at);
    nextSyncAt=Math.min(nextSyncAt,clocks[part].at);
  }
  return {nextSyncAt,partial};
}

async function finishMetric(tx,input,deviceDigest,now,fixtureMode,typeOnly){
  const {key,sequence,autoId,group,observedAt,retry,sellerType,depositIssue}=input;
  const {rows:[site]}=await tx.query(`SELECT summary,auto_sync,metric_sync,ignored FROM operations_shops s
    WHERE shop_key=$1 AND EXISTS (
      SELECT 1 FROM operations_binding_sites l JOIN operations_bindings b USING(binding_key)
      WHERE l.shop_key=s.shop_key AND l.binding_key=s.auto_sync->>'bindingKey' AND NOT b.revoked AND NOT b.shelved
    ) FOR UPDATE`,[key]);
  const lease=site?.auto_sync,state=site?.metric_sync,request=state?.request,at=now();
  if(!request||sequence!==request.sequence||request.deviceDigest!==deviceDigest||
    !liveAuto(lease,autoId,deviceDigest,at,'metricEnabled',request.bindingKey)||
    ((group==='health'||group==='violations')&&(!lease.healthAllowed||site.ignored))||
    (financial[group]&&lease.financeVersion!==1)||
    (depositIssue==='subject'&&lease.depositSubjectVersion!==1))return {saved:false};
  const parts=(financial[group]??[group]).filter(part=>lease.metricDue.includes(part));
  if(!parts.length)return {saved:false};
  let value=input.value===undefined?undefined:cleanShopSummary(group,input.value,fixtureMode,true);
  // Keep a bounded receipt instead of copying the merchant lists into
  // the ticket. A replay cannot extend a clock or advance backoff twice.
  const fields=[observedAt,retry,value];
  if(sellerType!==undefined||depositIssue!==undefined)fields.push(sellerType,depositIssue);
  const digest=createHash('sha256').update(JSON.stringify(fields)).digest('hex');
  const receipt=request.receipts?.[group];
  if(receipt)return receipt.digest===digest?receipt.result:{saved:false};
  if(state.blocked||state.limitedUntil>at||
    (state.sellerType===2&&(sellerType===1||group==='deposit'&&sellerType!==2))||
    (request.sellerType&&(depositIssue==='seller_type'||sellerType&&sellerType!==request.sellerType)))return {saved:false};
  const summary=site.summary??{},previous=summary[group];
  const effective=Math.min(at,observedAt);
  // A type-only receipt must not invent an amount or a failed deposit
  // read. Missing identity still uses the normal per-part retry window.
  if(typeOnly&&effective<(previous?.failedAt??previous?.observedAt??0))return {saved:false};
  const outcome=typeOnly&&sellerType===2?{}:updateParts(state,group,parts,previous,value,retry,at);
  if(!outcome)return {saved:false};
  if(state.login)state.login.metrics=state.login.metrics.filter(part=>!parts.includes(part));
  if(!value&&group==='funds'&&parts.length===1&&previous?.value)
    value={funds:{[parts[0]+'_error']:['limited','denied'].includes(retry)?retry:'failed'}};
  const onlyErrors=value?.funds&&!value.funds.statement&&!value.funds.payouts;
  const next=typeOnly?undefined:mergeShopSummary(previous,group,effective,onlyErrors?undefined:value);
  if(!typeOnly&&!next)return {saved:false};
  if(onlyErrors){
    // Use the same diagnostic replacement rules without advancing either successful read.
    next.value=mergeFinance(previous,group,effective,value).value;
    if(parts.length===1&&previous?.observedAt)delete next.failedAt;
    if(previous?.observedAt&&!isDeepStrictEqual(previous.value,next.value))
      next.readRevision=(previous.readRevision??0)+1;
  }
  if(sellerType!==undefined){
    applySellerType(state,sellerType);
    request.sellerType=sellerType;
  }
  if(group==='deposit'){
    if(depositIssue)state.depositIssue=depositIssue;
    else if(value||state.depositIssue!=='seller_type')delete state.depositIssue;
  }
  const issues=next?.value?.deposit_account??next?.value?.funds;
  const partial=outcome.partial||issues?.statement_error||issues?.payouts_error||issues?.flows_error||issues?.refunds_error;
  pauseMetrics(state,retry,at);
  const result={saved:true,...(partial?{partial:true}:{}),
    ...(!state.blocked&&outcome.nextSyncAt?{nextSyncAt:state.limitedUntil>at?state.limitedUntil:outcome.nextSyncAt}:{})};
  request.groups.push(group);
  request.receipts??={};
  request.receipts[group]={digest,result};
  if(next)summary[group]=next;
  await tx.query('UPDATE operations_shops SET summary=$1,metric_sync=$2 WHERE shop_key=$3',
    [JSON.stringify(summary),JSON.stringify(state),key]);
  return result;
}
