import {erpPage} from './workbench-page-erp.js';
import {claimProduct} from './workbench-page-claim.js';
import {inspectPage} from './workbench-page-collector.js';
import {readSupplierProduct} from './workbench-page-source.js';
import {readWorkbenchPageContext,readWorkbenchListing,readWorkbenchNativePage} from './workbench-page-context.js';
import {resolveWorkbenchShop,workbenchShopLabel} from './workbench-shops.js';
import {workbenchTabPool} from './workbench-tabs.js';
import {safeProductImage,verificationDifferences} from './workbench-model.js';
import {createMiaoshouPageClient} from './miaoshou-page-tools-adapter.js';
import {parseSellerJson} from './product-actions.js';

export const WORKBENCH_ERP='https://erp.91miaoshou.com';
export const WORKBENCH_TIKTOK=WORKBENCH_ERP+'/tiktok/collect_box/items';
export const WORKBENCH_COMMON=WORKBENCH_ERP+'/common_collect_box/items';
export const WORKBENCH_HISTORY=WORKBENCH_ERP+'/tiktok/move_collect/history';
export const WORKBENCH_SEARCH='https://www.shein.com.mx/pdsearch/funda/';
const fail=(message,flags={})=>Object.assign(new Error(message),flags);
const unsent=message=>fail(message,{requestNotSent:true});
const changed=message=>fail(message,{requestNotSent:true,scopeChanged:true});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const clone=value=>structuredClone(value);
const writable=new Set(['prepareShop','template','fill','save','publishDialog','publishSubmit','cancelOwnEdit']);
export function workbenchSourceId(value){
  let url;try{url=new URL(value);}catch{throw unsent('请填写希音墨西哥站商品详情链接。');}
  const sid=url.pathname.match(/(?:-p-|\/p-p-)([0-9]{1,20})\.html$/)?.[1];
  if(url.protocol!=='https:'||url.port||url.username||url.password||!['shein.com.mx','www.shein.com.mx'].includes(url.hostname)||!sid)throw unsent('请使用希音墨西哥站商品详情链接。');
  return sid;
}
const sourceUrl=sid=>'https://www.shein.com.mx/p-p-'+sid+'.html';
const sourceClean=value=>{workbenchSourceId(value);const url=new URL(value);url.search='';url.hash='';return url.href;};
function sameSourceUrl(actual,expected){
  try{return workbenchSourceId(actual)===workbenchSourceId(expected);}catch{return false;}
}
function sameSourceNavigation(actual,expected){
  if(!sameSourceUrl(actual,expected))return false;
  const a=new URL(actual),b=new URL(expected);
  const relevant=url=>JSON.stringify([...url.searchParams].filter(([key])=>!/^utm_(source|medium|campaign|term|content|id)$|^(ref|gclid|fbclid|msclkid|_x_sessn_id)$/.test(key)).sort());
  return a.origin===b.origin&&a.hash===b.hash&&relevant(a)===relevant(b);
}
function listingNumber(value) {
  try {
    const url=new URL(value);
    if(url.origin!==new URL(WORKBENCH_SEARCH).origin||url.pathname!=='/pdsearch/funda/'||url.hash||url.username||url.password||
       [...url.searchParams.keys()].some(key=>!['page','force_suggest'].includes(key))||
       url.searchParams.getAll('force_suggest').length>1||url.searchParams.has('force_suggest')&&url.searchParams.get('force_suggest')!=='1')return 0;
    const pages=url.searchParams.getAll('page');
    if(!pages.length)return 1;
    return pages.length===1&&/^[1-9]\d{0,7}$/.test(pages[0])?Number(pages[0]):0;
  } catch{return 0;}
}
function pageLabel(value){
  if(value===WORKBENCH_TIKTOK)return '妙手 TikTok 采集箱';
  if(value===WORKBENCH_COMMON)return '妙手认领页';
  if(value===WORKBENCH_HISTORY)return '妙手发布记录';
  const page=listingNumber(value);if(page)return '希音选款第 '+page+' 页';
  try{return '希音货源 '+workbenchSourceId(value);}catch{}
  try{const url=new URL(value);if(url.origin===WORKBENCH_ERP)return '妙手其他页面';
    if(['https://www.shein.com.mx','https://shein.com.mx'].includes(url.origin))return '希音其他页面';}catch{}
  return value?'其他网站或页面':'尚未取得页面';
}
const pageDiagnostic=(reason,expected,actual)=>{
  const before=pageLabel(expected),after=pageLabel(actual);
  if(before===after&&sameSourceUrl(actual,expected)){
    const a=new URL(actual),b=new URL(expected);
    const changes=[a.origin!==b.origin?'站点':'',a.pathname!==b.pathname?'路径':'',a.search!==b.search?'网址参数':'',a.hash!==b.hash?'页面片段':''].filter(Boolean);
    if(changes.length)return reason+' '+before+'的'+changes.join('、')+'有变化。';
  }
  if(before===after)return reason+' 商品标识相同，页面身份或导航状态需要重新核对。';
  return reason+' 预期为'+before+'，实际为'+after+'。';
};
export function workbenchSalesValue(text){
  if(!/sold|vendid[oa]s?|销量|已售/i.test(String(text??'')))return null;
  const value=String(text??'').match(/(\d[\d,.]*\s*[km万]?)\s*(?:\+|[-–]\s*\d[\d,.]*\s*[km万]?)?\s*(?:sold|vendid[oa]s?|件)/i)?.[1] ??
    String(text??'').match(/(?:销量|已售出?|sold|vendid[oa]s?)\s*[:：]?\s*(\d[\d,.]*\s*[km万]?)/i)?.[1];
  if(!value)return null;const token=value.replace(/\s/g,'').toLowerCase(),factor={k:1000,m:1000000,'万':10000}[token.at(-1)];
  if(!factor&&/[,.]/.test(token)&&!/^\d{1,3}(?:[,.]\d{3})+$/.test(token))return null;
  const number=factor?Number(token.slice(0,-1).replace(',','.'))*factor:Number(token.replace(/[,.]/g,''));
  return Number.isFinite(number)?number:null;
}
const normalized=value=>String(value??'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').match(/[a-z0-9]+/g)?.join(' ')||'';
export const workbenchProductImage=safeProductImage;
const PHONE=/\b(?:movil(?:es)?|celular(?:es)?|telefono(?:s)?|phone|smartphone|iphone|galaxy|redmi|xiaomi|huawei|pixel|motorola|oppo|honor|oneplus|poco)\b/;
const CASE=/\b(?:fundas?|carcasas?|estuches?|case|cases)\b/;
const OTHER=/\b(?:lenceria|brasier(?:es)?|sosten(?:es)?|bragas?|panties|panty|trusas?|ropa interior|calzoncillos?|boxers?|bralettes?|bikinis?|camisetas?|blusas?|pantalon(?:es)?|vestidos?|leggings|faldas?|chaquetas?|sueter(?:es)?|sudaderas?|ropa(?: de)? (?:mujer|hombre|ninos)|lingerie|underwear|bra|shirt|t shirt|blouse|pants|dress|swimwear|clothing|tablet|ipad|airpods|auriculares|laptop|laptops|almohadas?|cojines?|edredon|protector(?:es)? (?:de |para )?(?:pantalla|lente|camara)|screen protector|tempered glass protector|correa(?:s)? para reloj|watch band|bolso(?:s)? para celular)\b/;
const FEATURES=[
 [/\btpu\b|termoplastico de poliuretano|thermoplastic polyurethane/,['TPU']],
 [/\b(?:acrilico|acrylic|policarbonato|polycarbonate|pc)\b/,['亚克力','PC']],
 [/\b(?:magnetica|magnetico|magsafe|magnetic)\b/,['磁吸']],
 [/\b(?:transparente|transparent|clear)\b/,['透明']],
 [/\b(?:con soporte|kickstand|with stand)\b/,['支架']],
 [/\b(?:con tarjetero|billetera|card holder|wallet case)\b/,['卡包']],
 [/\b(?:cuero|piel sintetica|piel artificial|pu leather|leather)\b/,['皮壳','贴皮']],
 [/\b(?:esquinas reforzadas|reinforced corners|air cushion)\b/,['四角防摔','气囊']],
 [/\b(?:pedreria|rhinestones|cristales decorativos)\b/,['闪钻','水钻']],
 [/\b(?:ondulada|wavy|bordes ondulados)\b/,['波浪','波漾']],
 [/\b(?:electrochapad[oa]|galvanizad[oa]|electroplated)\b/,['电镀']]
];
export function screenWorkbenchSource(evidence,catalog){
  const title=String(evidence?.title??'').trim().slice(0,400),category=String(evidence?.category??'').trim().slice(0,700),
    features=String(evidence?.features??'').trim().slice(0,4000),image=workbenchProductImage(evidence?.image),snapshot={...evidence,title,category,features,image};
  const reject=reason=>({...snapshot,accepted:false,reason});
  if(!title||!image)return reject('来源详情缺少商品标题或可核对的主图。');
  const heading=normalized(title),productName=heading.split(/\b(?:con|incluye|with|includes|y|and)\b/)[0],
    imageLabel=normalized(evidence?.imageLabel).split(/\b(?:con|incluye|with|includes|y|and)\b/)[0];
  if([productName,normalized(category),imageLabel].some(value=>OTHER.test(value)))return reject('来源详情显示为服装、其他设备或配件，已跳过。');
  if(!CASE.test(heading)||!PHONE.test(heading+' '+normalized(category+' '+features)))return reject('来源详情未能确认是手机保护壳，已跳过。');
  if(/^(?:(?:\d+|una?|pieza|set|pcs) )*(?:cordon|correa|colgante|bolso|strap|lanyard)\b/.test(heading))return reject('来源商品是挂绳或收纳配件，已跳过。');
  const refs=(catalog?.entries??[]).map(entry=>entry.name).filter(name=>typeof name==='string'&&!name.includes('平板'));
  if(!refs.length)return reject('工艺参考目录尚未加载，无法核对商品材质。');
  const detail=normalized([title,category,features].join(' '));
  return FEATURES.some(([pattern,families])=>pattern.test(detail)&&refs.some(name=>families.some(family=>name.includes(family))))
    ? {...snapshot,accepted:true,reason:''}:reject('来源详情的材质或壳型无法对应到参考表，已跳过。');
}
const sameProof=(before,after)=>['sourceId','title','category','features','imageLabel','image'].every(key=>String(before?.[key]??'')===String(after?.[key]??''));
export async function waitForWorkbenchCollection(read,{checkpoint=async()=>{},onAttention=()=>{},now=Date.now,sleep=delay,startTimeout=90000,resultTimeout=90000}={}){
  const clicked=now();let started=null;
  try{while(true){
    await checkpoint();const result=await read(),status=result?.status,at=now();
    if(status==='verification')throw fail('采集页面要求人工验证，请完成后核对入箱。',{verification:true,outcomeUnknown:true});
    if(status==='collectionFailed')throw fail('妙手采集插件提示：'+String(result.message||'采集失败').slice(0,240)+'。可按货源 ID 核验入箱。',{outcomeUnknown:true,collectorFailed:true});
    if(['collectionSucceeded','collectionDuplicate','collectionQuiet'].includes(status))return status;
    if(started===null&&['collectionLoading','collectionAwaitingResult'].includes(status))started=at;
    const elapsed=at-(started===null?clicked:started),timeout=started===null?startTimeout:resultTimeout;
    if(elapsed>=timeout)throw fail(started===null?'已点击采集，未观察到插件开始或返回结果。请等插件结束后点「核验入箱」。':'插件已开始采集，等待后仍未确认完成。请等插件结束后点「核验入箱」。',{outcomeUnknown:true});
    const unavailable=['collectionUnavailable','sourceChanged','verification','sheinOther','unsupported'].includes(status),
      message=unavailable?'暂时读不到采集插件状态':started===null?'已点击采集 · 等待插件开始':status==='collectionLoading'?'采集插件处理中':'等待插件返回采集结果';
    await onAttention(message+' · 已等待 '+Math.floor(elapsed/1000)+' 秒');await sleep(Math.min(1000,timeout-elapsed));
  }}finally{await onAttention('');}
}
function assertArgs(value){
  if(value===undefined||typeof value==='function'||typeof value==='symbol')throw unsent('网页执行参数无法序列化。');
  if(Array.isArray(value))value.forEach(assertArgs);
  else if(value&&typeof value==='object')Object.values(value).forEach(assertArgs);
}
export function createWorkbenchExecutor({chromeApi=globalThis.chrome,checkpoint=async()=>{},context={},onAttention=()=>{},onProgress=async()=>{},onTabAction=async()=>{},collectionTabs=false,protectedTabs=async()=>new Set(),catalog,fetchImpl=globalThis.fetch,now=Date.now,sleep=delay}={}){
  const stored=context?.runtime??context??{},runtime={tabs:{...(stored.tabs??{})},documents:{...(stored.documents??{})},accountId:String(stored.accountId??context?.erp?.accountId??''),...(Number.isInteger(stored.windowId)?{windowId:stored.windowId}:{}),...(stored.rebind?.length?{rebind:[...stored.rebind]}:{})};
  const scope={accountId:runtime.accountId,windowId:runtime.windowId},lease={};
  const pool=collectionTabs&&scope.accountId&&Number.isInteger(scope.windowId)?workbenchTabPool(chromeApi):null;
  if(!pool&&runtime.rebind){
    for(const kind of runtime.rebind){delete runtime.tabs[kind];delete runtime.documents[kind];}
    delete runtime.rebind;
  }
  let boundAccount=runtime.accountId,referencePromise,sourceNavigation;
  const ready=()=>checkpoint();
  const references=async()=>catalog??(await(referencePromise??=fetchImpl(chromeApi.runtime.getURL('workbench-assets/catalog.json')).then(response=>{if(!response.ok)throw unsent('工艺参考目录读取失败。');return response.json();})));
  const tabsGet=id=>chromeApi.tabs.get(id).catch(()=>null);
  const scopePayload=binding=>({url:binding.url,accountId:binding.accountId||''});
  const kindFor=tabId=>Object.keys(runtime.tabs).find(kind=>runtime.tabs[kind]===tabId)||'';
  function verification(tab,kind,expectedUrl,phase='页面核对'){
    let sid='';try{sid=workbenchSourceId(expectedUrl);}catch{}
    return fail('网页要求登录或安全验证，请在对应页面完成后继续。',{code:'WORKBENCH_VERIFICATION',verification:true,requestNotSent:true,waiting:{kind,tabId:tab.id,url:tab.url,expectedUrl,sourceId:sid,accountId:boundAccount,site:new URL(expectedUrl).origin===WORKBENCH_ERP?'妙手':'希音',phase,startedAt:now()}});
  }
  async function throwIfChallenge(tab,kind,expectedUrl,phase){
    let result;try{result=await probe(tab,false);}catch{return;}
    if(result.verification||!result.connected)throw verification(tab,kind,expectedUrl,phase);
  }
  async function probe(tab,includeShops=false,expectedAccountId=''){
    if(!tab?.id||!tab.url)throw changed('目标网页尚未就绪。');
    const args=[{expectedUrl:tab.url,includeShops,expectedAccountId}];assertArgs(args);
    let result;try{[result]=await chromeApi.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',func:readWorkbenchPageContext,args});}
    catch{throw unsent('无法读取目标网页，请检查登录、验证或扩展权限。');}
    if(!result?.result)throw unsent('目标网页未返回可核对的连接状态。');
    if(result.result.error)throw fail(result.result.error,{requestNotSent:true,scopeChanged:!!result.result.scopeChanged});
    const actual=await tabsGet(tab.id);
    if(!actual||actual.url!==tab.url||actual.pendingUrl)throw changed(pageDiagnostic('目标网页已导航，请核对后重试。',tab.url,actual?.pendingUrl||actual?.url));
    return {...result.result,tabId:tab.id,url:tab.url,documentId:result.documentId??''};
  }
  async function binding(kind,account=true){
    const tab=await tabsGet(runtime.tabs[kind]);if(!tab||tab.pendingUrl)throw changed('执行标签已关闭或正在导航。');
    const previous=runtime.documents[kind];
    if(previous?.url&&tab.url!==previous.url){await throwIfChallenge(tab,kind,previous.url);throw changed(pageDiagnostic('执行标签已被切换，任务已暂停。',previous.url,tab.url));}
    const current=await probe(tab,false,account?boundAccount:'');
    return bindCurrent(kind,tab,current,account);
  }
  function bindCurrent(kind,tab,current,account){
    const previous=runtime.documents[kind];
    if(!current.connected)throw verification(tab,kind,previous?.url||tab.url);
    if(tab.status!=='complete'&&!['interactive','complete'].includes(current.readyState))throw unsent('执行页面仍在加载，请稍后核对。');
    if(previous?.documentId&&current.documentId!==previous.documentId)throw changed('执行文档已刷新，请核对未完成的步骤。');
    if(account){
      if(!current.accountId)throw unsent('妙手未返回真实账号标识，本次尚未授权写入。');
      if(boundAccount&&boundAccount!==current.accountId)throw changed('妙手账号已切换。');
      boundAccount=runtime.accountId=current.accountId;
    }
    runtime.documents[kind]={url:current.url,documentId:current.documentId};
    return current;
  }
  async function open(kind,url,refresh=false,{readOnly=false}={}){
    await ready();
    const managed=pool&&['listing','shein','erp','common'].includes(kind);
    const roleUrl=actual=>{
      if(kind==='erp'||kind==='common')return actual===url;
      try{
        const source=new URL(actual);
        if(!['https://www.shein.com.mx','https://shein.com.mx'].includes(source.origin))return false;
        if(/\/(?:risk\/challenge|captcha|user\/auth|login)/i.test(source.pathname))return true;
        return kind==='listing'?listingNumber(actual)>0:Boolean(workbenchSourceId(actual));
      }catch{return false;}
    };
    const target={url,active:false,...(Number.isInteger(runtime.windowId)?{windowId:runtime.windowId}:{})};
    const original=runtime.tabs[kind];
    const selected=managed?await pool.take(scope,lease,kind,original,roleUrl,protectedTabs,()=>chromeApi.tabs.create(target)):null;
    let tab=selected?.tab||(original!=null?await tabsGet(original):null);
    const before=tab?.url,oldDocument=runtime.documents[kind]?.documentId;
    const destination=actual=>actual===url||kind==='shein'&&sameSourceNavigation(actual,url)||kind==='listing'&&listingNumber(actual)>0&&listingNumber(actual)===listingNumber(url);
    let navigationAction='';
    if(selected){
      runtime.tabs[kind]=tab.id;
      if(!selected.reused){
        delete runtime.documents[kind];
        navigationAction='create';
        await onTabAction({kind,action:'create',tabId:tab.id});
      }else if(!selected.held){
        if(original!==tab.id||runtime.rebind?.includes(kind)||!runtime.documents[kind]){
          const current=await probe(tab,false,kind==='erp'||kind==='common'?boundAccount:'');
          if(!current.connected||current.verification)throw verification(tab,kind,url);
          if(!roleUrl(tab.url)||!current.documentId)throw changed('无法核对可复用的后台标签。');
          delete runtime.documents[kind];
          bindCurrent(kind,tab,current,kind==='erp'||kind==='common');
        }
        await onTabAction({kind,action:'reuse',tabId:tab.id});
      }
      if(runtime.rebind)runtime.rebind=runtime.rebind.filter(role=>role!==kind);
    }
    let navigating=navigationAction==='create';
    if(tab&&!navigating){
      const previous=runtime.documents[kind];
      const canReadRebind=readOnly&&!tab.pendingUrl&&tab.status==='complete'&&
        (kind==='shein'?previous?.url&&tab.url!==previous.url&&sameSourceNavigation(tab.url,previous.url):destination(tab.url));
      if(canReadRebind){
        const requiresAccount=new URL(tab.url).origin===WORKBENCH_ERP;
        const current=await probe(tab,false,requiresAccount?boundAccount:'');
        if(!current.connected||current.verification)throw verification(tab,kind,previous?.url||url);
        if(kind==='shein'){
          const sid=workbenchSourceId(tab.url);
          const source=await invoke(current,readSupplierProduct,[sid,{expectedUrl:tab.url}],{account:false});
          if(source.sourceId!==sid)throw changed('执行标签的货源已变化。');
        }
        delete runtime.documents[kind];
        bindCurrent(kind,tab,current,requiresAccount);
      }else if(previous?.url&&tab.url!==previous.url){await throwIfChallenge(tab,kind,previous.url);throw changed(pageDiagnostic('执行标签的网址已变化，请核对任务后重试。',previous.url,tab.url));}
      if(refresh||!destination(tab.url)){
        if(managed&&(tab.windowId!==scope.windowId||tab.active||tab.pinned))throw changed('后台标签已被移到其他窗口或正在使用，请返回工作台后继续。');
        const current=runtime.documents[kind];
        if(current)await verify({...current,tabId:tab.id,accountId:boundAccount},new URL(current.url).origin===WORKBENCH_ERP);
        navigating=true;
        navigationAction='navigate';
        tab=await chromeApi.tabs.update(tab.id,{url});delete runtime.documents[kind];
        if(managed&&kind==='shein')await onTabAction({kind,action:'navigate',tabId:tab.id,sourceId:workbenchSourceId(url)});
      }
    }else if(!tab){navigating=true;navigationAction='create';tab=await chromeApi.tabs.create(target);runtime.tabs[kind]=tab.id;delete runtime.documents[kind];}
    if(navigating&&kind==='shein')sourceNavigation={sourceId:workbenchSourceId(url),tabId:tab.id,previousDocumentId:oldDocument||'',action:navigationAction,at:now()};
    const deadline=now()+22000;
    while(true){
      await ready();tab=await tabsGet(tab.id);if(!tab)throw changed('执行标签已关闭。');
      if(!tab.pendingUrl&&destination(tab.url)){
        let current;
        try{current=await probe(tab,false,new URL(url).origin===WORKBENCH_ERP?boundAccount:'');}catch(error){
          if(!navigating)throw error;
          const actual=await tabsGet(tab.id),redirect=kind==='shein'&&actual?.url!==tab.url&&destination(actual?.pendingUrl||actual?.url);
          if(!redirect&&(tab.status==='complete'||error.scopeChanged))throw error;
        }
        if(current&&(current.verification||!current.connected))throw verification(tab,kind,url);
        if(current&&(tab.status==='complete'||['interactive','complete'].includes(current.readyState))&&
           !(navigating&&refresh&&before===tab.url&&oldDocument&&oldDocument===current.documentId)){
          const binding=bindCurrent(kind,tab,current,new URL(url).origin===WORKBENCH_ERP);
          if(managed&&(navigating||!selected.held))await pool.record(scope,kind,tab.id,binding).catch(()=>{});
          return {...binding,navigating};
        }
      } else if(!tab.pendingUrl&&tab.url&&tab.url!=='about:blank'&&tab.status==='complete'&&(!navigating||tab.url!==before||oldDocument===undefined)){
        await throwIfChallenge(tab,kind,url);throw changed(pageDiagnostic('执行网页已跳转，请核对来源后重试。',url,tab.url));
      }
      if(now()>=deadline)throw unsent(pageDiagnostic('网页加载超时，请检查对应标签页。',url,tab.pendingUrl||tab.url));
      await sleep(160);
    }
  }
  async function verify(bindingValue,account=true){
    await ready();const tab=await tabsGet(bindingValue.tabId);
    if(tab&&Number.isInteger(runtime.windowId)&&tab.windowId!==runtime.windowId)throw changed('执行标签所在窗口已变化，请回到原窗口核对。');
    if(!tab||tab.url!==bindingValue.url||tab.pendingUrl){if(tab&&!tab.pendingUrl)await throwIfChallenge(tab,kindFor(tab.id),bindingValue.url);throw changed(pageDiagnostic('执行页面已变化，任务已暂停。',bindingValue.url,tab?.pendingUrl||tab?.url));}
    const target={tabId:bindingValue.tabId,...(bindingValue.documentId?{documentIds:[bindingValue.documentId]}:{frameIds:[0]})};
    const args=[{expectedUrl:bindingValue.url,expectedAccountId:account?bindingValue.accountId||boundAccount:'',includeShops:false}];
    assertArgs(args);
    let result;try{[result]=await chromeApi.scripting.executeScript({target,world:'ISOLATED',func:readWorkbenchPageContext,args});}
    catch{await throwIfChallenge(tab,kindFor(tab.id),bindingValue.url);throw changed('执行文档已关闭或刷新，请核对未完成步骤。');}
    if(result?.result?.verification||result?.result?.connected===false)throw verification(tab,kindFor(tab.id),bindingValue.url);
    if(!result?.result||result.result.error||result.result.connected!==true||result.documentId&&bindingValue.documentId&&result.documentId!==bindingValue.documentId)throw changed(result?.result?.error||'执行文档或登录会话已变化。');
    if(account&&(!result.result.accountId||result.result.accountId!==bindingValue.accountId))throw changed('妙手账号已切换。');
  }
  async function invoke(bound,func,args,{mutation=false,account=new URL(bound.url).origin===WORKBENCH_ERP,onResult}={}){
    assertArgs(args);await verify(bound,account);
    if(mutation&&!bound.documentId)throw unsent('Chrome 未返回可绑定的文档标识，本次操作尚未提交。');
    const target={tabId:bound.tabId,...(bound.documentId?{documentIds:[bound.documentId]}:{frameIds:[0]})};
    let result;
    try{[result]=await chromeApi.scripting.executeScript({target,world:'ISOLATED',func,args});}
    catch{
      const actual=await tabsGet(bound.tabId);
      if(actual&&(actual.pendingUrl||actual.url!==bound.url)){
        throw fail(pageDiagnostic(mutation?'采集或写入意图已登记，网页随后发生变化，请核验原商品。':'读取期间网页发生变化。',bound.url,actual.pendingUrl||actual.url),{outcomeUnknown:mutation,requestNotSent:!mutation,scopeChanged:true});
      }
      throw fail('网页执行未返回明确结果，请先核对对应商品。',{outcomeUnknown:mutation,requestNotSent:!mutation});
    }
    const value=result?.result;
    if(value?.status==='verification'||value?.verification){const error=verification(await tabsGet(bound.tabId)||{id:bound.tabId,url:bound.url},kindFor(bound.tabId),bound.url);error.requestNotSent=value.requestNotSent!==false&&!value.outcomeUnknown;error.outcomeUnknown=value.outcomeUnknown===true;throw error;}
    if(value===undefined||value===null)throw fail('网页未返回可核对的结果。',{outcomeUnknown:mutation,requestNotSent:!mutation});
    if(value.error){
      const tab=await tabsGet(bound.tabId);
      if(tab)try{await throwIfChallenge(tab,kindFor(bound.tabId),bound.url);}catch(error){
        error.requestNotSent=value.requestNotSent===true||!mutation;error.outcomeUnknown=value.outcomeUnknown===true||mutation&&value.requestNotSent!==true;throw error;
      }
      const flags={code:value.code||undefined,scopeChanged:!!value.scopeChanged,requestNotSent:value.requestNotSent===true||!mutation,
        outcomeUnknown:mutation&&value.requestNotSent!==true||value.outcomeUnknown===true};
      if(Array.isArray(value.differences)){
        await verify(bound,account).catch(error=>{if(mutation){error.requestNotSent=false;error.outcomeUnknown=true;}throw error;});
        flags.verificationDifferences=value.differences;
        if(value.saveActual)flags.saveActual=value.saveActual;
      }
      throw fail(value.error,flags);
    }
    await onResult?.(value);
    try{await verify(bound,account);}catch(error){if(mutation&&value.requestNotSent!==true){error.requestNotSent=false;error.outcomeUnknown=true;}throw error;}
    return value;
  }
  async function connection({includeShops=true}={}){
    let tabs;try{tabs=await chromeApi.tabs.query({});}catch{return {erp:{connected:false,accountId:'',shops:[]},source:{connected:false},message:'无法读取浏览器标签页。',runtime:clone(runtime)};}
    const erpTabs=tabs.filter(tab=>{try{return (!Number.isInteger(runtime.windowId)||tab.windowId===runtime.windowId)&&new URL(tab.url).origin===WORKBENCH_ERP;}catch{return false;}});
    let erp={connected:false,accountId:'',shops:[]},source={connected:false},message='';
    for(const tab of erpTabs){try{const result=await probe(tab,includeShops);if(result.connected){erp={connected:true,accountId:result.accountId||'',shops:result.shops||[]};message=result.message||(!erp.accountId?'妙手未返回真实账号标识，写入暂不可用。':'');break;}}catch(error){message=error.message;}}
    const sourceTab=tabs.find(tab=>{try{return (!Number.isInteger(runtime.windowId)||tab.windowId===runtime.windowId)&&['https://www.shein.com.mx','https://shein.com.mx'].includes(new URL(tab.url).origin);}catch{return false;}});
    if(sourceTab)try{const result=await probe(sourceTab);source={connected:result.connected===true,verification:result.verification===true};}catch{}
    if(!erp.connected)message='请先在当前浏览器登录妙手，随后刷新工作台连接。';
    return {erp,source,message,runtime:clone({...runtime,accountId:boundAccount||erp.accountId})};
  }
  async function readNativeRecords(bound,items,query={}){
    const records=[],seen=new Set();let count;
    for(let pageNo=1;;pageNo++){
      const page=await invoke(bound,readWorkbenchNativePage,[{expectedUrl:bound.url,pageNo,...query,items:items.map(({id,sid})=>({id,sid}))}]);
      if(count!==undefined&&count!==page.total)throw changed('核对期间 TikTok 采集箱总数变化，请刷新后重新选择。');
      count=page.total;
      if(page.ids.some(id=>{if(seen.has(id))return true;seen.add(id);return false;}))
        throw changed('核对期间 TikTok 采集箱出现重复页或重复 ID，请刷新后重新选择。');
      records.push(...page.matches);
      if(seen.size===count)break;
      if(!page.ids.length||seen.size>count)throw changed('TikTok 采集箱记录数量不一致，请刷新后重新选择。');
    }
    return records;
  }
  async function nativeRecords(bound,items,{checkShop=true,expectedShopId=''}={}){
    const records=await readNativeRecords(bound,items);
    return items.map(item=>{
      const matches=records.filter(record=>record.id===item.id||record.sid===item.sid);
      if(matches.length!==1||matches[0].id!==item.id||matches[0].sid!==item.sid||!sameSourceUrl(matches[0].sourceUrl,item.sourceUrl))
        throw changed('原生商品 '+item.id+' 与货源 '+item.sid+' 在 TikTok 待发布列表中无法唯一对应，请刷新后重新选择。');
      const record=matches[0],scope=record.scopes.length===1?record.scopes[0]:null;
      if(expectedShopId&&(!scope||!scope.shopId&&scope.site!=='TIKTOKGLOBAL'||
         scope.shopId&&(scope.shopId!==String(expectedShopId)||scope.site!=='MX')))
        throw changed('原生商品 '+item.id+' 已关联其他店铺或站点，请重新核对改品对象。');
      if(checkShop&&(!scope||!scope.site||Boolean(scope.shopId)!==Boolean(item.shopId)||
        item.shopId&&String(item.shopId)!==scope.shopId||item.site&&String(item.site).toUpperCase()!==scope.site||
        item.shopName&&item.shopName!==scope.shopName))
        throw changed('原生商品 '+item.id+' 的店铺或站点已变化，请重新核对。');
      return {id:record.id,erpId:record.id,sid:record.sid,sourceUrl:record.sourceUrl,url:record.sourceUrl,accountId:bound.accountId,
        title:record.title||'',image:workbenchProductImage(record.image),
        shopId:scope?.shopId||'',shopName:scope?.shopName||'',site:scope?.site||''};
    });
  }
  async function resolveNativeItems(items,accountId){
    if(!Array.isArray(items)||!items.length||!accountId||items.some(item=>!/^\d{1,20}$/.test(item?.id)||!/^\d{1,20}$/.test(item.sid)||
       item.accountId!==accountId||!sameSourceUrl(item.sourceUrl,sourceUrl(item.sid)))||
       new Set(items.map(item=>item.id)).size!==items.length||new Set(items.map(item=>item.sid)).size!==items.length)
      throw unsent('请重新选择具有唯一妙手商品 ID、希音货源和当前账号的 TikTok 待发布商品。');
    const bound=await open('erp',WORKBENCH_TIKTOK);
    if(bound.accountId!==accountId)throw changed('商品记录所属妙手账号与当前账号不一致。');
    return nativeRecords(bound,items);
  }
  async function verifyShortcutContent(scope,{title,images}){
    const {accountId,erpId,site,shopId}=scope;
    const bound=await open('erp',WORKBENCH_TIKTOK);
    if(bound.accountId!==accountId)throw changed('快捷结果的妙手账号已变化。');
    const client=createMiaoshouPageClient({
      assertCurrent:()=>verify(bound),
      request:async(path,body,{write})=>{
        if(write)throw unsent('快捷结果核对仅允许读取。');
        const response=await fetchImpl(WORKBENCH_ERP+'/api'+path,{method:'POST',body,
          headers:{'content-type':'application/x-www-form-urlencoded; charset=UTF-8'},cache:'no-store',
          credentials:'include',redirect:'error',signal:AbortSignal.timeout(9000)});
        if(!response.ok)throw unsent('无法重读实际妙手商品的快捷结果。');
        return parseSellerJson(await response.text());
      }
    });
    const equalScope=(id,actualSite,actualShop)=>id===erpId&&actualSite===site&&String(actualShop||'')===shopId;
    const conflict=message=>fail(message,{requestNotSent:true,code:'WORKBENCH_SHORTCUT_REVIEW'});
    if(title){
      const rows=(await client.readItems('tiktok',[erpId],'title',site)).filter(row=>equalScope(row.id,row.raw.site,row.raw.shopId));
      if(rows.length!==1||rows[0].title.trim()!==title)throw conflict('快捷标题与妙手当前商品标题不一致，请先复核。');
    }
    if(images.length){
      const kinds=[...new Set(images.map(image=>image.position))];
      const rows=(await client.images('tiktok',[erpId],kinds,[{id:erpId,site,shopId}])).filter(row=>equalScope(row.id,row.site,row.shopId));
      if(rows.length!==1||images.some(({position,index,url})=>rows[0].errors?.[position]||
          (position==='sku'?rows[0].sku?.[index]?.url:rows[0][position]?.[index])!==url))
        throw conflict('快捷修图或套图与妙手当前图位不一致，请先复核。');
    }
  }
  async function erp(action,details={}){
    if(!['lookup','candidates','prepareShop','source','template','fill','save','verifySaved','cancelOwnEdit','publishDialog','publishSubmit','publishResult'].includes(action))throw unsent('未知的工作台 ERP 操作。');
    if(action!=='candidates'&&!/^\d{1,20}$/.test(String(details.sourceId??'')))throw unsent('货源 ID 无效。');
    if(!['lookup','candidates'].includes(action)&&!(typeof details.shop==='string'&&details.shop.trim()))throw unsent('请选择明确的妙手店铺。');
    const box=details.box||'tiktok';
    if(action==='lookup'&&(!['common','tiktok'].includes(box)||!(box==='common'?['noClaimed','claimed','collectFail']:['notPublished','published']).includes(details.status)))throw unsent('未知的采集箱查询状态。');
    const kind=action==='publishResult'?'history':box==='common'?'common':'erp',url=kind==='history'?WORKBENCH_HISTORY:kind==='common'?WORKBENCH_COMMON:WORKBENCH_TIKTOK;
    const bound=await open(kind,url,details.refresh===true||action==='verifySaved');
    if([details.accountId,details.expectedAccountId].some(value=>value&&String(value)!==bound.accountId))throw changed('商品记录所属妙手账号与当前账号不一致。');
    let targetShop;
    if(details.shop){
      const active=await probe(await tabsGet(bound.tabId),true,bound.accountId);
      targetShop=resolveWorkbenchShop((active.shops||[]).filter(item=>item.site==='MX'),details.expectedShopId||details.shop);
      if(active.documentId!==bound.documentId||active.url!==bound.url||!targetShop||details.expectedShopId&&String(targetShop.id)!==String(details.expectedShopId))
        throw changed('妙手墨西哥目标店铺或文档已变化，请重新核对实际店铺。');
    }
    if(details.expectedItemId){
      if(kind!=='erp'||!/^\d{1,20}$/.test(details.expectedItemId))throw changed('无法核对本次指定的妙手商品。');
      await nativeRecords(bound,[{id:String(details.expectedItemId),sid:String(details.sourceId),sourceUrl:sourceUrl(details.sourceId)}],
        {checkShop:false,expectedShopId:details.expectedShopId});
    }
    const {box:_box,refresh:_refresh,...cleanDetails}=details;
    if(targetShop)cleanDetails.shop=workbenchShopLabel(targetShop);
    return invoke(bound,erpPage,[{...cleanDetails,action,scope:scopePayload(bound)}],{mutation:writable.has(action)});
  }
  async function sourceDetails(item){
    const url=sourceClean(typeof item==='string'?item:item.url),sid=workbenchSourceId(url);
    if(typeof item==='object'&&item.sid&&String(item.sid)!==sid)throw unsent('货源 ID 与商品链接不一致。');
    let bound=await open('shein',url,false,{readOnly:true}),proof;
    const read=()=>invoke(bound,readSupplierProduct,[sid,{expectedUrl:bound.url,requireCategory:true}],{account:false});
    try{proof=await read();}catch(error){
      if(!bound.navigating||error.verification||!error.requestNotSent)throw error;
      // A site-issued canonical redirect can arrive while the first read is in flight.
      // Only that initial, read-only navigation may adopt the same product again.
      const actual=await tabsGet(bound.tabId);
      if(!actual||actual.pendingUrl||actual.url===bound.url||!sameSourceNavigation(actual.url,url))throw error;
      const current=await probe(actual);
      if(!current.connected||current.verification)throw verification(actual,'shein',url);
      await verify(current,false);
      runtime.documents.shein={url:current.url,documentId:current.documentId};bound=current;
      proof=await read();
    }
    if(proof.sourceId!==sid)throw changed('希音详情返回的货源与本次选择不一致。');
    if(!proof.title||!proof.category||!proof.image)throw unsent('希音商品详情尚未读取完整，请等待页面加载后继续。');
    const catalog=await references();
    if(!catalog?.entries?.length)throw unsent('工艺参考目录尚未加载，请稍后继续选款。');
    return screenWorkbenchSource(proof,catalog);
  }
  async function advanceListing(bound,previous,pageNumber){
    await verify(bound,false);
    if(!bound.documentId)throw unsent('无法绑定当前选款文档，请重新打开希音选款页。');
    const [receipt]=await chromeApi.scripting.executeScript({target:{tabId:bound.tabId,documentIds:[bound.documentId]},world:'ISOLATED',
      func:readWorkbenchListing,args:[{turn:true,previous,expectedUrl:bound.url}]}).catch(()=>[]);
    if(!receipt?.result?.scheduled||receipt.documentId!==bound.documentId)throw unsent('未确认希音下一页操作，已暂停选款。');
    const deadline=now()+22000;
    while(true){
      await ready();const tab=await tabsGet(bound.tabId);
      if(!tab)throw changed('希音选款标签已关闭。');
      const observed=tab.pendingUrl||tab.url,unchanged=tab.url===bound.url;
      if(!tab.pendingUrl&&observed!==bound.url&&listingNumber(observed)!==pageNumber+1){
        await throwIfChallenge(tab,'listing',WORKBENCH_SEARCH+'?page='+(pageNumber+1),'希音选款翻页');
        throw changed(pageDiagnostic('希音翻页离开了本次选款范围。',WORKBENCH_SEARCH+'?page='+(pageNumber+1),observed));
      }
      if(!tab.pendingUrl){
        let current;
        try{current=await probe(tab);}catch(error){
          const actual=await tabsGet(tab.id);
          if(!actual||actual.url===tab.url&&!actual.pendingUrl&&(tab.status==='complete'||error.scopeChanged))throw error;
        }
        if(current){
          if(!current.connected||current.verification)throw verification(tab,'listing',bound.url,'希音选款翻页');
          if(unchanged&&current.documentId!==bound.documentId)throw changed('选款页在原地址被重新加载，请核对后继续。');
          if(current.documentId&&(tab.status==='complete'||['interactive','complete'].includes(current.readyState))){
            let page;
            try{page=await invoke(current,readWorkbenchListing,[{previous,expectedUrl:current.url,observation:true}],{account:false});}
            catch(error){const actual=await tabsGet(tab.id);if(error.verification||!actual||actual.url===tab.url&&!actual.pendingUrl)throw error;}
            if(page?.cards?.length&&page.signature&&page.signature!==previous&&(!unchanged||page.clicked)){
              runtime.documents.listing={url:current.url,documentId:current.documentId};
              return {bound:current,page};
            }
          }
        }
      }
      if(now()>=deadline)throw unsent(pageDiagnostic('下一页未返回新的商品卡片，请核对后继续选款。',WORKBENCH_SEARCH+'?page='+(pageNumber+1),observed));
      await sleep(200);
    }
  }
  async function discover(workflow,quantity,skip=new Set(),saved={}){
    if(!['collect','collect_edit','edit'].includes(workflow)||!Number.isSafeInteger(quantity)||quantity<1)throw unsent('处理流程或数量无效。');
    if(workflow==='edit'){
      const {ids}=await erp('candidates',{limit:quantity,skip:[...skip].filter(id=>/^\d{1,20}$/.test(id))});
      return ids.map(sid=>({sid,url:sourceUrl(sid)}));
    }
    let pageNumber=saved.pageNumber||1;
    const seen=new Set(saved.seen),visited=new Set(saved.visited),result=saved.result||[];
    const progress={scanned:0,checked:0,eligible:0,duplicate:0,skipped:0,...saved.progress};
    if(result.length>=quantity)return result;
    let bound=await open('listing',saved.url||WORKBENCH_SEARCH,!saved.signature,{readOnly:true});
    let page=await invoke(bound,readWorkbenchListing,[{turn:false,previous:'',expectedUrl:bound.url}],{account:false});
    let resume=saved.signature?saved:null;
    const persist=(candidates,cursor,sourceId)=>onProgress({
      stage:'discovery',label:sourceId?'核对选款材质与壳型':'正在扫描希音选款',sourceId,discovery:progress,
      selectionCheckpoint:{pageNumber,url:bound.url,signature:page.signature,seen:[...seen],visited:[...visited],result,progress,candidates,cursor}
    });
    if(resume&&page.signature!==resume.signature){
      for(const candidate of (resume.candidates||[]).slice(resume.cursor||0))seen.delete(candidate.sid);
      if(resume.betweenWaves){
        // A completed wave may have left the list open long enough for its cards to reorder.
        // Previous decisions still belong to the batch; only unexamined cards are reconsidered.
        visited.delete(page.signature);
        resume=null;
      }else{
        await onProgress({stage:'discovery',label:'选款列表已变化',discovery:progress,
          selectionCheckpoint:{pageNumber,url:bound.url,seen:[...seen],visited:[...visited],result,progress}});
        throw changed('希音第 '+pageNumber+' 页选款内容已变化。已保留核对结果，请继续选款以核对这一页的新候选。');
      }
    }
    while(page.cards.length){
      if(!page.signature||!resume&&visited.has(page.signature))throw unsent('希音重复返回已扫描的页面，请核对分页后继续。');
      visited.add(page.signature);
      const candidates=resume?.candidates||[];
      for(const card of resume?[]:page.cards){
        progress.scanned++;
        let sid;try{sid=workbenchSourceId(card.url);}catch{progress.skipped++;continue;}
        const sales=workbenchSalesValue(card.text);
        if(skip.has(sid)||seen.has(sid)){progress.duplicate++;continue;}
        if(sales===null){progress.skipped++;continue;}
        seen.add(sid);candidates.push({sid,url:sourceClean(card.url),title:card.title,sales,salesEvidence:card.text.split('\n').find(line=>workbenchSalesValue(line)!==null)||card.text});
      }
      const cursor=resume?.cursor||0;
      resume=null;
      candidates.sort((a,b)=>b.sales-a.sales);
      await persist(candidates,cursor);
      for(let index=cursor;index<candidates.length;index++){
        await ready();
        const candidate=candidates[index],proof=await sourceDetails(candidate);
        progress.checked++;
        if(proof.accepted){result.push({...candidate,sourceProof:proof,sourceTitle:proof.title,image:proof.image});progress.eligible++;}
        else{progress.skipped++;await onAttention(proof.reason);}
        await persist(candidates,index+1,candidate.sid);
        if(result.length>=quantity)return result;
      }
      if(!page.next)break;
      ({bound,page}=await advanceListing(bound,page.signature,pageNumber++));
    }
    return result;
  }
  async function lookup(sid,status,box='tiktok',refresh=false){
    const bound=await open(box==='common'?'common':'erp',box==='common'?WORKBENCH_COMMON:WORKBENCH_TIKTOK,refresh,{readOnly:true});
    let records;
    try{records=await readNativeRecords(bound,[{id:'',sid}],{box,status});}catch(error){
      if(error.scopeChanged||error.verification)throw error;
      // Older ERP builds can still expose the status and a unique row through
      // their own UI. An inconclusive API response by itself never proves absence.
      return invoke(bound,erpPage,[{sourceId:sid,action:'lookup',status,scope:scopePayload(bound)}]);
    }
    if(!records.length)return {found:false,tiktok:false};
    if(records.length!==1||records[0].sid!==sid)throw changed('妙手列表无法唯一核对本次货源，请按货源 ID 重新核验。');
    const record=records[0];
    return {found:true,tiktok:record.tiktok===true,erpId:record.id,scopes:record.scopes,recordAt:record.recordAt};
  }
  async function findCollected(row,{refresh=false}={}){
    if(row.accountId){if(boundAccount&&String(row.accountId)!==boundAccount)throw changed('商品所属妙手账号与本次任务不一致。');boundAccount=runtime.accountId=String(row.accountId);}
    const pending=await lookup(String(row.sid),'notPublished','tiktok',refresh);
    if(!pending.found)return null;
    if(row.erpId&&String(row.erpId)!==pending.erpId||row.shopId&&!pending.scopes?.some(scope=>scope.shopId===String(row.shopId)&&(!row.site||scope.site===String(row.site).toUpperCase())))
      throw changed('采集箱商品的妙手 ID、店铺或站点与原记录不一致。');
    return {found:true,collected:true,collectionVerified:true,collectionCheck:'tiktok_pending',collectionOrigin:refresh?'verified':'existing',status:'collected',accountId:boundAccount,...(pending.erpId?{erpId:pending.erpId}:{}),...(pending.recordAt?{collectionRecordAt:pending.recordAt}:{})};
  }
  async function verifyCollection(row){
    const sid=String(row.sid),pending=await findCollected(row,{refresh:true});
    if(pending)return pending;
    const published=await lookup(sid,'published');
    if(published.found)return {found:true,collectionCheck:'tiktok_published',status:'published',accountId:boundAccount,erpId:published.erpId};
    if((await lookup(sid,'noClaimed','common',true)).found)return {found:true,collectionCheck:'common_unclaimed',status:'needs_review',accountId:boundAccount};
    const claimed=await lookup(sid,'claimed','common');
    if(claimed.found)return {found:true,collectionCheck:claimed.tiktok?'common_claimed_tiktok':'common_claimed',status:'needs_review',accountId:boundAccount};
    const failed=await lookup(sid,'collectFail','common');
    if(failed.found){
      const pending=row.pending;
      const failureKey=failed.erpId&&failed.recordAt?failed.erpId+' '+failed.recordAt:'';
      const currentFailure=pending?.kind==='collect'&&pending.clicked===true&&pending.failureObserved===true&&
        pending.failureBaseline!==undefined&&pending.failureBaseline!==failureKey&&pending.sid===sid&&pending.accountId===boundAccount&&Boolean(failureKey);
      return {found:true,collectionCheck:currentFailure?'failed_current':'common_failed',status:'needs_review',accountId:boundAccount,...(currentFailure?{failureKey}:{})};
    }
    return {found:false,collectionCheck:'missing',status:'needs_review',accountId:boundAccount};
  }
  async function collect(row,mark=async()=>{}){
    const sid=String(row.sid),url=sourceClean(row.url);
    if(workbenchSourceId(url)!==sid)throw unsent('货源 ID 与商品链接不一致。');
    let unresolvedIntent=false,origin='claimed';
    const confirmed=(collectionOrigin,receipt)=>({collected:true,collectionCheck:'tiktok_pending',collectionVerified:true,collectionOrigin,accountId:boundAccount,...(receipt?.erpId?{erpId:receipt.erpId}:{}),...(receipt?.recordAt?{collectionRecordAt:receipt.recordAt}:{})});
    await onProgress({stage:'box',label:'核对采集箱记录',sourceId:String(row.sid)});
    try {
    const priorConfirmed=row.collectorConfirmed||row.collector_confirmed||row.collectionVerified||row.collection_verified||
      ['common_unclaimed','common_claimed','common_claimed_tiktok','tiktok_pending'].includes(row.collectionCheck??row.collection_check);
    if((row.collectIntent||row.collect_intent)&&!priorConfirmed)throw fail('上次已发出采集请求，尚未确认插件结果。请等插件结束后点「核验入箱」。',{outcomeUnknown:true});
    if(row.accountId){if(boundAccount&&String(row.accountId)!==boundAccount)throw changed('商品所属妙手账号已变化。');boundAccount=runtime.accountId=String(row.accountId);}
    const existing=await lookup(sid,'notPublished');
    if(existing.found)return confirmed(row.pending?'verified':'existing',existing);
    if((await lookup(sid,'published')).found)throw fail('妙手已有该货源的发布记录。',{code:'WORKBENCH_ALREADY_PUBLISHED',requestNotSent:true});
    let common=(await lookup(sid,'noClaimed','common')).found,claimStatus='noClaimed';
    if(!common){
      const claimed=await lookup(sid,'claimed','common');
      if(claimed.tiktok){
        await mark({pending:{kind:'claim',sid,accountId:boundAccount,startedAt:now(),external:true}});
        throw fail('公用采集箱显示已认领到 TikTok，请核对待发布与发布记录。',{outcomeUnknown:true});
      }
      if(claimed.found){common=true;claimStatus='claimed';}
    }
    if(!common){
      const failedBefore=await lookup(sid,'collectFail','common');
      const failureBaseline=failedBefore.found?(failedBefore.erpId&&failedBefore.recordAt?failedBefore.erpId+' '+failedBefore.recordAt:null):'';
      if(failedBefore.found&&(!failureBaseline||row.collectionFailureKey!==failureBaseline))throw fail('妙手已有该货源的历史采集失败记录，已跳过。',{requestNotSent:true,code:'WORKBENCH_SOURCE_REVIEW'});
      if(row.collectIntent||row.collect_intent)throw fail('此前已触发采集，等待妙手确认入箱，避免重复提交。',{outcomeUnknown:true});
      const proof=await sourceDetails(row);if(!proof.accepted)throw unsent(proof.reason);
      if(row.sourceProof&&(!row.sourceProof.accepted||!sameProof(row.sourceProof,proof)))throw changed('希音商品详情已变化，需重新核对后才能采集。');
      await mark({sourceProof:proof,sourceTitle:proof.title,image:proof.image,accountId:boundAccount});
      const bound=await binding('shein',false),readyResult=await invoke(bound,inspectPage,[null,false,scopePayload(bound)],{account:false});
      if(readyResult.status==='collectionLoading')throw fail('妙手采集插件正在处理，请等待空闲后再核对。',{requestNotSent:true,code:'WORKBENCH_SERVICE'});
      if(readyResult.status!=='collectReady'||readyResult.sourceId!==sid)throw fail('未找到当前商品的妙手采集按钮，请核对当前浏览器的采集插件。',{requestNotSent:true,code:'WORKBENCH_SERVICE'});
      const actual=screenWorkbenchSource(await invoke(bound,readSupplierProduct,[sid,{expectedUrl:bound.url}],{account:false}),await references());
      if(!actual.accepted||!sameProof(proof,actual))throw changed('希音商品详情已变化，需重新核对后才能采集。');
      await binding('erp',true);
      await mark({collectIntent:true,collectionAbsentBefore:true,pending:{kind:'collect',sid,accountId:boundAccount,tabId:bound.tabId,documentId:bound.documentId,startedAt:now(),failureBaseline,...(sourceNavigation?.sourceId===sid?{sourceNavigation}: {})},stage:'已登记采集操作'});
      unresolvedIntent=true;
      const triggered=await dispatchCollection(bound,inspectPage,[sid,false,scopePayload(bound)],'collect',false,result=>result.sourceId===sid&&result.status==='collectionTriggered');
      if(!['collectionTriggered','collectionLoading'].includes(triggered.status)){await mark({collectIntent:false,pending:null});unresolvedIntent=false;throw unsent('妙手未触发采集，请检查当前商品页。');}
      const outcome=await waitForWorkbenchCollection(()=>invoke(bound,inspectPage,[sid,true,scopePayload(bound)],{account:false}),
        {checkpoint,onAttention:async message=>{await onAttention(message);if(message)await onProgress({stage:'collect_wait',label:message.split(' · ')[0],sourceId:sid,attention:message});},now,sleep});
      origin=outcome==='collectionDuplicate'?'existing':'new';
      if(outcome!=='collectionQuiet')await mark({collectorConfirmed:true});
      common=(await lookup(sid,'noClaimed','common',true)).found;
      if(!common){
        const pending=await lookup(sid,'notPublished','tiktok',true);
        if(pending.found){const result=confirmed(origin,pending);await mark({...result,collectorConfirmed:true,pending:null});return result;}
        if((await lookup(sid,'collectFail','common')).found)throw fail('妙手公用采集箱显示采集失败，请按货源 ID 查看原因。',{outcomeUnknown:true});
        throw fail('已按货源 ID 核验，采集箱暂未查到。可稍后点「核验入箱」。',{outcomeUnknown:true});
      }
      await mark({collectorConfirmed:true,collectionCheck:'common_unclaimed',collectionOrigin:origin,pending:null});unresolvedIntent=false;
    }
    if(row.claimIntent||row.claim_intent)throw fail('此前已发起认领，等待 TikTok 采集箱确认，避免重复提交。',{outcomeUnknown:true});
    const bound=await open('common',WORKBENCH_COMMON);
    await onProgress({stage:'claim',label:'认领到 TikTok 采集箱',sourceId:sid});
    await mark({claimIntent:true,pending:{kind:'claim',sid,accountId:boundAccount,tabId:bound.tabId,documentId:bound.documentId,startedAt:now()}});
    unresolvedIntent=true;
    const claimed=await dispatchCollection(bound,claimProduct,[sid,claimStatus,scopePayload(bound)],'claim',true,result=>result.status==='claimTriggered');
    if(claimed.status!=='claimTriggered'){await mark({claimIntent:false,pending:null});unresolvedIntent=false;throw unsent('妙手未触发 TikTok 认领，请核对该货源记录。');}
    for(let attempt=0;attempt<5;attempt++){
      await ready();await sleep(1200);const pending=await lookup(sid,'notPublished','tiktok',true);
      if(pending.found){const result=confirmed(origin==='existing'?'claimed':origin,pending);await mark({...result,pending:null});return result;}
    }
    throw fail('已发起认领，等待 TikTok 未发布列表确认。',{outcomeUnknown:true});
    } catch (error) {
      // A later read failure or pause is not proof that the earlier collection/claim was unsent.
      if(unresolvedIntent){
        if(error.collectorFailed)await mark({collectionFailureObserved:true});
        error.requestNotSent=false;error.outcomeUnknown=true;
        if(error.scopeChanged&&!error.message.includes('意图已登记')){
          const tab=await tabsGet(runtime.tabs.shein);
          const detail=error.message.includes('实际为')?error.message:pageDiagnostic(error.message,url,tab?.pendingUrl||tab?.url);
          error.message='货源 '+sid+' 的操作意图已登记，结果待核验。'+detail;
        }
      }
      throw error;
    }
    async function dispatchCollection(bound,func,args,kind,account,isTriggered){
      try{
        const result=await invoke(bound,func,args,{mutation:true,account,onResult:async value=>{
          if(isTriggered(value))await mark({collectionClick:kind,stage:kind==='collect'?'采集按钮已触发':'认领按钮已触发'});
        }});
        if(result.requestNotSent===true)throw changed('执行页在操作前已变化，请重新核对货源 '+sid+'。');
        return result;
      }catch(error){
        if(error.requestNotSent===true&&!error.outcomeUnknown){
          await mark({[kind+'Intent']:false,pending:null});
          unresolvedIntent=false;
        }
        throw error;
      }
    }
  }
  function publicationTarget(row,shop){
    if(row.status==='published'||!row.verified||!row.temporaryShop||!shop||!row.approvedShopId)throw unsent('商品已上架或尚未具备上架核验条件。');
    if(row.accountId){if(boundAccount&&String(row.accountId)!==boundAccount)throw changed('待上架商品所属妙手账号不一致。');boundAccount=runtime.accountId=String(row.accountId);}
    const shopId=String(row.approvedShopId);
    return {sourceId:String(row.sid),shop:shopId,expectedShopId:shopId,expectedAccountId:row.accountId,...(row.erpId?{expectedItemId:String(row.erpId)}:{})};
  }
  async function assertApprovedShop(target){
    const current=await connection(),selected=resolveWorkbenchShop(current.erp.shops.filter(item=>item.site==='MX'),target.expectedShopId);
    if(!current.erp.accountId||current.erp.accountId!==boundAccount||String(selected?.id)!==target.expectedShopId)
      throw unsent('上架店铺与本次确认的真实店铺不一致，请重新核对实际店铺。');
  }
  async function preparePublication(row,shop,mark=async()=>{}, {reprepare=false}={}){
    const target=publicationTarget(row,shop),expected=row.verified;
    if(typeof expected.title!=='string'||typeof expected.description!=='string'||!Array.isArray(expected.images)||!Array.isArray(expected.sku))
      throw unsent('缺少可核对的四项商品内容。');
    const previousShopId=row.verifiedShopId||row.editShopId;
    const sameShop=previousShopId?String(previousShopId)===target.shop:row.temporaryShop===target.shop||row.temporaryShop===shop;
    await assertApprovedShop(target);
    if(sameShop&&!reprepare){
      const actual=await erp('verifySaved',{...target,expected});
      const differences=verificationDifferences(actual,expected);
      if(differences.length)throw fail('发布店铺保存回读不一致。',{requestNotSent:true,verificationDifferences:differences,saveActual:actual});
      return actual;
    }
    const preparation={shop,shopId:target.shop,expected};
    const pending={sid:target.sourceId,shop,shopId:target.shop,accountId:boundAccount,startedAt:now()};
    await mark({publishPreparation:{...preparation,phase:'prepare'},pending:{...pending,kind:'prepareShop'},stage:'核对发布使用店铺'});
    await erp('prepareShop',target);
    const {sku}=await erp('template',{...target,template:row.template});
    if(JSON.stringify(sku)!==JSON.stringify(expected.sku))throw unsent('最终店铺的模板 SKU 与已保存商品不一致，请在妙手核对。');
    const filled=await erp('fill',{...target,draft:expected,expected:{sku,urls:row.sourceImages,...(row.shortcutImageUrls?.length?{appendUrls:row.shortcutImageUrls}:{})}});
    const preparedDifferences=verificationDifferences(filled,expected);
    if(preparedDifferences.length)throw fail('换店填写内容与原保存核验不一致。',{requestNotSent:true,verificationDifferences:preparedDifferences,saveActual:filled});
    await mark({publishPreparation:{...preparation,phase:'save',expected:filled},pending:{...pending,kind:'save',expected:filled},stage:'保存并重开核验发布店铺'});
    let actual;
    try{actual=await erp('save',{...target,expected:filled});}
    catch(error){
      // Keep the previous writes and expectation, but allow an explicit preparation retry if save never reached the page.
      if(error.requestNotSent&&!error.outcomeUnknown)
        await mark({publishPreparation:{...preparation,phase:'prepare',expected:filled},pending:{...pending,kind:'prepareShop'},stage:'发布店铺尚未提交保存'});
      throw error;
    }
    const differences=verificationDifferences(actual,filled);
    if(differences.length)throw fail('发布店铺保存回读不一致。',{outcomeUnknown:true,verificationDifferences:differences,saveActual:actual});
    return actual;
  }
  async function publish(row,shop,mark=async()=>{}){
    const target=publicationTarget(row,shop);
    const verified=await preparePublication(row,shop,mark);
    const pending={sid:target.sourceId,shop,shopId:target.shop,accountId:boundAccount,startedAt:now()};
    await mark({verifiedShopId:target.shop,publishPreparation:{shop,shopId:target.shop,expected:verified,phase:'save'},pending:{...pending,kind:'save',expected:verified},stage:'核对发布窗口'});
    await erp('publishDialog',target);
    await assertApprovedShop(target);
    await mark({status:'publish_unknown',finalShop:shop,finalShopId:target.shop,publishPreparation:null,pending:{...pending,kind:'publish'}},{beforeSubmit:true});
    await erp('publishSubmit',target);
    await mark({status:'submitted',finalShop:shop,finalShopId:target.shop,pending:{...pending,kind:'publication'}});
    return {status:'submitted',accountId:boundAccount,finalShop:shop};
  }
  async function publication(row){
    const shopId=row.finalShopId||row.pending?.shopId;
    return erp('publishResult',{sourceId:String(row.sid),shop:row.finalShop||row.temporaryShop,accountId:String(row.accountId||boundAccount),...(shopId?{expectedShopId:String(shopId)}:{})});
  }
  async function waitingTab(waiting){
    if(!waiting||!waiting.kind||runtime.tabs[waiting.kind]!==waiting.tabId||waiting.accountId!==boundAccount)throw changed('待验证任务的执行环境已变化。');
    const tab=await tabsGet(waiting.tabId);
    if(!tab)throw unsent('待验证页面已关闭，请点「前往验证页面」重新打开。');
    if(tab.pendingUrl)throw unsent('待验证页面正在加载，请等页面稳定后继续。');
    const expected=new URL(waiting.expectedUrl),actual=new URL(tab.url);
    if(actual.origin!==expected.origin||![WORKBENCH_ERP,'https://www.shein.com.mx','https://shein.com.mx'].includes(actual.origin))throw changed('待验证页面已离开授权网站。');
    const current=await probe(tab,false);
    if(tab.status==='loading'&&!current.verification)throw unsent('待验证页面正在加载，请等页面稳定后继续。');
    if(!current.verification){
      if(waiting.sourceId){let sid;try{sid=workbenchSourceId(tab.url);}catch{}if(sid!==waiting.sourceId)throw changed('验证页面已切换到其他货源。');}
      else if(actual.pathname!==expected.pathname)throw changed('验证页面未返回本次授权路由。');
    }
    return {tab,current};
  }
  async function openVerification(waiting){
    if(!waiting||!waiting.kind||runtime.tabs[waiting.kind]!==waiting.tabId||waiting.accountId!==boundAccount)throw changed('待验证任务的执行环境已变化。');
    const live=await connection({includeShops:false});
    if(live.erp.connected&&live.erp.accountId!==waiting.accountId)throw changed('当前妙手账号与待验证任务不同。');
    const current=await tabsGet(waiting.tabId);
    if(current){
      if(Number.isInteger(runtime.windowId)&&current.windowId!==runtime.windowId)throw changed('待验证标签已不在原窗口。');
      if(!current.pendingUrl&&current.status!=='loading')await waitingTab(waiting);
      await chromeApi.tabs.update(current.id,{active:true});
      return {opened:true,tabId:current.id};
    }
    if(!live.erp.connected||live.erp.accountId!==waiting.accountId)throw changed('请恢复原妙手账号后再打开原验证页面。');
    const expected=new URL(waiting.expectedUrl);
    if(![WORKBENCH_ERP,'https://www.shein.com.mx','https://shein.com.mx'].includes(expected.origin))throw changed('待验证页面已离开授权网站。');
    const tab=await chromeApi.tabs.create({url:expected.href,active:true,...(Number.isInteger(runtime.windowId)?{windowId:runtime.windowId}:{})});
    if(pool)await pool.register(scope,waiting.kind,tab);
    runtime.tabs[waiting.kind]=tab.id;
    delete runtime.documents[waiting.kind];
    return {opened:true,tabId:tab.id,reopened:true};
  }
  async function resumeVerification(waiting,row){
    const {tab,current}=await waitingTab(waiting);
    if(!current.connected||current.verification)throw verification(tab,waiting.kind,waiting.expectedUrl,waiting.phase);
    const live=await connection();
    if(!live.erp.connected||live.erp.accountId!==waiting.accountId)throw changed('请恢复原妙手账号后再继续此任务。');
    if(waiting.sourceId){
      const target={tabId:tab.id,...(current.documentId?{documentIds:[current.documentId]}:{frameIds:[0]})};
      const [read]=await chromeApi.scripting.executeScript({target,world:'ISOLATED',func:readSupplierProduct,args:[waiting.sourceId,{expectedUrl:tab.url,requireCategory:true}]});
      if(read?.result?.verification)throw verification(tab,waiting.kind,waiting.expectedUrl,waiting.phase);
      const proof=screenWorkbenchSource(read?.result,await references());
      if(read?.result?.sourceId!==waiting.sourceId)throw changed('验证后的页面未能确认原货源。');
      if(!read.result.title||!read.result.category||!read.result.image)throw unsent('验证已解除，商品详情仍在加载，请稍后继续。');
      if(row?.sourceProof&&!sameProof(row.sourceProof,proof))throw changed('验证已解除，但已选商品的详情或图片依据发生变化，请核对该商品。');
    }
    const actual=await tabsGet(tab.id);if(!actual||actual.url!==tab.url||actual.pendingUrl)throw changed('核对期间验证页面再次变化。');
    const final=await probe(actual,false,new URL(tab.url).origin===WORKBENCH_ERP?waiting.accountId:'');
    if(!final.connected||final.verification)throw verification(actual,waiting.kind,waiting.expectedUrl,waiting.phase);
    if(final.documentId!==current.documentId)throw changed('核对期间验证文档再次刷新。');
    // Only this explicit user command grants a replacement document.
    runtime.documents[waiting.kind]={url:tab.url,documentId:current.documentId};
    if(pool)await pool.record(scope,waiting.kind,tab.id,runtime.documents[waiting.kind]).catch(()=>{});
    return {verified:true,runtime:clone(runtime),sourceId:waiting.sourceId||''};
  }
  async function cleanup(row){if(row.temporaryShop&&!row.pending&&!row.saveExpected&&runtime.tabs.erp!==undefined)return erp('cancelOwnEdit',{sourceId:String(row.sid),shop:row.temporaryShop,...(row.erpId?{expectedItemId:row.erpId}:{})});}
  async function collectionIdle(row){
    const pending=row.pending;
    if(!pending)return true;
    const tab=await tabsGet(pending.tabId);
    // A closed execution document cannot be reused. Keep its receipt unresolved
    // and let the new, independently checked document report its own collector state.
    if(pending.external)return true;
    if(!tab)return now()-pending.startedAt>5*60*1000;
    if(pending.kind==='collect'&&pending.documentId&&!tab.pendingUrl&&!sameSourceNavigation(tab.url,row.url)&&now()-pending.startedAt>5*60*1000){
      try{return (await probe(tab)).documentId!==pending.documentId;}catch{return false;}
    }
    if(pending.kind!=='collect'||tab.pendingUrl||!pending.documentId||!sameSourceNavigation(tab.url,row.url))return false;
    try{
      const state=await invoke({tabId:tab.id,documentId:pending.documentId,url:tab.url},inspectPage,[row.sid,true,{url:tab.url}],{account:false});
      return ['collectionSucceeded','collectionDuplicate','collectionFailed','collectionQuiet'].includes(state.status);
    }catch{return false;}
  }
  async function releaseTabs(){
    await pool?.release(scope,lease,runtime.tabs,protectedTabs,async(tab,entry)=>{
      const current=await probe(tab,false,['erp','common'].includes(entry.kind)?scope.accountId:'').catch(()=>null);
      return current?.connected===true&&!current.verification&&current.documentId===entry.documentId;
    },(kind,tabId)=>onTabAction({kind,tabId,action:'close'}));
  }
  return {runtime,context:connection,discover,resolveNativeItems,verifyShortcutContent,sourceDetails,collect,erp,preparePublication,publish,publication,cleanup,findCollected,verifyCollection,collectionIdle,openVerification,resumeVerification,releaseTabs};
}
