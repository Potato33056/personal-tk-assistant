import {PRODUCT_FP_ALGO,productImageAddress} from '../src/operations-product-fingerprint.js';
import {infringementKey,matchesTkCheckTarget,parseInfringementReceipt} from '../src/operations-infringement-result.js';
import {catalogView,riskTotals,penaltyProductsFor,keywordStatus,identicalProductWarning,brandCountry} from './web-product-model.js';
import {productFlags} from './product-sync.mjs';

const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const clean=value=>typeof value==='string'?value.trim():'';
const numeric=value=>typeof value==='string' && /^\d{1,32}$/.test(value);
const image=value=>productImageAddress(value)?value:null;
const levels=new Set(['high','medium']);
const allowedReasons=new Set(['知识产权','商品安全','禁限售']);
const active=`EXISTS(SELECT 1 FROM operations_binding_sites link JOIN operations_bindings grant_row USING(binding_key)
  WHERE link.shop_key=s.shop_key AND NOT grant_row.revoked)`;

async function keywords(db,details=false) {
  // Review text is for the owner's library. Keep it out of shared results,
  // stale statuses and the product matching query.
  const review=details?`CASE WHEN created_by=owner.username AND audience='global' AND audit='approved'
      THEN audit_by_username END AS audit_by_username,
    CASE WHEN created_by=owner.username AND audience='global' AND audit='rejected'
      THEN audit_note END AS audit_note,`:'';
  return (await db.query(`SELECT id::text,keyword,reason,audience,audit,created_by,updated_at,
    ${review} created_by=owner.username AS is_mine FROM operations_keywords
    LEFT JOIN (SELECT username FROM operations_owner WHERE singleton=1) AS owner ON TRUE
    WHERE removed_at IS NULL AND (created_by=owner.username
      OR (audience='global' AND audit='approved')) ORDER BY updated_at DESC,id DESC`)).rows
    .map(row=>({...row,updated_at:Number(row.updated_at),can_delete:row.is_mine===true&&row.audience==='self'}));
}
async function brands(db,details=false) {
  const {rows}=await db.query(`SELECT id::text,keyword,region,source,occurrences,reason,evidence,ignored
    ${details?',evidence_countries':''} FROM operations_brands ORDER BY ignored,occurrences DESC NULLS LAST,id`);
  if(!details)return rows;
  return rows.map(({evidence_countries,...row})=>{
    if(Array.isArray(evidence_countries)){
      const countries=evidence_countries.filter(c=>typeof c==='string'&&/^[A-Z]{2}$/.test(c));
      row.reason_tags={countries:[...new Set(countries)]};
    }
    return row;
  });
}

// The service has one owner. Never turn a personal entry into a global submission.
// Retain a tombstone for removed entries. A lost reply can be checked by refreshing.
export async function changeKeyword(tx,action,input,now) {
  const {rows:[owner]}=await tx.query('SELECT username FROM operations_owner WHERE singleton=1 FOR SHARE');
  if(action==='add'||action==='import') {
    const batch=action==='import';
    const entries=batch?input?.rows:[input];
    if(!Array.isArray(entries)||!entries.length||entries.length>1000)
      fail(400,'每批请提交 1 至 1000 条个人词。');
    if(input?.audience!=null&&input.audience!=='self')fail(400,'不能通过个人词库提交全局词。');
    const terms=entries.map(row=>{
      const keyword=clean(row?.keyword),reason=clean(row?.violationReason);
      if(!keyword||/[\0\r\n]/.test(keyword)||reason.includes('\0')||
          row.violationReason!=null&&typeof row.violationReason!=='string'||row.audience!=null&&row.audience!=='self')
        fail(400,'请输入个人词。全局词需要平台审核。');
      return {keyword,reason};
    });
    // Validate the complete batch before touching any rows. Preserve the first
    // reason on a duplicate and let the unique index serialize concurrent imports.
    const {rows}=await tx.query(`INSERT INTO operations_keywords (keyword,reason,audience,audit,created_by,updated_at)
      SELECT entry->>'keyword',entry->>'reason','self','effective',$2,$3
      FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS input(entry,n)
      ORDER BY n ON CONFLICT DO NOTHING RETURNING id`,[JSON.stringify(terms),owner.username,now()]);
    return batch?{saved:rows.length,duplicates:terms.length-rows.length}:
      {saved:rows.length===1,duplicate:rows.length===0};
  }
  if(action==='remove'&&typeof input?.id==='string'&&/^[1-9]\d*$/.test(input.id)) {
    const result=await tx.query(`UPDATE operations_keywords SET removed_at=$1 WHERE id::text=$2
      AND audience='self' AND created_by=$3 AND removed_at IS NULL RETURNING id`,[now(),input.id,owner.username]);
    if(!result.rows.length)fail(409,'个人词已变化，请刷新核对。');
    return {saved:true};
  }
  fail(400,'缺少有效关键词 ID。');
}

function ticket(row,brandHits) {
  if(!row || !allowedReasons.has(row.category) || !clean(row.title))return null;
  const entry={category:row.category,title:clean(row.title),image_url:image(row.image_url),
    region:clean(row.region),reason:clean(row.reason),punishment:clean(row.punishment),brand:clean(row.brand)};
  if(entry.brand) {
    // The ticket's country is evidence, not the coverage of the matched term.
    // A historical sample can outlive its entry or match two current entries.
    const scopes=new Set(brandHits.filter(b=>b.keyword===entry.brand).map(brandCountry));
    const [scope]=scopes;
    if(scopes.size===1 && (scope==='global'||/^[A-Z]{2}$/.test(scope)))entry.brand_scope=scope;
  }
  return entry;
}

// Older published comparisons may lack embedded IDs. An explicit mismatch
// cannot stand in for this row, even before its first catalog sync.
function matchesRow(row,value) {
  return (value?.key==null || value.key===row.shop_key) &&
    (value?.product_id==null || value.product_id===row.product_id);
}

function confirmed(row,item) {
  const {evidence}=row;
  if(!evidence)return {};
  if(!matchesRow(row,evidence)||row.item&&!item)return {};
  if(!item)return evidence;
  // A title/image change invalidates prior comparison results. Penalties remain
  // attached to their verified site and product ID, not to a look-alike title.
  if(evidence.title && item.title!==evidence.title)return {};
  if(evidence.image_url){
    const prior=productImageAddress(evidence.image_url);
    if(!prior||productImageAddress(item.image_url)?.uri!==prior.uri)return {};
  }
  return evidence;
}

function sameTask(row,item,check){
  const {task,account}=check;
  const scope={sellerId:row.seller_id,region:row.region,origin:row.origin};
  if(!matchesTkCheckTarget(task,scope,row.product_id,account)||
      !matchesTkCheckTarget(check,scope,row.product_id,account))return false;
  // Legacy results sometimes contain only a request number and user scope.
  // Never discard a more specific binding supplied by a newer check.
  if(task.key===undefined)return true;
  return typeof task.key==='string'&&task.key===infringementKey({
    title:item.title,imageUrl:item.image_url,country:row.region
  },account);
}

function savedPenaltyLinks(row) {
  const details=row.evidence?.penalty_details;
  if(!Array.isArray(details))return [];
  return details.filter(p=>p?.key===row.shop_key&&p.product_id===row.product_id&&numeric(p.record_id)&&
    (clean(p.title)||image(p.image_url)));
}

// Expose eligibility to the table without exposing image hashes. A stored
// legacy hash alone cannot prove which algorithm created it.
function fingerprintStatus(item) {
  if(!item?.image_fp)return 'missing';
  if(typeof item.image_fp!=='string'||!/^[a-f0-9]{16}$/.test(item.image_fp)||
    typeof item.fp_algo!=='string'||!item.fp_algo.trim())return null;
  return item.fp_algo===PRODUCT_FP_ALGO?'current':'outdated';
}

function ownPenalty(row) {
  const p=row.evidence?.penalty;
  return p && numeric(p.record_id) && p.product_id===row.product_id && p.key===row.shop_key ? p:null;
}

export function productRisk(row,terms,marks) {
  const {shop_key:key,product_id,region}=row;
  const item=matchesRow(row,row.item)?row.item:null;
  const e=confirmed(row,item);
  const title=clean(item?.title||e.title);
  const removed=item?row.removed:typeof e.removed==='boolean'?e.removed:null;
  const details=savedPenaltyLinks(row);
  const own=ownPenalty(row)||details[0]||row.references?.[0];
  const penalty=own ?
    {record_id:own.record_id,category:clean(own.category),reason:clean(own.reason),punishment:clean(own.punishment)}:null;
  const brandHits=marks.filter(b=>{
    if(b.ignored||!b.keyword||!title.includes(b.keyword))return false;
    const country=brandCountry(b);
    return country==='global'||(country!==null&&country===region);
  });
  const samples=(Array.isArray(e.samples)?e.samples:[]).map(r=>ticket(r,brandHits)).filter(Boolean);
  const wordHits=terms.filter(k=>k.keyword && title.includes(k.keyword) && keywordStatus(k).active);
  const check=e.check;
  // A standalone receipt needs a current listing to match. Missing values on
  // both sides do not identify a photo or a title. Independent penalties and
  // published findings can still arrive before the catalog.
  const finding=item && check && item.product_id===product_id &&
    check.key===key && check.product_id===product_id && e.title===item.title &&
    e.image_url===item.image_url && sameTask(row,item,check) &&
    parseInfringementReceipt(check.task,check.account,check.http,check.reply).data;
  const flagged=finding && (finding.titleChecked&&finding.titleInfringement&&title.length>0 ||
    finding.imageChecked&&finding.imageInfringement&&image(item.image_url)!==null);
  const reasons=[...new Set([
    ...(samples.length && Array.isArray(e.reasons)?e.reasons.filter(x=>['图片相似','标题相似'].includes(x)):[]),
    ...brandHits.map(b=>'品牌词 '+b.keyword),...wordHits.map(k=>'侵权词 '+k.keyword),
    ...((flagged||e.ai===true) && removed===false?['AI检测']:[])
  ])];
  const level=levels.has(e.level)?e.level:brandHits.length?'medium':null;
  const risk=!!penalty || reasons.length>0;
  const result={key,product_id,title:title||(!item?clean(details[0]?.title):''),catalog:!!item,removed,level,risk,penalty,reasons,samples,
    image_url:image(item?.image_url||e.image_url||(!item&&details[0]?.image_url)),category_name:clean(item?.category_name),
    create_time:item?.create_time||null,min_price:item?.min_price??null,max_price:item?.max_price??null,
    fingerprinted:Boolean(item?.image_fp),fingerprint:fingerprintStatus(item),
    low_information:item?.image_low_info===true,detected_at:Number.isSafeInteger(e.detected_at)?e.detected_at:null};
  return result;
}

export function applyIdenticalWarnings(products) {
  // Later website behaviour requires both signals. A perceptual hash on its
  // own, a title alone or the same product ID at a different site is insufficient.
  const token=p=>p.title&&productImageAddress(p.image_url)&&JSON.stringify([p.title,p.image_url.split(/[?#]/)[0]]);
  const sources=new Map(),derived=identicalProductWarning;
  for(const p of products)if(p.reasons.includes('AI检测')&&p.removed===false&&token(p)){
    const id=token(p);
    if(!sources.has(id))sources.set(id,new Set());
    sources.get(id).add(p.key);
  }
  for(const p of products){
    const others=sources.get(token(p));
    // This is derived from the visible sources, never evidence of its own.
    // A refresh must also retract warnings whose last active source went away.
    if(p.reasons.includes(derived)){
      p.reasons=p.reasons.filter(reason=>reason!==derived);
      p.risk=!!p.penalty||p.reasons.length>0;
    }
    if(!others || p.removed!==false || !p.catalog || p.reasons.includes('AI检测') ||
      (others.size===1&&others.has(p.key)))continue;
    p.risk=true;
    p.reasons.push(derived);
  }
  return products;
}

// Trusted evidence can only come from a separate verified source. No plugin,
// website form or unclassified violation can manufacture detection results.
async function inventory(db,{summary=false,full=false,includeRemarks=false,source}={}) {
  const {rows:sites}=await db.query(`SELECT s.shop_key AS key,s.region, r.last_complete,r.completed_at,
    ${includeRemarks?'s.web_remark,':''}
    NOT EXISTS(SELECT 1 FROM operations_binding_sites l JOIN operations_bindings g USING(binding_key)
      WHERE l.shop_key=s.shop_key AND NOT g.revoked AND NOT g.shelved) AS shelved,
    r.started_at,r.cancelled,s.summary->'count'->'value'->'count' AS quantity FROM operations_shops s
    LEFT JOIN operations_product_runs r USING(shop_key) WHERE ${active} ORDER BY r.last_complete DESC NULLS LAST,s.shop_key`);
  if(!sites.length)return {sites:[],products:[]};
  const [terms,marks]=await Promise.all([keywords(db),brands(db)]);
  const keys=sites.map(s=>s.key);
  // A home refresh with no terms or AI sources need only read known evidence.
  const references=source?await source.references(db):[];
  const onlyEvidence=summary&&!full&&!terms.length&&!marks.length&&!references.length;
  const {rows}=await db.query(`SELECT s.shop_key,s.region,s.seller_id,s.origin,coalesce(p.product_id,e.product_id) AS product_id,
    p.item,p.removed,e.evidence FROM operations_products p FULL JOIN operations_product_evidence e
    ON p.shop_key=e.shop_key AND p.product_id=e.product_id
    JOIN operations_shops s ON s.shop_key=coalesce(p.shop_key,e.shop_key)
    WHERE s.shop_key=ANY($1::text[]) AND ${active}
    ${onlyEvidence?'AND e.product_id IS NOT NULL':''} ORDER BY s.shop_key,coalesce(p.product_id,e.product_id)`,[keys]);
  if(onlyEvidence && rows.some(r=>r.evidence?.ai===true||r.evidence?.check))return inventory(db,{summary:true,full:true,source});
  // A site may have confirmed penalties before its first inventory. Do
  // not turn those into listings, scan results, or inferred availability.
  if(references.length) {
    const sitesByKey=new Map(sites.map(s=>[s.key,s]));
    const index=new Map(rows.map(r=>[r.shop_key+'/'+r.product_id,r]));
    for(const reference of references) {
      const {key,product_id}=reference,site=sitesByKey.get(key);
      if(!site)continue;
      const id=key+'/'+product_id;
      if(!index.has(id)){
        const row={shop_key:key,region:site.region,product_id};
        rows.push(row);
        index.set(id,row);
      }
      (index.get(id).references??=[]).push(reference);
    }
  }
  const products=applyIdenticalWarnings(rows.map(r=>{
    const product=productRisk(r,terms,marks);
    if(summary&&product.penalty) {
      // Preserve the evidence even if the listing has since changed. No new
      // reads from the seller, no product media in badges or device snapshots.
      if(ownPenalty(r) && matchesRow(r,r.evidence)) {
        product.penalty.title=clean(r.evidence.title).replace(/\s+/g,' ').slice(0,500);
        product.penalty.image_url=image(r.evidence.image_url);
      }
      // Different tickets can identify the same product at different times.
      // Never use a changed listing or an unrelated comparison as its media.
      product.ticketLinks=savedPenaltyLinks(r).map(p=>({key:p.key,product_id:p.product_id,penalty:{
        record_id:p.record_id,title:clean(p.title).replace(/\s+/g,' ').slice(0,500),image_url:image(p.image_url)}}));
      for(const {key,product_id,record_id} of r.references||[])
        product.ticketLinks.push({key,product_id,penalty:{record_id}});
    }
    return product;
  }));
  const counts=new Map();
  for(const p of products)if(p.catalog&&!p.removed)counts.set(p.key,(counts.get(p.key)||0)+1);
  return {products,sites:sites.map(s=>({key:s.key,active:s.last_complete?(counts.get(s.key)||0):null,
    ...(s.web_remark?{remark:s.web_remark}:{}),
    ...(s.shelved?{shelved:true}:{}),
    completedAt:Number(s.last_complete)||null,incomplete:!!s.started_at&&!s.completed_at&&!s.cancelled,tooMany:s.quantity>9999}))};
}

export async function webRiskCounts(db,visible,source) {
  const {products,sites}=await inventory(db,{summary:true,source});
  const completed=new Map(sites.map(s=>[s.key,s.completedAt]));
  for(const shop of visible)if(completed.get(shop.key))shop.productSyncedAt=completed.get(shop.key);
  const grouped=new Map();
  for(const p of products) {
    if(!grouped.has(p.key))grouped.set(p.key,[]);
    grouped.get(p.key).push(p);
  }
  for(const shop of visible)if(grouped.has(shop.key)){
    const site=grouped.get(shop.key);
    const {live,penalized,removed,detected}=riskTotals(site);
    if(live!=null||detected!=null)shop.productRisk={live,penalized,removed,detected};
    const references=[];
    const linked=penaltyProductsFor(shop,site.flatMap(p=>p.ticketLinks?.length?[...p.ticketLinks,p]:[p]),{references});
    if(references.length)shop.penaltyReferences=references;
    if(linked.length)shop.penaltyProducts=linked;
  }
}

export async function productPage(db,view,source) {
  if(view?.page==='keywords')return catalogView({keywords:await keywords(db,true)},view);
  if(view?.page==='penalty-library')return catalogView({brands:await brands(db,true)},view);
  if(view?.page!=='products')fail(400,'请指定商品页面。');
  return catalogView(await inventory(db,{includeRemarks:true,source}),view);
}

export async function badgeRows(db,input,{statusOnly=false,source}={}) {
  const {key,bindingKey}=input||{};
  const none={enabled:false,products:[],detected_at:null};
  if(typeof key!=='string'||typeof bindingKey!=='string'||!(await productFlags(db)).risk_badges_enabled)return none;
  const {rows}=await db.query(`SELECT binding_key FROM operations_binding_sites JOIN operations_bindings USING(binding_key)
    WHERE shop_key=$1 AND NOT revoked`,[key]);
  if(rows.length!==1||rows[0].binding_key!==bindingKey)return none;
  if(statusOnly)return {enabled:true};
  const site=(await inventory(db,{source})).products.filter(p=>p.key===key);
  return {enabled:true,detected_at:riskTotals(site).last,products:site.filter(p=>p.risk&&p.removed!=null)
    .map(p=>({product_id:p.product_id,level:p.level,removed:p.removed,
      reasons:[...(p.penalty?['已被平台判罚',p.penalty.reason]:[]),...p.reasons].filter(Boolean)}))};
}
