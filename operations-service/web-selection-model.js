import {validQuote} from './web-selection-source-model.js';
import {csvCell} from './web-export.js';
import {categoryMenus} from './web-selection-menus.js';
import {hasSelectionPath} from './web-selection-tree.js';

export const currencies=Object.freeze({US:'USD',JP:'JPY',TH:'THB',SG:'SGD',MY:'MYR',PH:'PHP',VN:'VND',MX:'MXN',GB:'GBP'});
const flags=['brand','officialStore','ip','food','drug','powered','liquidCosmetic'];
const count=n=>Number.isSafeInteger(n)&&n>=0;
const amount=n=>Number.isFinite(n)&&n>=0;
const text=v=>typeof v==='string'&&!!v.trim();
const invalid=()=>{throw new Error('选品结果不完整，请重新查询。');};

export function selectionReading(result,site){
  const owner=result?.owner===true;
  if(typeof site!=='string'||!Object.hasOwn(currencies,site)||!owner&&result?.sample!==true||result.site!==site||!Array.isArray(result.items))invalid();
  const ids=new Set(),rows=[];
  for(const r of result.items){
    if(!r||r.site!==site||typeof r.id!=='string'||!(owner?/^[a-zA-Z0-9_-]+$/:/^demo-\d{2}$/).test(r.id)||ids.has(r.id)||
      !text(r.shop)||!text(r.title)||!amount(r.price)||!count(r.sales))continue;
    ids.add(r.id);
    const item={...r,...(owner?{owner:true}:{})};
    for(const key of ['previous','comments'])if(!count(item[key]))item[key]=null;
    if(!amount(item.yuan))item.yuan=null;
    if(!amount(item.rating)||item.rating>5)item.rating=null;
    if(!count(item.illustration)||item.illustration>7)item.illustration=null;
    if(!Array.isArray(item.category)||!hasSelectionPath(categoryMenus.get(site),item.category))item.category=null;
    if(!Array.isArray(item.exclusions)||!item.exclusions.every(f=>flags.includes(f)))item.exclusions=null;
    if(!validQuote(item))item.quote=item.supply=null;
    if(!count(item.revision)||typeof item.marked!=='boolean')item.marked=null;
    rows.push({...item,growth:recentGrowth(item)});
  }
  return {rows,skipped:result.items.length-rows.length};
}
export function selectionRows(result,site){
  return selectionReading(result,site).rows;
}

export function selectionSheet(items,site){
  const rows=[['星轨样表 · 选品','商品 ID','商品标题','店铺','类目','币种','售价','折合人民币','销量','涨量','评分','评价数','收藏','国内同款数','进价中位数（元）','利润（元）','利润率（%）']];
  for(const item of items){
    if(item.site!==site)invalid();
    if(item.owner&&rows.length===1){
      rows[0][0]='星轨选品 · 自备清单';
      rows[0].splice(13,0,'总成本（元）');
    }
    const q=item.quote,profit=q??(item.owner?item.estimate:null);
    rows.push([site,item.id,item.title,item.shop,item.category?.join(' / '),currencies[site],item.price,
      item.yuan,item.sales,item.growth,item.rating,item.comments,item.marked==null?'':item.marked?'是':'否',
      ...(item.owner?[item.cost==null?'':item.cost/100]:[]),q?.count,
      q?.medianTwice==null?'':q.medianTwice/200,profit?.profit==null?'':profit.profit/100,profit?.marginBps==null?'':profit.marginBps/100]);
  }
  return new Blob(['\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'});
}
export function recentGrowth(row){
  return count(row.sales)&&count(row.previous)?row.sales-row.previous:null;
}
// The screening flags are supplied evidence. No title model or IP catalogue
// is simulated. Unknown flags and a missing comparison never establish a hit.
export function whiteLabel(row){
  return Array.isArray(row.exclusions)&&!row.exclusions.length&&text(row.title)&&!row.title.includes('Official')&&
    count(row.sales)&&row.sales>=10&&row.sales<=3000&&
    (row.rating===0||amount(row.rating)&&row.rating>=4.2&&row.rating<=5)&&recentGrowth(row)>0;
}
export function checkedFavorite(result,input){
  if(result?.sample!==true&&result?.owner!==true||result.site!==input.site||result.id!==input.id||
    result.marked!==input.marked||result.revision!==input.revision+1)
    throw new Error('收藏结果待核对，请重新查询。');
  return {revision:result.revision,marked:result.marked};
}

export function selectionFilter(fields,category){
  const filter={category};
  for(const key of ['keyword','shop'])filter[key]=(fields[key]||'').trim().toLowerCase();
  for(const [group,label] of [['Price','价格'],['Sales','销量']]){
    for(const edge of ['min','max']){
      const key=edge+group,value=(fields[key]||'').trim();
      if(!value)continue;
      const decimal=group==='Price';
      if(!(decimal?/^(?:\d+\.?\d*|\.\d+)$/:/^\d+$/).test(value)||Number(value)>Number.MAX_SAFE_INTEGER)
        throw Object.assign(new Error(label+(decimal?'请填写非负数字。':'请填写非负整数。')),{key});
      filter[key]=Number(value);
    }
    if(filter['min'+group]>filter['max'+group])
      throw Object.assign(new Error('最低'+label+'不能高于最高'+label+'。'),{key:'max'+group});
  }
  return filter;
}

export function selectionPage(rows,filter,{key,descending,size,page,white,favorite,stock}){
  const results=rows.filter(row=>
    (!filter.keyword||row.title.toLowerCase().includes(filter.keyword))&&
    (!filter.shop||row.shop.toLowerCase().includes(filter.shop))&&
    (!filter.category||filter.category(row.category))&&
    !(row.sales<filter.minSales||row.sales>filter.maxSales||row.price<filter.minPrice||row.price>filter.maxPrice)&&
    (!favorite||row.marked)&&(!white||whiteLabel(row))&&(!stock||row.supply==='available'));
  if(['price','sales','growth','rating','comments'].includes(key))results.sort((a,b)=>{
    const l=a[key],r=b[key];
    if(l==null||r==null)return Number(l==null)-Number(r==null);
    return (descending?r-l:l-r);
  });
  const total=results.length,pages=Math.max(1,Math.ceil(total/size));
  const index=Math.min(pages,Math.max(page,1)),start=(index-1)*size;
  return {index,pages,total,results,items:results.slice(start,start+size)};
}

export const priceText=row=>currencies[row.site]+' '+row.price.toLocaleString('zh-CN',{maximumFractionDigits:2});
export const yuanText=value=>value==null?'—':'¥'+value.toLocaleString('zh-CN',{maximumFractionDigits:2});
