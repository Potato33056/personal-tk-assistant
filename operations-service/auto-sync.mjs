import {randomBytes} from 'node:crypto';
import {HEALTH_SYNC_INTERVAL} from '../src/operations-model.js';

const hour=3600000;
const invalid=()=>{throw Object.assign(new Error('自动同步请求无效。'),{status:400});};

// One owner per database. Route the existing product and health windows
// through the site row lock, before either browser reads the merchant.
export function productWindow(run,at,refresh=false) {
  if(refresh&&run?.completed_at)return {};
  const retry=run && !run.cancelled && (run.completed_at?Number(run.completed_at)+20*hour:Number(run.started_at)+hour);
  return retry>at ? {skip:'recent',next_sync_at:retry} : {};
}

export function liveAuto(lease,id,digest,now,permission,bindingKey) {
  return !!lease && typeof id==='string' && lease.autoId===id && lease.deviceDigest===digest &&
    lease.expiresAt>now && lease[permission]===true && (!bindingKey || lease.bindingKey===bindingKey);
}

// A new summary reservation has no count yet. Until it commits, the last
// automatic count still controls preflight and catalog eligibility.
export function automaticCount(request){
  if(!request?.groups?.includes('count'))return request?.previousAutomaticCount;
  return request.autoId?request.sequence:undefined;
}

// Older completed catalogs can supply the first set of insights immediately.
// A missing page, stale generation or changed count cannot authorize a read.
export function performanceWindow(run,count,prior,binding,at,refresh=false,request){
  const total=count?.value?.count;
  if(total===0)return {skip:'empty'};
  if(total>9999)return {skip:'too_many'};
  if(!run?.completed_at||run.cancelled||run.binding_key!==binding||count?.failedAt||
    run.expected!==total||automaticCount(request)>Number(run.sequence)||!productWindow(run,at).skip)return {skip:'incomplete'};
  if(prior?.at>at&&(prior.failedAt||(!refresh&&prior.sequence===Number(run.sequence))))
    return {skip:'interval',nextSyncAt:prior.at};
  return {};
}

async function windows(tx,key,site,flags,at,input,binding,login) {
  const health=flags.health_enabled && !site.ignored;
  const product=flags.product_auto_sync_enabled;
  const refreshHealth=login?.snapshot&&!(site.manual_until>at&&site.finished_at==null);
  const due=health && !refreshHealth && site.started_at!=null ? Number(site.started_at)+HEALTH_SYNC_INTERVAL : 0;
  // Empty and oversized catalogs never enter products/begin. Reuse the
  // six-hour preflight window only for the current confirmed automatic
  // count, without recording a full catalog or delaying a manual read.
  const run=product && (await tx.query(`SELECT p.completed_at,p.started_at,p.cancelled,p.expected,p.sequence,p.binding_key,
      s.summary->'count' AS count,s.summary_request
    FROM operations_shops s LEFT JOIN operations_product_runs p USING(shop_key)
    WHERE s.shop_key=$1`,[key])).rows[0];
  const count=run?.count, total=count?.value?.count;
  const sequence=automaticCount(run?.summary_request);
  const noCatalog=sequence&&!count?.failedAt && (total===0 || total>9999);
  // A newer count-only observation owns the six-hour check across profiles.
  // Only that previous completed generation can yield its success window.
  const recent=productWindow(run,at,login?.catalog).next_sync_at;
  const refresh=recent&&noCatalog&&run.completed_at&&sequence>Number(run.sequence);
  const catalog=Math.max(refresh?0:recent??0,noCatalog?count.observedAt+6*hour:0);
  const performance=input.performanceVersion===1;
  const prior=site.metric_sync?.performance;
  const window=performance&&product&&performanceWindow(run,count,prior,binding,at,login?.performance,run.summary_request);
  const nextSyncAt=Math.min(...[due,catalog,window?.nextSyncAt].filter(t=>t>at));
  return {healthEnabled:health && due<=at,productEnabled:product && catalog<=at,
    ...(refresh&&catalog<=at?{catalogRefreshSequence:Number(run.sequence)}:{}),
    ...(performance?{performanceVersion:1,performanceEnabled:product&&!(prior?.failedAt&&prior.at>at)&&(catalog<=at||!window.skip)}:{}),
    ...(Number.isFinite(nextSyncAt)?{nextSyncAt}:{})};
}

const depositParts=['deposit','deposit_flows','deposit_refunds'];

// Only a verified type resolves a pending identity check. Retain the
// previous deposit record for audit when a site is confirmed local.
export function applySellerType(state,type) {
  if(![1,2].includes(type))return false;
  if(state.sellerType===type&&state.depositIssue!=='seller_type')return false;
  state.sellerType=type;
  if(type===2||state.depositIssue==='seller_type')delete state.depositIssue;
  if(type===2)for(const part of depositParts)delete state.clocks?.[part];
  return true;
}

// Called with the bound site row locked. Older clients omit the type.
export async function rememberSellerType(tx,key,state,type) {
  if(!applySellerType(state,type))return;
  await tx.query('UPDATE operations_shops SET metric_sync=$2 WHERE shop_key=$1',[key,JSON.stringify(state)]);
}

// The product and health switches control their own modules. Finance is
// opt-in per request, even with a client capable of independent reads.
function metricParts(finance,healthAllowed,state) {
  const parts=['identity','sps','growth'];
  if(finance){
    if(state.sellerType!==2)parts.push(...depositParts);
    parts.push('statement','payouts');
  }
  if(healthAllowed)parts.push('health','violations');
  return parts;
}

function metricWindow(input,state,healthAllowed,at,due,login) {
  if(input.metricVersion!==1)return {};
  const parts=metricParts(input.financeVersion===1,healthAllowed,state);
  const metricDue=[];
  for(const part of parts){
    const clock=state.clocks?.[part],next=clock?.at;
    if(!next||next<=at||(login?.metrics.includes(part)&&!clock.failures&&!clock.denied))metricDue.push(part);
    else due.nextSyncAt=Math.min(due.nextSyncAt??Infinity,next);
  }
  return {metricVersion:1,metricDue,...(input.financeVersion===1?{financeVersion:1,payoutRateChars:32,
    ...(input.depositSubjectVersion===1?{depositSubjectVersion:1}:{})}:{})};
}

export function pauseMetrics(state,retry,at) {
  if(retry==='blocked')state.blocked=true;
  if(retry==='limited')state.limitedUntil=at+hour;
}

// Persist unfinished work on the locked site, not on a worker or caller-supplied
// login ID. Joining profiles share one round. A missing capability consumes nothing.
async function registerLogin(tx,key,state,digest,at,active,health,product){
  if(state.login?.sessions.includes(digest))return;
  const sessions=state.login?.sessions??[];
  const live=sessions.length?(await tx.query(
    'SELECT digest FROM operations_devices WHERE digest=ANY($1::text[]) AND expires_at>$2',[sessions,at]
  )).rows.map(row=>row.digest):[];
  if(!active?.loginRefresh||!state.login)state.login={
    snapshot:health&&!active?.healthEnabled,catalog:product&&!active?.productEnabled,
    performance:product&&!active?.performanceEnabled,
    metrics:metricParts(true,health,state).filter(part=>!active?.metricDue?.includes(part))
  };
  state.login.sessions=[...live,digest];
  await tx.query('UPDATE operations_shops SET metric_sync=$2 WHERE shop_key=$1',[key,JSON.stringify(state)]);
}

export async function automaticBinding(tx,key,bindingKey) {
  // Auto-discovery must not create a site or attach it to a different
  // grant. Refuse ambiguous memberships even if one grant matches.
  const {rows}=await tx.query(`SELECT b.binding_key,b.shelved,b.revision FROM operations_binding_sites l
    JOIN operations_bindings b USING(binding_key) WHERE l.shop_key=$1 AND NOT b.revoked FOR SHARE OF b`,[key]);
  if(rows.length!==1 || rows[0].binding_key!==bindingKey)return {skipped:'unbound'};
  if(rows[0].shelved)return {skipped:'shelved'};
  return {revision:rows[0].revision};
}

export async function reserveAuto(tx,key,bindingKey,deviceId,deviceDigest,now,input={}) {
  const binding=await automaticBinding(tx,key,bindingKey);
  if(binding.skipped)return binding;
  const {rows:[flags]}=await tx.query('SELECT health_enabled,product_auto_sync_enabled FROM operations_owner WHERE singleton=1 FOR SHARE');
  const {rows:[site]}=await tx.query(`SELECT ignored,started_at,finished_at,sync_batch->>'expiresAt' AS manual_until,
    auto_sync,metric_sync FROM operations_shops WHERE shop_key=$1 FOR UPDATE`,[key]);
  if(!site)return {skipped:'unbound'};
  const at=now();
  const healthAllowed=flags.health_enabled && !site.ignored;
  const state=site.metric_sync??{};
  const active=site.auto_sync?.expiresAt>at?site.auto_sync:null;
  if(input.loginRefresh===true)await registerLogin(tx,key,state,deviceDigest,at,active,healthAllowed,flags.product_auto_sync_enabled);
  if(input.metricVersion!==1&&!healthAllowed&&!flags.product_auto_sync_enabled)return {skipped:flags.health_enabled?'ignored':'disabled'};
  if(active)return {skipped:'busy',nextSyncAt:active.expiresAt};
  const login=state.login?.sessions.includes(deviceDigest)?state.login:null;
  await rememberSellerType(tx,key,state,input.shop?.sellerType);
  if(state.limitedUntil>at)return {skipped:'limited',nextSyncAt:state.limitedUntil};
  if(state.blocked){
    if((input.metricVersion!==1&&input.performanceVersion!==1)||input.resumeMetrics!==true)return {skipped:'blocked'};
    delete state.blocked;
    await tx.query("UPDATE operations_shops SET metric_sync=metric_sync-'blocked' WHERE shop_key=$1",[key]);
  }
  const {catalogRefreshSequence,...due}=await windows(tx,key,site,flags,at,input,bindingKey,login);
  const metrics=metricWindow(input,state,healthAllowed,at,due,login);
  if(metrics.metricDue?.length){
    const {rows:[row]}=await tx.query("SELECT nextval('operations_summary_sequence') AS sequence");
    metrics.metricSequence=Number(row.sequence);
    state.request={sequence:metrics.metricSequence,deviceDigest,bindingKey,groups:[]};
    if([1,2].includes(input.shop?.sellerType))state.request.sellerType=input.shop.sellerType;
  }else if(!due.healthEnabled&&!due.productEnabled&&!due.performanceEnabled)return {skipped:'interval',nextSyncAt:due.nextSyncAt,...metrics};
  const refresh=login&&(login.snapshot&&due.healthEnabled||login.catalog&&due.productEnabled||
    login.performance&&due.performanceEnabled||metrics.metricDue?.some(part=>login.metrics.includes(part)));
  const result={autoId:randomBytes(16).toString('base64url'),expiresAt:at+hour,healthAllowed,...due,...metrics,
    ...(catalogRefreshSequence?{catalogRefresh:true}:{}),
    ...(refresh?{loginRefresh:true}:{})};
  await tx.query('UPDATE operations_shops SET auto_sync=$2,metric_sync=$3 WHERE shop_key=$1',
    [key,JSON.stringify({...result,catalogRefreshSequence,deviceId,deviceDigest,bindingKey,metricEnabled:!!metrics.metricSequence}),JSON.stringify(state)]);
  return result;
}

export async function releaseAuto(tx,input,deviceDigest,now) {
  const {key,autoId}=input??{};
  if(typeof key!=='string'||typeof autoId!=='string')invalid();
  const {rows:[flags]}=await tx.query('SELECT health_enabled,product_auto_sync_enabled FROM operations_owner WHERE singleton=1 FOR SHARE');
  const {rows:[site]}=await tx.query(`SELECT ignored,started_at,auto_sync,metric_sync FROM operations_shops
    WHERE shop_key=$1 AND auto_sync->>'autoId'=$2 AND auto_sync->>'deviceDigest'=$3 FOR UPDATE`,
    [key,autoId,deviceDigest]);
  const at=now();
  if(!site||site.auto_sync.expiresAt<=at)return {released:false};
  const state=site.metric_sync??{};
  pauseMetrics(state,input.retry,at);
  await tx.query('UPDATE operations_shops SET auto_sync=NULL,metric_sync=$2 WHERE shop_key=$1',[key,JSON.stringify(state)]);
  if(state.blocked)return {released:true,blocked:true};
  if(state.limitedUntil>at)return {released:true,nextSyncAt:state.limitedUntil};
  const login=site.auto_sync.loginRefresh&&state.login;
  const due=await windows(tx,key,site,flags,at,site.auto_sync,site.auto_sync.bindingKey,login);
  const {metricDue}=metricWindow(site.auto_sync,state,flags.health_enabled&&!site.ignored,at,due,login);
  if(metricDue?.length||(due.performanceEnabled&&!due.productEnabled)||
    (login&&(due.healthEnabled||due.productEnabled&&site.auto_sync.metricVersion===1)))
    due.nextSyncAt=Math.min(due.nextSyncAt??Infinity,at+5*60000);
  return {released:true,...(due.nextSyncAt?{nextSyncAt:due.nextSyncAt}:{})};
}

// A status read never releases a reservation, overwrites data or extends
// a clock. Never infer success from a different session's later sequence.
export async function readReceipt(tx,input,deviceDigest,now,summary) {
  const {key,sequence,bindingKey,batchId}=input??{};
  if(typeof key!=='string'||!Number.isSafeInteger(sequence)||sequence<1||
    (batchId!==undefined && (typeof batchId!=='string'||!batchId)))invalid();
  if(summary){
    if(typeof bindingKey!=='string')invalid();
    const {rows:[site]}=await tx.query(`SELECT receipt->'groups' AS groups FROM operations_shops
      CROSS JOIN LATERAL (VALUES (summary_request),(metric_sync->'request')) AS receipts(receipt)
      WHERE shop_key=$1 AND receipt->>'bindingKey'=$2 AND receipt->>'deviceDigest'=$3
        AND receipt->>'sequence'=$4`,[key,bindingKey,deviceDigest,String(sequence)]);
    return {groups:site?.groups??null};
  }
  const {rows:[site]}=await tx.query(`SELECT finished_at,auto_sync,sync_batch->>'autoId' AS auto_id,sync_batch->>'expiresAt' AS expiry
    FROM operations_shops WHERE shop_key=$1 AND sync_sequence=$2 AND sync_batch->>'owner'=$3
      AND sync_batch->>'batchId' IS NOT DISTINCT FROM $4`,[key,sequence,deviceDigest,batchId??null]);
  if(site?.finished_at!=null)return {saved:true,sequence};
  // A superseded receipt cannot be recovered. This is terminal for the
  // old ticket only and makes no assertion about any earlier commit.
  const terminal=!site || (site.expiry && Number(site.expiry)<=now()) ||
    (site.auto_id && !liveAuto(site.auto_sync,site.auto_id,deviceDigest,now(),'healthEnabled'));
  return {saved:false,sequence,...(terminal?{terminal:true}:{})};
}
