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
function sortBy(rows,key,view) {
  const direction=view.direction==='asc'?1:-1;
  return rows.sort((a,b)=>{
    const x=key(a),y=key(b);
    if(x==null||y==null)return Number(x==null)-Number(y==null);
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

export function catalogView(data,view) {
  const term=String(view.keyword||'').trim().toLowerCase();
  if(view.page==='keywords') {
    const rows=data.keywords.filter(k=>(!view.audience||k.audience===view.audience)&&
      (!view.audit||view.audit===k.audit)&&has(term,[k.keyword,k.created_by]));
    return visibleRows(rows,view,20);
  }
  if(view.page==='penalty-library') {
    const regions=[...new Set(data.brands.map(b=>b.region).filter(Boolean))];
    const rows=data.brands.filter(b=>(!view.status||(view.status==='ignored')===b.ignored)&&
      (!view.region||view.region===(b.region||'global'))&&has(term,[b.keyword]));
    if(view.sort==='occurrences')sortBy(rows,b=>b.occurrences,view);
    return {...visibleRows(rows,view,50),regions};
  }
  const {products,sites}=data;
  const all=view.tab==='all';
  const siteMap=new Map(sites.map(s=>[s.key,s]));
  const match=products.filter(p=>(!view.shop||p.key===view.shop)&&
    has(term,[p.title,p.product_id,siteMap.get(p.key)?.remark]));
  if(all) {
    const rows=match.filter(p=>p.catalog && p.removed===(view.removed==='1'));
    if(view.sort==='price')sortBy(rows,p=>p.min_price==null?null:Number(p.min_price),view);
    else if(view.sort==='created')sortBy(rows,p=>p.create_time||null,view);
    return {...visibleRows(rows,view,20),sites,synced:sites.filter(s=>s.completedAt).length,
      active:sites.some(s=>s.completedAt)?sites.reduce((n,s)=>n+(s.active||0),0):null,
      tooMany:sites.filter(s=>s.tooMany).length};
  }
  const risks=match.filter(p=>p.risk && (!view.level||p.level===view.level));
  const byViolation=p=>Boolean(p.penalty)===(view.penalized==='1');
  const byRemoved=p=>view.include==='1'||p.removed===false;
  const filtered=risks.filter(byViolation);
  const listed=risks.filter(byRemoved);
  const rows=filtered.filter(byRemoved);
  sortBy(rows,p=>weight[p.level],view);
  return {...visibleRows(rows,view,20),totals:riskTotals(products),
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
