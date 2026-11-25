// Aurora a5515a6e7f731bed0e9e:315,389,1075–1090,1743–1767.
// Shared form preferences only; product/SKU state and verified shop timezones stay ephemeral.
export const PROMOTION_PREFERENCE_KEYS=Object.freeze({
  flashsales:'flash_sale_form_data',discounts:'product_discount_form_data'
});
export const PROMOTION_FORM_FIELDS=Object.freeze(['timeType','mode','hours','extensionCount',
  'lowestSkuDiscount','otherSkuDiscount','lowestSkuReduction','otherSkuReduction','limitTotal','limitUser','timeRange']);
const wallTimePattern=/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/;
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
export function promotionPreferenceKey(kind){return PROMOTION_PREFERENCE_KEYS[kind];}

function dateText(value){
  // Strings from the form already represent wall time, not an instant to reinterpret in the browser timezone.
  if(typeof value==='string')return value;
  if(typeof value?.format==='function')return value.format('YYYY-MM-DD HH:mm:ss');
  if(value==null)return value;
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return value;
  const pad=number=>String(number).padStart(2,'0');
  return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
function inputTime(value){
  if(value==='')return value;
  if(typeof value==='string'&&!wallTimePattern.test(value)&&!Number.isFinite(new Date(value).getTime()))return value;
  const text=typeof value==='string'&&wallTimePattern.test(value)?value:dateText(typeof value==='string'?new Date(value):value);
  return typeof text==='string'&&wallTimePattern.test(text)?text.replace(' ','T'):text;
}

export function serializePromotionPreferences(kind,config){
  if(!record(config))return {};
  const discount=kind==='discounts',result={};
  for(const key of PROMOTION_FORM_FIELDS){
    if(key==='timeRange')continue;
    if(config[key]!==undefined)result[key]=config[key];
  }
  // The source also saves the confirmed prefix and current timezone, but only the prefix is reused.
  for(const key of ['titlePrefix','timezoneName'])if(config[key]!==undefined)result[key]=config[key];
  if(!discount){
    const range=Object.hasOwn(config,'start')||Object.hasOwn(config,'end')?[config.start,config.end]:config.timeRange;
    if(range!==undefined)result.timeRange=Array.isArray(range)?range.map(dateText):range;
  }
  return result;
}

export function restorePromotionPreferences(kind,saved){
  if(!record(saved))return {};
  const discount=kind==='discounts',result={};
  for(const key of PROMOTION_FORM_FIELDS){
    const value=saved[key];
    if(value==null||key==='timeRange')continue;
    result[key]=value;
  }
  if(!discount&&Array.isArray(saved.timeRange)){
    const range=saved.timeRange.map(inputTime);
    if(range.length>0)result.start=range[0];
    if(range.length>1)result.end=range[1];
  }
  // Source reads titlePrefix separately for its confirmation input, outside the form whitelist.
  if(saved.titlePrefix!=null)result.titlePrefix=saved.titlePrefix;
  if(discount&&Object.keys(result).length)Object.assign(result,{timeType:'custom',mode:'discount'});
  return result;
}
