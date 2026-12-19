// Isolated local fixture only. Missing lists and seller responses are inputs to
// the test. Neither the website nor a device can create targets or raw replies.
import {randomBytes} from 'node:crypto';
import {penaltyPair,planPenaltyDetails,parsePenaltyDetail} from '../src/operations-penalty-details.js';
import {productImageAddress} from '../src/operations-product-fingerprint.js';

const reject=(status=409)=>{throw Object.assign(new Error('补查记录或店铺授权已变化，请核对当前店铺。'),{status});};
const siteRegion=value=>String(value).replace(/^LOCAL-/,'');
const safeImage=url=>productImageAddress(url)?url:null;
const pair=(record,product)=>record+'/'+product;
const exact=(value,keys)=>value&&Object.keys(value).sort().join(' ')===keys;

function eligible(template,snapshot) {
  const {violations}=snapshot;
  if(violations?.complete!==true||!Array.isArray(violations.records)||violations.attempt!=='complete')return;
  const tickets=new Map();
  for(const row of violations.records)tickets.set(row.record_id,tickets.has(row.record_id)?null:row);
  const {missing}=template;
  if(!Array.isArray(missing?.records)||missing.enabled===false)return;
  // Only narrow the supplied list. No object_id, catalog or title fallback.
  const records=missing.records.filter(r=>{
    if(!r||typeof r!=='object')return false;
    const ticket=tickets.get(String(r.record_id));
    return ticket&&(!ticket.product_id||ticket.product_id===String(r.product_id));
  });
  const input={records,query_limit:missing.query_limit,query_gap_ms:missing.query_gap_ms};
  const plan=planPenaltyDetails(input,{scope:template.key});
  if(!plan)return;
  // The device skips recently tried products before applying the limit.
  // Do not truncate its candidate set to the first N rows here.
  const cap=Number(missing.query_limit);
  const limit=Number.isInteger(cap)&&cap>0?Math.min(cap,200):20;
  return {input,tickets,limit};
}

async function saveItem(tx,job,item) {
  const {product_id}=item;
  const prior=await tx.query('SELECT evidence FROM operations_product_evidence WHERE shop_key=$1 AND product_id=$2 FOR UPDATE',
    [job.key,product_id]);
  const old=prior.rows[0]?.evidence??{};
  const details=Array.isArray(old.penalty_details)?old.penalty_details.slice():[];
  for(const [id,product] of job.matches) {
    if(product.product_id!==product_id)continue;
    const record_id=id.split('/')[0],record=job.tickets.get(record_id);
    const detail={key:job.key,record_id,product_id,reason:record.reason??null,punishment:record.punishment??null,
      title:product.title,image_url:safeImage(product.image_url)};
    if(!detail.title&&!detail.image_url)continue;
    const at=details.findIndex(p=>p.key===job.key&&p.record_id===record_id&&p.product_id===product_id);
    if(at<0)details.push(detail);
    else details[at]={...detail,title:detail.title||details[at].title,image_url:detail.image_url||details[at].image_url};
  }
  if(!details.length)return false;
  // Keep comparison evidence and its version separate from penalty media.
  await tx.query(`INSERT INTO operations_product_evidence(shop_key,product_id,evidence) VALUES($1,$2,$3::jsonb)
    ON CONFLICT(shop_key,product_id) DO UPDATE SET evidence=operations_product_evidence.evidence||excluded.evidence`,
    [job.key,product_id,JSON.stringify({penalty_details:details})]);
  return true;
}

export function createPenaltySamples(samples,now) {
  const templates=structuredClone(samples),jobs=new Map();
  const bySite=new Map();
  for(const t of templates)if(typeof t?.key==='string' && t.key)
    bySite.set(t.key,bySite.has(t.key)?null:t);
  // These server-supplied pairs are already known before a detail query.
  // A fetch limit only applies to the missing media, never the known pairs.
  async function references(db) {
    if(!bySite.size)return [];
    const {rows}=await db.query(`SELECT s.shop_key,g.binding_key,s.snapshot->'violations' AS violations,
      count(*) OVER (PARTITION BY s.shop_key) AS grants
      FROM operations_shops s JOIN operations_binding_sites l USING(shop_key)
      JOIN operations_bindings g USING(binding_key)
      WHERE s.shop_key=ANY($1::text[]) AND NOT g.revoked`,[[...bySite.keys()]]);
    const result=[];
    for(const {shop_key:key,binding_key,violations,grants} of rows) {
      const template=bySite.get(key);
      if(!template||template.bindingKey!==binding_key||Number(grants)!==1)continue;
      const scope=eligible(template,{violations});
      if(!scope)continue;
      const seen=new Set();
      for(const r of scope.input.records){
        const ref=penaltyPair(r);
        if(!ref)continue;
        const {recordId:record_id,productId:product_id}=ref;
        const id=pair(record_id,product_id);
        if(seen.has(id))continue;
        seen.add(id);
        const ticket=scope.tickets.get(record_id);
        result.push({key,record_id,product_id,reason:ticket.reason,punishment:ticket.punishment});
      }
    }
    return result;
  }
  function invalidate(keys) {
    for(const [token,job] of jobs)if(!keys||keys.includes(job.key))jobs.delete(token);
  }
  function offer({key,sequence,snapshot,deviceDigest}) {
    const template=bySite.get(key);
    if(!template)return;
    invalidate([key]);
    const scope=eligible(template,snapshot);
    if(!scope)return;
    const token=randomBytes(24).toString('hex');
    jobs.set(token,{...scope,template,key,sequence,deviceDigest,matches:new Map(),read:new Set(),processed:new Set()});
    return token;
  }
  async function run(tx,action,input,digest) {
    const job=jobs.get(input?.job);
    if(!job||digest!==job.deviceDigest||input.sequence!==job.sequence)reject();
    const {key,template}=job;
    const {rows:[auth]}=await tx.query('SELECT expires_at FROM operations_devices WHERE digest=$1 FOR SHARE',[digest]);
    // The lock pins the original device login, but time can pass while
    // waiting for the shop or saving a batch. Never mark an expired read
    // as consumed, or mark rolled-back product details as processed.
    const checkLogin=()=>{if(!(auth?.expires_at>now()))reject(401);};
    checkLogin();
    const enabled=await tx.query('SELECT 1 FROM operations_owner WHERE singleton=1 AND health_enabled FOR SHARE');
    if(!enabled.rows.length)reject();
    const {rows}=await tx.query(`SELECT s.seller_id,s.region,b.binding_key,b.shelved,b.revision
      FROM operations_shops s JOIN operations_binding_sites l USING (shop_key)
      JOIN operations_bindings b USING (binding_key) JOIN operations_devices d ON s.sync_device=d.id
      WHERE s.shop_key=$1 AND s.sync_sequence=$2 AND d.digest=$3 AND NOT s.ignored AND NOT b.revoked
      AND s.finished_at IS NOT NULL FOR UPDATE OF s,b`,[key,job.sequence,digest]);
    checkLogin();
    const shop=rows[0];
    if(jobs.get(input.job)!==job||rows.length!==1||shop.shelved||shop.binding_key!==template.bindingKey||
        job.revision!=null&&job.revision!==shop.revision)reject();
    if(action!=='query'&&(input.shop_id!==shop.seller_id||input.seller_key!==shop.binding_key||
        input.region_code!==siteRegion(shop.region)))reject();
    if(action==='missing') {
      if(!exact(input,'job region_code seller_key sequence shop_id'))reject(400);
      job.revision=shop.revision;
      return job.input;
    }
    if(job.revision==null)reject();
    if(action==='query') {
      if(!exact(input,'job record_id sequence view_source')||input.view_source!==0||
          job.read.size>=job.limit||job.read.has(input.record_id))reject();
      const records=job.input.records.filter(row=>String(row.record_id)===input.record_id);
      const query=planPenaltyDetails({records},{scope:key})?.batches[0][0];
      if(!query)reject();
      job.read.add(query.recordId);
      const text=template.replies?.[query.recordId];
      if(typeof text!=='string')reject(404);
      // The fixture receipt must match a reply actually read under this job.
      // The extension classifies malformed, limited and failed reads.
      let parsed;
      try {parsed=parsePenaltyDetail(text,query,key);} catch {return {text};}
      for(const p of parsed.products)job.matches.set(pair(query.recordId,p.product_id),p);
      return {text};
    }
    if(action!=='details'||!exact(input,'items job region_code seller_key sequence shop_id')||
        !Array.isArray(input.items)||!input.items.length)reject(400);
    const ids=new Set();
    for(const item of input.items) {
      if(!exact(item,'image_url product_id title')||ids.has(item.product_id))reject(400);
      const matched=[...job.matches.entries()].some(([id,p])=>!job.processed.has(id)&&p.product_id===item.product_id&&
        p.title===item.title&&p.image_url===item.image_url);
      if(!matched)reject();
      ids.add(item.product_id);
    }
    let written=0;
    for(const item of input.items){
      if(await saveItem(tx,job,item))written++;
      checkLogin();
    }
    if(jobs.get(input.job)!==job)reject();
    for(const [id,p] of job.matches)if(ids.has(p.product_id))job.processed.add(id);
    return {ok:true,code:0,data:{written}};
  }
  return {offer,run,invalidate,references};
}
