export const FLASH_SKU_PAGE_SIZE=20;
export const FLASH_SKU_MODES=[['discount','折扣 % OFF'],['price_cut','立减金额'],['fixed_price','指定秒杀价']];
const number=value=>value==null||value===''?undefined:Number(value);
const productId=product=>String(product.id??product.product_id);

export function flashSkuEntries(products){
  return products.flatMap(product=>(Array.isArray(product.skus)?product.skus:[]).filter(sku=>sku?.sku_id!==undefined&&sku?.sku_id!==null&&String(sku.sku_id)!=='').map(sku=>({
    product,sku,productId:productId(product),skuId:String(sku.sku_id),key:JSON.stringify([productId(product),String(sku.sku_id)])
  })));
}
export function flashSkuPage(entries,page=1){
  const pageCount=Math.max(1,Math.ceil(entries.length/FLASH_SKU_PAGE_SIZE));
  page=Math.min(pageCount,Math.max(1,Number(page)||1));
  return {page,pageCount,entries:entries.slice((page-1)*FLASH_SKU_PAGE_SIZE,page*FLASH_SKU_PAGE_SIZE)};
}
export function resolveFlashSkuSetting(product,sku,config,discount=false){
  const skus=product.skus??[];
  let lowest=skus[0],minimum=Infinity;
  for(const candidate of skus){
    const price=parseFloat(candidate.sale_price_range?.lowest_price_value||'0');
    if(Number.isNaN(price)){
      lowest=[...skus].sort((a,b)=>parseFloat(a.sale_price_range?.lowest_price_value||'0')-parseFloat(b.sale_price_range?.lowest_price_value||'0'))[0];
      break;
    }
    if(price<minimum){minimum=price;lowest=candidate;}
  }
  const isLowestSku=sku.sku_id===lowest?.sku_id;
  const override=config.skuOverrides?.[productId(product)]?.[String(sku.sku_id)];
  const globalMode=discount?'discount':config.mode;
  const inherited=globalMode==='discount'?(isLowestSku?config.lowestSkuDiscount:config.otherSkuDiscount):(isLowestSku?config.lowestSkuReduction:config.otherSkuReduction);
  return {mode:override?.price?.mode||(globalMode==='discount'?'discount':'price_cut'),
    value:override?.price?override.price.value:number(inherited),limitTotal:override?.limitTotal??number(config.limitTotal),
    isLowestSku,customized:override?.price!==undefined||override?.limitTotal!==undefined};
}
export function validFlashSkuValue(mode,value){
  return Number.isFinite(value)&&(mode==='discount'?value>=1&&value<=89:mode==='fixed_price'?value>0:mode==='price_cut'&&value>=0);
}
export function flashSkuPrice(product,sku,config,discount=false,region){
  const setting=resolveFlashSkuSetting(product,sku,config,discount);
  const raw=sku.sale_price_range?.lowest_price_value;
  const original=typeof raw==='number'||typeof raw==='string'&&raw.trim()?Number(raw):NaN;
  if(discount){
    if(setting.mode!=='discount'||!validFlashSkuValue('discount',setting.value)||!Number.isFinite(original)||original<=0)return 'NaN';
    const amount=original*((100-setting.value)/100);
    return (Math.round((amount+Number.EPSILON*Math.max(1,amount))*100)/100).toFixed(2);
  }
  const parsed=parseFloat(raw||'0');
  const amount=setting.mode==='fixed_price'?setting.value:setting.mode==='discount'?parsed*(1-setting.value/100):parsed-setting.value;
  const cents=amount*100;
  const tolerance=setting.mode==='price_cut'?Math.max(1,Math.abs(cents),Math.abs(100*parsed),Math.abs(100*setting.value)):Math.max(1,Math.abs(cents));
  const explicit=!!config.skuOverrides?.[productId(product)]?.[String(sku.sku_id)]?.price;
  const rounded=Math.ceil(explicit?cents-Number.EPSILON*tolerance:cents)/100;
  const price=rounded.toFixed(rounded.toFixed(0).length>3||region==='JP'?0:2);
  return !explicit&&parseFloat(price)<=0?'0.01':price;
}
export function updateFlashSkuEntries(overrides,entries,transform){
  const next={...overrides},copied=new Set();
  for(const entry of entries){
    if(!copied.has(entry.productId)){next[entry.productId]={...next[entry.productId]};copied.add(entry.productId);}
    const value=transform(next[entry.productId][entry.skuId]??{},entry);
    if(value&&Object.keys(value).length)next[entry.productId][entry.skuId]=value;
    else delete next[entry.productId][entry.skuId];
  }
  for(const id of copied)if(!Object.keys(next[id]).length)delete next[id];
  return next;
}
export function editFlashSkuEntry(config,entry,field,value,discount=false){
  const resolved=resolveFlashSkuSetting(entry.product,entry.sku,config,discount);
  const mode=discount?'discount':resolved.mode;
  const skuOverrides=updateFlashSkuEntries(config.skuOverrides,[entry],previous=>{
    if(field==='reset')return undefined;
    if(field==='mode')return {...previous,price:{mode:value,value:value===mode?resolved.value:undefined}};
    if(field==='price')return {...previous,price:{mode,value:number(value)}};
    if(field==='limit')return {...previous,limitTotal:number(value)??0};
    return previous;
  });
  return {...config,skuOverrides};
}
export function applyFlashSkuChanges(config,entries,{mode='discount',value,limitTotal,reset=false,discount=false,region}={}){
  if(!reset){
    if(value===undefined&&limitTotal===undefined)throw new Error('请填写优惠数值或总限购量。');
    if(value!==undefined&&(!validFlashSkuValue(mode,value)||discount&&mode!=='discount'))throw new Error('批量优惠数值无效。');
    if(limitTotal!==undefined&&(!Number.isInteger(limitTotal)||limitTotal<0||limitTotal>999))throw new Error('总限购量请输入 0 到 999 的整数。');
    if(value!==undefined&&!discount)for(const entry of entries){
      // The source validates only the proposed price entries, not unrelated existing overrides.
      const proposed={...config,skuOverrides:{[entry.productId]:{[entry.skuId]:{price:{mode,value}}}}};
      const raw=entry.sku.sale_price_range?.lowest_price_value;
      const original=typeof raw==='number'||typeof raw==='string'&&raw.trim()?Number(raw):NaN;
      if(!Number.isFinite(original)||original<=0)throw new Error(`SKU ${entry.skuId} 原价无效，请刷新商品后重试。`);
      const price=Number(flashSkuPrice(entry.product,entry.sku,proposed,false,region));
      if(!Number.isFinite(price)||price<=0||price>=original)throw new Error(`SKU ${entry.skuId} 的秒杀价取整后须大于 0 且低于原价。`);
    }
  }
  return {...config,skuOverrides:updateFlashSkuEntries(config.skuOverrides,entries,previous=>reset?undefined:{...previous,
    ...(value!==undefined?{price:{mode,value}}:{}),...(limitTotal!==undefined?{limitTotal}:{})})};
}
