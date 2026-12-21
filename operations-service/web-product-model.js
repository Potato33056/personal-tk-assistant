// Shared by the website's synthetic examples and the server's authenticated page queries.
// Counts are over the same site keys as the list. Unconfirmed state stays out of both live and removed counts.
const has=(text,fields)=>!text || fields.some(field=>String(field??'').toLowerCase().includes(text));
const weight={high:2,medium:1};
// The API distinguishes a peer match from a check made on this listing.
export const identicalProductWarning='其他店铺同款 AI 检出';
const unit=p=>p==='penalty-library'?'个':p==='keywords'?'条':'件';
// Existing bookmarks can still request 20 brands per page. Fresh views
// offer the three sizes shown by the public brand library.
export const catalogPageSizes=(page,current)=>page==='penalty-library'?
  (String(current)==='20'?[20,50,100,200]:[50,100,200]):[20,50,100];
const visibleRows=(rows,view,defaultSize)=>{
  const size=catalogPageSizes(view.page,view.size).includes(Number(view.size))?Number(view.size):defaultSize;
  const pageCount=Math.max(1,Math.ceil(rows.length/size));
  const index=Math.min(pageCount,Math.max(1,Math.trunc(+view.index)||1));
  return {visible:rows.slice((index-1)*size,index*size),total:rows.length,size,index,pageCount,unit:unit(view.page)};
};
function sortBy(rows,key,view,missingFirst=false) {
  const direction=view.direction==='asc'?1:-1;
  return rows.sort((a,b)=>{
    const x=key(a),y=key(b);
    if(x==null||y==null)return (Number(x==null)-Number(y==null))*(missingFirst?-1:1);
    return (x-y)*direction;
  });
}
export function riskTotals(products,demoCheckedAt=null,sites=[],evidenceOnly=false) {
  const detected=products.filter(p=>Number.isSafeInteger(p.detected_at)&&p.detected_at>0);
  const risks=products.filter(p=>p.risk);
  const live=risks.filter(p=>p.removed===false);
  const removed=risks.filter(p=>p.removed===true);
  // A penalty can arrive before the first complete list. Unknown availability
  // alone cannot establish that the live and removed counts are both zero.
  const detectedState=detected.some(p=>typeof p.removed==='boolean');
  const known=live.length>0||removed.length>0||detectedState;
  // The home query may fetch only the evidence rows. Count the catalog
  // separately so unchecked listings still contribute to the denominator.
  const checked=detected.filter(p=>p.removed===false).length;
  const listed=products.filter(p=>p.removed===false).length;
  const active=sites.reduce((n,s)=>n+(s.active??0),0);
  const total=Math.max(listed,active);
  const complete=sites.length>0 && sites.every(s=>s.completedAt&&!s.incomplete&&!s.tooMany&&Number.isSafeInteger(s.active)) &&
    products.every(p=>typeof p.removed==='boolean'&&p.catalog!==false) && (evidenceOnly?listed<=active:listed===active);
  // Only the public fixture has a confirmed zero for a site without a
  // separate detection row. A signed-in penalty alone proves no scan.
  const example=products.length&&demoCheckedAt;
  const liveKnown=live.length>0 || checked>0 || complete&&total===0 || example&&known;
  return {live:liveKnown?live.length:null,penalized:liveKnown?live.filter(p=>p.penalty).length:null,
    removed:known?removed.length:null,detected:detected.length||(example?0:null),
    onSale:detectedState?checked:null,
    ...(!demoCheckedAt && (total||sites.length)?{coverage:{checked,total,complete}}:{}),
    last:detected.reduce((n,p)=>Math.max(n,p.detected_at),0)||example||null};
}

// A record number is only unique within a site. Keep duplicate record numbers
// ambiguous rather than letting the order of a snapshot decide the link.
function penaltyRecords(shop) {
  const index=new Map();
  for(const record of shop.snapshot?.violations?.records||[]) {
    const id=record?.record_id;
    if(typeof id==='string'&&id)index.set(id,index.has(id)?null:record);
  }
  return index;
}
export function linkedPenaltyId(shop,product,index=penaltyRecords(shop)) {
  const {penalty}=product,id=penalty?.record_id;
  const record=index.get(id);
  if(!record||!shop.key||product.key!==shop.key||!product.product_id)return null;
  if(penalty.key!=null&&penalty.key!==shop.key||penalty.product_id!=null&&penalty.product_id!==product.product_id)return null;
  if(record.product_id!=null&&record.product_id!==''&&record.product_id!==product.product_id)return null;
  return id;
}
// The current snapshot can identify products directly. Supplemental media
// only belongs to a unique ticket on this site, even in older snapshots.
export function penaltyLookup(shop) {
  const tickets=penaltyRecords(shop),productIds=new Set(),byRecord=new Map();
  for(const ticket of tickets.values()) {
    if(typeof ticket?.product_id==='string'&&ticket.product_id)productIds.add(ticket.product_id);
  }
  // Earlier web snapshots contain media links only. Known pairs carry no
  // title or image and must never displace a verified detail for the pair.
  const seen=new Set();
  function include(link,reference) {
    if(typeof link?.product_id!=='string')return;
    const id=linkedPenaltyId(shop,{key:shop.key,product_id:link.product_id,penalty:link},tickets);
    if(!id||seen.has(id+'/'+link.product_id))return;
    // An ID-only reference cannot add to the ticket's own ID or supply media.
    if(reference && (tickets.get(id).product_id || !/^\d{1,32}$/.test(id) || !/^\d{6,32}$/.test(link.product_id)))return;
    seen.add(id+'/'+link.product_id);
    productIds.add(link.product_id);
    if(!byRecord.has(id))byRecord.set(id,[]);
    byRecord.get(id).push(reference?{record_id:id,product_id:link.product_id}:link);
  }
  if(Array.isArray(shop.penaltyProducts))for(const p of shop.penaltyProducts)include(p,false);
  if(Array.isArray(shop.penaltyReferences))for(const ref of shop.penaltyReferences)include(ref,true);
  return {tickets,productIds,byRecord};
}

// A product search can still reach later tickets when the original has aged
// out. The detail action always refers to the original, never a replacement.
export function penaltyNavigation(shop,product,lookups=new Map()) {
  const {key,product_id,penalty}=product;
  if(!penalty||!key||key!==shop.key||typeof product_id!=='string'||!product_id)
    return {record:null,searchable:false};
  if(!lookups.has(shop))lookups.set(shop,penaltyLookup(shop));
  const {tickets,productIds}=lookups.get(shop);
  return {record:linkedPenaltyId(shop,product,tickets),searchable:productIds.has(product_id)};
}
export function penaltyProductsFor(shop,products,{demo=false,references}={}) {
  const index=penaltyRecords(shop),seen=new Set(),links=[],pending=new Map();
  if(!index.size)return links;
  for(const p of products) {
    const record_id=linkedPenaltyId(shop,p,index);
    const {product_id}=p;
    if(!record_id||typeof product_id!=='string')continue;
    if(!demo&&(!/^\d{1,32}$/.test(record_id)||!/^\d{6,32}$/.test(product_id)))continue;
    const pair=record_id+'/'+product_id;
    if(seen.has(pair))continue;
    // Live catalog titles, images and comparison samples are not evidence.
    const {title,image_url}=demo?p:p.penalty;
    if(!title&&!image_url&&!demo&&!p.penalty.owner) {
      if(references)pending.set(pair,{record_id,product_id});
      continue;
    }
    pending.delete(pair);
    seen.add(pair);
    links.push({record_id,product_id,title:title||null,image_url:image_url||null,
      ...(p.penalty.owner?{owner:true,...(p.penalty.listing?{listing:p.penalty.listing}:{})}:{}),
      ...(demo?{illustration:p.illustration}:{})});
  }
  for(const ref of pending.values())references.push(ref);
  return links;
}

const newestId=(a,b)=>String(b.id??'').localeCompare(String(a.id??''),'en',{numeric:true});
const auditRank=k=>k.audit==='approved'?3:k.audit==='pending'||k.audit==='effective'?2:1;
const newestKeyword=(a,b)=>auditRank(b)-auditRank(a)||b.updated_at-a.updated_at||newestId(a,b);

export const manualBrand=row=>row.source==='手工'||row.source==='manual';
const brandKey=row=>String(row.normalized||row.keyword||'').toLowerCase();
// The local brand library accepts both its null global region and the
// explicit wildcard. A missing field cannot establish a ticket's coverage.
export const globalBrand=row=>row.region===null||row.region==='*';
export const brandCountry=row=>globalBrand(row)?'global':
  typeof row.region==='string'&&/^[A-Z]{2}$/.test(row.region)?row.region:null;
export const brandStatus=row=>row.ignored?'ignored':brandCountry(row)?'active':null;
const hasBrandEvidence=row=>manualBrand(row)||row.occurrences>0;

// Coverage belongs to the library view, not to the evidence used for a
// product. Filtering to one country must not bring a covered term back.
function brandLibrary(brands,view,paginate) {
  const global=new Set(brands.filter(b=>!b.ignored&&globalBrand(b)&&hasBrandEvidence(b)).map(brandKey));
  const eligible=brands.filter(b=>(b.ignored||hasBrandEvidence(b)||(!b.source&&b.occurrences==null))&&
    (!brandCountry(b)||globalBrand(b)||!global.has(brandKey(b))));
  const counts=new Map();
  for(const b of eligible) {
    const region=brandCountry(b);
    if(region&&region!=='global')counts.set(region,(counts.get(region)||0)+1);
  }
  const regions=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a));
  const term=String(view.keyword||'').trim().slice(0,80).toLowerCase();
  const rows=eligible.filter(b=>(!['active','ignored'].includes(view.status)||view.status===brandStatus(b))&&
    (!view.region||view.region===brandCountry(b))&&has(term,[b.keyword,b.normalized]));
  const explicit=view.sort==='occurrences';
  const direction=explicit&&view.direction==='asc'?1:-1;
  rows.sort((a,b)=>{
    if(!explicit&&a.ignored!==b.ignored)return Number(a.ignored)-Number(b.ignored);
    const hits=((a.occurrences??0)-(b.occurrences??0))*direction;
    return hits||(!explicit&&b.updated_at-a.updated_at)||newestId(a,b);
  });
  return {...paginate(rows,view,50),regions,hasGlobal:eligible.some(row=>brandCountry(row)==='global')};
}

// No site field on a legacy local row means it belongs to this service. A
// provider explicitly reporting a missing site is a different situation.
export function keywordStatus(k) {
  if(k.app_tag===null)return {text:'归属缺失',tone:'',hint:'缺少站点归属，暂不生效。',active:false};
  if(k.audience==='self')return {text:'已生效',tone:'good',hint:'只对本人有效，无需审核。',active:true};
  if(k.audience==='service')return {text:'已生效',tone:'good',hint:'适用于此星轨服务的全部店铺，不会上传到外部平台。',active:true};
  if(k.audience!=='global')return {text:'—',tone:'',hint:'尚未取得生效范围。',active:false};
  if(k.audit==='approved')return {text:'已通过',tone:'good',active:true,
    hint:k.audit_by_username?'已全局生效，审核人 '+k.audit_by_username:'已全局生效。'};
  if(k.audit==='rejected')return {text:'已拒绝',tone:'danger',hint:k.audit_note||'审核未通过，暂不生效。',active:false};
  return {text:'待审核',tone:'warning',hint:'平台审核通过后，对所有人有效。',active:false};
}

// The local read-only client uses the same filters before applying its own
// documented page sizes. The website still selects one penalty tab at a time.
export function catalogView(data,view,{paginate=visibleRows,allPenalties=false}={}) {
  const term=String(view.keyword||'').trim().toLowerCase();
  if(view.page==='keywords') {
    const rows=data.keywords.filter(k=>(!view.audience||k.audience===view.audience||view.audience==='global'&&k.audience==='service')&&
      (!view.audit||(k.audience==='global'&&view.audit===k.audit))&&has(term,[k.keyword,k.created_by]));
    return paginate(rows.sort(newestKeyword),view,20);
  }
  if(view.page==='penalty-library')return brandLibrary(data.brands,view,paginate);
  // Keep the stored catalog and badge evidence intact. Only an explicit
  // request for a shelved site may show its own historical rows.
  const shelved=new Set(data.sites.filter(s=>s.shelved).map(s=>s.key));
  const history=shelved.has(view.shop);
  const included=s=>history?s.key===view.shop:!shelved.has(s.key);
  const sites=data.sites.filter(included);
  const all=view.tab==='all';
  const siteMap=new Map(sites.map(s=>[s.key,s]));
  const scoped=data.products.filter(p=>view.shop?p.key===view.shop:included(p));
  const matches=p=>has(term,[p.title,p.product_id,siteMap.get(p.key)?.remark]);
  if(all) {
    const rows=scoped.filter(p=>p.catalog && p.removed===(view.removed==='1') && matches(p));
    if(view.sort==='price')sortBy(rows,p=>p.min_price==null?null:Number(p.min_price),view);
    else sortBy(rows,p=>p.create_time||null,view.sort==='created'?view:{});
    return {...paginate(rows,view,20),...(history?{history:true}:{}),sites,synced:sites.filter(s=>s.completedAt).length,
      active:view.shop ? siteMap.get(view.shop)?.active ?? null :
        sites.some(s=>s.completedAt)?sites.reduce((n,s)=>n+(s.active||0),0):null,
      tooMany:sites.filter(s=>s.tooMany).length};
  }
  // Site limits apply to the entire page. The two pairs of counts intersect
  // each other. A level filter narrows the rows without changing the totals.
  const risks=scoped.filter(p=>p.risk);
  const byViolation=p=>Boolean(p.penalty)===(view.penalized==='1');
  const byRemoved=p=>view.include==='1'||p.removed===false;
  const filtered=allPenalties?risks:risks.filter(byViolation);
  const listed=risks.filter(byRemoved);
  const rows=filtered.filter(p=>byRemoved(p) && (!view.level||p.level===view.level) && matches(p));
  if(view.sort==='level')sortBy(rows,p=>weight[p.level],view);
  else sortBy(rows,p=>p.removed==null?null:Number(p.removed),{direction:'asc'});
  const totals=riskTotals(scoped,data.demoCheckedAt,view.shop?sites.filter(s=>s.key===view.shop):sites);
  return {...paginate(rows,view,20),...(history?{history:true}:{}),totals,
    counts:[listed.filter(p=>!p.penalty).length,listed.filter(p=>p.penalty).length,
      filtered.filter(p=>p.removed===false).length,filtered.length]};
}

export const keywordBatchSize=1000;
const keywordHeaders=new Set(['关键词','违规词','侵权词','词','keyword','keywords','word']);
const keywordIdentity=s=>s.trim().toLowerCase().replace(/\s+/gu,' ');
const separator=/[|｜,，;；\t]/;
function unquote(input) {
  const s=input.trim();
  return s.length>=2 && (s[0]==='"'||s[0]==="'") && s.at(-1)===s[0] ? s.slice(1,-1).trim() : s;
}

// These are two-field term lists. A quoted keyword can itself contain commas.
// Only leading separators are discarded from the reason.
function keywordFields(line) {
  const end=line.startsWith('"')||line.startsWith("'")?line.indexOf(line[0],1):-1;
  const split=end>0?end:line.search(separator);
  if(split<0)return [unquote(line),''];
  const term=end>0?line.slice(1,end).trim():unquote(line.slice(0,split));
  const rest=line.slice(split+1).trimStart().replace(/^[|｜,，;；\t]+/,'');
  return [term,unquote(rest)];
}

export function keywordDraft(text,reason='',existing=[]) {
  const seen=new Set(existing.map(item=>keywordIdentity(item.keyword)));
  const rows=[];
  let skipped=0,duplicates=0;
  const lines=text.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
  for(const [index,raw] of lines.entries()) {
    const line=raw.trim();
    if(!line)continue;
    if(line.startsWith('#')){skipped++;continue;}
    const [keyword,custom]=keywordFields(line);
    const identity=keywordIdentity(keyword);
    if(!keyword||index===0&&keywordHeaders.has(identity)){skipped++;continue;}
    if(seen.has(identity)){duplicates++;continue;}
    seen.add(identity);
    rows.push({keyword,violationReason:custom||reason.trim()});
  }
  return {rows,skipped,duplicates,batches:Math.ceil(rows.length/keywordBatchSize)};
}
export function parseKeywordRows(text,reason='',existing=[]) {
  return keywordDraft(text,reason,existing).rows;
}
export function decodeKeywordFile(buffer) {
  // Reject malformed byte sequences instead of importing a replacement
  // character. A failed read must not overwrite the current draft.
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(buffer);}
  catch {text=new TextDecoder('gbk',{fatal:true}).decode(buffer);}
  if(text.includes('\0'))throw new Error('无效的词库文本');
  return text;
}

// An explicit rejection is safe to show. A missing or contradictory receipt
// must stop the batch before another write is attempted.
function keywordReceipt(reply,part) {
  const incomplete=()=>{throw new Error('未收到完整的导入确认。');};
  const count=v=>typeof v==='string'&&/^\d+$/.test(v)?Number(v):v;
  const local=reply?.saved!==undefined || reply?.duplicates!==undefined;
  const saved=local?reply.saved:count(reply?.success_count);
  const duplicates=local?reply.duplicates:0;
  const failed=local?(reply.rejected?.length??0):count(reply?.failed_count??0);
  if(![saved,duplicates,failed].every(v=>Number.isSafeInteger(v)&&v>=0)||
    saved+duplicates+failed!==part.length)return incomplete();
  if(local && (reply.success_count!=null||reply.failed_count!=null||reply.failed_items!=null))return incomplete();
  const items=(local?reply.rejected:reply.failed_items)??[];
  if(!Array.isArray(items)||items.length>failed)return incomplete();
  const remaining=new Set(part.map(row=>row.keyword));
  const rejected=items.map(item=>{
    if(!remaining.delete(item?.keyword))return incomplete();
    return {keyword:item.keyword,reason:typeof item.reason==='string'&&item.reason.trim()?item.reason:'未能添加'};
  });
  return {saved,duplicates,failed,rejected};
}

export async function importPersonalKeywords(rows,request,progress,isCurrent) {
  const totals={saved:0,duplicates:0,failed:0,rejected:[]};
  for(let i=0;i<rows.length;i+=keywordBatchSize){
    if(!isCurrent())return;
    const part=rows.slice(i,i+keywordBatchSize);
    const reply=await request('keywords/import',{rows:part});
    const receipt=keywordReceipt(reply,part);
    totals.saved+=receipt.saved;
    totals.duplicates+=receipt.duplicates;
    totals.failed+=receipt.failed;
    totals.rejected.push(...receipt.rejected);
    progress(totals.saved,totals.duplicates,totals.failed);
  }
  return totals;
}
