import {erpPage} from './workbench-page-erp.js';
import {claimProduct} from './workbench-page-claim.js';
import {inspectPage} from './workbench-page-collector.js';
import {observeCollectionNavigation} from './workbench-collection-navigation.js';
import {readSupplierProduct} from './workbench-page-source.js';
import {readWorkbenchPageContext,readWorkbenchListing,checkWorkbenchListingBadges,readWorkbenchNativePage,sourceChallengeSelector} from './workbench-page-context.js';
import {resolveWorkbenchShop,workbenchShopLabel} from './workbench-shops.js';
import {workbenchTabPool} from './workbench-tabs.js';
import {collectionSourceId,safeProductImage,sourceUrl,verificationDifferences} from './workbench-model.js';
import {createMiaoshouPageClient} from './miaoshou-page-tools-adapter.js';
import {parseSellerJson} from './product-actions.js';

export const WORKBENCH_ERP='https://erp.91miaoshou.com';
export const WORKBENCH_TIKTOK=WORKBENCH_ERP+'/tiktok/collect_box/items';
export const WORKBENCH_COMMON=WORKBENCH_ERP+'/common_collect_box/items';
export const WORKBENCH_HISTORY=WORKBENCH_ERP+'/tiktok/move_collect/history';
export const WORKBENCH_SEARCH='https://www.shein.com.mx/Cases-c-3340.html';
const selectionFeeds=[
  {label:'热销榜',url:WORKBENCH_SEARCH+'?sort=8'},
  {label:'新品',url:WORKBENCH_SEARCH+'?sort=9'}
];
const fail=(message,flags={})=>Object.assign(new Error(message),flags);
const unsent=message=>fail(message,{requestNotSent:true});
const changed=message=>fail(message,{requestNotSent:true,scopeChanged:true});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const collectionReceiptRetryMs=5000;
const collectionSubmissionWaitMs=120000;
const collectionReadbackOffsets=[0,5000,20000,60000];
const collectionLateReadbackMs=600000;
function collectionRecordTime(recordAt){
  return Date.parse(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(recordAt)?recordAt.replace(' ','T')+'+08:00':recordAt);
}
function sinceClick(record,clickedAt){
  return Number.isFinite(clickedAt)&&collectionRecordTime(record.recordAt)>=Math.floor(clickedAt/1000)*1000;
}
function listingReceiptOptions(row){
  if(!row.pending?.listingChecked)return {};
  return {since:row.pending.clickedAt??null,requireList:true};
}
function currentCollectionFailure(record,baseline,clickedAt){
  const key=record.erpId&&record.recordAt?record.erpId+' '+record.recordAt:'';
  const createdAt=collectionRecordTime(record.recordAt);
  return record.found&&typeof baseline==='string'&&key&&key!==baseline&&
    Number.isFinite(clickedAt)&&createdAt>=Math.floor(clickedAt/1000)*1000?key:'';
}
const collectionSubmissionPollMs=500;
const verificationStableMs=1500;
const verificationLoadLimitMs=3000;
const pluginWaitMs=15000;
const pluginPollMs=250;
const pluginWaitReasons={
  collectorMissing:'妙手采集按钮尚未出现',collectorAmbiguous:'妙手采集按钮无法唯一定位',
  collectorDisabled:'妙手采集按钮暂不可用',collectionLoading:'妙手采集插件仍在处理'
};
const clone=value=>structuredClone(value);
const writable=new Set(['prepareShop','fill','save','publishDialog','publishSubmit','cancelOwnEdit']);
export function workbenchSourceId(value){
  let url;try{url=new URL(value);}catch{throw unsent('请填写希音墨西哥站商品详情链接。');}
  const sid=url.pathname.match(/(?:-p-|\/p-p-)([0-9]{1,20})\.html$/)?.[1];
  if(url.protocol!=='https:'||url.port||url.username||url.password||!['shein.com.mx','www.shein.com.mx'].includes(url.hostname)||!sid)throw unsent('请使用希音墨西哥站商品详情链接。');
  return sid;
}
const sourceClean=value=>{workbenchSourceId(value);const url=new URL(value);url.hostname='www.shein.com.mx';url.search='';url.hash='';return url.href;};
function sameSourceUrl(actual,expected){
  try{return workbenchSourceId(actual)===workbenchSourceId(expected);}catch{return false;}
}
function sameSourceNavigation(actual,expected){
  return sameSourceUrl(actual,expected)&&new URL(actual).origin===new URL(expected).origin;
}
function sameSourcePath(actual,expected){
  if(!sameSourceNavigation(actual,expected))return false;
  const a=new URL(actual),b=new URL(expected);
  return a.pathname===b.pathname&&a.hash===b.hash;
}
function listingIdentity(value) {
  try {
    const url=new URL(value);
    if(url.origin!=='https://www.shein.com.mx'||url.hash||url.username||url.password)return null;
    const params=url.searchParams,keys=[...params.keys()],page=params.get('page')??'1';
    if(new Set(keys).size!==keys.length||!/^[1-9]\d{0,7}$/.test(page))return null;
    const legacy=url.pathname==='/pdsearch/funda/';
    if(legacy){
      if(keys.some(key=>!['page','force_suggest'].includes(key))||(params.get('force_suggest')??'1')!=='1')return null;
      return {feed:'legacy',page:Number(page)};
    }
    if(url.pathname!=='/Cases-c-3340.html'||keys.some(key=>!['page','sort','source','sourceStatus'].includes(key)))return null;
    const sort=params.get('sort')??'';
    if(!['','8','9'].includes(sort)||params.has('sort')&&!sort)return null;
    if((params.has('source')||params.has('sourceStatus'))&&(!sort||params.get('source')!=='sort'||params.get('sourceStatus')!=='1'))return null;
    return {feed:sort,page:Number(page)};
  }catch{return null;}
}
function matchesListing(actual,expected,offset=0){
  const a=listingIdentity(actual),b=listingIdentity(expected);
  return Boolean(a&&b&&a.feed===b.feed&&a.page===b.page+offset);
}
function pageLabel(value){
  if(value===WORKBENCH_TIKTOK)return '妙手 TikTok 采集箱';
  if(value===WORKBENCH_COMMON)return '妙手认领页';
  if(value===WORKBENCH_HISTORY)return '妙手发布记录';
  const listing=listingIdentity(value);
  if(listing)return '希音'+({8:'热销榜',9:'新品'}[listing.feed]||'选款')+'第 '+listing.page+' 页';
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
function collectionNavigation(sourceId,url,at,observer){
  try {
    const to=workbenchSourceId(url);
    return to===sourceId?null:{from:sourceId,to,at,observer};
  } catch { return null; }
}
const normalized=value=>String(value??'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').match(/[a-z0-9]+/g)?.join(' ')||'';
export const workbenchProductImage=safeProductImage;
const caseName=/\b(?:fundas?|carcasas?|estuches?|cases?|covers?|protective shells?)\b/;
const phoneName=/\b(?:moviles?|celulares?|telefonos?|phones?|smartphones?|iphone|galaxy|redmi|xiaomi|huawei|pixel|motorola|oppo|honor|oneplus|poco)\b/;
const phoneCaseCategory=/^(?:(?:fundas?|carcasas?|estuches?)(?: de moda| basicas?)? (?:para |de )?(?:telefonos?(?: moviles?)?|moviles?|celulares?)|(?:cell |mobile )?phone cases?)$/;
const otherDevice=/\b(?:air ?p ?ods|air ?tags?|auriculares|earphones?|earbuds?|headphones?|tablets?|ipad|galaxy tab|kindle|portatiles?|laptops?|smart ?watch(?:es)?|apple watch|galaxy watch)\b/;
const standaloneAccessory=/\b(?:screen protectors?|protector(?:es)? (?:de |para )?(?:pantalla|lente|camara)|(?:camera )?lens covers?|(?:soportes?|stands?|kickstands?|holders?|brackets?) (?:para|for))\b/;
const accessory=/\b(?:correas?|colgantes?|borlas?|cordon(?:es)?|cadenas?|lanyards?|(?:hand |wrist |phone )?straps?|pendants?|tassels?|(?:phone )?charms?|chains?)\b/g;
const excludedMaterials=/\b(?:liquid glitter|arena movediza|quicksand|rhinestones?|pedreria|mirrors?|espejos?|strass|relieves?|3d)\b/;
const excludedComposition=/\b(?:cachemira|cashmere|lana|wool|algodon|cotton|felpa|plush)\b/;
const specialCaseShapes=[
  /\b(?:chaquetas? (?:acolchadas?|de (?:plumas|plumon))|abrigos? de (?:plumas|plumon)|puffer (?:jackets?|coats?|cases?)|down jackets?)\b/,
  /\b(?:cremalleras? (?:funcional(?:es)?|real(?:es)?|decorativas?)|cierres? (?:de cremallera|de zipper)|(?:functional|working|real) zippers?|zippered (?:phone )?cases?)\b/,
  /\b(?:con|with) (?:una? |a )?(?:cremalleras?|zippers?)\b(?! (?:estampad[oa]s?|dibujad[oa]s?|print(?:ed)?|pattern|drawing)\b)/,
  /\b(?:forma de|imitacion de|estilo|tipo) (?:un |una )?(?:munecos?|munecas?|peluches?|juguetes?|animal(?:es)?|comida|alimentos?|hamburguesas?|papas fritas|helados?|donas?|pasteles?|bolsos?|bolsas? de mano|carteras?|mochilas?|cremalleras?)\b(?! (?:estampad[oa]s?|print|pattern)\b)/,
  /\b(?:dolls?|plush toys?|stuffed animals?|food|burgers?|hamburgers?|french fries|ice creams?|donuts?|cakes?|handbags?|purses?|backpacks?|zippers?) shaped\b/
];
const raisedDecoration=[
  /\b(?:lazos?|monos?|nudos decorativos?|adornos?|decoraciones?) (?:dorad[oa]s? )?(?:en (?:alto )?relieve|tridimensional(?:es)?|3d|sobresalientes?|abultad[oa]s?|voluminos[oa]s?|adherid[oa]s?|de metal)\b/,
  /\b(?:3d|raised|protruding|molded|applique) (?:gold(?:en)? )?(?:bows?|ribbons?|ornaments?|decorations?|embellishments?)\b/
];
const collectionDetailsTimeout='希音商品详情属性未加载完整，已跳过。';
const materialFields=/^(?:(?:outer |external )?material(?: exterior| externo)?|composicion(?: del material)?|(?:material )?composition)$/;
const accessoryFields=/^(?:accesorios(?: incluidos)?|componentes incluidos|contenido del paquete|(?:included )?accessories|included components|package contents)$/;
function sourceAttributeValues(features,field){
  const lines=features.split(/\r?\n/),values=[];
  for(let i=0;i<lines.length;i++){
    const separator=lines[i].indexOf(':');
    if(separator<0||!field.test(normalized(lines[i].slice(0,separator))))continue;
    const value=lines[i].slice(separator+1).trim()||lines[i+1];
    if(value&&!value.endsWith(':'))values.push(normalized(value));
  }
  return values;
}
function includedAccessory(text){
  for(const match of text.matchAll(accessory)){
    const before=text.slice(0,match.index),after=text.slice(match.index+match[0].length);
    if(/\b(?:(?:orificios?|agujeros?|ranuras?) (?:integrados? )?(?:para|de)|compatible (?:con|with)|sin|without|no incluye) (?:un |una |a |an )?$/.test(before))continue;
    if(/^ (?:holes?|slots?|cutouts?|no incluid[oa]s?|not included)\b/.test(after))continue;
    return match[0];
  }
}
export function screenWorkbenchSource(evidence){
  const title=String(evidence?.title??'').trim().slice(0,400),category=String(evidence?.category??'').trim().slice(0,700),
    features=String(evidence?.features??'').trim().slice(0,4000),image=workbenchProductImage(evidence?.image),snapshot={...evidence,title,category,features,image};
  const reject=(reason,matchedTerm='')=>({...snapshot,accepted:false,reason,matchedTerm});
  if(evidence?.collectionDetailsReady===false)return reject(collectionDetailsTimeout);
  const titleText=normalized(title),product=titleText.split(/\b(?:compatible (?:con|with)|con|with|incluye|includes)\b/,1)[0];
  const categories=category.split('/').map(normalized);
  const otherCategory=categories.map(name=>name.match(/^(?:fundas?|carcasas?|estuches?) (?:para|de) (?:los |las )?(.+)$/)?.[1]?.match(otherDevice))
    .find(match=>match?.index===0)?.[0];
  const unrelated=product.match(otherDevice)?.[0]??otherCategory;
  if(unrelated)return reject('商品品类为其他设备或其保护壳（'+unrelated+'），已跳过。',unrelated);
  if(standaloneAccessory.test(product)||!caseName.test(product)||(!phoneName.test(titleText)&&!categories.some(name=>phoneCaseCategory.test(name))))
    return reject('未能从商品详情确认主体是手机壳，已跳过。');
  const included=includedAccessory(titleText)??sourceAttributeValues(features,accessoryFields)
    .map(value=>includedAccessory(value)??value.match(/^(?:tiras?|loops?)\b/)?.[0]).find(Boolean);
  if(included)return reject('商品带有随附配件「'+included+'」，已跳过。',included);
  const fabric=sourceAttributeValues(features,materialFields)
    .map(value=>value.split(/\b(?:tacto|sensacion|textura|efecto|imitacion|feel|like)\b/,1)[0].match(excludedComposition)?.[0]).find(Boolean);
  if(fabric)return reject('材质或成分标注「'+fabric+'」，已跳过。',fabric);
  const featureText=normalized(features);
  const appearanceText=[titleText,featureText,normalized(evidence?.imageLabel)];
  const shape=appearanceText.flatMap(value=>specialCaseShapes.map(pattern=>value.match(pattern)?.[0])).find(Boolean);
  if(shape)return reject('外观命中特殊壳型关键词「'+shape+'」，已跳过。',shape);
  const raised=appearanceText.flatMap(value=>raisedDecoration.map(pattern=>value.match(pattern)?.[0])).find(Boolean);
  if(raised)return reject('外观命中立体装饰关键词「'+raised+'」，已跳过。',raised);
  const excluded=titleText.match(excludedMaterials)?.[0]??featureText.match(excludedMaterials)?.[0];
  if(excluded)return reject('工艺材质命中排除词「'+excluded+'」，已跳过。',excluded);
  return {...snapshot,accepted:true,reason:'',matchedTerm:''};
}
function assertArgs(value){
  if(value===undefined||typeof value==='function'||typeof value==='symbol')throw unsent('网页执行参数无法序列化。');
  if(Array.isArray(value))value.forEach(assertArgs);
  else if(value&&typeof value==='object')Object.values(value).forEach(assertArgs);
}
export function createWorkbenchExecutor({chromeApi=globalThis.chrome,checkpoint=async()=>{},context={},onProgress=async()=>{},onTabAction=async()=>{},onCaptcha=async()=>{},collectionTabs=false,protectedTabs=async()=>new Set(),fetchImpl=globalThis.fetch,now=Date.now,sleep=delay}={}){
  const stored=context?.runtime??context??{},runtime={tabs:{...(stored.tabs??{})},documents:{...(stored.documents??{})},accountId:String(stored.accountId??context?.erp?.accountId??''),...(Number.isInteger(stored.windowId)?{windowId:stored.windowId}:{}),...(stored.rebind?.length?{rebind:[...stored.rebind]}:{})};
  const scope={accountId:runtime.accountId,windowId:runtime.windowId},lease={};
  const automaticallyVerifiedTabs=new Map(),redirectedCollectionTabs=new Set();
  const pool=collectionTabs&&scope.accountId&&Number.isInteger(scope.windowId)?workbenchTabPool(chromeApi):null;
  if(!pool&&runtime.rebind){
    for(const kind of runtime.rebind){delete runtime.tabs[kind];delete runtime.documents[kind];}
    delete runtime.rebind;
  }
  let boundAccount=runtime.accountId,sourceNavigation,listingPage;
  const ready=()=>checkpoint();
  const tabsGet=id=>chromeApi.tabs.get(id).catch(()=>null);
  const scopePayload=binding=>({url:binding.url,accountId:binding.accountId||''});
  const collectorScope=binding=>({...scopePayload(binding),challengeSelector:sourceChallengeSelector});
  const kindFor=tabId=>Object.keys(runtime.tabs).find(kind=>runtime.tabs[kind]===tabId)||'';
  function verification(tab,kind,expectedUrl,phase='页面核对'){
    let sid='';try{sid=workbenchSourceId(expectedUrl);}catch{}
    return fail('网页要求登录或安全验证，请在对应页面完成后继续。',{code:'WORKBENCH_VERIFICATION',verification:true,requestNotSent:true,waiting:{kind,tabId:tab.id,url:tab.url,expectedUrl,sourceId:sid,accountId:boundAccount,site:new URL(expectedUrl).origin===WORKBENCH_ERP?'妙手':'希音',phase,startedAt:now()}});
  }
  async function throwIfChallenge(tab,kind,expectedUrl,phase){
    if(tab.pendingUrl){
      const target=new URL(tab.pendingUrl),expected=new URL(expectedUrl);
      if(target.origin===expected.origin&&/\/risk\/challenge|\/captcha|\/(?:user\/auth|login)(?:\/|$)/i.test(target.pathname))
        throw verification({...tab,url:target.href},kind,expectedUrl,phase);
      return;
    }
    let result;try{result=await probe(tab,false);}catch{return;}
    if(result.verification||!result.connected)throw verification(tab,kind,expectedUrl,phase);
  }
  // Only a query rewrite on the executor's own product tab may settle here.
  // Callers still validate the document. This helper never adopts a new one.
  function pendingSourceQuery(tab,expected){
    return tab?.pendingUrl&&tab.id===runtime.tabs.shein&&tab.pendingUrl!==tab.url&&
      sameSourcePath(tab.url,expected)&&sameSourcePath(tab.pendingUrl,expected);
  }
  async function settleSourceQuery(tab,expected,check){
    const deadline=now()+3000,id=tab.id;
    for(;;){
      if(!tab||tab.id!==id||runtime.tabs.shein!==id||Number.isInteger(runtime.windowId)&&tab.windowId!==runtime.windowId)
        throw changed('执行标签或所在窗口已变化，请回到原窗口核对。');
      if(!sameSourcePath(tab.url,expected)||tab.pendingUrl&&!sameSourcePath(tab.pendingUrl,expected)){
        await throwIfChallenge(tab,'shein',expected);
        throw changed(pageDiagnostic('执行页面已变化，任务已暂停。',expected,tab.pendingUrl||tab.url));
      }
      if(!tab.pendingUrl)return tab;
      const left=deadline-now();
      if(left<=0)throw fail('希音货源 '+workbenchSourceId(expected)+' 的网址参数在 3 秒内未稳定，尚未点击。',{requestNotSent:true,code:'WORKBENCH_SOURCE_REVIEW'});
      await sleep(Math.min(left,100));
      await ready();check?.();
      tab=await tabsGet(id);
    }
  }
  async function probe(tab,includeShops=false,expectedAccountId='',checkSourceReady=false,allowQueryWait=false){
    if(!tab?.id||!tab.url)throw changed('目标网页尚未就绪。');
    const args=[{expectedUrl:tab.url,includeShops,expectedAccountId,challengeSelector:sourceChallengeSelector,checkSourceReady}];assertArgs(args);
    let result;try{[result]=await chromeApi.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',func:readWorkbenchPageContext,args});}
    catch{throw unsent('无法读取目标网页，请检查登录、验证或扩展权限。');}
    if(!result?.result)throw unsent('目标网页未返回可核对的连接状态。');
    if(result.result.error)throw fail(result.result.error,{requestNotSent:true,scopeChanged:!!result.result.scopeChanged});
    const actual=await tabsGet(tab.id);
    if(allowQueryWait&&pendingSourceQuery(actual,tab.url)){
      const settled=await settleSourceQuery(actual,tab.url);
      return probe(settled,includeShops,expectedAccountId,checkSourceReady);
    }
    if(!actual||actual.url!==tab.url||actual.pendingUrl)throw changed(pageDiagnostic('目标网页已导航，请核对后重试。',tab.url,actual?.pendingUrl||actual?.url));
    return {...result.result,tabId:tab.id,url:tab.url,documentId:result.documentId??''};
  }
  function documentReady(tab,current){
    return tab.status==='complete'||['interactive','complete'].includes(current.readyState)||
      automaticallyVerifiedTabs.get(tab.id)===current.documentId;
  }
  async function binding(kind,account=true){
    const previous=runtime.documents[kind];
    let tab=await tabsGet(runtime.tabs[kind]);
    if(kind==='shein'&&pendingSourceQuery(tab,previous?.url))tab=await settleSourceQuery(tab,previous.url);
    if(tab?.pendingUrl&&previous?.url)await throwIfChallenge(tab,kind,previous.url);
    if(!tab||tab.pendingUrl)throw changed('执行标签已关闭或正在导航。');
    if(previous?.url&&tab.url!==previous.url&&!(kind==='shein'&&sameSourceNavigation(tab.url,previous.url))){
      await throwIfChallenge(tab,kind,previous.url);throw changed(pageDiagnostic('执行标签已被切换，任务已暂停。',previous.url,tab.url));
    }
    const current=await probe(tab,false,account?boundAccount:'',false,kind==='shein');
    return bindCurrent(kind,tab,current,account);
  }
  function bindCurrent(kind,tab,current,account){
    const previous=runtime.documents[kind];
    if(!current.connected)throw verification(tab,kind,previous?.url||tab.url);
    if(!documentReady(tab,current))throw unsent('执行页面仍在加载，请稍后核对。');
    if(previous?.documentId&&current.documentId!==previous.documentId)throw changed('执行文档已刷新，请核对未完成的步骤。');
    if(account){
      if(!current.accountId)throw unsent('妙手未返回真实账号标识，本次尚未授权写入。');
      if(boundAccount&&boundAccount!==current.accountId)throw changed('妙手账号已切换。');
      boundAccount=runtime.accountId=current.accountId;
    }
    runtime.documents[kind]={url:current.url,documentId:current.documentId};
    return current;
  }
  async function open(kind,url,refresh=false,{readOnly=false,signal,allowQueryWait=false}={}){
    const check=()=>{if(signal?.aborted)throw unsent('已停止本件的只读准备。');};
    await ready();
    check();
    const managed=pool&&['listing','shein','erp','common'].includes(kind);
    const roleUrl=actual=>{
      if(kind==='erp'||kind==='common')return actual===url;
      try{
        const source=new URL(actual);
        if(!['https://www.shein.com.mx','https://shein.com.mx'].includes(source.origin))return false;
        if(/\/(?:risk\/challenge|captcha|user\/auth|login)/i.test(source.pathname))return true;
        return kind==='listing'?Boolean(listingIdentity(actual)):Boolean(workbenchSourceId(actual));
      }catch{return false;}
    };
    const target={url,active:false,...(Number.isInteger(runtime.windowId)?{windowId:runtime.windowId}:{})};
    const original=runtime.tabs[kind];
    const destination=actual=>actual===url||kind==='shein'&&sameSourceNavigation(actual,url)||kind==='listing'&&matchesListing(actual,url);
    const verifiedTab=managed&&automaticallyVerifiedTabs.has(original)?await tabsGet(original):null;
    // A user may stay on the verification tab while the next item opens in the background.
    const keepForeground=verifiedTab?.active&&!destination(verifiedTab.url);
    const protectedForOpen=async()=>new Set([...(await protectedTabs()),...redirectedCollectionTabs,...(keepForeground?[original]:[])]);
    const selected=managed?await pool.take(scope,lease,kind,original,roleUrl,protectedForOpen,()=>chromeApi.tabs.create(target)):null;
    let tab=selected?.tab||(original!=null?await tabsGet(original):null);
    const before=tab?.url,oldDocument=runtime.documents[kind]?.documentId;
    let navigationAction='';
    if(selected){
      runtime.tabs[kind]=tab.id;
      if(!selected.reused){
        delete runtime.documents[kind];
        navigationAction='create';
        await onTabAction({kind,action:'create',tabId:tab.id});
      }else if(!selected.held||original!==tab.id){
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
      const queryPending=allowQueryWait&&pendingSourceQuery(tab,previous?.url);
      if(queryPending)tab=await settleSourceQuery(tab,previous.url,check);
      const canReadRebind=readOnly&&!tab.pendingUrl&&tab.status==='complete'&&
        (kind==='shein'?previous?.url&&tab.url!==previous.url&&sameSourceNavigation(tab.url,previous.url):destination(tab.url));
      if(canReadRebind){
        const requiresAccount=new URL(tab.url).origin===WORKBENCH_ERP;
        const current=await probe(tab,false,requiresAccount?boundAccount:'');
        if(!current.connected||current.verification)throw verification(tab,kind,previous?.url||url);
        if(kind==='shein'){
          if(queryPending&&current.documentId!==previous.documentId)throw changed('执行文档已刷新，请核对未完成的步骤。');
          const sid=workbenchSourceId(tab.url);
          const source=await invoke(current,readSupplierProduct,[sid,{expectedUrl:tab.url,requireImage:false}],{account:false});
          if(source.sourceId!==sid)throw changed('执行标签的货源已变化。');
        }
        delete runtime.documents[kind];
        bindCurrent(kind,tab,current,requiresAccount);
      }else if(previous?.url&&tab.url!==previous.url){await throwIfChallenge(tab,kind,previous.url);throw changed(pageDiagnostic('执行标签的网址已变化，请核对任务后重试。',previous.url,tab.url));}
      if(refresh||!destination(tab.url)){
        if(managed&&(tab.windowId!==scope.windowId||tab.active||tab.pinned))throw changed('后台标签已被移到其他窗口或正在使用，请返回工作台后继续。');
        const current=runtime.documents[kind];
        if(current)await verify({...current,tabId:tab.id,accountId:boundAccount},new URL(current.url).origin===WORKBENCH_ERP);
        check();
        navigating=true;
        navigationAction='navigate';
        tab=await chromeApi.tabs.update(tab.id,{url});delete runtime.documents[kind];
        if(managed&&kind==='shein')await onTabAction({kind,action:'navigate',tabId:tab.id,sourceId:workbenchSourceId(url)});
      }
    }else if(!tab){check();navigating=true;navigationAction='create';tab=await chromeApi.tabs.create(target);runtime.tabs[kind]=tab.id;delete runtime.documents[kind];}
    if(navigating&&kind==='shein')sourceNavigation={sourceId:workbenchSourceId(url),tabId:tab.id,previousDocumentId:oldDocument||'',action:navigationAction,at:now()};
    const deadline=now()+22000;
    while(true){
      await ready();check();tab=await tabsGet(tab.id);if(!tab)throw changed('执行标签已关闭。');
      if(allowQueryWait&&pendingSourceQuery(tab,tab.url)&&destination(tab.url))
        tab=await settleSourceQuery(tab,tab.url,check);
      if(!tab.pendingUrl&&destination(tab.url)){
        let current;
        try{current=await probe(tab,false,new URL(url).origin===WORKBENCH_ERP?boundAccount:'');}catch(error){
          const actual=await tabsGet(tab.id),redirect=kind==='shein'&&actual?.url!==tab.url&&destination(actual?.pendingUrl||actual?.url);
          if(allowQueryWait&&pendingSourceQuery(actual,tab.url)){
            tab=await settleSourceQuery(actual,tab.url,check);
            if(now()<deadline)continue;
          }
          if(!navigating)throw error;
          if(!redirect&&(tab.status==='complete'||error.scopeChanged))throw error;
        }
        if(current&&(current.verification||!current.connected))throw verification(tab,kind,url);
        if(current&&documentReady(tab,current)&&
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
  async function verify(bindingValue,account=true,allowQueryWait=false){
    await ready();let tab=await tabsGet(bindingValue.tabId);
    const waiting=allowQueryWait&&pendingSourceQuery(tab,bindingValue.url);
    if(waiting)tab=await settleSourceQuery(tab,bindingValue.url);
    if(tab&&Number.isInteger(runtime.windowId)&&tab.windowId!==runtime.windowId)throw changed('执行标签所在窗口已变化，请回到原窗口核对。');
    if(!tab||tab.pendingUrl||tab.url!==bindingValue.url&&!(kindFor(tab.id)==='shein'&&sameSourceNavigation(tab.url,bindingValue.url))){
      if(tab)await throwIfChallenge(tab,kindFor(tab.id),bindingValue.url);
      throw changed(pageDiagnostic('执行页面已变化，任务已暂停。',bindingValue.url,tab?.pendingUrl||tab?.url));
    }
    const target={tabId:bindingValue.tabId,...(bindingValue.documentId?{documentIds:[bindingValue.documentId]}:{frameIds:[0]})};
    const args=[{expectedUrl:tab.url,expectedAccountId:account?bindingValue.accountId||boundAccount:'',includeShops:false,challengeSelector:sourceChallengeSelector}];
    assertArgs(args);
    let result;try{[result]=await chromeApi.scripting.executeScript({target,world:'ISOLATED',func:readWorkbenchPageContext,args});}
    catch{await throwIfChallenge(tab,kindFor(tab.id),bindingValue.url);throw changed('执行文档已关闭或刷新，请核对未完成步骤。');}
    if(result?.result?.verification||result?.result?.connected===false)throw verification(tab,kindFor(tab.id),bindingValue.url);
    if(!result?.result||result.result.error||result.result.connected!==true||result.documentId&&bindingValue.documentId&&result.documentId!==bindingValue.documentId)throw changed(result?.result?.error||'执行文档或登录会话已变化。');
    if(account&&(!result.result.accountId||result.result.accountId!==bindingValue.accountId))throw changed('妙手账号已切换。');
    return waiting;
  }
  async function invoke(bound,func,args,{mutation=false,account=new URL(bound.url).origin===WORKBENCH_ERP,onDispatch,onResult,allowQueryWait=false}={}){
    assertArgs(args);
    const waited=await verify(bound,account,allowQueryWait);
    if(mutation&&waited)throw fail('希音网址参数已更新，重新核对后再采集。',{requestNotSent:true,recheckSource:true});
    if(mutation&&!bound.documentId)throw unsent('Chrome 未返回可绑定的文档标识，本次操作尚未提交。');
    const target={tabId:bound.tabId,...(bound.documentId?{documentIds:[bound.documentId]}:{frameIds:[0]})};
    onDispatch?.();
    let result;
    try{[result]=await chromeApi.scripting.executeScript({target,world:'ISOLATED',func,args});}
    catch{
      const actual=await tabsGet(bound.tabId);
      if(mutation&&actual){
        try{await throwIfChallenge(actual,kindFor(bound.tabId),bound.url);}
        catch(error){error.requestNotSent=false;error.outcomeUnknown=true;throw error;}
      }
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
    let settled;
    try{settled=await verify(bound,account,allowQueryWait&&!mutation);}catch(error){if(mutation&&value.requestNotSent!==true){error.requestNotSent=false;error.outcomeUnknown=true;}throw error;}
    // A proof read across a query rewrite may still describe the old variant.
    // Re-read it once in the verified document, never retry a mutation.
    if(settled&&func===readSupplierProduct)return invoke(bound,func,args,{account});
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
    const records=[],seen=new Set();let count,sourceIds=query.captureSourceIds?new Set():null;
    for(let pageNo=1;;pageNo++){
      const page=await invoke(bound,readWorkbenchNativePage,[{expectedUrl:bound.url,pageNo,...query,items:items.map(({id,sid})=>({id,sid}))}]);
      if(count!==undefined&&count!==page.total)throw Object.assign(
        changed('核对期间 TikTok 采集箱总数变化，请刷新后重新选择。'),
        {inboxTotalChanged:query.status==='notPublished'&&query.box==='tiktok'});
      count=page.total;
      if(page.ids.some(id=>{if(seen.has(id))return true;seen.add(id);return false;}))
        throw changed('核对期间 TikTok 采集箱出现重复页或重复 ID，请刷新后重新选择。');
      records.push(...page.matches);
      if(sourceIds){
        if(Array.isArray(page.sourceIds))for(const sid of page.sourceIds)sourceIds.add(sid);
        else sourceIds=null;
      }
      if(seen.size===count)break;
      if(!page.ids.length||seen.size>count)throw changed('TikTok 采集箱记录数量不一致，请刷新后重新选择。');
    }
    return {records,sourceIds};
  }
  async function nativeRecords(bound,items,{checkShop=true,expectedShopId=''}={}){
    const {records}=await readNativeRecords(bound,items);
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
  function readOnlyItemClient(assertCurrent){
    return createMiaoshouPageClient({
      assertCurrent,
      request:async(path,body,{write})=>{
        if(write)throw unsent('商品核对仅允许读取。');
        const response=await fetchImpl(WORKBENCH_ERP+'/api'+path,{method:'POST',body,
          headers:{'content-type':'application/x-www-form-urlencoded; charset=UTF-8'},cache:'no-store',
          credentials:'include',redirect:'error',signal:AbortSignal.timeout(9000)});
        if(!response.ok)throw unsent('无法重读妙手商品，请刷新连接后重试。');
        return parseSellerJson(await response.text());
      }
    });
  }
  async function readPublicationTitles(ids,{accountId,shopId}){
    // Only match an unambiguous detail ID + site + shop. An unassociated item can have no MX row.
    const client=readOnlyItemClient(async()=>{
      const current=await connection({includeShops:false});
      if(!current.erp.connected||current.erp.accountId!==accountId)throw changed('核对上架商品时妙手账号已变化。');
    });
    const expected=new Set(ids),titles=new Map();
    for(const item of await client.readItems('tiktok',ids,'title','MX')){
      if(!expected.has(item.id)||item.raw.site!=='MX'||String(item.raw.shopId??'')!==shopId)continue;
      if(titles.has(item.id))throw unsent('同一店铺返回了重复的商品记录，请先在妙手核对。');
      if(typeof item.raw.title!=='string')throw unsent('未能读取目标店商品标题，请重新核对。');
      titles.set(item.id,item.title.trim());
    }
    return titles;
  }
  async function verifyShortcutContent(scope,{title,images}){
    const {accountId,erpId,site,shopId}=scope;
    const bound=await open('erp',WORKBENCH_TIKTOK);
    if(bound.accountId!==accountId)throw changed('快捷结果的妙手账号已变化。');
    const client=readOnlyItemClient(()=>verify(bound));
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
    if(!['lookup','candidates','prepareShop','source','fill','save','verifySaved','cancelOwnEdit','publishDialog','publishSubmit','publishResult'].includes(action))throw unsent('未知的工作台 ERP 操作。');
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
  async function sourceDetails(item,{autoVerify=false}={}){
    if(autoVerify)return afterVerification(()=>sourceDetails(item),item);
    const url=sourceClean(typeof item==='string'?item:item.url),sid=workbenchSourceId(url);
    if(typeof item==='object'&&item.sid&&String(item.sid)!==sid)throw unsent('货源 ID 与商品链接不一致。');
    const bound=await open('shein',url,false,{readOnly:true,allowQueryWait:true});
    return (await readCollectionSource(bound,sid)).proof;
  }
  async function editSource(row){
    const sid=collectionSourceId(row);
    const savedUrl=row.collectionReceiptSourceId?sourceUrl(sid):row.url;
    const url=sourceClean(savedUrl||sourceUrl(sid));
    if(workbenchSourceId(url)!==sid)throw unsent('货源 ID 与商品链接不一致。');
    const bound=await open('shein',url,false,{readOnly:true});
    const {proof}=await readCollectionSource(bound,sid,(current,id)=>
      invoke(current,readSupplierProduct,[id,{expectedUrl:current.url,requireImage:false,editDetails:true}],{account:false}));
    if(proof.sourceId!==sid)throw changed('希音详情返回的货源与改品商品不一致。');
    return proof;
  }
  async function readCollectionSource(bound,sid,readProof=readCollectionProof){
    const read=()=>readProof(bound,sid);
    let proof;
    try{proof=await read();}catch(error){
      if(!bound.navigating||error.verification||!error.requestNotSent||error.code==='WORKBENCH_SOURCE_REVIEW')throw error;
      // A site-issued canonical redirect can arrive while the first read is in flight.
      // Only that initial, read-only navigation may adopt the same product again.
      let actual=await tabsGet(bound.tabId);
      if(readProof===readCollectionProof&&pendingSourceQuery(actual,bound.url))actual=await settleSourceQuery(actual,bound.url);
      if(!actual||actual.pendingUrl||actual.url===bound.url||!sameSourceNavigation(actual.url,bound.url))throw error;
      const current=await probe(actual);
      if(!current.connected||current.verification)throw verification(actual,'shein',bound.url);
      await verify(current,false);
      runtime.documents.shein={url:current.url,documentId:current.documentId};bound=current;
      proof=await read();
    }
    return {bound,proof};
  }
  async function readCollectionProof(bound,sid){
    const proof=await invoke(bound,readSupplierProduct,[sid,{expectedUrl:bound.url,requireImage:false,collectionDetails:true}],{account:false,allowQueryWait:true});
    if(proof.sourceId!==sid)throw changed('希音详情返回的货源与本次选择不一致。');
    if(proof.collectionDetailsReady!==true)throw fail(collectionDetailsTimeout,{requestNotSent:true,code:'WORKBENCH_SOURCE_REVIEW'});
    return screenWorkbenchSource(proof);
  }
  async function advanceListing(bound,previous){
    return afterVerification(async()=>{
      const current=await binding('listing',false);
      if(matchesListing(current.url,bound.url,1)){
        const page=await invoke(current,readWorkbenchListing,[{expectedUrl:current.url,previous,requireControls:true,challengeSelector:sourceChallengeSelector}],{account:false});
        return {bound:current,page};
      }
      if(!matchesListing(current.url,bound.url))throw changed('希音选款入口或页码已变化，请核对后继续。');
      return turnListing(current,previous);
    });
  }
  async function turnListing(bound,previous){
    await verify(bound,false);
    if(!bound.documentId)throw unsent('无法绑定当前选款文档，请重新打开希音选款页。');
    const expected=new URL(bound.url);
    expected.searchParams.set('page',String(listingIdentity(bound.url).page+1));
    const [receipt]=await chromeApi.scripting.executeScript({target:{tabId:bound.tabId,documentIds:[bound.documentId]},world:'ISOLATED',
      func:readWorkbenchListing,args:[{turn:true,previous,expectedUrl:bound.url,challengeSelector:sourceChallengeSelector}]}).catch(()=>[]);
    if(receipt?.result?.verification)throw verification(await tabsGet(bound.tabId)||bound,'listing',bound.url);
    if(!receipt?.result?.scheduled||receipt.documentId!==bound.documentId)throw unsent('未确认希音下一页操作，已暂停选款。');
    const deadline=now()+40000;
    let emptySince=null,mounting=false;
    while(true){
      await ready();const tab=await tabsGet(bound.tabId);
      if(!tab)throw changed('希音选款标签已关闭。');
      const observed=tab.pendingUrl||tab.url,unchanged=tab.url===bound.url;
      if(!tab.pendingUrl&&observed!==bound.url&&!matchesListing(observed,expected.href)){
        await throwIfChallenge(tab,'listing',expected.href,'希音选款翻页');
        throw changed(pageDiagnostic('希音翻页离开了本次选款范围。',expected.href,observed));
      }
      if(!tab.pendingUrl){
        let current;
        try{current=await probe(tab);}catch(error){
          const actual=await tabsGet(tab.id);
          if(!actual||actual.url===tab.url&&!actual.pendingUrl&&(tab.status==='complete'||error.scopeChanged))throw error;
        }
        if(current){
          if(!current.connected||current.verification)throw verification(tab,'listing',tab.url,'希音选款翻页');
          if(unchanged&&current.documentId!==bound.documentId)throw changed('选款页在原地址被重新加载，请核对后继续。');
          if(current.documentId&&(tab.status==='complete'||['interactive','complete'].includes(current.readyState))){
            let page;
            try{page=await invoke(current,readWorkbenchListing,[{previous,expectedUrl:current.url,observation:true,requireControls:true,challengeSelector:sourceChallengeSelector}],{account:false});}
            catch(error){const actual=await tabsGet(tab.id);if(error.verification||!actual||actual.url===tab.url&&!actual.pendingUrl)throw error;}
            if(!unchanged||page?.clicked){
              mounting=page?.mounting===true;
              runtime.documents.listing={url:current.url,documentId:current.documentId};
              if(page?.cards&&(!page.cards.length||page.signature&&page.signature!==previous))return {bound:current,page};
            }
            if(!unchanged&&tab.status==='complete'&&page?.empty){
              emptySince??=now();
              if(now()-emptySince>=1500)return {bound:current,page:{cards:[],signature:'',next:false}};
            }else emptySince=null;
          }
        }
      }
      if(now()>=deadline){
        if(mounting)throw fail('下一页妙手查重控件尚未就绪，请检查插件后继续。',{requestNotSent:true,code:'WORKBENCH_LISTING_UNCHECKED'});
        throw unsent(pageDiagnostic('下一页未返回新的商品卡片，请核对后继续选款。',expected.href,observed));
      }
      await sleep(200);
    }
  }
  async function checkBadges(bound,ids){
    const result=await invoke(bound,checkWorkbenchListingBadges,[{
      items:ids.map(sid=>({sid})),expectedUrl:bound.url,challengeSelector:sourceChallengeSelector
    }],{account:false});
    if(result.cards?.length!==ids.length||ids.some((sid,i)=>result.cards[i]?.sid!==sid||typeof result.cards[i].collected!=='boolean'))
      throw changed('妙手查重结果与当前选款不一致。');
    return result.cards;
  }
  async function recheckListing(url,sid){
    if(!listingIdentity(url))throw changed('缺少可核对的希音选款页面。');
    const current=listingPage&&matchesListing(listingPage.bound.url,url)
      ?await binding('listing',false):await open('listing',url,false,{readOnly:true});
    if(!matchesListing(current.url,url))throw changed('希音选款入口或页码已变化。');
    const [card]=await checkBadges(current,[sid]);
    if(card.collected)throw fail('妙手已标记此货源为已采集，本批跳过。',{requestNotSent:true,code:'WORKBENCH_SOURCE_REVIEW'});
  }
  async function discover(workflow,quantity,skip=new Set(),saved={}){
    if(!['collect','collect_edit','edit'].includes(workflow)||!Number.isSafeInteger(quantity)||quantity<1)throw unsent('处理流程或数量无效。');
    if(workflow==='edit'){
      const {ids}=await erp('candidates',{limit:quantity,skip:[...skip].filter(id=>/^\d{1,20}$/.test(id))});
      return ids.map(sid=>({sid,url:sourceUrl(sid)}));
    }
    const checkpoint=saved.version===3?saved:{};
    const state={version:3,feedIndex:0,url:'',signature:'',visited:[],cursor:0,result:[],...checkpoint};
    const seen=new Set(checkpoint.seen??saved.collected??[]);
    const progress={scanned:0,eligible:0,duplicate:0,skipped:0,...checkpoint.progress};
    const result=state.result=state.result.filter(item=>!skip.has(item.sid));
    const persist=(selectionEvents=[])=>onProgress({
      stage:'discovery',label:'正在读取希音榜单',discovery:progress,selectionEvents,
      selectionCheckpoint:{...state,seen:[...seen],progress}
    });
    const finishFeed=async message=>{
      const feed=selectionFeeds[state.feedIndex];
      Object.assign(state,{feedIndex:state.feedIndex+1,url:'',signature:'',visited:[],cursor:0});
      listingPage=undefined;
      await persist(['['+feed.label+'] '+message]);
    };
    while(state.feedIndex<selectionFeeds.length&&result.length<quantity){
      await ready();
      const feed=selectionFeeds[state.feedIndex],url=state.url||feed.url;
      if(!listingPage||!matchesListing(listingPage.bound.url,url)){
        try{
          await afterVerification(()=>open('listing',url,false,{readOnly:true}));
          listingPage=await afterVerification(async()=>{
            const bound=await binding('listing',false);
            const page=await invoke(bound,readWorkbenchListing,[{expectedUrl:bound.url,requireControls:true,challengeSelector:sourceChallengeSelector}],{account:false});
            return {bound,page};
          });
        }catch(error){
          if(!error.requestNotSent||error.verification||error.scopeChanged||error.interrupted||['WORKBENCH_STALE','WORKBENCH_LISTING_UNCHECKED'].includes(error.code))throw error;
          await finishFeed('榜单暂不可读，结束本入口。');continue;
        }
      }
      const {bound,page}=listingPage;
      const from='['+feed.label+'第 '+listingIdentity(bound.url).page+' 页] ';
      if(!page.cards.length||!page.signature){
        await finishFeed('页面没有商品，结束本入口。');continue;
      }
      if(state.signature!==page.signature){
        if(state.visited.includes(page.signature)){
          await finishFeed('页面重复，结束本入口。');continue;
        }
        state.visited.push(page.signature);
        Object.assign(state,{signature:page.signature,cursor:0});
      }
      state.url=bound.url;
      const events=[];
      // Keep only this live document's small look-ahead. A resumed task must
      // check again; never persist a negative badge result as permission to click.
      const badges=listingPage.badges??=new Map();
      while(state.cursor<page.cards.length&&result.length<quantity){
        const card=page.cards[state.cursor];
        let sid;
        try{sid=workbenchSourceId(card.url);}catch{}
        if(sid&&!card.collected&&!seen.has(sid)&&!skip.has(sid)&&!badges.has(sid)){
          const batch=new Set();
          for(let i=state.cursor;i<page.cards.length&&batch.size<12;i++){
            const item=page.cards[i];
            let id;try{id=workbenchSourceId(item.url);}catch{continue;}
            if(!item.collected&&!seen.has(id)&&!skip.has(id)&&!badges.has(id))batch.add(id);
          }
          await onProgress({stage:'discovery',label:'正在核对妙手已采集标记',selectionEvents:[]});
          const checked=await afterVerification(async()=>{
            const current=await binding('listing',false);
            if(!matchesListing(current.url,bound.url))throw changed('查重期间希音选款页已切换。');
            if(current.documentId!==listingPage.bound.documentId)badges.clear();
            listingPage.bound=current;
            return checkBadges(current,[...batch]);
          });
          for(const item of checked)badges.set(item.sid,item.collected);
        }
        state.cursor++;
        progress.scanned++;
        if(!sid){progress.skipped++;events.push(from+'跳过：卡片缺少本站有效货源 ID。');continue;}
        const duplicate=seen.has(sid)||skip.has(sid);
        seen.add(sid);
        const collected=card.collected||badges.get(sid);
        if(collected||duplicate){
          progress.duplicate++;events.push(from+'货源 '+sid+(collected?' 已采集，跳过。':' 已处理或待核对，跳过。'));continue;
        }
        progress.eligible++;
        result.push({sid,url:sourceClean(card.url),title:card.title,listingUrl:bound.url});
      }
      await persist(events);
      if(result.length>=quantity)break;
      if(!page.next){
        await finishFeed('已到末页。');continue;
      }
      try{
        listingPage=await advanceListing(bound,page.signature);
        Object.assign(state,{url:listingPage.bound.url,signature:'',cursor:0});
      }catch(error){
        if(!error.requestNotSent||error.verification||error.scopeChanged||error.interrupted||['WORKBENCH_STALE','WORKBENCH_LISTING_UNCHECKED'].includes(error.code))throw error;
        await finishFeed('下一页没有新的商品，结束本入口。');
      }
    }
    return result;
  }
  async function lookup(sid,status,box='tiktok',refresh=false,{alternate,capture,requireList=false,since}={}){
    const bound=await open(box==='common'?'common':'erp',box==='common'?WORKBENCH_COMMON:WORKBENCH_TIKTOK,refresh,{readOnly:true});
    let result;
    try{result=await readNativeRecords(bound,[sid,...(alternate?[alternate]:[])].map(sid=>({id:'',sid})),{box,status,captureSourceIds:Boolean(capture)});}catch(error){
      if(requireList||error.scopeChanged||error.verification)throw error;
      // Older ERP builds can still expose the status and a unique row through
      // their own UI. An inconclusive API response by itself never proves absence.
      return invoke(bound,erpPage,[{sourceId:sid,action:'lookup',status,scope:scopePayload(bound)}]);
    }
    if(capture)capture.sourceIds=result.sourceIds;
    if(result.records.some(record=>record.sid!==sid&&(!alternate||record.sid!==alternate)))throw changed('妙手列表返回了其他货源。');
    const original=result.records.filter(record=>record.sid===sid&&(since===undefined||sinceClick(record,since)));
    const matches=original.length||since!==undefined?original:result.records.filter(record=>record.sid===alternate);
    if(!matches.length)return {found:false,tiktok:false};
    if(matches.length!==1)throw changed('妙手列表无法唯一核对本次货源，请按货源 ID 重新核验。');
    const [record]=matches;
    return {found:true,sourceId:record.sid,tiktok:record.tiktok===true,erpId:record.id,scopes:record.scopes,recordAt:record.recordAt};
  }
  async function findCollected(row,{refresh=false,capture}={}){
    if(row.accountId){if(boundAccount&&String(row.accountId)!==boundAccount)throw changed('商品所属妙手账号与本次任务不一致。');boundAccount=runtime.accountId=String(row.accountId);}
    const sid=String(row.sid),receiptSid=row.pending?.listingChecked?sid:collectionSourceId(row);
    const alternate=['collect','claim'].includes(row.pending?.kind)&&row.pending.sid===sid&&
      row.collectionTrace?.sourceId===sid&&row.collectionTrace.redirectReceiptCandidate?.sid;
    const pending=await lookup(receiptSid,'notPublished','tiktok',refresh,{capture,alternate:alternate||undefined,...listingReceiptOptions(row)});
    if(!pending.found)return null;
    if(row.erpId&&String(row.erpId)!==pending.erpId||row.shopId&&!pending.scopes?.some(scope=>scope.shopId===String(row.shopId)&&(!row.site||scope.site===String(row.site).toUpperCase())))
      throw changed('采集箱商品的妙手 ID、店铺或站点与原记录不一致。');
    const actual=pending.sourceId||receiptSid;
    return {found:true,sourceId:sid,collected:true,collectionVerified:true,collectionCheck:'tiktok_pending',collectionOrigin:refresh?'verified':'existing',status:'collected',accountId:boundAccount,...(actual!==sid?{collectionReceiptSourceId:actual}:{}),...(pending.erpId?{erpId:pending.erpId}:{}),...(pending.recordAt?{collectionRecordAt:pending.recordAt}:{})};
  }
  async function readCollection(row){
    const sid=row.pending?.listingChecked?String(row.sid):collectionSourceId(row),pending=await findCollected(row,{refresh:true});
    if(pending)return pending;
    const options=listingReceiptOptions(row);
    const published=await lookup(sid,'published','tiktok',false,options);
    if(published.found)return {found:true,collectionCheck:'tiktok_published',status:'published',accountId:boundAccount,erpId:published.erpId,collectionRecordAt:published.recordAt};
    const alternate=row.pending?.autoAllocate?row.collectionTrace?.redirectReceiptCandidate?.sid:undefined;
    const common=await lookup(sid,'noClaimed','common',true,{alternate,...options});
    const receipt=common.found?common:await lookup(sid,'claimed','common',false,{alternate,...options});
    if(receipt.found){
      if(row.pending?.autoAllocate)return allocationReceipt(row.sid,receipt);
      return {found:true,collectionCheck:common.found?'common_unclaimed':receipt.tiktok?'common_claimed_tiktok':'common_claimed',
        status:'needs_review',accountId:boundAccount,erpId:receipt.erpId,collectionRecordAt:receipt.recordAt};
    }
    const failed=await lookup(sid,'collectFail','common',false,options);
    if(failed.found){
      const pending=row.pending;
      const failureKey=failed.erpId&&failed.recordAt?failed.erpId+' '+failed.recordAt:'';
      const currentFailure=pending?.kind==='collect'&&pending.clicked===true&&pending.failureObserved===true&&
        (pending.listingChecked||pending.failureBaseline!==undefined&&pending.failureBaseline!==failureKey)&&pending.sid===sid&&pending.accountId===boundAccount&&Boolean(failureKey);
      return {found:true,collectionCheck:currentFailure?'failed_current':'common_failed',status:'needs_review',accountId:boundAccount,erpId:failed.erpId,collectionRecordAt:failed.recordAt,...(currentFailure?{failureKey}:{})};
    }
    return {found:false,collectionCheck:'missing',status:'needs_review',accountId:boundAccount};
  }
  function allocationReceipt(sid,receipt){
    return {found:true,sourceId:String(sid),accountId:boundAccount,collectionCheck:'common_allocating',
      allocation:{sourceId:receipt.sourceId||String(sid),erpId:receipt.erpId||'',receivedAt:now()}};
  }
  async function verifyAllocations(rows){
    if(!boundAccount||rows.some(row=>row.accountId!==boundAccount||!row.pending?.allocation))throw changed('自动分配记录的妙手账号不一致。');
    const tabs=await chromeApi.tabs.query({});
    const existing=tabs.find(tab=>tab.url===WORKBENCH_TIKTOK&&!tab.pendingUrl);
    const session=existing||tabs.find(tab=>tab.url?.startsWith(WORKBENCH_ERP+'/')&&!tab.pendingUrl);
    const current=session?await probe(session,false,boundAccount):null;
    if(current&&(!current.connected||current.accountId!==boundAccount))throw changed('等待原妙手账号登录后继续核验。');
    let bound;
    try{
      bound=existing?current:await open('erp',WORKBENCH_TIKTOK,false,{readOnly:true});
    }catch(error){
      const tab=runtime.tabs.erp==null?null:await tabsGet(runtime.tabs.erp);
      if(tab?.active===false&&!tabs.some(previous=>previous.id===tab.id))await chromeApi.tabs.remove?.(tab.id).catch(()=>{});
      throw error;
    }
    const sourceIds=new Set(rows.flatMap(row=>[String(row.sid),row.pending.allocation.sourceId]));
    const {records}=await readNativeRecords(bound,[...sourceIds].map(sid=>({id:'',sid})),{status:'notPublished'});
    const matches=rows.map(row=>{
      const sid=String(row.sid),{sourceId:actual,confirmedClickAt}=row.pending.allocation;
      const original=records.filter(record=>record.sid===sid);
      const candidates=row.pending.listingChecked||confirmedClickAt!==undefined
        ?original.filter(record=>sinceClick(record,row.pending.listingChecked?row.pending.clickedAt:confirmedClickAt))
        :original.length?original:records.filter(record=>record.sid===actual);
      return {row,candidate:candidates.length===1?candidates[0]:null,missing:candidates.length===0};
    });
    const counts=new Map();
    for(const {candidate} of matches)if(candidate)counts.set(candidate.id,(counts.get(candidate.id)||0)+1);
    const receipts=matches.flatMap(({row,candidate})=>!candidate||counts.get(candidate.id)!==1?[]:[{
      id:row.id,sourceId:String(row.sid),accountId:boundAccount,found:true,collected:true,collectionCheck:'tiktok_pending',
      erpId:candidate.id,collectionRecordAt:candidate.recordAt,
      ...(candidate.sid!==String(row.sid)?{collectionReceiptSourceId:candidate.sid}:{})
    }]);
    const missing=matches.filter(({row,missing})=>missing&&(row.pending.submissionId||row.pending.allocation.confirmedClickAt!==undefined)&&(row.pending.listingChecked||typeof row.pending.failureBaseline==='string'));
    if(!missing.length)return receipts;
    try{
      const tab=tabs.find(item=>item.url===WORKBENCH_COMMON&&!item.pendingUrl);
      const common=tab?await probe(tab,false,boundAccount):await open('common',WORKBENCH_COMMON,false,{readOnly:true});
      if(!common.connected||common.accountId!==boundAccount)return receipts;
      const {records:failed}=await readNativeRecords(common,missing.map(({row})=>({id:'',sid:String(row.sid)})),{box:'common',status:'collectFail'});
      for(const {row} of missing){
        const records=failed.filter(record=>record.sid===String(row.sid)&&(!row.pending.listingChecked||sinceClick(record,row.pending.clickedAt)));
        if(records.length!==1)continue;
        const [{id,recordAt}]=records;
        const failureKey=currentCollectionFailure({found:true,erpId:id,recordAt},row.pending.listingChecked?'':row.pending.failureBaseline,row.pending.clickedAt);
        if(failureKey)receipts.push({id:row.id,sourceId:String(row.sid),accountId:boundAccount,found:true,collectionCheck:'failed_current',failureKey});
      }
    }catch{}
    return receipts;
  }
  const collectionDiagnostic=(sid,message)=>onProgress({sourceId:sid,collectionEvents:[message]});
  async function waitForCollector(bound,anchor,deadline){
    while(true){
      const state=await invoke(bound,inspectPage,[null,false,collectorScope(bound)],{account:false,allowQueryWait:true});
      if(state.sourceId!==anchor.sid)throw changed('插件就绪观察返回的货源与原任务不一致。');
      if(['collectReady','collectionAlreadyDispatched'].includes(state.status))return state;
      const left=deadline-now();
      if(left<=0||!Object.hasOwn(pluginWaitReasons,state.status)){
        throw fail((pluginWaitReasons[state.status]||'妙手采集界面不可用')+'，尚未点击。',{requestNotSent:true,code:'WORKBENCH_SOURCE_REVIEW',collectorState:state.status});
      }
      await sleep(Math.min(pluginPollMs,left));
    }
  }
  async function collectionBox(anchor,row){
    const {sid}=anchor;
    const baseline={};
    const existing=await findCollected(row,{capture:baseline});
    if(existing)return {existing};
    if((await lookup(sid,'published')).found)return {published:true};
    if((await lookup(sid,'noClaimed','common')).found)return {claimStatus:'noClaimed'};
    const claimed=await lookup(sid,'claimed','common');
    if(claimed.tiktok)return {claimedTikTok:true};
    if(claimed.found)return {claimStatus:'claimed'};
    const failed=await lookup(sid,'collectFail','common');
    const failureBaseline=failed.found?(failed.erpId&&failed.recordAt?failed.erpId+' '+failed.recordAt:null):'';
    return {failureBaseline,baseline};
  }
  async function prepareCollection(row,{listingUrl=''}={}){
    const sid=String(row.sid),url=sourceClean(row.url);
    if(workbenchSourceId(url)!==sid)throw unsent('货源 ID 与商品链接不一致。');
    if(row.accountId&&boundAccount&&String(row.accountId)!==boundAccount)throw changed('商品所属妙手账号已变化。');
    const accountId=String(row.accountId||boundAccount||(await connection({includeShops:false})).erp.accountId||'');
    if(!accountId)throw unsent('妙手未返回真实账号标识，本次尚未授权采集。');
    boundAccount=runtime.accountId=accountId;
    const anchor=Object.freeze({sid,url,accountId});
    const startedAt=now();
    const abort=new AbortController();
    const opening=(row.collectorConfirmed||row.collector_confirmed||row.claimIntent||row.claim_intent||
      row.collectIntent||row.collect_intent)?null:open('shein',url,false,{readOnly:true,allowQueryWait:true,signal:abort.signal}).then(bound=>({bound}),error=>({error}));
    const prepareSource=async bound=>{
      if(abort.signal.aborted)throw unsent('已停止本件的只读准备。');
      return readCollectionSource(bound,sid);
    };
    try{
      // A listing check replaces the box preflight, never the live account
      // binding. Explicit links and legacy claims have no listing to inspect.
      let box;
      if(listingUrl){
        if(!listingIdentity(listingUrl))throw changed('希音选款入口已变化，请重新核对。');
        await afterVerification(()=>open('erp',WORKBENCH_TIKTOK,false,{readOnly:true}),row);
        box={listingUrl};
      }else box=await afterVerification(()=>collectionBox(anchor,row),row);
      if(box.existing||box.published||box.claimStatus||box.claimedTikTok||
         row.collectIntent||row.collect_intent||row.claimIntent||row.claim_intent){
        abort.abort();
        await collectionDiagnostic(sid,'采集箱预查 '+(now()-startedAt)+' ms，'+(box.existing?'原货源已在 TikTok 待发布箱，跳过点击。':'已结束希音点击准备。'));
        return {anchor,box};
      }
      let pendingSource=opening;
      const prepared=await afterVerification(async()=>{
        if(pendingSource){
          const result=await pendingSource;pendingSource=null;
          if(result.error)throw result.error;
          return prepareSource(result.bound);
        }
        return prepareSource(await open('shein',url,false,{readOnly:true,allowQueryWait:true,signal:abort.signal}));
      },row);
      await ready();
      await collectionDiagnostic(sid,(listingUrl?'账号核对和详情读取 ':'入箱预查和详情读取 ')+(now()-startedAt)+' ms。');
      return {anchor,box,...prepared};
    }catch(error){
      if(error.code!=='WORKBENCH_STALE')await collectionDiagnostic(sid,'采集准备中止：'+error.message);
      throw error;
    }finally{
      abort.abort();
      // Finish cancelled reads before the source tab can be used by the next item.
      await opening;
    }
  }
  async function collect(row,mark=async()=>{},prepared,{claim=false}={}){
    const sid=String(row.sid),url=sourceClean(row.url);
    if(workbenchSourceId(url)!==sid)throw unsent('货源 ID 与商品链接不一致。');
    let unresolvedIntent=false,origin='claimed',observedNavigation,pageNavigation,navigationMonitor,clickedAt,submittedAt,submissionId,alternate;
    const finishNavigation=lastUrl=>{
      const trace=navigationMonitor?.finish(pageNavigation,lastUrl);
      navigationMonitor=undefined;
      const navigation=pageNavigation||observedNavigation;
      return trace&&navigation?{...trace,navigation}:trace;
    };
    const confirmed=(collectionOrigin,receipt)=>({sourceId:sid,collected:true,collectionCheck:'tiktok_pending',collectionVerified:true,collectionOrigin,accountId:boundAccount,
      ...(receipt.sourceId&&receipt.sourceId!==sid?{collectionReceiptSourceId:receipt.sourceId}:{}),...(receipt.erpId?{erpId:receipt.erpId}:{}),...(receipt.recordAt?{collectionRecordAt:receipt.recordAt}:{})});
    const readInbox=async read=>{
      await onProgress({stage:'collect_wait',label:'按货源 ID 核验入箱',sourceId:sid});
      await ready();
      const receipt=await afterVerification(read,row);
      if(receipt)return receipt;
      await sleep(collectionReceiptRetryMs);
      await ready();
      return afterVerification(read,row);
    };
    const waitForReadback=async until=>{
      while(now()<until){
        await sleep(Math.min(15000,until-now()));
        await ready();
        // Check the owned tab while waiting so Chrome keeps the active task alive.
        await tabsGet(runtime.tabs.erp);
      }
    };
    const notInBox=()=>({sourceId:sid,accountId:boundAccount,collectionCheck:'not_in_box'});
    await onProgress({stage:'box',label:prepared?.box?.listingUrl?'复核妙手已采集标记':'核对采集箱记录',sourceId:String(row.sid)});
    try {
    const priorConfirmed=row.collectorConfirmed||row.collector_confirmed||row.collectionVerified||row.collection_verified||
      ['common_unclaimed','common_claimed','common_claimed_tiktok','tiktok_pending'].includes(row.collectionCheck??row.collection_check);
    if((row.collectIntent||row.collect_intent)&&!priorConfirmed)throw fail('上次已发出采集请求，尚未确认插件结果。请等插件结束后点「核验入箱」。',{outcomeUnknown:true});
    if(row.claimIntent||row.claim_intent)throw fail('此前已发起认领，等待 TikTok 采集箱确认，避免重复提交。',{outcomeUnknown:true});
    if(row.accountId){if(boundAccount&&String(row.accountId)!==boundAccount)throw changed('商品所属妙手账号已变化。');boundAccount=runtime.accountId=String(row.accountId);}
    const preparation=prepared??await prepareCollection(row);
    const {anchor,box}=preparation;
    if(anchor.sid!==sid||anchor.url!==url||anchor.accountId!==boundAccount)throw changed('原账号、采集货源或预查凭据已变化。');
    if(box.existing){
      await collectionDiagnostic(sid,'原货源已在 TikTok 待发布箱，未派发采集点击。');
      return {...box.existing,collectionOrigin:row.pending?'verified':'existing'};
    }
    if(box.published)throw fail('妙手已有该货源的发布记录。',{code:'WORKBENCH_ALREADY_PUBLISHED',requestNotSent:true});
    if((box.claimedTikTok||box.claimStatus)&&!claim){
      throw fail('公用采集箱已有该货源，本批跳过并继续选款。',{code:'WORKBENCH_SOURCE_REVIEW',requestNotSent:true});
    }
    if(box.claimedTikTok){
      await mark({pending:{kind:'claim',sid,accountId:boundAccount,startedAt:now(),external:true}});
      throw fail('公用采集箱显示已认领到 TikTok，请核对待发布与发布记录。',{outcomeUnknown:true});
    }
    const claimStatus=box.claimStatus||'noClaimed';
    if(!box.claimStatus){
      const {failureBaseline,baseline,listingUrl}=box;
      if(row.collectIntent||row.collect_intent)throw fail('此前已触发采集，等待妙手确认入箱，避免重复提交。',{outcomeUnknown:true});
      const {proof}=preparation;
      if(!proof.accepted)throw fail(proof.reason,{requestNotSent:true,code:'WORKBENCH_SOURCE_REVIEW'});
      let {bound}=preparation,deadline=now()+pluginWaitMs;
      const inspectReady=async()=>{
        const current=await binding('shein',false);
        if(current.tabId!==bound.tabId||current.documentId!==bound.documentId){
          if(current.tabId!==bound.tabId||automaticallyVerifiedTabs.get(current.tabId)!==current.documentId)
            throw changed('执行文档已变化，旧采集检查结果已作废。');
          deadline=now()+pluginWaitMs;
        }
        bound=current;
        const since=now();
        const plugin=await waitForCollector(bound,anchor,deadline);
        if(plugin.status==='collectionAlreadyDispatched')throw fail('原执行文档已有该货源的采集点击，等待入箱核对。',{outcomeUnknown:true});
        if(now()>since)await collectionDiagnostic(sid,'重新等待插件 '+(now()-since)+' ms。');
      };
      while(true){
        const actual=await afterVerification(async()=>{
          await inspectReady();
          if(listingUrl)await recheckListing(listingUrl,sid);
          const latest=await readCollectionProof(bound,sid);
          if(!latest.accepted)throw fail(latest.reason,{requestNotSent:true,code:'WORKBENCH_SOURCE_REVIEW'});
          return latest;
        },row);
        await mark({sourceProof:actual,sourceTitle:actual.title,image:actual.image,collectIntent:true,collectionAbsentBefore:!listingUrl,
          pending:{kind:'collect',sid,accountId:boundAccount,tabId:bound.tabId,documentId:bound.documentId,startedAt:now(),
            ...(listingUrl?{listingChecked:true}:{failureBaseline}),autoAllocate:true,responseRequired:true,awaitingSubmissionNotice:true,
            ...(sourceNavigation?.sourceId===sid?{sourceNavigation}: {})},collectionTrace:{sourceId:sid},stage:'已登记采集操作'});
        unresolvedIntent=true;
        navigationMonitor=observeCollectionNavigation({chromeApi,tabId:bound.tabId,url:bound.url,now,
          onUrlChanged:url=>{observedNavigation??=collectionNavigation(sid,url,now(),'tabs.onUpdated');}});
        try{
          const triggered=await dispatchCollection(bound,inspectPage,[sid,false,collectorScope(bound)],'collect',false,result=>result.sourceId===sid&&result.status==='collectionTriggered');
          if(triggered.status==='collectionAlreadyDispatched'){
            throw fail('派发检查发现该货源已被点击。结果待核对，可手动核验入箱。',{outcomeUnknown:true,previousDispatch:true});
          }
          if(triggered.status!=='collectionTriggered'){
            await mark({collectIntent:false,pending:null});unresolvedIntent=false;
            if(triggered.requestNotSent&&Object.hasOwn(pluginWaitReasons,triggered.status)){
              finishNavigation();
              observedNavigation=pageNavigation=undefined;
              const reason=pluginWaitReasons[triggered.status];
              await collectionDiagnostic(sid,'派发瞬间收住点击：'+reason+'。页面确认本次未点击。');
              if(now()>=deadline)throw fail(reason+'，尚未点击。',{requestNotSent:true,code:'WORKBENCH_SOURCE_REVIEW'});
              continue;
            }
            throw unsent('妙手未触发采集，请检查当前商品页。');
          }
          break;
        }catch(error){
          if(error.recheckSource&&!unresolvedIntent&&now()<deadline){
            finishNavigation();
            observedNavigation=pageNavigation=undefined;
            continue;
          }
          if(unresolvedIntent&&error.outcomeUnknown&&!error.verification&&!error.previousDispatch&&!error.interrupted&&error.code!=='WORKBENCH_STALE'){
            await collectionDiagnostic(sid,'派发结果待确认，继续等待妙手提交提示。');
            break;
          }
          try{await waitUntilCaptchaSolved(error,{...row,sourceProof:proof});}
          catch(recovery){if(!unresolvedIntent||!error.verification||!recovery.scopeChanged)throw recovery;}
          if(unresolvedIntent)break;
          finishNavigation();
          observedNavigation=pageNavigation=undefined;
          if(listingUrl)continue; // The next iteration checks the live card again.
          const prior=await afterVerification(()=>readCollection(row),row);
          if(prior.collectionCheck==='tiktok_pending')return {...prior,collectionOrigin:'existing'};
          if(prior.found&&prior.collectionCheck!=='common_failed')throw fail('妙手已有该货源的记录，已跳过重复采集。',{requestNotSent:true,code:'WORKBENCH_SOURCE_REVIEW'});
        }
      }
      const observeRedirectReceipt=async()=>{
        if(alternate||clickedAt===undefined)return;
        const tab=await tabsGet(bound.tabId);
        const committed=!tab?.pendingUrl&&tab?.url&&collectionNavigation(sid,tab.url,now(),'tabs.get');
        const navigation=[pageNavigation,observedNavigation,committed].find(hop=>hop&&hop.from===sid&&hop.at>=clickedAt);
        if(!navigation)return;
        redirectedCollectionTabs.add(bound.tabId);
        if(!baseline?.sourceIds||baseline.sourceIds.has(navigation.to))return;
        alternate=navigation.to;
        await mark({collectionTrace:{redirectReceiptCandidate:{sid:alternate,at:navigation.at}}});
        await collectionDiagnostic(sid,'记录点击后跳转的货源 '+alternate+'，供入箱核验使用。');
      };
      if(submittedAt===undefined){
        await onProgress({stage:'collect_submit_wait',label:'等待妙手提交响应',sourceId:sid});
        const submissionDeadline=(clickedAt??now())+collectionSubmissionWaitMs;
        let pluginStatus;
        while(submittedAt===undefined&&now()<=submissionDeadline){
          await ready();
          try{
            const result=await invoke(bound,inspectPage,[sid,true,collectorScope(bound)],{account:false,onResult:async value=>{
              if(value.navigation)pageNavigation=value.navigation;
              if(value.status==='collectionSubmitted'&&captureSubmission(value)){
                await mark({collectionClick:'collect',collectionTrace:{clickedAt,submittedAt,submissionId},stage:'妙手已提交采集任务'});
              }
            }});
            if(result.status==='collectionUnavailable'||result.status==='sourceChanged')break;
            if(submittedAt!==undefined)break;
            const status=result.submissionNoticeSeen?'submissionLoading':
              {collectionLoading:'loading',collectionFailed:'collectionFailed'}[result.status];
            if(status&&status!==pluginStatus){
              pluginStatus=status;
              await mark({collectionTrace:{pluginStatus},...(status==='collectionFailed'?{collectionFailureObserved:true}:{})});
            }
          }catch(error){
            if(error.interrupted||error.code==='WORKBENCH_STALE')throw error;
            if(error.verification)await waitUntilCaptchaSolved(error,{...row,sourceProof:proof});
            else if(error.scopeChanged)break;
            else throw error;
          }
          const remaining=submissionDeadline-now();
          if(remaining<=0)break;
          await sleep(Math.min(remaining,collectionSubmissionPollMs));
        }
        if(submittedAt===undefined){
          await observeRedirectReceipt();
          throw fail(clickedAt===undefined?'未收到本次妙手提交成功响应，保留本次采集名额。':'本次未收到提交响应，后台将按原货源核验入箱。',{outcomeUnknown:true});
        }
      }
      await onProgress({stage:'collect_wait',label:'按货源 ID 核验入箱',sourceId:sid});
      let receipt;
      let common;
      let inboxChanged=false;
      for(const offset of collectionReadbackOffsets){
        await waitForReadback(submittedAt+offset);
        await observeRedirectReceipt();
        try{
          const options={alternate,requireList:true,...(listingUrl?{since:clickedAt}:{})};
          const pending=await lookup(sid,'notPublished','tiktok',false,options);
          if(pending.found){receipt=pending;break;}
          if(!common){
            const unclaimed=await lookup(sid,'noClaimed','common',false,options);
            const result=unclaimed.found?unclaimed:await lookup(sid,'claimed','common',false,options);
            if(result.found)common=result;
            else{
              const failure=await lookup(sid,'collectFail','common',false,{requireList:true,...(listingUrl?{since:clickedAt}:{})});
              const failureKey=currentCollectionFailure(failure,listingUrl?'':failureBaseline,clickedAt);
              if(failureKey)return {sourceId:sid,accountId:boundAccount,collectionCheck:'failed_current',failureKey};
            }
          }
        }catch(error){
          // The just-submitted item can arrive between pages. Discard the
          // partial scan and let the existing allocation reader start afresh.
          if(listingUrl&&error.inboxTotalChanged){
            inboxChanged=true;
            await collectionDiagnostic(sid,'未发布箱总数变化，本次查询作废，保留名额由后台重新核验。');
            break;
          }
          if(error.interrupted||error.scopeChanged||error.verification||error.code==='WORKBENCH_STALE')throw error;
        }
      }
      if(!receipt)await observeRedirectReceipt();
      const lastTab=await tabsGet(bound.tabId),lastUrl=lastTab?.pendingUrl||lastTab?.url;
      observedNavigation??=collectionNavigation(sid,lastUrl,now(),'tabs.get');
      const trace=finishNavigation(lastUrl);
      origin='new';
      if(receipt){
        const result=confirmed(origin,receipt);
        await mark({...result,collectorConfirmed:true,pending:null,collectionTrace:{...trace,readback:'tiktok_pending'}});
        return result;
      }
      if(trace?.dispatchAt!==undefined)await mark({collectionTrace:trace});
      const waiting=allocationReceipt(sid,common||{sourceId:alternate||sid});
      if(!common)delete waiting.allocation.receivedAt;
      waiting.allocation.nextCheckAt=inboxChanged?submittedAt+collectionReadbackOffsets.at(-1):now()+collectionLateReadbackMs;
      return waiting;
    }
    const bound=await open('common',WORKBENCH_COMMON);
    await onProgress({stage:'claim',label:'认领到 TikTok 采集箱',sourceId:sid});
    await mark({claimIntent:true,pending:{kind:'claim',sid,accountId:boundAccount,tabId:bound.tabId,documentId:bound.documentId,startedAt:now()}});
    unresolvedIntent=true;
    const claimed=await dispatchCollection(bound,claimProduct,[sid,claimStatus,scopePayload(bound)],'claim',true,result=>result.status==='claimTriggered');
    if(claimed.status!=='claimTriggered'){await mark({claimIntent:false,pending:null});unresolvedIntent=false;throw unsent('妙手未触发 TikTok 认领，请核对该货源记录。');}
    const pending=await readInbox(async()=>{const receipt=await lookup(sid,'notPublished','tiktok',false,{alternate,requireList:true});return receipt.found?receipt:null;});
    if(pending){const result=confirmed(origin==='existing'?'claimed':origin,pending);await mark({...result,pending:null,collectionTrace:{readback:'tiktok_pending'}});return result;}
    return notInBox();
    } catch (error) {
      if(!unresolvedIntent&&error.requestNotSent&&!error.interrupted&&error.code!=='WORKBENCH_STALE'){
        await collectionDiagnostic(sid,'派发前结束，旧检查结果已作废：'+error.message);
      }
      // A later read failure or pause is not proof that the earlier collection/claim was unsent.
      if(unresolvedIntent){
        let navigation;
        if(navigationMonitor){
          let lastUrl;
          if(error.scopeChanged||pageNavigation||observedNavigation){
            const tab=await tabsGet(runtime.tabs.shein);
            lastUrl=tab?.pendingUrl||tab?.url;
            navigation=pageNavigation||observedNavigation||collectionNavigation(sid,lastUrl,now(),'tabs.get');
            if(navigation){
              // Allow the remaining browser events to arrive before releasing the tab.
              await sleep(750);
              const latest=await tabsGet(runtime.tabs.shein);
              lastUrl=latest?.pendingUrl||latest?.url||lastUrl;
            }
          }
          const trace=finishNavigation(lastUrl);
          if(trace?.dispatchAt!==undefined||navigation)await mark({collectionTrace:{...trace,...(navigation?{navigation}:{})}});
        }
        error.requestNotSent=false;error.outcomeUnknown=true;
        if(error.scopeChanged&&!error.message.includes('意图已登记')){
          let detail=error.message;
          if(!detail.includes('实际为')){
            if(navigation)detail=pageDiagnostic(detail,url,sourceUrl(navigation.to));
            else {
              const tab=await tabsGet(runtime.tabs.shein);
              detail=pageDiagnostic(detail,url,tab?.pendingUrl||tab?.url);
            }
          }
          error.message='货源 '+sid+' 的操作意图已登记，结果待核验。'+detail;
        }
      }else if(error.interrupted){
        error.requestNotSent=true;
      }
      throw error;
    } finally {
      finishNavigation();
    }
    function captureSubmission(result){
      if(result.sourceId!==sid||!Number.isFinite(result.clickedAt)||!Number.isFinite(result.submittedAt)||
         typeof result.submissionId!=='string'||!(/^[\w-]{1,64}$/).test(result.submissionId)||
         result.submittedAt<result.clickedAt||result.submittedAt-result.clickedAt>collectionSubmissionWaitMs||
         (clickedAt!==undefined&&clickedAt!==result.clickedAt))return false;
      clickedAt=result.clickedAt;
      submittedAt=result.submittedAt;
      submissionId=result.submissionId;
      return true;
    }
    async function dispatchCollection(bound,func,args,kind,account,isTriggered){
      try{
        let dispatchAt;
        if(kind==='collect')await binding('erp',true);
        const result=await invoke(bound,func,args,{mutation:true,account,allowQueryWait:kind==='collect',
          onDispatch:kind==='collect'?()=>{dispatchAt=navigationMonitor.begin();}:undefined,onResult:async value=>{
          if(isTriggered(value)){
            if(kind==='collect'){
              clickedAt=Number.isFinite(value.clickedAt)?value.clickedAt:now();
              captureSubmission(value);
              if(value.navigation)pageNavigation=value.navigation;
            }
            await mark({collectionClick:kind,...(kind==='collect'?{collectionTrace:{dispatchAt,
              ...(Number.isFinite(value.clickedAt)?{clickedAt:value.clickedAt}:{}),
              ...(submittedAt!==undefined?{submittedAt,submissionId}:{})}}:{}),
              stage:kind==='collect'?(submittedAt===undefined?'采集按钮已触发':'妙手已提交采集任务'):'认领按钮已触发'});
          }
        }});
        if(result.requestNotSent===true&&!(kind==='collect'&&Object.hasOwn(pluginWaitReasons,result.status)))
          throw changed('执行页在操作前已变化，请重新核对货源 '+sid+'。');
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
    return {sourceId:collectionSourceId(row),shop:shopId,expectedShopId:shopId,expectedAccountId:row.accountId,...(row.erpId?{expectedItemId:String(row.erpId)}:{})};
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
    const {sku}=await erp('source',target);
    if(JSON.stringify(sku)!==JSON.stringify(expected.sku))throw unsent('最终店铺当前的 SKU 名称或顺序与已保存商品不一致，请在妙手核对。');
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
    return erp('publishResult',{sourceId:collectionSourceId(row),shop:row.finalShop||row.temporaryShop,accountId:String(row.accountId||boundAccount),...(shopId?{expectedShopId:String(shopId)}:{})});
  }
  function matchesWaitingPage(waiting,url){
    if(!url)return false;
    const actual=new URL(url),expected=new URL(waiting.expectedUrl);
    if(actual.origin!==expected.origin)return false;
    if(waiting.sourceId){
      try{return workbenchSourceId(url)===waiting.sourceId;}catch{return false;}
    }
    return actual.pathname===expected.pathname&&(waiting.kind!=='listing'||matchesListing(url,waiting.expectedUrl));
  }
  const verificationDestinationChanged=waiting=>changed(waiting.sourceId?'验证页面已切换到其他货源。':'验证页面未返回本次授权路由。');
  async function waitingTab(waiting){
    if(!waiting||!waiting.kind||runtime.tabs[waiting.kind]!==waiting.tabId||waiting.accountId!==boundAccount)throw changed('待验证任务的执行环境已变化。');
    const tab=await tabsGet(waiting.tabId);
    if(!tab)throw unsent('待验证页面已关闭，请点「前往验证页面」重新打开。');
    if(Number.isInteger(runtime.windowId)&&tab.windowId!==runtime.windowId)throw changed('待验证标签已不在原窗口。');
    if(tab.pendingUrl)throw unsent('待验证页面正在加载，请等页面稳定后继续。');
    const expected=new URL(waiting.expectedUrl),actual=new URL(tab.url);
    if(actual.origin!==expected.origin||![WORKBENCH_ERP,'https://www.shein.com.mx','https://shein.com.mx'].includes(actual.origin))throw changed('待验证页面已离开授权网站。');
    const current=await probe(tab,false);
    if(tab.status==='loading'&&!current.verification)throw unsent('待验证页面正在加载，请等页面稳定后继续。');
    if(!current.verification&&!matchesWaitingPage(waiting,tab.url))throw verificationDestinationChanged(waiting);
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
    if(waiting.automatic)throw unsent('原验证标签已关闭，请从任务记录核对后继续。');
    if(!live.erp.connected||live.erp.accountId!==waiting.accountId)throw changed('请恢复原妙手账号后再打开原验证页面。');
    const expected=new URL(waiting.expectedUrl);
    if(![WORKBENCH_ERP,'https://www.shein.com.mx','https://shein.com.mx'].includes(expected.origin))throw changed('待验证页面已离开授权网站。');
    const tab=await chromeApi.tabs.create({url:expected.href,active:true,...(Number.isInteger(runtime.windowId)?{windowId:runtime.windowId}:{})});
    if(pool)await pool.register(scope,waiting.kind,tab);
    runtime.tabs[waiting.kind]=tab.id;
    delete runtime.documents[waiting.kind];
    return {opened:true,tabId:tab.id,reopened:true};
  }
  async function resumeVerification(waiting,_row,observed){
    const {tab,current}=observed??await waitingTab(waiting);
    if(!current.connected||current.verification)throw verification(tab,waiting.kind,waiting.expectedUrl,waiting.phase);
    const live=await connection({includeShops:false});
    if(!live.erp.connected||live.erp.accountId!==waiting.accountId)throw changed('请恢复原妙手账号后再继续此任务。');
    if(waiting.sourceId&&!observed){
      const read=await invoke(current,readSupplierProduct,[waiting.sourceId,{expectedUrl:tab.url,requireImage:false}],{account:false});
      if(read.sourceId!==waiting.sourceId)throw changed('验证后的页面未能确认原货源。');
      if(!read.title)throw fail('验证已解除，商品标题仍在加载，请稍后继续。',{requestNotSent:true,pageLoading:true});
    }
    const actual=await tabsGet(tab.id);if(!actual||actual.url!==tab.url||actual.pendingUrl)throw changed('核对期间验证页面再次变化。');
    const final=await probe(actual,false,new URL(tab.url).origin===WORKBENCH_ERP?waiting.accountId:'');
    if(!final.connected||final.verification)throw verification(actual,waiting.kind,waiting.expectedUrl,waiting.phase);
    if(final.documentId!==current.documentId)throw changed('核对期间验证文档再次刷新。');
    runtime.documents[waiting.kind]={url:tab.url,documentId:current.documentId};
    if(pool)await pool.record(scope,waiting.kind,tab.id,runtime.documents[waiting.kind]).catch(()=>{});
    return {verified:true,runtime:clone(runtime),sourceId:waiting.sourceId||''};
  }
  async function waitUntilCaptchaSolved(error,row){
    const waiting=error.waiting;
    if(!error.verification||!waiting?.tabId||runtime.tabs[waiting.kind]!==waiting.tabId||!boundAccount)throw error;
    await onCaptcha(waiting);
    const shein=waiting.kind==='shein'||waiting.kind==='listing';
    const expectedOrigin=new URL(waiting.expectedUrl).origin;
    let clearAt=null,deadline=null;
    try{
      while(true){
        await ready();
        const tab=await tabsGet(waiting.tabId);
        if(!tab||runtime.tabs[waiting.kind]!==tab.id||Number.isInteger(runtime.windowId)&&tab.windowId!==runtime.windowId)
          throw changed('待验证标签已关闭或移出原窗口。');
        if(!tab.pendingUrl&&tab.url&&new URL(tab.url).origin!==expectedOrigin)
          throw changed('待验证页面已离开授权网站。');
        // A navigation back to the original page begins the same bounded window as a cleared overlay.
        if((tab.pendingUrl||tab.url!==waiting.url)&&matchesWaitingPage(waiting,tab.pendingUrl||tab.url)){
          clearAt??=now();deadline??=clearAt+verificationLoadLimitMs;
        }
        const current=!tab.pendingUrl&&tab.url?await probe(tab,false,'',shein).catch(async failure=>{
          const actual=await tabsGet(tab.id);
          if(!actual||deadline===null&&!actual.pendingUrl&&actual.url===tab.url&&actual.status==='complete')throw failure;
          return null;
        }):null;
        if(current?.verification||current?.connected===false){
          clearAt=deadline=null;
        }else if(current?.connected){
          clearAt??=now();deadline??=clearAt+verificationLoadLimitMs;
          if(now()-clearAt>=verificationStableMs&&now()<=deadline&&current.documentId&&matchesWaitingPage(waiting,tab.url)&&
             (shein?current.sourceReady:documentReady(tab,current))){
            try{
              await resumeVerification(waiting,row,{tab,current});
              automaticallyVerifiedTabs.set(tab.id,current.documentId);
              return;
            }catch(failure){
              if(failure.verification){clearAt=deadline=null;}
              else if(!failure.pageLoading){
                const latest=await tabsGet(tab.id);
                if(!latest)throw failure;
                if(!latest.pendingUrl&&latest.url===tab.url){
                  const reread=await probe(latest).catch(()=>null);
                  if(reread?.documentId===current.documentId&&!reread.verification)throw failure;
                }
              }
            }
          }
        }
        if(deadline!==null&&now()>=deadline){
          if(!tab.pendingUrl&&!matchesWaitingPage(waiting,tab.url))throw verificationDestinationChanged(waiting);
          throw unsent('安全验证已解除，但 3 秒内未确认原页面的核心内容，请核对后继续。');
        }
        await sleep(deadline===null?1000:Math.min(250,deadline-now()));
      }
    }finally{await onCaptcha(null);}
  }
  async function afterVerification(operation,row){
    while(true){
      try{return await operation();}
      catch(error){await waitUntilCaptchaSolved(error,row);}
    }
  }
  async function cleanup(row){if(row.temporaryShop&&!row.pending&&!row.saveExpected&&runtime.tabs.erp!==undefined)return erp('cancelOwnEdit',{sourceId:collectionSourceId(row),shop:row.temporaryShop,...(row.erpId?{expectedItemId:row.erpId}:{})});}
  async function releaseTabs(){
    await pool?.release(scope,lease,runtime.tabs,protectedTabs,async(tab,entry)=>{
      const current=await probe(tab,false,['erp','common'].includes(entry.kind)?scope.accountId:'').catch(()=>null);
      return current?.connected===true&&!current.verification&&current.documentId===entry.documentId;
    },(kind,tabId)=>onTabAction({kind,tabId,action:'close'}));
  }
  return {runtime,context:connection,discover,resolveNativeItems,verifyShortcutContent,readPublicationTitles,sourceDetails,editSource,prepareCollection,collect,erp,preparePublication,publish,publication,cleanup,findCollected,verifyCollection:readCollection,verifyAllocations,openVerification,resumeVerification,releaseTabs};
}
