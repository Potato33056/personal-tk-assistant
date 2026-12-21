import {randomBytes} from 'node:crypto';
import {HEALTH_SYNC_INTERVAL} from '../src/operations-model.js';

const hour=3600000;
const invalid=()=>{throw Object.assign(new Error('自动同步请求无效。'),{status:400});};

// One owner per database. Route the existing product and health windows
// through the site row lock, before either browser reads the merchant.
export function productWindow(run,at) {
  const retry=run && !run.cancelled && (run.completed_at?Number(run.completed_at)+20*hour:Number(run.started_at)+hour);
  return retry>at ? {skip:'recent',next_sync_at:retry} : {};
}

export function liveAuto(lease,id,digest,now,permission,bindingKey) {
  return !!lease && typeof id==='string' && lease.autoId===id && lease.deviceDigest===digest &&
    lease.expiresAt>now && lease[permission]===true && (!bindingKey || lease.bindingKey===bindingKey);
}

async function windows(tx,key,site,flags,at) {
  const health=flags.health_enabled && !site.ignored;
  const product=flags.product_auto_sync_enabled;
  const due=health && site.started_at!=null ? Number(site.started_at)+HEALTH_SYNC_INTERVAL : 0;
  // Empty and oversized catalogs never enter products/begin. Reuse the
  // six-hour preflight window only for the current confirmed automatic
  // count, without recording a full catalog or delaying a manual read.
  const run=product && (await tx.query(`SELECT p.completed_at,p.started_at,p.cancelled,
      CASE WHEN s.summary_request ? 'autoId' AND (s.summary_request->'groups') ? 'count'
        THEN s.summary->'count' END AS count
    FROM operations_shops s LEFT JOIN operations_product_runs p USING(shop_key)
    WHERE s.shop_key=$1`,[key])).rows[0];
  const count=run?.count, total=count?.value?.count;
  const noCatalog=!count?.failedAt && (total===0 || total>9999);
  const catalog=Math.max(productWindow(run,at).next_sync_at??0,noCatalog?count.observedAt+6*hour:0);
  const nextSyncAt=Math.min(...[due,catalog].filter(t=>t>at));
  return {healthEnabled:health && due<=at,productEnabled:product && catalog<=at,
    ...(Number.isFinite(nextSyncAt)?{nextSyncAt}:{})};
}

export async function reserveAuto(tx,key,bindingKey,deviceId,deviceDigest,now) {
  // Auto-discovery must not create a site or attach it to a different
  // grant. Refuse ambiguous memberships even if one grant matches.
  const {rows}=await tx.query(`SELECT b.binding_key,b.shelved FROM operations_binding_sites l
    JOIN operations_bindings b USING(binding_key) WHERE l.shop_key=$1 AND NOT b.revoked FOR SHARE OF b`,[key]);
  if(rows.length!==1 || rows[0].binding_key!==bindingKey)return {skipped:'unbound'};
  if(rows[0].shelved)return {skipped:'shelved'};
  const {rows:[flags]}=await tx.query('SELECT health_enabled,product_auto_sync_enabled FROM operations_owner WHERE singleton=1 FOR SHARE');
  const {rows:[site]}=await tx.query('SELECT ignored,started_at,auto_sync FROM operations_shops WHERE shop_key=$1 FOR UPDATE',[key]);
  if(!site)return {skipped:'unbound'};
  const at=now();
  const healthAllowed=flags.health_enabled && !site.ignored;
  if(!healthAllowed&&!flags.product_auto_sync_enabled)return {skipped:flags.health_enabled?'ignored':'disabled'};
  if(site.auto_sync?.expiresAt>at)return {skipped:'busy',nextSyncAt:site.auto_sync.expiresAt};
  const due=await windows(tx,key,site,flags,at);
  if(!due.healthEnabled&&!due.productEnabled)return {skipped:'interval',nextSyncAt:due.nextSyncAt};
  const result={autoId:randomBytes(16).toString('base64url'),expiresAt:at+hour,healthAllowed,...due};
  await tx.query('UPDATE operations_shops SET auto_sync=$2 WHERE shop_key=$1',
    [key,JSON.stringify({...result,deviceId,deviceDigest,bindingKey})]);
  return result;
}

export async function releaseAuto(tx,input,deviceDigest,now) {
  const {key,autoId}=input??{};
  if(typeof key!=='string'||typeof autoId!=='string')invalid();
  const {rows:[flags]}=await tx.query('SELECT health_enabled,product_auto_sync_enabled FROM operations_owner WHERE singleton=1 FOR SHARE');
  const {rows:[site]}=await tx.query(`UPDATE operations_shops SET auto_sync=NULL
    WHERE shop_key=$1 AND auto_sync->>'autoId'=$2 AND auto_sync->>'deviceDigest'=$3 RETURNING ignored,started_at`,
    [key,autoId,deviceDigest]);
  if(!site)return {released:false};
  const {nextSyncAt}=await windows(tx,key,site,flags,now());
  return {released:true,...(nextSyncAt?{nextSyncAt}:{})};
}

// A status read never releases a reservation, overwrites data or extends
// a clock. Never infer success from a different session's later sequence.
export async function readReceipt(tx,input,deviceDigest,now,summary) {
  const {key,sequence,bindingKey,batchId}=input??{};
  if(typeof key!=='string'||!Number.isSafeInteger(sequence)||sequence<1||
    (batchId!==undefined && (typeof batchId!=='string'||!batchId)))invalid();
  if(summary){
    if(typeof bindingKey!=='string')invalid();
    const {rows:[site]}=await tx.query(`SELECT summary_request->'groups' AS groups FROM operations_shops
      WHERE shop_key=$1 AND summary_request->>'bindingKey'=$2 AND summary_request->>'deviceDigest'=$3
        AND summary_request->>'sequence'=$4`,[key,bindingKey,deviceDigest,String(sequence)]);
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
