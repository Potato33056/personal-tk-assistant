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
export function filterProducts(products,filters={},now=Date.now()){
  const filtered=products.filter(p=>{
    const keyword=String(filters.keyword||'').trim().toLocaleLowerCase();
    if(keyword&&!String(p.title||'').toLocaleLowerCase().includes(keyword)&&String(p.id)!==String(filters.keyword||'').trim())return false;
    const categories=filters.categoryIds||[filters.categoryId].filter(Boolean);
    if(categories.length&&!categories.map(String).includes(String(p.categoryId)))return false;
    const age=value=>Math.ceil(Math.abs(now-value*1000)/86400000);
    if(Number(filters.days)&&age(p.create_time)<Number(filters.days))return false;
    if(Number(filters.updateDays)&&(!p.update_time||age(p.update_time)<Number(filters.updateDays)))return false;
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
  const counts=new Map();for(const p of filtered){const title=String(p.title||'').trim();if(title)counts.set(title,(counts.get(title)||0)+1);}
  return filtered.filter(p=>(counts.get(String(p.title||'').trim())||0)>1).sort((a,b)=>String(a.title||'').trim().localeCompare(String(b.title||'').trim()));
}
export function sortProducts(products,sort={}){
  if(!sort.key)return products;
  const value=p=>sort.key==='stock'?metricNumber(p.stock):sort.key==='product'?metricNumber(p.update_time):metricNumber(p.gmvInfos?.stats?.[sort.key]);
  return [...products].sort((a,b)=>{const av=value(a),bv=value(b);if(av===null)return bv===null?0:1;if(bv===null)return -1;return(av-bv)*(sort.direction==='desc'?-1:1);});
}
export function selectMetric(current,key,checked,minimum=4){
  const next=checked?[...new Set([...current,key])]:current.filter(item=>item!==key);
  if(next.length<minimum)throw new Error('至少需要选择 '+minimum+' 个字段');return next;
}
