import {PRODUCT_FP_ALGO,productImageAddress} from '../src/operations-product-fingerprint.js';
import {infringementKey,matchesTkCheckTarget,parseInfringementReceipt} from '../src/operations-infringement-result.js';
import {catalogView,riskTotals,penaltyProductsFor,keywordStatus,identicalProductWarning,brandCountry} from './web-product-model.js';
import {productFlags,matchesOwnCheck} from './product-sync.mjs';
import {normalizeProductOffer,normalizeProductStats} from '../src/operations-product-values.js';

const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const clean=value=>typeof value==='string'?value.trim():'';
const comparable=value=>clean(value).normalize('NFKC').replace(/\s+/gu,' ').toLowerCase();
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
    .map(row=>({...row,updated_at:Number(row.updated_at),can_delete:row.is_mine===true&&['self','service'].includes(row.audience)}));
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
    const audience=input?.audience??'self';
    if(!['self','service'].includes(audience))fail(400,'星轨词库不能向外部平台提交全局词。');
    const terms=[],rejected=[];
    for(const row of entries){
      if(row?.audience!=null&&row.audience!==audience)fail(400,'导入词条的生效范围不一致。');
      const keyword=clean(row?.keyword),reason=clean(row?.violationReason);
      if(!keyword||/[\0\r\n]/.test(keyword)||reason.includes('\0')||
          row.violationReason!=null&&typeof row.violationReason!=='string'){
        if(!batch)fail(400,'请填写有效的侵权词。');
        rejected.push({keyword,reason:'词条为空或含无效字符'});
        continue;
      }
      terms.push({keyword,reason});
    }
    // Independent words can succeed even if another entry is malformed.
    const {rows}=await tx.query(`INSERT INTO operations_keywords (keyword,reason,audience,audit,created_by,updated_at)
      SELECT entry->>'keyword',entry->>'reason',$4,'effective',$2,$3
      FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS input(entry,n)
      ORDER BY n ON CONFLICT DO NOTHING RETURNING id`,[JSON.stringify(terms),owner.username,now(),audience]);
    return batch?{saved:rows.length,duplicates:terms.length-rows.length,...(rejected.length?{rejected}:{})}:
      {saved:rows.length===1,duplicate:rows.length===0};
  }
  if(action==='remove'&&typeof input?.id==='string'&&/^[1-9]\d*$/.test(input.id)) {
    const result=await tx.query(`UPDATE operations_keywords SET removed_at=$1 WHERE id::text=$2
      AND audience IN ('self','service') AND created_by=$3 AND removed_at IS NULL RETURNING id`,[now(),input.id,owner.username]);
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
    const scopes=new Set(brandHits.filter(b=>comparable(b.keyword)===comparable(entry.brand)).map(brandCountry));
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

export function productRisk(row,terms,marks,prints) {
  const {shop_key:key,product_id,region}=row;
  const item=matchesRow(row,row.item)?row.item:null;
  const e=confirmed(row,item);
  const title=clean(item?.title||e.title);
  const removed=item?row.removed:typeof e.removed==='boolean'?e.removed:null;
  const details=savedPenaltyLinks(row);
  const own=ownPenalty(row)||details[0]||row.references?.[0];
  const penalty=own ?
    {record_id:own.record_id,category:clean(own.category),reason:clean(own.reason),punishment:clean(own.punishment),
      ...(own.owner?{owner:true}:{})}:null;
  const text=comparable(title);
  const matches=word=>{const token=comparable(word);return token&&text.includes(token);};
  const brandHits=marks.filter(b=>{
    if(b.ignored||!matches(b.keyword))return false;
    const country=brandCountry(b);
    return country==='global'||(country!==null&&country===region);
  });
  const samples=(Array.isArray(e.samples)?e.samples:[]).map(r=>ticket(r,brandHits)).filter(Boolean);
  const wordHits=terms.filter(k=>matches(k.keyword) && keywordStatus(k).active);
  const check=e.check;
  // A standalone receipt needs a current listing to match. Missing values on
  // both sides do not identify a photo or a title. Independent penalties and
  // published findings can still arrive before the catalog.
  const nativeFinding=item && check && item.product_id===product_id &&
    check.key===key && check.product_id===product_id && e.title===item.title &&
    e.image_url===item.image_url && sameTask(row,item,check) &&
    parseInfringementReceipt(check.task,check.account,check.http,check.reply).data;
  const supplied=item&&!nativeFinding&&e.ai!==true&&row.ownerCheck?.checkedAt>(e.detected_at||0)?row.ownerCheck:null;
  const finding=nativeFinding||supplied?.finding;
  const flagged=finding && (finding.titleChecked&&finding.titleInfringement&&title.length>0 ||
    finding.imageChecked&&finding.imageInfringement&&image(item.image_url)!==null);
  const reasons=[...new Set([
    ...(samples.length && Array.isArray(e.reasons)?e.reasons.filter(x=>['图片相似','标题相似'].includes(x)):[]),
    ...brandHits.map(b=>'品牌词 '+b.keyword),...wordHits.map(k=>'侵权词 '+k.keyword),
    ...((flagged||e.ai===true) && removed===false?['AI检测']:[])
  ])];
  const level=levels.has(e.level)?e.level:brandHits.length?'medium':null;
  const risk=!!penalty || reasons.length>0;
  const media=details[0]||(own?.owner?own:null);
  const result={key,product_id,title:title||(!item?clean(media?.title):''),catalog:!!item,removed,level,risk,penalty,reasons,samples,
    image_url:image(item?.image_url||e.image_url||(!item&&media?.image_url)),category_name:clean(item?.category_name),
    create_time:item?.create_time||null,min_price:item?.min_price??null,max_price:item?.max_price??null,
    fingerprinted:Boolean(item?.image_fp),fingerprint:fingerprintStatus(item),
    low_information:item?.image_low_info===true,detected_at:Number.isSafeInteger(e.detected_at)?e.detected_at:null};
  if(supplied){
    result.detected_at=supplied.checkedAt;result.ownerCheck=true;
    if(supplied.plugin&&flagged){
      result.pluginCheck={title:finding.titleInfringement,image:finding.imageInfringement,score:finding.infringementProbability};
      if(finding.infringementProbability>=80)result.level='high';
      else if(!result.level&&finding.infringementProbability>=50)result.level='medium';
    }
  }
  if(prints && result.fingerprint==='current' && item.image_low_info===false && image(item.image_url) && clean(item.title))
    prints.set(result,item.image_fp);
  return result;
}

export function applyIdenticalWarnings(products,prints) {
  // Keep the service's own fingerprint match separate from a direct AI receipt.
  // The index is scoped to this request. Neither hashes nor peer shop IDs go to the browser.
  const similar='其他店铺主图指纹与标题相同，待核对';
  const sources=new Map();
  const keys=p=>{
    if(!p.title||!productImageAddress(p.image_url))return [];
    const ids=[JSON.stringify(['url',p.title,p.image_url.split(/[?#]/)[0]])];
    if(prints?.has(p))ids.push(JSON.stringify(['fp',comparable(p.title),prints.get(p)]));
    return ids;
  };
  for(const p of products)if(p.reasons.includes('AI检测')&&p.removed===false){
    for(const id of keys(p)){
      if(!sources.has(id))sources.set(id,new Set());
      sources.get(id).add(p.key);
    }
  }
  for(const p of products){
    if(p.reasons.includes(identicalProductWarning)||p.reasons.includes(similar)){
      p.reasons=p.reasons.filter(reason=>reason!==identicalProductWarning&&reason!==similar);
      p.risk=!!p.penalty||p.reasons.length>0;
    }
    if(!sources.size||p.removed!==false||!p.catalog||p.reasons.includes('AI检测'))continue;
    const match=keys(p).findIndex(id=>{
      const shops=sources.get(id);
      return shops&&(shops.size>1||!shops.has(p.key));
    });
    if(match<0)continue;
    p.risk=true;
    p.reasons.push(match===0?identicalProductWarning:similar);
  }
  return products;
}

// Keep the owner's model assessments distinct from platform findings.
async function inventory(db,{summary=false,full=false,includeRemarks=false,includePerformance=false,source}={}) {
  const {rows:sites}=await db.query(`SELECT s.shop_key AS key,s.region,r.last_complete,r.completed_at,r.expected,
    ${summary?'(SELECT count(*)::integer FROM operations_products p WHERE p.shop_key=s.shop_key AND NOT p.removed) AS present,':''}
    ${includeRemarks?'s.web_remark,':''}
    ${includePerformance?`CASE WHEN EXISTS (SELECT 1 FROM operations_binding_sites l JOIN operations_bindings b USING(binding_key)
      WHERE l.shop_key=s.shop_key AND NOT b.revoked AND b.binding_key=s.metric_sync->'performance'->>'bindingKey')
      THEN jsonb_strip_nulls(jsonb_build_object(
        'observedAt',s.metric_sync->'performance'->'observedAt','partial',s.metric_sync->'performance'->'partial',
        'failedAt',s.metric_sync->'performance'->'failedAt','emptyAt',s.metric_sync->'performance'->'emptyAt'))
      END AS performance,`:''}
    NOT EXISTS(SELECT 1 FROM operations_binding_sites l JOIN operations_bindings g USING(binding_key)
      WHERE l.shop_key=s.shop_key AND NOT g.revoked AND NOT g.shelved) AS shelved,
    r.started_at,r.cancelled,s.summary->'count'->'value'->'count' AS quantity FROM operations_shops s
    LEFT JOIN operations_product_runs r USING(shop_key) WHERE ${active} ORDER BY r.last_complete DESC NULLS LAST,s.shop_key`);
  if(!sites.length)return {sites:[],products:[]};
  const [terms,marks]=await Promise.all([keywords(db),brands(db)]);
  const keys=sites.map(s=>s.key);
  // A home refresh with no terms or AI sources need only read known evidence.
  const references=await source?.references?.(db)??[];
  const onlyEvidence=summary&&!full&&!terms.length&&!marks.length&&!references.length&&!source?.attachChecks;
  const {rows}=await db.query(`SELECT s.shop_key,s.region,s.seller_id,s.origin,coalesce(p.product_id,e.product_id) AS product_id,
    p.item,p.removed,e.evidence,c.receipt,c.checked_at FROM operations_products p FULL JOIN operations_product_evidence e
    ON p.shop_key=e.shop_key AND p.product_id=e.product_id
    JOIN operations_shops s ON s.shop_key=coalesce(p.shop_key,e.shop_key)
    LEFT JOIN operations_own_checks c ON c.shop_key=p.shop_key AND c.product_id=p.product_id AND NOT p.removed
      AND c.checked_at>$2 AND EXISTS(SELECT 1 FROM operations_binding_sites l JOIN operations_bindings g USING(binding_key)
        WHERE l.shop_key=c.shop_key AND g.binding_key=c.binding_key AND NOT g.revoked)
    WHERE s.shop_key=ANY($1::text[]) AND ${active}
    ${onlyEvidence?'AND (e.product_id IS NOT NULL OR c.product_id IS NOT NULL)':''} ORDER BY s.shop_key,coalesce(p.product_id,e.product_id)`,[keys,(source?.now?.()??Date.now())-15*86400000]);
  if(onlyEvidence && rows.some(r=>r.receipt||r.evidence?.ai===true||r.evidence?.check))return inventory(db,{summary:true,full:true,source});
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
  if(source?.attachChecks)await source.attachChecks(db,rows);
  for(const row of rows)if(row.receipt&&matchesOwnCheck(row.item,row.receipt.signature)&&
      Number(row.checked_at)>(row.ownerCheck?.checkedAt||0)){
    const {titleHit,imageHit,score}=row.receipt;
    row.ownerCheck={plugin:true,checkedAt:Number(row.checked_at),finding:{
      titleChecked:true,imageChecked:true,titleInfringement:titleHit,imageInfringement:imageHit,infringementProbability:score}};
  }
  const prints=new Map();
  const products=applyIdenticalWarnings(rows.map(r=>{
    const product=productRisk(r,terms,marks,prints);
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
      for(const {key,product_id,record_id,owner,title,image_url} of r.references||[]){
        const ref={record_id};
        if(owner){
          Object.assign(ref,{owner:true,title,image_url});
          if((!title||!image_url)&&r.item&&matchesRow(r,r.item)){
            const listing={title:clean(r.item.title),image_url:image(r.item.image_url)};
            if(listing.title||listing.image_url)ref.listing=listing;
          }
        }
        product.ticketLinks.push({key,product_id,penalty:ref});
      }
    }
    return product;
  }),prints);
  const counts=new Map();
  for(const p of products)if(p.catalog&&p.removed===false)counts.set(p.key,(counts.get(p.key)||0)+1);
  return {products,sites:sites.map(s=>{
    const active=s.last_complete?(s.present??counts.get(s.key)??0):null;
    const incomplete=!!s.started_at&&!s.completed_at&&!s.cancelled || active!=null &&
      (active!==s.expected || s.quantity!=null&&active!==s.quantity);
    return {key:s.key,active,...(s.web_remark?{remark:s.web_remark}:{}),...(s.shelved?{shelved:true}:{}),
      ...(s.performance?{performance:s.performance}:{}),
      completedAt:Number(s.last_complete)||null,incomplete,tooMany:s.quantity>9999};
  })};
}

export async function webRiskCounts(db,visible,source) {
  const {products,sites}=await inventory(db,{summary:true,source});
  const byKey=new Map(sites.map(s=>[s.key,s]));
  const grouped=new Map();
  for(const p of products) {
    if(!grouped.has(p.key))grouped.set(p.key,[]);
    grouped.get(p.key).push(p);
  }
  for(const shop of visible)if(byKey.has(shop.key)){
    const meta=byKey.get(shop.key),site=grouped.get(shop.key)??[];
    if(meta.completedAt)shop.productSyncedAt=meta.completedAt;
    const {live,penalized,removed,detected,coverage}=riskTotals(site,null,[meta],true);
    if(live!=null||removed!=null||detected!=null||meta.completedAt)shop.productRisk={live,penalized,removed,detected,coverage};
    const references=[];
    const linked=penaltyProductsFor(shop,site.flatMap(p=>p.ticketLinks?.length?[...p.ticketLinks,p]:[p]),{references});
    if(references.length)shop.penaltyReferences=references;
    if(linked.length)shop.penaltyProducts=linked;
  }
}

export async function ownerCatalog(db,route,source) {
  if(route==='products')return inventory(db,{source});
  if(route==='brand-words')return {brands:await brands(db)};
}

export async function productPage(db,view,source) {
  if(view?.page==='keywords')return catalogView({keywords:await keywords(db,true)},view);
  if(view?.page==='penalty-library')return catalogView({brands:await brands(db,true)},view);
  if(view?.page!=='products')fail(400,'请指定商品页面。');
  const all=view.tab==='all';
  const page=catalogView(await inventory(db,{includeRemarks:true,includePerformance:all,source}),view);
  if(!all||!page.visible.length)return page;
  // Read the extra fields only for this page, pinned to the same site, ID
  // and completed catalog. Risk summaries, badge reads and exports stay lean.
  const sites=new Map(page.sites.map(site=>[site.key,site]));
  const ids=page.visible.map(({key,product_id},i)=>({i,key,product_id,stamp:sites.get(key)?.completedAt}));
  const {rows}=await db.query(`SELECT v.i,p.item->'offer' AS offer,p.item->'offerObservedAt' AS stamp,
      CASE WHEN p.performance->>'bindingKey'=r.binding_key AND r.binding_key=s.metric_sync->'performance'->>'bindingKey'
        THEN p.performance END AS performance
    FROM jsonb_to_recordset($1::jsonb) v(i int,key text,product_id text,stamp bigint)
    JOIN operations_products p ON p.shop_key=v.key AND p.product_id=v.product_id
    JOIN operations_product_runs r ON r.shop_key=p.shop_key AND r.last_complete=v.stamp
    JOIN operations_shops s ON s.shop_key=p.shop_key
    JOIN operations_binding_sites l ON l.shop_key=p.shop_key AND l.binding_key=r.binding_key
    JOIN operations_bindings b ON b.binding_key=l.binding_key AND NOT b.revoked`,[JSON.stringify(ids)]);
  for(const {i,offer,stamp,performance} of rows){
    const p=page.visible[i],values=normalizeProductOffer(offer);
    if(Object.keys(values).length){
      p.offer=values;
      if(Number.isSafeInteger(stamp))p.offerObservedAt=stamp;
    }
    if(!performance||!Number.isSafeInteger(performance.observedAt)||
       performance.observedAt!==sites.get(p.key)?.performance?.observedAt)continue;
    const {dateRange,timeZone,observedAt,stats}=performance;
    if(Array.isArray(dateRange)&&dateRange.length===2&&dateRange.every(day=>/^\d{4}-\d\d-\d\d$/.test(day))&&typeof timeZone==='string')
      p.performance={dateRange,timeZone,observedAt,stats:normalizeProductStats(stats)};
  }
  return page;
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
      reasons:[...(p.penalty?[p.penalty.owner?'自备清单关联工单':'已被平台判罚',p.penalty.reason]:[]),...p.reasons].filter(Boolean)}))};
}
