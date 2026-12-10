export const FLASH_PAGE_SIZE=1000;
export const FLASH_GROUP_SIZE=70;
export const FLASH_MAX_GROUP_SIZE=2000;
export const DISCOUNT_GROUP_SIZE=1000;

export function filterFlashSaleProducts(products,{productIds='',keyword='',excluded=new Set(),promotionTypes=[],showExcluded=false,sort=''}={}){
  const ids=new Set(String(productIds).split(',').map(value=>value.trim()).filter(Boolean));
  const term=String(keyword).trim();
  const lowered=term.toLocaleLowerCase();
  const types=new Set(promotionTypes);
  const price=product=>Number.parseFloat(product.priceRange?.lowest_price_value);
  const rows=products.filter(product=>{
    const skus=product.skus??[];
    if(ids.size&&!ids.has(product.id)&&!skus.some(sku=>ids.has(String(sku.sku_id).trim())))return false;
    if(term&&!String(product.name??'').toLocaleLowerCase().includes(lowered)&&!skus.some(sku=>String(sku.sku_name??'').trim()===term))return false;
    return (excluded.has(product.id)||product.activityTypes?.some(type=>types.has(type))===true)===showExcluded;
  });
  if(sort)rows.sort((left,right)=>{
    const a=price(left),b=price(right);
    if(!Number.isFinite(a))return Number.isFinite(b)?1:0;
    if(!Number.isFinite(b))return -1;
    return sort==='asc'?a-b:b-a;
  });
  return rows;
}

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
    const value=override?.price?override.price.value:(discount?(lowest?config.lowestSkuDiscount:config.otherSkuDiscount):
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
  validatePresentSkuOverrides(products,config);
  const limitUser=Math.max(0,Math.floor(Number(config.limitUser)||0));
  return products.map(product=>{
    const prices=previewFlashPrices(product,config,region);
    if(!prices.length)throw new Error(`商品 ${product.id} 缺少 SKU 数据，请刷新商品后重试。`);
    return {product_id:product.id,flash_sale_price:'0',skus:prices.map(({sku,price,discountValue,limitTotal})=>{
      if(price===null)throw new Error(`商品 ${product.id} 的 SKU ${sku.sku_id} 秒杀价无效，请检查商品价格及设置。`);
      return {sku_id:String(sku.sku_id),product_id:product.id,sku_name:sku.sku_name,inventory_quantity:sku.inventory_quantity,
        sale_price_range:sku.sale_price_range,product_name:product.name,in_promotion:true,product_status:product.status,
        unavailableInfo:{},priceDiscountValue:String(discountValue),fixed_price_value:price,flash_sale_price:price,
        ...(limitTotal?{total_purchase_limit:{limit_dimension:100,purchase_max_quantity:limitTotal}}:{}),
        ...(limitUser?{user_purchase_limit:{limit_dimension:1,purchase_max_quantity:limitUser}}:{})};
    })};
  });
}

function validatePresentSkuOverrides(products,config,discount=false){
  for(const product of products){
    const overrides=config.skuOverrides?.[product.id];
    if(discount){
      if(overrides===undefined)continue;
      if(!overrides||typeof overrides!=='object'||Array.isArray(overrides))throw new Error(`商品 ${product.id} 的 SKU 设置无效。`);
    }else if(!overrides)continue;
    const ids=new Set((Array.isArray(product.skus)?product.skus:[]).map(sku=>String(sku?.sku_id)));
    for(const [id,settings] of Object.entries(overrides)){
      if(!ids.has(id))throw new Error(`商品 ${product.id} 的 SKU ${id} 已不在当前商品快照中，请重新设置 SKU。`);
      const name=`商品 ${product.id} 的 SKU ${id}`;
      if(!settings||typeof settings!=='object'||discount&&Array.isArray(settings))throw new Error(`${name} 设置无效。`);
      if(settings.limitTotal!==undefined&&(!Number.isInteger(settings.limitTotal)||settings.limitTotal<0||settings.limitTotal>999))throw new Error(`${name} 总限购量须为 0 到 999 的整数。`);
      if(settings.price===undefined)continue;
      const {mode,value}=settings.price??{};
      if(!(discount?mode==='discount':['discount','price_cut','fixed_price'].includes(mode))||!Number.isFinite(value))throw new Error(`${name} 价格设置无效，请填写有效数值。`);
      if(mode==='discount'&&(value<1||value>89))throw new Error(`${name} 折扣须为 1% 到 89% OFF。`);
      if(value<0||mode==='fixed_price'&&value===0)throw new Error(`${name} ${mode==='fixed_price'?'优惠价须大于 0':'立减金额不能小于 0'}。`);
    }
  }
}

export function previewDiscountPrices(product,config){
  const overrides=config.skuOverrides?.[product.id];
  return previewFlashPrices(product,{...config,mode:'discount'}).map(row=>{
    const original=Number(row.sku.sale_price_range?.lowest_price_value);
    const override=overrides?.[row.sku.sku_id]?.price;
    const rate=Number(override?override.value:row.lowest?config.lowestSkuDiscount:config.otherSkuDiscount);
    if(!(original>0&&Number.isFinite(original)&&rate>=1&&rate<=89)||override&&override.mode!=='discount')return {...row,price:null};
    const amount=original*((100-rate)/100);
    return {...row,price:(Math.round((amount+Number.EPSILON*Math.max(1,amount))*100)/100).toFixed(2)};
  });
}

export function buildDiscountProducts(products,config){
  const rate=value=>{
    // HTML form drafts are strings; Aurora's InputNumber supplies the same numeric value.
    const number=Number(value);
    if(!Number.isFinite(number)||number<1||number>89)throw new Error('商品折扣须为 1–89% OFF。');
    return String(number);
  };
  const limit=value=>{
    const number=Number(value??0);
    if(!Number.isInteger(number)||number<0||number>999)throw new Error('商品折扣限购量须为 0–999 的整数。');
    return number;
  };
  const requiredId=(value,label)=>{
    if(typeof value!=='string'||!value.trim())throw new Error(`${label} 缺失或无效，请刷新商品后重试。`);
    return value;
  };
  const lowestDiscount=rate(config.lowestSkuDiscount),otherDiscount=rate(config.otherSkuDiscount);
  const totalLimit=limit(config.limitTotal),userLimit=limit(config.limitUser);
  validatePresentSkuOverrides(products,config,true);
  return products.map(product=>{
    const productId=requiredId(product.id,'商品 ID');
    if(!Array.isArray(product.skus)||!product.skus.length)throw new Error(`商品 ${product.id} 缺少 SKU，请刷新商品后重试。`);
    const prices=product.skus.map(sku=>{
      requiredId(sku?.sku_id,`商品 ${productId} 的 SKU ID`);
      const price=Number(sku.sale_price_range?.lowest_price_value);
      if(!Number.isFinite(price)||price<=0)throw new Error(`商品 ${product.id} 的 SKU ${sku.sku_id} 价格无效。`);
      return price;
    });
    const lowest=prices.reduce((index,price,current)=>price<prices[index]?current:index,0);
    return {product_id:productId,discount_percentage:'0',
      ...(userLimit?{user_purchase_limit:{limit_dimension:4,purchase_max_quantity:userLimit}}:{}),
      skus:product.skus.map((sku,index)=>{
        const override=config.skuOverrides?.[product.id]?.[sku.sku_id];
        if(override?.price&&override.price.mode!=='discount')throw new Error('商品折扣的 SKU 仅支持折扣设置。');
        const discount=override?.price?rate(override.price.value):index===lowest?lowestDiscount:otherDiscount;
        const quantity=override?.limitTotal==null?totalLimit:limit(override.limitTotal);
        return {sku_id:sku.sku_id,product_id:productId,discount_percentage:discount,
          ...(quantity?{total_purchase_limit:{limit_dimension:100,purchase_max_quantity:quantity}}:{}),
          ...(userLimit?{user_purchase_limit:{limit_dimension:-1,purchase_max_quantity:-1}}:{})};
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
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value??''))throw new Error('活动时间无效，请重新选择起止时间。');
  const text=value.length===16?`${value}:00`:value,naive=Date.parse(`${text}Z`)/1000;
  if(!Number.isFinite(naive))throw new Error('活动时间无效，请重新选择起止时间。');
  const offset=seconds=>{const point=Math.floor(seconds);return Date.parse(`${wallTime(clock,point)}Z`)/1000-point;};
  for(const probe of [now,naive-86400,naive+86400]){
    const candidate=naive-offset(probe);
    if(wallTime(clock,candidate)===text)return candidate;
  }
  throw new Error('活动时间在店铺时区中无效，请重新选择起止时间。');
}

export function validateDiscountPeriod(start,end,now=Math.floor(Date.now()/1000)){
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<=now)throw new Error('商品折扣开始时间已过，请重新选择未来时间。');
  if(end-start<=600||end-start>=7776000)throw new Error('促销期必须长于 10 分钟，少于 90 天。');
}

export function applyDiscountTimeDefaults(config,zone,now=Math.floor(Date.now()/1000)){
  // Aurora initializes a new shop's discount window once; an edited/cleared field is a draft.
  if(Object.hasOwn(config,'start')||Object.hasOwn(config,'end'))return config;
  const clock=storeClock(zone),start=Math.floor(now)+300;
  return {...config,start:wallTime(clock,start),end:wallTime(clock,start+7603200)};
}

export function discountSchedule(config,zone,now=Math.floor(Date.now()/1000)){
  const clock=storeClock(zone);
  const requested=parseStoreTime(clock,config.start,now);
  const start=requested<=now?Math.floor(now)+60:requested,end=parseStoreTime(clock,config.end,now);
  validateDiscountPeriod(start,end,now);
  const label=seconds=>wallTime(clock,seconds).replace('T',' ');
  return [{start,end,label:label(start),endLabel:label(end)}];
}

export function prepareDiscountConfirmation(config,zone,now=Math.floor(Date.now()/1000)){
  const schedule=discountSchedule(config,zone,now),clock=storeClock(zone),[{start,end}]=schedule;
  // Aurora writes the resolved period into its form before opening the confirmation.
  return {config:{...config,start:wallTime(clock,start),end:wallTime(clock,end)},schedule};
}

export function createFlashSaleTimeline(config,zone,now=Date.now()/1000){
  const clock=storeClock(zone);
  const label=seconds=>wallTime(clock,seconds).slice(0,16).replace('T',' ');
  if(config.timeType==='hours'){
    const hours=Number(config.hours),duration=hours*3600,count=Number(config.extensionCount);
    if(!Number.isFinite(duration)||duration<720||!Number.isFinite(count)||count<0||count>48)throw new Error('活动时长或顺延次数无效。');
    return {timeType:'hours',count:1+count,hours,duration,zone,startAt:Number(config.startAt)||0};
  }
  const chosen=parseStoreTime(clock,config.start,now),end=parseStoreTime(clock,config.end,now);
  const start=chosen<now?Math.floor(now)+60:chosen;
  if(end<=start)throw new Error('结束时间应晚于开始时间。');
  if(end>now+60*86400)throw new Error('结束时间不能晚于 60 天后，请检查年份。');
  const schedule=[];
  for(let cursor=start;cursor<end;cursor+=259200){
    const boundary=cursor+259200,finish=boundary<end?boundary-60:end;
    schedule.push({start:cursor,end:finish,label:label(cursor),endLabel:label(finish)});
  }
  return {timeType:'custom',count:schedule.length,windows:schedule};
}

export function flashSaleTimelineWindow(timeline,index,now=Date.now()/1000){
  if(!Number.isInteger(index)||index<0||index>=timeline.count)throw new RangeError('活动场次超出任务范围。');
  if(timeline.timeType==='custom')return {...timeline.windows[index]};
  // Sample once per outer activity, not once before confirmation or per product batch.
  // Match dayjs.add(..., 'hour').unix(): preserve milliseconds through both adds,
  // then floor each endpoint separately, rather than rounding the duration first.
  const hours=timeline.hours??timeline.duration/3600,base=new Date(now*1000).getTime();
  const startMilliseconds=new Date(Math.max(base+600000,(timeline.startAt||0)*1000)+index*hours*3600000).getTime();
  const endMilliseconds=new Date(startMilliseconds+hours*3600000).getTime();
  const start=Math.floor(startMilliseconds/1000),end=Math.floor(endMilliseconds/1000)-60;
  const clock=storeClock(timeline.zone),label=seconds=>wallTime(clock,seconds).slice(0,16).replace('T',' ');
  return {start,end,label:label(start),endLabel:label(end)};
}

export function flashSaleSchedule(config,zone,now=Date.now()/1000){
  const timeline=createFlashSaleTimeline(config,zone,now);
  const schedule=[];
  for(let index=0;index<timeline.count;index++)schedule.push(flashSaleTimelineWindow(timeline,index,now));
  return schedule;
}
