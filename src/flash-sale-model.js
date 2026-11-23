export const FLASH_PAGE_SIZE=1000;
export const FLASH_GROUP_SIZE=70;
export const FLASH_MAX_GROUP_SIZE=2000;

export function previewFlashPrices(product,config,region){
  if(!Array.isArray(product.skus))return [];
  const prices=product.skus.map(sku=>{
    const value=sku.sale_price_range?.lowest_price_value;
    return value==null||String(value).trim()===''?NaN:Number(value);
  });
  // The original uses the first SKU when several share the lowest price.
  const lowestIndex=prices.reduce((lowest,value,index)=>Number.isFinite(value)&&(lowest===-1||value<prices[lowest])?index:lowest,-1);
  return product.skus.map((sku,index)=>{
    const original=prices[index],lowest=index===lowestIndex;
    if(!Number.isFinite(original)||original<=0)return {sku,lowest,price:null};
    const override=config.skuOverrides?.[product.id]?.[sku.sku_id];
    const mode=override?.price?.mode??config.mode;
    const discount=mode==='discount';
    const value=override?.price?.value??(discount?(lowest?config.lowestSkuDiscount:config.otherSkuDiscount):
      (lowest?config.lowestSkuReduction:config.otherSkuReduction));
    if(value==null||String(value).trim()===''||!Number.isFinite(Number(value)))return {sku,lowest,price:null};
    const cents=100*(discount?original*(1-value/100):mode==='fixed_price'?Number(value):original-value);
    const tolerance=mode==='price_cut'?Math.max(1,Math.abs(cents),Math.abs(100*original),Math.abs(100*value)):Math.max(1,Math.abs(cents));
    const rounded=Math.ceil(cents-(override?.price?Number.EPSILON*tolerance:0))/100;
    const formatted=rounded.toFixed(rounded.toFixed(0).length>3||region==='JP'?0:2);
    const price=override?.price?(Number(formatted)>0&&Number(formatted)<original?formatted:null):Number(formatted)<=0?'0.01':formatted;
    const limitTotal=Number(override?.limitTotal??config.limitTotal??0);
    const discountValue=override?.price?(discount?value:Number(((1-Number(price)/original)*100).toFixed(6))):
      (lowest?config.lowestSkuDiscount:config.otherSkuDiscount);
    return {sku,lowest,price,limitTotal,discountValue};
  });
}

export function buildFlashSaleProducts(products,config,region){
  return products.map(product=>{
    const prices=previewFlashPrices(product,config,region);
    if(!prices.length)throw new Error(`商品 ${product.id} 缺少 SKU 数据，请刷新商品后重试。`);
    return {product_id:product.id,flash_sale_price:'0',skus:prices.map(({sku,price,discountValue,limitTotal})=>{
      if(price===null)throw new Error(`商品 ${product.id} 的 SKU ${sku.sku_id} 秒杀价无效，请检查商品价格及设置。`);
      return {sku_id:String(sku.sku_id),product_id:product.id,sku_name:sku.sku_name,inventory_quantity:sku.inventory_quantity,
        sale_price_range:sku.sale_price_range,product_name:product.name,in_promotion:true,product_status:product.status,
        unavailableInfo:{},priceDiscountValue:String(discountValue),fixed_price_value:price,flash_sale_price:price,
        ...(limitTotal?{total_purchase_limit:{limit_dimension:100,purchase_max_quantity:limitTotal}}:{})};
    })};
  });
}

function storeClock(zone){
  if(!zone)throw new Error('未获取到店铺时区，请刷新商家后台后重新读取。');
  try{
    return new Intl.DateTimeFormat('en-GB',{timeZone:decodeURIComponent(zone),year:'numeric',month:'2-digit',day:'2-digit',
      hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  }catch{throw new Error('店铺时区无效，请刷新商家后台后重新读取。');}
}
function wallTime(clock,seconds){
  const parts=Object.fromEntries(clock.formatToParts(new Date(seconds*1000)).map(part=>[part.type,part.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}
function parseStoreTime(clock,value,now){
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value??''))throw new Error('活动时间无效，请重新选择起止时间。');
  const text=`${value}:00`,naive=Date.parse(`${text}Z`)/1000;
  if(!Number.isFinite(naive))throw new Error('活动时间无效，请重新选择起止时间。');
  const offset=seconds=>Date.parse(`${wallTime(clock,seconds)}Z`)/1000-seconds;
  for(const probe of [now,naive-86400,naive+86400]){
    const candidate=naive-offset(probe);
    if(wallTime(clock,candidate)===text)return candidate;
  }
  throw new Error('活动时间在店铺时区中无效，请重新选择起止时间。');
}

export function flashSaleSchedule(config,zone,now=Math.floor(Date.now()/1000)){
  const clock=storeClock(zone);
  const label=seconds=>wallTime(clock,seconds).slice(0,16).replace('T',' ');
  if(config.timeType==='hours'){
    const duration=Math.round(Number(config.hours)*3600),count=Number(config.extensionCount);
    if(!Number.isSafeInteger(duration)||duration<720||!Number.isInteger(count)||count<0||count>48)throw new Error('活动时长或顺延次数无效。');
    return Array.from({length:1+count},(_,index)=>{
      const start=now+600+index*duration,end=start+duration-60;
      return {start,end,label:label(start),endLabel:label(end)};
    });
  }
  const chosen=parseStoreTime(clock,config.start,now),end=parseStoreTime(clock,config.end,now);
  const start=chosen<now?now+60:chosen;
  if(end<=start)throw new Error('结束时间应晚于开始时间。');
  const schedule=[];
  for(let cursor=start;cursor<end;cursor+=259200){
    const boundary=cursor+259200,finish=boundary<end?boundary-60:end;
    schedule.push({start:cursor,end:finish,label:label(cursor),endLabel:label(finish)});
  }
  return schedule;
}
