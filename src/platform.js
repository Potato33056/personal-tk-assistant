import {normalizeBaseUrl} from './providers.js';
import {PROMOTION_PREFERENCE_KEYS,promotionPreferenceKey,serializePromotionPreferences,restorePromotionPreferences} from './promotion-preferences.js';

const extension=!!globalThis.chrome?.runtime?.id;
let token='';
export const isExtension=extension;
export function providerScope(settings){
  return JSON.stringify([settings.type,normalizeBaseUrl(settings.baseUrl)]);
}
function scopedKey(settings,credential){
  try{return credential?.scope===providerScope(settings)?String(credential.key??''):'';}catch{return '';}
}
export async function loadSaved(){
  if(extension){
    const [local,session]=await Promise.all([chrome.storage.local.get(['settings','preferences','tasks','cache','pageTools','flashGroupSize','discountGroupSize','productFetchSize',...Object.values(PROMOTION_PREFERENCE_KEYS)]),chrome.storage.session.get('aiCredential')]);
    return {...local,apiKey:scopedKey(local.settings,session.aiCredential)};
  }
  let data={};try{data=JSON.parse(localStorage.getItem('personal-tk-v1')||'{}');}catch{}
  let credential;try{credential=JSON.parse(sessionStorage.getItem('personal-tk-credential')||'null');}catch{}
  return {...data,apiKey:scopedKey(data.settings,credential)};
}
export async function saveLocal(data){
  if(extension)return chrome.storage.local.set(data);
  let previous={};try{previous=JSON.parse(localStorage.getItem('personal-tk-v1')||'{}');}catch{}
  localStorage.setItem('personal-tk-v1',JSON.stringify({...previous,...data}));
}
export async function readPromotionPreferences(kind){
  const key=promotionPreferenceKey(kind);
  const data=extension?await chrome.storage.local.get(key):await loadSaved();
  return restorePromotionPreferences(kind,data[key]);
}
export async function savePromotionPreferences(kind,config){
  const data=serializePromotionPreferences(kind,config);
  await saveLocal({[promotionPreferenceKey(kind)]:data});
  return data;
}
export async function saveKey(apiKey,settings){
  const credential=apiKey?{scope:providerScope(settings),key:apiKey}:null;
  if(extension){
    if(credential)await chrome.storage.session.set({aiCredential:credential});
    await chrome.storage.session.remove(credential?'apiKey':['aiCredential','apiKey']);
    return;
  }
  if(credential)sessionStorage.setItem('personal-tk-credential',JSON.stringify(credential));
  else sessionStorage.removeItem('personal-tk-credential');
  sessionStorage.removeItem('personal-tk-key');
}
export async function allowProvider(baseUrl){
  const url=new URL(normalizeBaseUrl(baseUrl));
  if(extension){const ok=await chrome.permissions.request({origins:[url.protocol+'//'+url.hostname+'/*']});if(!ok)throw new Error('未授予该 AI 服务地址的访问权限。');}
}
export async function context(){if(!extension)return {connected:false};const response=await chrome.runtime.sendMessage({type:'CONTEXT'});return response?.data||{connected:false};}
export async function readCurrencyRegion(contextEpoch){
  const response=await chrome.runtime.sendMessage({type:'READ_CURRENCY_REGION',contextEpoch});
  return response?.ok?response.region:'';
}
export async function readProducts(options){
  if(!extension)throw new Error('店铺读取需加载扩展，并在商家后台点击网页内的 TK极光入口。当前为本地试运行。');
  const response=await chrome.runtime.sendMessage({type:'READ_PRODUCTS',options});
  if(!response?.ok)throw Object.assign(new Error(response?.error||'读取失败'),{scopeChanged:response?.scopeChanged===true});return response.data;
}
export async function readProductMetrics(token){
  const response=await chrome.runtime.sendMessage({type:'READ_PRODUCT_METRICS',token});
  if(!response?.ok)throw Object.assign(new Error(response?.error||'曝光数据读取失败。'),{scopeChanged:response?.scopeChanged===true});
  return response.data;
}
export async function readFlashSaleProducts(page,expected,contextEpoch,categoryId,options={}){
  const response=await chrome.runtime.sendMessage({type:'READ_FLASH_SALE_PRODUCTS',page,expected,contextEpoch,categoryId,...options});
  if(!response?.ok)throw Object.assign(new Error(response?.error||'秒杀商品读取失败。'),{scopeChanged:response?.scopeChanged===true});
  return response.data;
}
export async function saveFlashSnapshot(context,products,total,startedAt,contextEpoch,readError=''){
  const response=await chrome.runtime.sendMessage({type:'SAVE_FLASH_SNAPSHOT',contextEpoch,context,products,total,startedAt,readError});
  if(!response?.ok)throw Object.assign(new Error(response?.error||'本地商品缓存保存失败，请重新同步。'),{scopeChanged:response?.scopeChanged===true});
}
export async function clearFlashSnapshots(){
  const response=await chrome.runtime.sendMessage({type:'CLEAR_FLASH_SNAPSHOTS'});
  if(!response?.ok)throw new Error('清除秒杀与商品折扣缓存失败。');
}
const flashExclusionPrefix=({sellerId,region})=>`flash-excluded:${region}:${sellerId}:`;
export async function readFlashExclusions(context){
  const prefix=flashExclusionPrefix(context);
  const keys=await chrome.storage.local.getKeys?.();
  const values=await chrome.storage.local.get(keys?keys.filter(key=>key.startsWith(prefix)):null);
  return new Map(Object.entries(values).filter(([key,value])=>key.startsWith(prefix)&&value?.id===key.slice(prefix.length))
    .map(([,product])=>[product.id,product]));
}
async function changeFlashExclusions(context,action,products,ids,contextEpoch){
  const response=await chrome.runtime.sendMessage({type:'UPDATE_FLASH_EXCLUSIONS',context,action,products,ids,contextEpoch});
  if(!response?.ok)throw Object.assign(new Error(response?.error||'保存排除列表失败，请重试。'),{scopeChanged:response?.scopeChanged===true});
}
export function excludeFlashProduct(context,product,contextEpoch){return changeFlashExclusions(context,'exclude',[product],[],contextEpoch);}
export function restoreFlashProducts(context,ids,contextEpoch){return changeFlashExclusions(context,'restore',[],ids,contextEpoch);}
export function refreshFlashExclusions(context,products,contextEpoch){return changeFlashExclusions(context,'refresh',products,[],contextEpoch);}
export function watchFlashExclusions(context,callback){
  const prefix=flashExclusionPrefix(context);
  const listener=(changes,area)=>{if(area==='local')callback(Object.entries(changes).filter(([key])=>key.startsWith(prefix)).map(([key,change])=>[key.slice(prefix.length),change.newValue]));};
  chrome.storage.onChanged.addListener(listener);
  return ()=>chrome.storage.onChanged.removeListener(listener);
}
export async function createFlashSaleBatch(options,contextEpoch){
  const response=await chrome.runtime.sendMessage({type:'CREATE_FLASH_SALE_BATCH',...options,contextEpoch}).catch(()=>null);
  if(!response)throw Object.assign(new Error('本次创建结果待确认，请在商家后台核对。'),{outcomeUnknown:true});
  if(!response.ok)throw new Error(response.error||'秒杀请求无法提交。');
  return response.data;
}
export async function acknowledgeFlashSale(expected,contextEpoch){
  const response=await chrome.runtime.sendMessage({type:'ACK_FLASH_SALE_RESULT',expected,contextEpoch});
  if(!response?.ok)throw new Error(response?.error||'无法更新核对状态，请重试。');
}
export async function writeProducts(options,contextEpoch){
  const response=await chrome.runtime.sendMessage({type:'WRITE_PRODUCTS',options,contextEpoch});
  if(!response?.ok)throw new Error(response?.error||'商品操作未确认，请在商家后台核验。');
  return response.data;
}
export async function openOfficialEditor(productId,expected,contextEpoch){
  const response=await chrome.runtime.sendMessage({type:'OPEN_OFFICIAL_EDITOR',productId,expected,contextEpoch});
  if(!response?.ok)throw new Error(response?.error||'无法打开商品编辑页。');
}
export async function readOpportunities(options){
  const result=await chrome.runtime.sendMessage({type:'READ_OPPORTUNITIES',options});
  if(!result?.ok)throw Object.assign(new Error(result?.error||'商品机会读取失败。'),{scopeChanged:result?.scopeChanged===true});
  return result.data;
}
export async function readOpportunityProductCandidates(options){
  const result=await chrome.runtime.sendMessage({type:'READ_OPPORTUNITY_PRODUCT_CANDIDATES',options});
  if(!result?.ok)throw Object.assign(new Error(result?.error||'匹配商品读取失败。'),{scopeChanged:result?.scopeChanged===true});
  return result.data;
}
export async function callAI(operation,config,input,signal){
  if(extension){const providers=await import('./providers.js');return providers[operation](config,{...input,signal});}
  if(!token){const r=await fetch('/api/bootstrap',{cache:'no-store'});if(!r.ok)throw new Error('请使用“启动试用.cmd”打开本地试运行。');token=(await r.json()).token;}
  const response=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json','X-Trial-Token':token},body:JSON.stringify({operation,config,input}),signal});
  const result=await response.json();if(!response.ok)throw Object.assign(new Error(result.error||'AI 请求失败'),{code:result.code,status:result.upstreamStatus});return result;
}
export function download(content,name,type){
  const blob=content instanceof Blob?content:new Blob([content],{type});const url=URL.createObjectURL(blob);
  const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
