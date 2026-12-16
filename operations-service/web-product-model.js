// Shared by the website's synthetic examples and the server's authenticated page queries.
// Counts are over the same site keys as the list. Unconfirmed state stays out of both live and removed counts.
const has=(text,fields)=>!text || fields.some(field=>String(field??'').toLowerCase().includes(text));
const weight={high:2,medium:1};
const unit=p=>p==='penalty-library'?'个':p==='keywords'?'条':'件';
const visibleRows=(rows,view,defaultSize)=>{
  const size=[20,50,100].includes(Number(view.size))?Number(view.size):defaultSize;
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
export function riskTotals(products) {
  const detected=products.filter(p=>p.detected_at>0);
  const risks=products.filter(p=>p.risk);
  const live=risks.filter(p=>p.removed===false);
  const removed=risks.filter(p=>p.removed===true);
  // A penalty can arrive before the first complete list. Unknown availability
  // alone cannot establish that the live and removed counts are both zero.
  const detectedState=detected.some(p=>typeof p.removed==='boolean');
  const known=live.length>0||removed.length>0||detectedState;
  return {live:known?live.length:null,penalized:known?live.filter(p=>p.penalty).length:null,
    removed:known?removed.length:null,detected:detected.length||null,
    onSale:detectedState?detected.filter(p=>p.removed===false).length:null,
    last:detected.reduce((n,p)=>Math.max(n,p.detected_at),0)||null};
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
  const id=product.penalty?.record_id;
  const record=index.get(id);
  if(!record||!shop.key||product.key!==shop.key||!product.product_id)return null;
  if(record.product_id!=null&&record.product_id!==''&&record.product_id!==product.product_id)return null;
  return id;
}
export function penaltyProductsFor(shop,products,{demo=false}={}) {
  const index=penaltyRecords(shop),seen=new Set(),links=[];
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
    if(!title&&!image_url&&!demo)continue;
    seen.add(pair);
    links.push({record_id,product_id,title:title||null,image_url:image_url||null,
      ...(demo?{illustration:p.illustration}:{})});
  }
  return links;
}

// The local read-only client uses the same filters before applying its own
// documented page sizes. The website still selects one penalty tab at a time.
export function catalogView(data,view,{paginate=visibleRows,allPenalties=false}={}) {
  const term=String(view.keyword||'').trim().toLowerCase();
  if(view.page==='keywords') {
    const rows=data.keywords.filter(k=>(!view.audience||k.audience===view.audience)&&
      (!view.audit||view.audit===k.audit)&&has(term,[k.keyword,k.created_by]));
    return paginate(rows,view,20);
  }
  if(view.page==='penalty-library') {
    const regions=[...new Set(data.brands.map(b=>b.region).filter(Boolean))];
    const rows=data.brands.filter(b=>(!view.status||(view.status==='ignored')===b.ignored)&&
      (!view.region||view.region===(b.region||'global'))&&has(term,[b.keyword]));
    if(view.sort==='occurrences')sortBy(rows,b=>b.occurrences,view,view.direction==='asc');
    return {...paginate(rows,view,50),regions};
  }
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
  const totals=riskTotals(scoped);
  if(data.demoCheckedAt && scoped.length && totals.detected===null) {
    totals.detected=0;
    totals.last=data.demoCheckedAt;
  }
  return {...paginate(rows,view,20),...(history?{history:true}:{}),totals,
    counts:[listed.filter(p=>!p.penalty).length,listed.filter(p=>p.penalty).length,
      filtered.filter(p=>p.removed===false).length,filtered.length]};
}

// The website also accepts a full-width vertical line. The first separator
// ends the keyword. Subsequent punctuation belongs to the reason.
export function parseKeywordRows(text,reason='',existing=[]) {
  const seen=new Set(existing.map(item=>item.keyword.toLowerCase()));
  const rows=[];
  for(const raw of text.split(/\r\n?|\n/)) {
    const line=raw.trim(),split=line.search(/[｜,]/);
    const keyword=split>=0?line.slice(0,split).trim():line;
    if(!keyword||seen.has(keyword.toLowerCase()))continue;
    seen.add(keyword.toLowerCase());
    const custom=split>0?line.slice(split+1).trim():'';
    rows.push({keyword,violationReason:custom||reason.trim()});
  }
  return rows;
}

export const keywordBatchSize=1000;
export async function importPersonalKeywords(rows,request,progress,isCurrent) {
  let saved=0,duplicates=0;
  for(let i=0;i<rows.length;i+=keywordBatchSize){
    if(!isCurrent())return;
    const part=rows.slice(i,i+keywordBatchSize);
    const reply=await request('keywords/import',{rows:part});
    if(!Number.isSafeInteger(reply?.saved)||reply.saved<0||!Number.isSafeInteger(reply?.duplicates)||
        reply.duplicates<0||reply.saved+reply.duplicates!==part.length)throw new Error('未收到完整的导入确认。');
    saved+=reply.saved;
    duplicates+=reply.duplicates;
    progress(saved,duplicates);
  }
}
