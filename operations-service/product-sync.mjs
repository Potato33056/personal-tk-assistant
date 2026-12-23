import {createHash,randomUUID} from 'node:crypto';
import {PRODUCT_FP_ALGO,productImageAddress} from '../src/operations-product-fingerprint.js';
import {liveAuto,productWindow as allowed} from './auto-sync.mjs';
import {normalizeProductOffer} from '../src/operations-product-values.js';
import {productPerformance} from './product-performance.mjs';

export const productSchema=`
  ALTER TABLE operations_owner ADD COLUMN IF NOT EXISTS product_auto_sync_enabled boolean NOT NULL DEFAULT false;
  ALTER TABLE operations_owner ADD COLUMN IF NOT EXISTS risk_badges_enabled boolean NOT NULL DEFAULT false;
  CREATE TABLE IF NOT EXISTS operations_product_runs (
    shop_key text PRIMARY KEY REFERENCES operations_shops(shop_key),
    sequence bigint NOT NULL, device_digest text NOT NULL, sync_key text UNIQUE NOT NULL, binding_key text NOT NULL,
    expected integer NOT NULL, mode text NOT NULL, started_at bigint NOT NULL, completed_at bigint,
    last_complete bigint, since_update_time bigint, receipt jsonb
  );
  ALTER TABLE operations_product_runs ADD COLUMN IF NOT EXISTS silent boolean NOT NULL DEFAULT false;
  ALTER TABLE operations_product_runs ADD COLUMN IF NOT EXISTS auto_id text;
  ALTER TABLE operations_product_runs ADD COLUMN IF NOT EXISTS cancelled boolean NOT NULL DEFAULT false;
  CREATE TABLE IF NOT EXISTS operations_product_receipts (
    sync_key text PRIMARY KEY, shop_key text REFERENCES operations_shops(shop_key), binding_key text NOT NULL,
    device_digest text NOT NULL, result jsonb NOT NULL
  );
  CREATE TABLE IF NOT EXISTS operations_product_batches (
    sync_key text REFERENCES operations_product_runs(sync_key) ON DELETE CASCADE,
    batch_no integer NOT NULL, items jsonb NOT NULL, PRIMARY KEY(sync_key,batch_no)
  );
  CREATE TABLE IF NOT EXISTS operations_products (
    shop_key text REFERENCES operations_shops(shop_key), product_id text NOT NULL,
    item jsonb NOT NULL, removed boolean NOT NULL DEFAULT false, PRIMARY KEY(shop_key,product_id)
  );
  ALTER TABLE operations_products ADD COLUMN IF NOT EXISTS performance jsonb;
  CREATE TABLE IF NOT EXISTS operations_product_evidence (
    shop_key text REFERENCES operations_shops(shop_key), product_id text NOT NULL, evidence jsonb NOT NULL,
    PRIMARY KEY(shop_key,product_id)
  );
  CREATE TABLE IF NOT EXISTS operations_own_checks (
    shop_key text REFERENCES operations_shops(shop_key), product_id text NOT NULL,
    binding_key text NOT NULL, checked_at bigint NOT NULL, receipt jsonb NOT NULL,
    PRIMARY KEY(shop_key,product_id)
  );
  CREATE TABLE IF NOT EXISTS operations_keywords (
    id bigserial PRIMARY KEY, keyword text NOT NULL, reason text NOT NULL, audience text NOT NULL,
    audit text NOT NULL, created_by text NOT NULL, updated_at bigint NOT NULL, removed_at bigint
  );
  CREATE UNIQUE INDEX IF NOT EXISTS operations_keyword_self ON operations_keywords(lower(keyword))
    WHERE audience='self' AND removed_at IS NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS operations_keyword_service ON operations_keywords(lower(keyword))
    WHERE audience='service' AND removed_at IS NULL;
  ALTER TABLE operations_keywords ADD COLUMN IF NOT EXISTS audit_by_username text;
  ALTER TABLE operations_keywords ADD COLUMN IF NOT EXISTS audit_note text;
  CREATE TABLE IF NOT EXISTS operations_brands (
    id bigserial PRIMARY KEY, keyword text NOT NULL, region text, source text, occurrences integer,
    reason text NOT NULL, evidence text, ignored boolean NOT NULL
  );
  ALTER TABLE operations_brands ADD COLUMN IF NOT EXISTS evidence_countries text[];
`;

const hour=3600000;
const syncWindow=20*hour;
const fields={risk_badges_enabled:'risk_badges_enabled',product_auto_sync_enabled:'product_auto_sync_enabled'};
const invalid=()=>{throw Object.assign(new Error('商品同步参数或分页不完整，保留上次完整记录。'),{status:400});};
const changed=()=>{throw Object.assign(new Error('本轮同步已失效，请核对账号和店铺。'),{status:409});};
const numericId=id=>typeof id==='string' && /^\d{1,32}$/.test(id);
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

export async function productFlags(tx,patch) {
  if(patch!==undefined) {
    if(!patch || typeof patch.name!=='string' || !Object.hasOwn(fields,patch.name) || typeof patch.enabled!=='boolean')invalid();
    await tx.query(`UPDATE operations_owner SET ${fields[patch.name]}=$1 WHERE singleton=1`,[patch.enabled]);
    if(patch.name==='product_auto_sync_enabled' && !patch.enabled){
      await tx.query(`UPDATE operations_shops SET auto_sync=CASE WHEN auto_sync->>'healthEnabled'='true' OR auto_sync->>'metricEnabled'='true'
        THEN auto_sync-'productEnabled'-'performanceEnabled' END WHERE auto_sync IS NOT NULL`);
      await tx.query('UPDATE operations_product_runs SET cancelled=true WHERE silent AND completed_at IS NULL');
    }
  }
  return (await tx.query('SELECT product_auto_sync_enabled,risk_badges_enabled FROM operations_owner WHERE singleton=1')).rows[0];
}

function plain(value) {
  if(typeof value!=='string'||value.includes('\0'))invalid();
  return value;
}
const integer=value=>Number.isSafeInteger(value)&&value>=0 ? value : invalid();
function price(value) {
  if(value==null||value==='')return null;
  if(!['number','string'].includes(typeof value)||!/^\d+(\.\d+)?$/.test(String(value)))invalid();
  return String(value);
}

// A device may report catalog facts, never grant itself audit rights or issue a risk finding.
export function cleanProduct(input) {
  if(!numericId(input?.product_id))invalid();
  const image=input.image_url;
  const item={
    product_id:input.product_id,title:plain(input.title),
    image_url:productImageAddress(image) ? image : null,
    category_id:plain(input.category_id??''),category_name:plain(input.category_name??''),
    min_price:price(input.min_price),max_price:price(input.max_price),
    sku_count:integer(input.sku_count??0),seller_sku:plain(input.seller_sku??''),
    product_status:integer(input.product_status??0),
    create_time:integer(input.create_time??0),update_time:integer(input.update_time??0)
  };
  const offer=normalizeProductOffer(input.offer);
  if(Object.keys(offer).length)item.offer=offer;
  if(input.image_fp!=null) {
    const valid=s=>typeof s==='string' && /^[0-9a-f]{16}$/.test(s);
    if(!item.image_url || input.fp_algo!==PRODUCT_FP_ALGO || typeof input.image_low_info!=='boolean' ||
        !valid(input.image_fp) || (input.image_fp_trim!=null&&!valid(input.image_fp_trim)))invalid();
    Object.assign(item,{image_fp:input.image_fp,image_fp_trim:input.image_fp_trim??null,
      image_low_info:input.image_low_info,fp_algo:PRODUCT_FP_ALGO});
  }
  return item;
}

async function checkSite(tx,key,binding,revision) {
  const grants=await tx.query(`SELECT b.binding_key,b.revision FROM operations_bindings b
    JOIN operations_binding_sites l USING(binding_key) WHERE l.shop_key=$1 AND NOT b.revoked FOR SHARE OF b`,[key]);
  if(grants.rows.length!==1||grants.rows[0].binding_key!==binding)return null;
  if(revision!==undefined&&grants.rows[0].revision!==revision)return null;
  return (await tx.query(`SELECT seller_id,summary->'count' AS count,summary_request,auto_sync,metric_sync FROM operations_shops
    WHERE shop_key=$1 FOR UPDATE`,[key])).rows[0];
}

// First-party AI is a personal assessment. It never writes platform evidence,
// product fields, image URLs, model credentials, raw outputs or prompts.
export async function saveOwnCheck(tx,input,now) {
  const {key,bindingKey,revision,productId,requestId,signature,checkedAt,titleHit,imageHit,score}=input||{};
  const at=now();
  if(!numericId(productId)||typeof key!=='string'||typeof bindingKey!=='string'||!Number.isInteger(revision)||
     typeof requestId!=='string'||!/^[a-zA-Z0-9_-]{8,100}$/.test(requestId)||
     typeof signature!=='string'||!/^[a-f0-9]{64}$/.test(signature)||
     !Number.isSafeInteger(checkedAt)||checkedAt<=at-15*86400000||checkedAt>at+60000||
     typeof titleHit!=='boolean'||typeof imageHit!=='boolean'||!Number.isFinite(score)||score<0||score>100)
    throw Object.assign(new Error('请核对自用检测结果和检测时间。'),{status:400});
  if(!await checkSite(tx,key,bindingKey,revision))changed();
  const receipt={requestId,signature,titleHit,imageHit,score};
  const {rows}=await tx.query(`INSERT INTO operations_own_checks(shop_key,product_id,binding_key,checked_at,receipt)
    VALUES ($1,$2,$3,$4,$5::jsonb) ON CONFLICT(shop_key,product_id) DO UPDATE
    SET binding_key=excluded.binding_key,checked_at=excluded.checked_at,receipt=excluded.receipt
    WHERE operations_own_checks.checked_at<excluded.checked_at OR
      (operations_own_checks.checked_at=excluded.checked_at AND operations_own_checks.receipt=excluded.receipt)
    RETURNING product_id`,[key,productId,bindingKey,checkedAt,JSON.stringify(receipt)]);
  if(!rows.length)throw Object.assign(new Error('运营中心已有更新的检测结果。'),{status:409});
  const {rows:[product]}=await tx.query('SELECT item,removed FROM operations_products WHERE shop_key=$1 AND product_id=$2',[key,productId]);
  return {requestId,saved:true,matched:!!product&&!product.removed&&matchesOwnCheck(product.item,signature)};
}

export function matchesOwnCheck(item,signature){
  return !!item?.image_url&&digest([item.title,item.image_url])===signature;
}
function beginInfo(run) {
  return {sync_key:run.sync_key,batch_size:200,mode:run.mode,
    ...(run.mode==='incremental'?{since_update_time:Number(run.since_update_time)}:{})};
}

async function begin(tx,input,run,at,deviceDigest,total,autoId,refresh) {
  const {key,bindingKey,sequence}=input;
  if(!Number.isSafeInteger(total)||total<0||total!==input.total)invalid();
  if(!total || total>9999)return {skip:!total?'empty':'too_many'};
  if(run && Number(run.sequence)===sequence) {
    if(run.cancelled||run.device_digest!==deviceDigest||run.binding_key!==bindingKey||run.expected!==total)changed();
    return run.completed_at?{skip:'completed',next_sync_at:Number(run.completed_at)+syncWindow}:beginInfo(run);
  }
  const delay=allowed(run,at,refresh);
  if(delay.skip)return delay;
  const last=run?.last_complete;
  const since=last&&run.binding_key===bindingKey&&input.supports_incremental===true?Number(run.since_update_time):0;
  // Failed rounds fall back to full so an older timestamp on a new ID can recover.
  const mode=since>0 && run?.completed_at ? 'incremental':'full';
  if(run) {
    await tx.query(`INSERT INTO operations_product_receipts (sync_key,shop_key,binding_key,device_digest,result)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
      [run.sync_key,key,run.binding_key,run.device_digest,JSON.stringify(run.receipt?.result||{status:'incomplete'})]);
    await tx.query('DELETE FROM operations_product_runs WHERE shop_key=$1',[key]);
  }
  const {rows}=await tx.query(`INSERT INTO operations_product_runs
    (shop_key,sequence,device_digest,sync_key,binding_key,expected,mode,started_at,last_complete,since_update_time,silent,auto_id)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
    [key,sequence,deviceDigest,randomUUID(),bindingKey,total,mode,at,last??null,since,input.silent===true,autoId??null]);
  return beginInfo(rows[0]);
}

async function upload(tx,run,{batch_no:no,items}) {
  if(!Number.isSafeInteger(no)||no<1||no>run.expected||!Array.isArray(items)||!items.length||items.length>200)invalid();
  const rows=items.map(cleanProduct);
  if(new Set(rows.map(p=>p.product_id)).size!==rows.length)invalid();
  const prior=await tx.query(`SELECT count(*) AS batches,coalesce(sum(jsonb_array_length(items)),0) AS uploaded
    FROM operations_product_batches WHERE sync_key=$1`,[run.sync_key]);
  const next=Number(prior.rows[0].batches)+1;
  if(no<next) {
    const duplicate=await tx.query('SELECT 1 FROM operations_product_batches WHERE sync_key=$1 AND batch_no=$2 AND items=$3::jsonb',
      [run.sync_key,no,JSON.stringify(rows)]);
    if(!duplicate.rows.length)changed();
  } else {
    if(no!==next || Number(prior.rows[0].uploaded)+rows.length>run.expected)invalid();
    await tx.query('INSERT INTO operations_product_batches VALUES ($1,$2,$3)',[run.sync_key,no,JSON.stringify(rows)]);
  }
  return {written:rows.length};
}

async function complete(tx,run,ids,at) {
  if(!Array.isArray(ids)||ids.length!==run.expected||!ids.every(numericId))invalid();
  const current=new Set(ids);
  if(current.size!==ids.length)invalid();
  const fingerprint=digest(ids);
  if(run.receipt) {
    if(run.receipt.fingerprint!==fingerprint)changed();
    return run.receipt.result;
  }
  const {rows}=await tx.query(`SELECT entry->>'product_id' AS id FROM operations_product_batches,
    LATERAL jsonb_array_elements(items) entry WHERE sync_key=$1`,[run.sync_key]);
  const written=new Set(rows.map(row=>row.id));
  if(written.size!==rows.length||rows.some(row=>!current.has(row.id)))invalid();
  const key=run.shop_key;
  if(run.mode==='full'&&written.size!==current.size)invalid();
  if(written.size<current.size) {
    const missing=ids.filter(id=>!written.has(id));
    const found=await tx.query(`SELECT count(*) AS n FROM operations_products
      WHERE shop_key=$1 AND product_id=ANY($2::text[])`,[key,missing]);
    if(Number(found.rows[0].n)!==missing.length)invalid();
  }
  // The database only marks missing products after validating the entire set.
  // This transaction never issues a merchant update or removes a retained row.
  await tx.query(`INSERT INTO operations_products (shop_key,product_id,item,removed)
    SELECT $1,entry->>'product_id',CASE WHEN entry ? 'offer'
      THEN entry || jsonb_build_object('offerObservedAt',$3::bigint) ELSE entry END,false FROM operations_product_batches,
      LATERAL jsonb_array_elements(items) entry WHERE sync_key=$2
    ON CONFLICT(shop_key,product_id) DO UPDATE SET item=excluded.item,removed=false`,[key,run.sync_key,run.started_at]);
  const {rows:[totals]}=await tx.query(`WITH delta AS (
      SELECT p.product_id, live.id IS NULL AS absent FROM operations_products p
      LEFT JOIN unnest($2::text[]) live(id) ON live.id=p.product_id
      WHERE p.shop_key=$1 AND p.removed<>(live.id IS NULL)
    ), changed AS (
      UPDATE operations_products p SET removed=delta.absent FROM delta
      WHERE p.shop_key=$1 AND p.product_id=delta.product_id RETURNING p.removed
    ) SELECT count(*) FILTER(WHERE removed) AS removed FROM changed`,[key,ids]);
  const {rows:[watermark]}=await tx.query(`SELECT max((item->>'update_time')::bigint) AS value
    FROM operations_products WHERE shop_key=$1 AND NOT removed`,[key]);
  const result={status:'completed',written:written.size,removed:Number(totals.removed)};
  await tx.query(`UPDATE operations_product_runs SET completed_at=$2,last_complete=$2,
    since_update_time=$3,receipt=$4 WHERE shop_key=$1`,[key,at,watermark.value,JSON.stringify({fingerprint,result})]);
  await tx.query('DELETE FROM operations_product_batches WHERE sync_key=$1',[run.sync_key]);
  await tx.query("UPDATE operations_shops SET metric_sync=metric_sync #- '{login,catalog}' WHERE shop_key=$1 AND metric_sync->'login' ? 'catalog'",[key]);
  return result;
}

export async function productSync(tx,action,input,deviceDigest,now) {
  const {key,bindingKey}=input||{};
  if(typeof key!=='string'||typeof bindingKey!=='string')invalid();
  const at=now();
  const {rows:[session]}=await tx.query('SELECT expires_at FROM operations_devices WHERE digest=$1 AND expires_at>$2 FOR SHARE',[deviceDigest,at]);
  const check=()=>{
    if(!(Number(session?.expires_at)>now()))throw Object.assign(new Error('请重新登录星轨。'),{status:401});
  };
  check();
  const result=await syncWithGrant(tx,action,input,deviceDigest,now);
  // Expiry rolls back batches, catalog replacements and the completion
  // receipt together. A read-only status check must use the same login.
  check();
  return result;
}

async function syncWithGrant(tx,action,input,deviceDigest,now) {
  const {key,bindingKey,sequence,sync_key:syncKey}=input;
  if(action==='preflight'||action==='performance-ids'||action==='performance'||action==='begin'&&input.silent===true) {
    const {rows:[flags]}=await tx.query('SELECT product_auto_sync_enabled FROM operations_owner WHERE singleton=1 FOR SHARE');
    if(!flags.product_auto_sync_enabled)return {skip:'disabled'};
  }
  const site=await checkSite(tx,key,bindingKey);
  if(!site)return {skip:'unbound'};
  const run=(await tx.query('SELECT * FROM operations_product_runs WHERE shop_key=$1 FOR UPDATE',[key])).rows[0];
  const at=now();
  if(action.startsWith('performance'))return productPerformance(tx,action,input,site,run,deviceDigest,at);
  const refresh=autoId=>!!autoId&&run?.auto_id!==autoId&&(
    site.auto_sync?.catalogRefreshSequence===Number(run?.sequence)||
    site.auto_sync?.loginRefresh&&site.metric_sync?.login?.catalog);
  if(action==='preflight') {
    if(input.autoId!==undefined&&!liveAuto(site.auto_sync,input.autoId,deviceDigest,at,'productEnabled',bindingKey))
      return {skip:'unbound'};
    const recent=allowed(run,at,refresh(input.autoId));
    return recent.skip?recent:{run:true,shop_id:site.seller_id};
  }
  if(action==='status') {
    // A recovered receipt must not start a second 20-hour wait. Archived runs
    // have already yielded their slot. Honour the current reservation instead.
    const status=result=>input.includeNext===true && result.status==='completed'?
      {...result,next_sync_at:allowed(run,at).next_sync_at??at}:result;
    if(run && run.device_digest===deviceDigest && run.binding_key===bindingKey && run.sync_key===syncKey)
      return status(run.receipt?.result||{status:'incomplete'});
    const {rows:[prior]}=await tx.query(`SELECT result FROM operations_product_receipts WHERE sync_key=$1 AND shop_key=$2
      AND binding_key=$3 AND device_digest=$4`,[syncKey,key,bindingKey,deviceDigest]);
    if(!prior)changed();
    return status(prior.result);
  }
  if(action==='begin') {
    const summary=site.summary_request;
    if(!Number.isSafeInteger(sequence)||summary?.sequence!==sequence||summary.productVersion!==1||summary.bindingKey!==bindingKey||
      summary.deviceDigest!==deviceDigest||!summary.groups?.includes('count')||site.count?.failedAt)changed();
    if(summary.autoId&&(input.silent!==true||!liveAuto(site.auto_sync,summary.autoId,deviceDigest,at,'productEnabled',bindingKey)))changed();
    return begin(tx,input,run,at,deviceDigest,site.count?.value?.count,summary.autoId,refresh(summary.autoId));
  }
  // A second browser can refresh the count without taking over this reserved sync key.
  if(!run || run.cancelled || run.device_digest!==deviceDigest || run.sync_key!==syncKey || Number(run.sequence)!==sequence ||
      run.binding_key!==bindingKey)changed();
  if(run.auto_id&&!liveAuto(site.auto_sync,run.auto_id,deviceDigest,at,'productEnabled',bindingKey))changed();
  if(action==='complete')return complete(tx,run,input.product_ids,at);
  if(action==='upload'&&!run.receipt)return upload(tx,run,input);
  invalid();
}
