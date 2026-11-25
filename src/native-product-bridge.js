import {readNativeProductSelectionInPage,readNativeProductTitleInPage} from './native-product-adapter.js';
import {NATIVE_PRODUCT_STAT_LABELS,resolveNativeProductTargets,NATIVE_PRODUCT_CONFIG_KEY,NATIVE_PRODUCT_REGION_KEY,NATIVE_PRODUCT_CONFIG_DEFAULTS,cleanNativeProductConfig,nativeProductOperationConfig} from './native-product-tools.js';
import {readProducts,readSellerPageQuery} from './product-adapter.js';
const PREFS_KEY='personal:nativeProductTools',DAYS=[1,7,15,30],DEFAULT_FILTER={isShowDetailConfigs:false,impression_cnt_range_min:0,impression_cnt_range_max:0};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const invalid=message=>Object.assign(new Error(message),{requestNotSent:true,outcomeUnknown:false});
export function nativeMetricsDateRange(showDay,now=Date.now()){
  if(!DAYS.includes(showDay))throw invalid('曝光天数无效');
  const day=86400000,start=new Date(showDay===1?now:now-(showDay+1)*day).toISOString().slice(0,10),end=new Date(showDay===1?now+day:now-day).toISOString().slice(0,10);
  // readProducts accepts an inclusive UI end and adds one day. Preserve the source API's exact exclusive end.
  return [start,new Date(Date.parse(end+'T00:00:00Z')-day).toISOString().slice(0,10)];
}
function filterPrefs(value={}){if(!record(value))throw invalid('勾选设置无效');const result={...DEFAULT_FILTER};if(value.isShowDetailConfigs!==undefined){if(typeof value.isShowDetailConfigs!=='boolean')throw invalid('详细设置无效');result.isShowDetailConfigs=value.isShowDetailConfigs;}
  for(const key of Object.keys(NATIVE_PRODUCT_STAT_LABELS))for(const suffix of ['min','max']){const field=key+'_range_'+suffix,item=value[field];if(item===null||item===undefined||item===''){delete result[field];continue;}if(typeof item!=='number'||!Number.isFinite(item))throw invalid('勾选范围无效');result[field]=item;}return result;
}
const equal=(left,right)=>JSON.stringify(left)===JSON.stringify(right);
function ids(value){if(!Array.isArray(value)||value.some(id=>typeof id!=='string'||!/^\d+$/.test(id)))throw invalid('商品ID无效，请重新读取当前页');return [...new Set(value)];}
export function installNativeProductBridge({bindTool,openWorkspace,stopWorkspace,getPending=async()=>null,acknowledge,getConfigDefaults=async()=>({}),chromeApi=globalThis.chrome,now=Date.now,readMetrics=readProducts}={}){
  const storage=chromeApi.storage.local,subscribers=new Map();let prefsTail=Promise.resolve();
  async function execute(bound,func,...args){await bound.assertCurrent();const results=await chromeApi.scripting.executeScript({target:bound.target,world:'MAIN',func,args});await bound.assertCurrent();const execution=results.find(item=>(item.frameId===0||item.frameId===undefined)&&(!item.documentId||item.documentId===bound.scope.documentId));if(!execution||execution.error)throw invalid('当前商品页面读取失败，请刷新后重试');return execution.result;}
  async function selection(bound){await bound.verifyCurrent();const snapshot=await execute(bound,readNativeProductSelectionInPage,bound.scope.pageUrl);await bound.verifyCurrent();if(!snapshot)throw invalid('商品页面未返回勾选状态，请重试');return snapshot;}
  async function prefs(){const [legacy,stored,region,defaults]=await Promise.all([storage.get(PREFS_KEY),storage.get(NATIVE_PRODUCT_CONFIG_KEY),storage.get(NATIVE_PRODUCT_REGION_KEY),getConfigDefaults()]),value=legacy[PREFS_KEY]||{},raw=stored[NATIVE_PRODUCT_CONFIG_KEY]||{},config=cleanNativeProductConfig(raw,defaults);if(raw.showDay===undefined&&DAYS.includes(value.showDay))config.showDay=value.showDay;return {showDay:config.showDay,filter:filterPrefs(value.filter??DEFAULT_FILTER),config,titleRegion:String(region[NATIVE_PRODUCT_REGION_KEY]||'').trim()};}
  const changed=(changes,area)=>{if(area!=='local'||![NATIVE_PRODUCT_CONFIG_KEY,NATIVE_PRODUCT_REGION_KEY].some(key=>Object.hasOwn(changes,key)))return;for(const [key,bound] of subscribers)void(async()=>{try{await bound.assertCurrent();await chromeApi.tabs?.sendMessage(bound.scope.tabId,{type:'NATIVE_PRODUCT_CONFIG_CHANGED',contextEpoch:bound.scope.epoch},{documentId:bound.scope.documentId});}catch{subscribers.delete(key);}})();};chromeApi.storage.onChanged?.addListener(changed);
  const supported=new Set(['NATIVE_PRODUCT_STATE','NATIVE_PRODUCT_SELECTION','NATIVE_PRODUCT_METRICS','NATIVE_PRODUCT_OPEN','NATIVE_PRODUCT_PREFS','NATIVE_PRODUCT_STOP','NATIVE_PRODUCT_ACK']);
  const listener=(message,sender,respond)=>{
    if(!supported.has(message?.type)||sender.id!==chromeApi.runtime.id)return;
    void(async()=>{
      const options=message.options||{},bound=await bindTool(sender,message.contextEpoch,'products',options.expected);await bound.verifyCurrent();
      if(message.type==='NATIVE_PRODUCT_STATE'){subscribers.set(JSON.stringify([bound.scope.tabId,bound.scope.documentId,bound.scope.epoch]),bound);const value=await prefs();return {context:bound.context,...value,titleRegion:value.titleRegion||bound.context.region,pending:await getPending(bound),materialImportEnabled:false,canStop:!!stopWorkspace};}
      if(message.type==='NATIVE_PRODUCT_STOP'){if(!stopWorkspace)throw invalid('商品优化停止入口尚未接入');return stopWorkspace(sender,bound);}
      if(message.type==='NATIVE_PRODUCT_ACK'){if(!acknowledge)throw invalid('商品更新核对入口尚未接入');return acknowledge(sender,bound,options.pendingToken);}
      if(message.type==='NATIVE_PRODUCT_PREFS'){
        const task=prefsTail.catch(()=>{}).then(async()=>{await bound.verifyCurrent();const previous=await prefs(),patch={};if(options.showDay!==undefined){if(!DAYS.includes(options.showDay))throw invalid('曝光天数无效');patch.showDay=options.showDay;}if(options.config!==undefined){if(!record(options.config))throw invalid('商品优化设置无效');for(const [key,value] of Object.entries(options.config)){if(!Object.hasOwn(NATIVE_PRODUCT_CONFIG_DEFAULTS,key)||key==='showDay')throw invalid('商品优化设置项无效');if(typeof value!==typeof NATIVE_PRODUCT_CONFIG_DEFAULTS[key])throw invalid('商品优化设置值无效');patch[key]=value;}}if(options.filter!==undefined)previous.filter=filterPrefs(options.filter);
          if(options.titleRegion!==undefined){if(typeof options.titleRegion!=='string')throw invalid('优化地区无效');previous.titleRegion=options.titleRegion.trim().replace('LOCAL-','')||bound.context.region;}
          const raw=(await storage.get(NATIVE_PRODUCT_CONFIG_KEY))[NATIVE_PRODUCT_CONFIG_KEY]||{},config=cleanNativeProductConfig({...raw,...patch},await getConfigDefaults());await bound.assertCurrent();await storage.set({[PREFS_KEY]:{showDay:config.showDay,filter:previous.filter},[NATIVE_PRODUCT_CONFIG_KEY]:{...raw,...patch},...(options.titleRegion!==undefined?{[NATIVE_PRODUCT_REGION_KEY]:previous.titleRegion}:{})});await bound.assertCurrent();return {...previous,showDay:config.showDay,config,titleRegion:previous.titleRegion||bound.context.region};});prefsTail=task;return task;
      }
      const snapshot=await selection(bound);if(message.type==='NATIVE_PRODUCT_SELECTION')return {...snapshot,context:bound.context};if(snapshot.status!=='ready')throw invalid(snapshot.error||'商品列表尚未就绪，请稍后重试');
      const actual=snapshot.products.map(product=>product.productId),allowed=new Set(actual);
      const within=value=>{const list=ids(value);if(list.some(id=>!allowed.has(id)))throw invalid('部分商品已不在当前页，请重新读取');return list;};
      if(message.type==='NATIVE_PRODUCT_METRICS'){
        const visibleIds=within(options.visibleIds),showDay=options.showDay??(await prefs()).showDay,dateRange=nativeMetricsDateRange(showDay,now());
        if(!visibleIds.length)return {context:bound.context,stats:[],showDay};
        const pageContext=await execute(bound,readSellerPageQuery,bound.scope.pageUrl);await bound.verifyCurrent();
        const response=await readMetrics({metricsOnly:true,dateRange,metricsRead:{...bound.context,pageUrl:bound.scope.pageUrl,productIds:visibleIds}},bound.scope.pageUrl,pageContext);await bound.verifyCurrent();
        if(response?.ok===false)throw Object.assign(invalid(response.error||'曝光读取失败'),{scopeChanged:!!response.scopeChanged});const result=response?.ok===true?response.data:response;
        if(!Array.isArray(result?.stats))throw invalid('曝光数据缺少统计结果，不能作为真实零值');
        const wanted=new Set(visibleIds),stats=result.stats.filter(([id])=>wanted.has(id)).map(([id,value])=>[id,Object.fromEntries(Object.entries(value).filter(([key])=>Object.hasOwn(NATIVE_PRODUCT_STAT_LABELS,key)))]);
        return {context:bound.context,stats,showDay};
      }
      if(!['download','image','title'].includes(options.action))throw invalid('该商品操作尚未接入');
      const visibleIds=within(options.visibleIds),selectedIds=within(options.selectedIds),targetIds=within(options.targetIds);let intent;
      if(options.action==='title'){
        const settings=await prefs(),operationConfig=nativeProductOperationConfig(settings.config),titleRegion=settings.titleRegion||bound.context.region;if(!record(options.expectedConfig)||!equal(nativeProductOperationConfig(options.expectedConfig),operationConfig)||options.expectedTitleRegion!==titleRegion)throw Object.assign(invalid('商品优化设置已变化，请确认当前设置后重新开始'),{configChanged:true});
        const title=await execute(bound,readNativeProductTitleInPage,bound.scope.pageUrl),skipped=ids(options.confirmedProductIds||[]),wanted=title?.targetIds.filter(id=>title.selectedIds.length||!skipped.includes(id));if(!title||!equal(visibleIds,title.visibleIds)||!equal(selectedIds,title.selectedIds)||!equal(targetIds,wanted))throw invalid('商品标题候选已变化，请重新打开AI优化');intent={action:'title',source:'native-product-tools',visibleIds,selectedIds,targetIds,salesCount:title.salesCount,config:operationConfig,titleRegion};
      }else{
        const targets=resolveNativeProductTargets(snapshot);if(!equal(visibleIds,actual)||!equal(selectedIds,snapshot.selectedProductIds)||!equal(targetIds,targets.ids))throw invalid('当前页商品或勾选已变化，请重新读取');
        if(options.sourceProductIds!==undefined&&!equal(within(options.sourceProductIds),targets.sourceProductIds))throw invalid('商品来源范围已变化，请重新读取');
        intent={action:options.action,visibleIds,selectedIds,targetIds,...(targets.sourceProductIds?{sourceProductIds:targets.sourceProductIds}:{}),detailMode:'advanced'};
      }
      await bound.verifyCurrent();if(options.action==='title'){const current=await prefs();if(!equal(nativeProductOperationConfig(current.config),intent.config)||(current.titleRegion||bound.context.region)!==intent.titleRegion)throw Object.assign(invalid('商品优化设置已变化，请确认当前设置后重新开始'),{configChanged:true});}return openWorkspace(sender,bound,{...intent,expected:bound.context});
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,configChanged:!!error.configChanged,scopeChanged:!!error.scopeChanged,requestNotSent:!!error.requestNotSent,outcomeUnknown:false}));return true;
  };
  chromeApi.runtime.onMessage.addListener(listener);return ()=>{chromeApi.runtime.onMessage.removeListener?.(listener);chromeApi.storage.onChanged?.removeListener?.(changed);subscribers.clear();};
}
