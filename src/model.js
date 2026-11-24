export function formatMetric(value,label,compact=true){
  if(value==null||value==='')return '-';
  if(typeof value==='object'&&'amount_formatted' in value)return String(value.amount_formatted);
  if(label.includes('率')&&!Number.isNaN(parseFloat(value)))return (100*parseFloat(value)).toFixed(2)+'%';
  if(compact&&typeof value==='number')return value>=1e6?(value/1e6).toFixed(2)+'M':value>=1e3?(value/1e3).toFixed(2)+'K':value.toLocaleString();
  return String(value);
}
export function metricNumber(value){
  if(value==null||value==='')return null;
  const raw=typeof value==='object'?value.amount:value;
  if(raw==null||typeof raw==='boolean'||typeof raw==='string'&&!raw.trim())return null;
  const number=Number(raw);return Number.isFinite(number)?number:null;
}
// Original EXPOSURE_FIELD_MAPPING: project/components/utils__chance__bCu0e.js:20.
export const exposureMapping={exposureCount:'impression_cnt',viewCount:'pv',salesCount:'unit_sold_cnt',videoExposureCount:'video_listing_impression_cnt',videoViewCount:'video_pv',videoUniqueViewCount:'video_uv',videoCustomerCount:'video_buyer_cnt',videoOrderCount:'video_order_cnt',videoClickRate:'video_ctr',videoConversionRate:'video_cvr',videoGMV:'video_gmv',videoSalesCount:'video_unit_sold_cnt',cardExposureCount:'product_card_listing_impression_cnt',cardViewCount:'product_card_pv',cardUniqueViewCount:'product_card_uv',cardCustomerCount:'product_card_buyer_cnt',cardClickRate:'product_card_ctr',cardConversionRate:'product_card_cvr',cardGMV:'product_card_gmv',cardSalesCount:'product_card_unit_sold_cnt'};
const rateFields=new Set(['videoClickRate','videoConversionRate','cardClickRate','cardConversionRate']);
const normalizedProductTitle=product=>String(product.title||'').trim();
function duplicateProductTitles(products){
  const counts=new Map();
  for(const product of products){
    const title=normalizedProductTitle(product);
    if(title)counts.set(title,(counts.get(title)||0)+1);
  }
  return counts;
}
export function countDuplicateProducts(products){
  let count=0;
  for(const occurrences of duplicateProductTitles(products).values())if(occurrences>1)count+=occurrences;
  return count;
}
export function filterProducts(products,filters={},now=Date.now()){
  const search=String(filters.keyword||'').trim(),keyword=search.toLowerCase();
  const categories=new Set((filters.categoryIds||[filters.categoryId].filter(Boolean)).map(String));
  const days=Number(filters.days),updateDays=Number(filters.updateDays);
  const age=value=>Math.ceil(Math.abs(now-value*1000)/86400000);
  const filtered=products.filter(p=>{
    if(keyword&&!String(p.title||'').toLowerCase().includes(keyword)&&String(p.id)!==search)return false;
    if(categories.size&&!categories.has(String(p.categoryId??'').trim()))return false;
    if(days&&age(p.create_time)<days)return false;
    if(updateDays&&(!p.update_time||age(p.update_time)<updateDays))return false;
    for(const condition of filters.exposure||[]){
      const threshold=metricNumber(condition.value);
      if(threshold===null)continue;
      const key=exposureMapping[condition.key];if(!key)return false;
      let value=metricNumber(p.gmvInfos?.stats?.[key]);
      if(value===null)return false;
      if(rateFields.has(condition.key))value=Number((100*value).toFixed(2));
      const operator=typeof condition.operator==='string'&&condition.operator?condition.operator:'lt';
      if(!['lt','gt','eq'].includes(operator))return false;
      if(operator==='lt'&&!(value<threshold)||operator==='gt'&&!(value>threshold)||operator==='eq'&&value!==threshold)return false;
    }
    return true;
  });
  if(!filters.duplicateTitleOnly)return filtered;
  const counts=duplicateProductTitles(filtered);
  return filtered.filter(p=>counts.get(normalizedProductTitle(p))>1)
    .sort((a,b)=>normalizedProductTitle(a).localeCompare(normalizedProductTitle(b)));
}
export function sortProducts(products,sort={}){
  if(!sort.key)return products;
  const value=product=>{
    if(sort.key==='stock')return metricNumber(product.stock)??0;
    if(sort.key==='product')return metricNumber(product.update_time)??0;
    // The original column sorter treats missing metrics as zero while their cells remain blank.
    const metric=product.gmvInfos?.stats?.[sort.key];
    const parsed=typeof metric==='object'?parseFloat(metric?.amount):parseFloat(metric);
    return Number.isFinite(parsed)?parsed:0;
  };
  const direction=sort.direction==='desc'?-1:1;
  return [...products].sort((a,b)=>(value(a)-value(b))*direction);
}
export function selectTitleOptimizeDefaultCandidates(products,now=Date.now()){
  const week=7*86400000;
  return products.filter(product=>{
    const updatedAt=1000*Number(product.update_time);
    const exposure=product.gmvInfos?.stats?.impression_cnt;
    if(!Number.isFinite(updatedAt)||updatedAt<=0||now-updatedAt<week||exposure==null||exposure==='')return false;
    const count=Number(typeof exposure==='string'?exposure.replaceAll(',','').trim():exposure);
    return Number.isFinite(count)&&count<=5;
  });
}
export function selectMetric(current,key,checked,minimum=4){
  const next=checked?[...new Set([...current,key])]:current.filter(item=>item!==key);
  if(next.length<minimum)throw new Error('至少需要选择 '+minimum+' 个字段');return next;
}
