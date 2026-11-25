// Mercado Libre jtYnn + 8jrSD/4gIHy source contracts. No author service protocol.
export const MERCADO_PATHS=Object.freeze({account:'/api/auth/account/getAccountInfo',list:'/api/platform/mercadolibre/move/collect_box/searchCollectBoxDetail',detail:'/api/platform/mercadolibre/move/collect_box/getSiteCollectItemInfo',save:'/api/platform/mercadolibre/move/collect_box/saveSiteCollectItemInfo'});
export const MERCADO_DEFAULT_AI_TITLE_PROMPT=`You are a professional e-commerce copy expert for the Mercado Libre market in Latin America.
Based on the product information I provide, **output only ONE product title in English**, following these rules strictly:
1. Core keywords first, include key parameters (power, battery, size, etc.).
2. Total length ≤ 60 characters.
3. No special symbols (* # etc.).
4. First letter of each key word capitalized.
5. **No brand name, factory direct, Made in China, cross-border, wholesale, Amazon, TikTok, Shopee, AliExpress.**
6. If the year 2025 appears, change it to 2026.
7. **Only output the final title string, no extra explanation, no extra words.**`;
export const MERCADO_DEFAULT_AI_DESC_PROMPT=`You are a professional e-commerce copy expert for the Mercado Libre market in Latin America.
Based on the product information I provide, **output only the full product description in English**, strictly following the format below. **Do NOT change the framework text, only fill in the blanks.**

[One scenario-based question or attractive copy targeting product pain points] Welcome to our store! We focus on providing high-quality, practical products designed to enhance your daily life with a worry-free shopping experience.
Product Highlights:
Quality Assurance: Built to last with premium materials.
[Core selling point 1 (data + benefit)]
[Core selling point 2 (experience/function)]
Exclusive Offer: Follow us to stay updated on our latest high-value arrivals!
Product Specifications:
• Power/Battery: [value]
• Voltage: [value]
• Material: [value]
• Size/Weight: [value]
(If material/size/weight is unspecified, write: See product images or contact seller)
❤ Ordering Guide:
• Shipping: Orders placed before 16:00 will be shipped on the same day.
• Delivery: Estimated arrival within 5 - 10 working days.
Need Help? Please contact our professional customer service team first for any questions. We are here to ensure your 100% satisfaction!\u0020

Strict constraints:
1. **All English only, no Chinese characters.**
2. **No brand name, factory direct, Made in China, cross-border, wholesale, Amazon, TikTok, Shopee, AliExpress.**
3. No special symbols (* # etc.).
4. If the year 2025 appears, change it to 2026.
5. **Only output the filled description, no extra explanation, no extra words.**`;
export const MERCADO_DEFAULT_CONFIG=Object.freeze({customPrompt:MERCADO_DEFAULT_AI_TITLE_PROMPT,enableCustomPrompt:true,customDescPrompt:MERCADO_DEFAULT_AI_DESC_PROMPT,enableDescPrompt:true,mercadoBrandName:'无',mercadoForceBrand:false});
export const mercadoBrand=value=>String(value??'').trim()||'无';
export function normalizeMercadoConfig(value={}){return {...MERCADO_DEFAULT_CONFIG,...value,customPrompt:typeof value.customPrompt==='string'?value.customPrompt:MERCADO_DEFAULT_AI_TITLE_PROMPT,customDescPrompt:typeof value.customDescPrompt==='string'?value.customDescPrompt:MERCADO_DEFAULT_AI_DESC_PROMPT,mercadoBrandName:mercadoBrand(value.mercadoBrandName),mercadoForceBrand:!!value.mercadoForceBrand};}
export function trimMercadoTitle(value,limit=60){if(!value)return '';if(value.length<=limit)return value;let result=value.slice(0,limit),space=result.lastIndexOf(' ');if(space>-1)result=result.slice(0,space);return result.replace(/,+$/,'');}
export const mercadoCacheMatchesBrand=(cache,config)=>cache?.mercadoBrandName===mercadoBrand(config.mercadoBrandName)&&!!cache?.mercadoForceBrand===!!config.mercadoForceBrand;
export const mercadoAlreadySaved=(cache,config)=>!!(cache?.optimizedTitle&&cache.optimizedDesc&&cache.saveStatus==='success'&&mercadoCacheMatchesBrand(cache,config));
export function mercadoCapturedParams(body){if(!body)return null;if(['urlsearchparams','text','unknown'].includes(body.kind))return new URLSearchParams(body.text||'');if(body.kind==='formdata'){const params=new URLSearchParams();for(const entry of body.entries||[])if(entry?.key&&entry.value?.kind==='text')params.append(entry.key,entry.value.text??'');return params;}return null;}
export function mercadoPageBody(capture,pageNo){const body=mercadoCapturedParams(capture.body);if(!body)throw new Error('采集箱请求正文暂不能重放，请重新触发一次搜索或翻页');const next=new URLSearchParams(body.toString());next.set('pageNo',String(pageNo));next.set('pageSize','20');return next.toString();}
export function preprocessMercadoLibreItem(item,detail,config){
  const next={...item};try{next.saleAttributes=JSON.parse(JSON.stringify(next.saleAttributes).replace(/，/g,''));next.skuMap=JSON.parse(JSON.stringify(next.skuMap).replace(/，/g,''));}catch{}
  const skuKeys=Object.keys(next.skuMap),limit=100;
  if(skuKeys.length>limit)while(next.saleAttributes.reduce((size,attribute)=>size*(attribute.values.length||1),1)>limit){
    const others=index=>next.saleAttributes.reduce((size,attribute,current)=>current===index?size:size*(attribute.values.length||1),1);let selected=next.saleAttributes[0],best=0;
    next.saleAttributes.forEach((attribute,index)=>{if(attribute.values.length<=1)return;const size=Math.floor(limit/others(index))*others(index);if(size>best){best=size;selected=attribute;}});
    if(selected.values.length<=1)break;const keep=Math.max(1,Math.floor(limit/others(next.saleAttributes.indexOf(selected)))),removed=selected.values.slice(keep);selected.values=selected.values.slice(0,keep);
    for(const {skuKey}of removed)for(const key of skuKeys)if(key.includes(skuKey))delete next.skuMap[key];
  }
  next.attributes||=[];const rules=detail?.productAttributeRules;
  if(rules&&typeof rules==='object')for(const rule of Object.values(rules)){
    if(!rule)continue;const attribute=next.attributes.find(value=>value.name===rule.name),hasValue=Array.isArray(attribute?.values)&&attribute.values.some(value=>value?.name||value?.id);
    if(String(rule.name||'').trim().toLowerCase()==='brand'){
      if(config?.forceBrand||!hasValue){const values=[{name:mercadoBrand(config?.brandName)}];if(attribute)attribute.values=values;else next.attributes.push({name:rule.name,values});}continue;
    }
    if(rule.valueType==='boolean'&&!hasValue&&Array.isArray(rule.values)){
      const no=rule.values.find(value=>value?.metadata?.value===false||String(value?.name||'').toLowerCase()==='no'||String(value?.displayName||'').trim()==='否');if(no?.name){const values=[{name:no.name}];if(attribute)attribute.values=values;else next.attributes.push({name:rule.name,values});}continue;
    }
    if((rule.tags?.required||rule.tags?.catalogRequired)&&!attribute){const common=['generic','性别中立','other','其他','通用','general','standard','basico','estandar','comun'],added={name:rule.name,values:[{name:common[0]}]};next.attributes.push(added);
      if(rule.valueType==='list'&&Array.isArray(rule.values)){const choice=rule.values.find(value=>value.name&&typeof value.name==='string'&&common.includes(value.name.toLowerCase())||value.displayName&&typeof value.displayName==='string'&&common.includes(value.displayName.toLowerCase()));added.values=[{name:choice?.name||rule.values[0]?.name}];}
    }
  }
  return next;
}
export function buildMercadoSaveBody(raw,rules,optimizedTitle,optimizedDesc,config){const item=structuredClone(raw);item.title=optimizedTitle||item.title;item.notes=optimizedDesc||item.notes;
  const params=new URLSearchParams();params.set('siteCollectItemInfo',JSON.stringify(preprocessMercadoLibreItem(item,rules,{brandName:mercadoBrand(config.mercadoBrandName),forceBrand:!!config.mercadoForceBrand})));return params.toString();}
