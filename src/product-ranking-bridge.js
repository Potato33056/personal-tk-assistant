import {readProductRankings,readProductRankingCaptureInPage,fetchProductRankingPageInPage,normalizeRankingCapture} from './product-ranking-adapter.js';
import {clampRankingRange,pickRanking1688Matches} from './product-ranking-tools.js';
import {searchDomesticCollectionProductsRaw} from './opportunity-actions.js';
import {readMiaoshouAccount} from './miaoshou-collection.js';

const PREFS_KEY='personal:productRankingTools';
const DEFAULTS={range:{start:1,end:50},gatherConfig:{imageGatherCount:3,imageMax:100,poolLimit:1,priceMin:0,priceMax:0},speed:2,mode:'image_1688'};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const notSent=message=>Object.assign(new Error(message),{requestNotSent:true,outcomeUnknown:false});
const pendingKey=context=>`miaoshou-sync-pending:${context.region}:${context.sellerId}`;
export const productRankingCaptureKey=(context,scope)=>'product-ranking-capture:'+JSON.stringify([scope.tabId,context.sellerId,context.region,context.origin,scope.origin,scope.apiOrigin,scope.pageUrl]);
function number(value,min,max,label){const result=Number(value);if(!Number.isFinite(result)||result<min||result>max)throw notSent(label+'无效');return result;}
export function validateRankingGather(value=DEFAULTS.gatherConfig){
  if(!record(value))throw notSent('采集设置无效');const next={...DEFAULTS.gatherConfig};
  for(const [key,min,max] of [['imageGatherCount',1,20],['priceMin',0,100000],['priceMax',0,100000],['imageMax',1,Infinity],['poolLimit',1,Infinity]])if(value[key]!==undefined)next[key]=number(value[key],min,max,'采集设置 '+key);
  return next;
}
function preferences(value={}){return {range:clampRankingRange(value.range?.start??1,value.range?.end??50),gatherConfig:validateRankingGather(value.gatherConfig),speed:[1,2,3].includes(value.speed)?value.speed:2,mode:['image_1688','miaoshou_link'].includes(value.mode)?value.mode:'image_1688'};}
function links(values){return (Array.isArray(values)?values:[]).filter(value=>{try{const url=new URL(String(value));return url.protocol==='https:'&&/(^|\.)tiktok\.com$/i.test(url.hostname);}catch{return false;}});}

// Separate listener: the shared native-tool binding owns frame/document/route/epoch and merchant checks.
export function installProductRankingBridge({bindTool,runMiaoshouSync,ackMiaoshouSync,pendingMatches,
  chromeApi=globalThis.chrome,searchRaw=searchDomesticCollectionProductsRaw,readAccount=readMiaoshouAccount,now=Date.now}={}){
  const storage=chromeApi.storage.local,writeTails=new Map(),writeRuns=new Map(),receiptGates=new Map();let prefsTail=Promise.resolve();
  const readInPage=async(bound,func,...args)=>{await bound.assertCurrent();const [result]=await chromeApi.scripting.executeScript({target:bound.target,world:'MAIN',func,args});await bound.assertCurrent();return result?.result;};
  async function captureFor(bound){
    const {context,scope}=bound,key=productRankingCaptureKey(context,scope);
    const live=await readInPage(bound,readProductRankingCaptureInPage,scope.pageUrl);
    let capture;
    if(live!==null&&live!==undefined){
      capture=normalizeRankingCapture(live,scope.pageUrl,now());validateCaptureIdentity(capture,bound);
      await bound.verifyCurrent();await storage.set({[key]:capture});await bound.assertCurrent();
    }else{
      const saved=(await storage.get(key))[key];await bound.assertCurrent();if(!saved)return null;
      capture=normalizeRankingCapture(saved,scope.pageUrl,now());validateCaptureIdentity(capture,bound);await bound.verifyCurrent();
    }
    return capture;
  }
  function validateCaptureIdentity(capture,{context,scope}){
    const url=new URL(capture.url),seller=url.searchParams.get('oec_seller_id'),region=String(capture.region||'').replace(/^LOCAL-/,'').toUpperCase();
    if(capture.pageUrl!==scope.pageUrl||seller&&seller!==context.sellerId||capture.sellerId&&capture.sellerId!==context.sellerId||region&&region!==context.region)throw Object.assign(notSent('店铺或榜单已切换，请切换榜单或刷新后重试。'),{scopeChanged:true});
  }
  async function getPending(bound){const key=pendingKey(bound.context),pending=(await storage.get(key))[key]??null;await bound.assertCurrent();return pending;}
  async function savePrefs(patch,bound){
    if(!record(patch))throw notSent('榜单设置无效');
    const task=prefsTail.catch(()=>{}).then(async()=>{
      await bound.verifyCurrent();const previous=preferences((await storage.get(PREFS_KEY))[PREFS_KEY]);const next={...previous};
      if(patch.range!==undefined){if(!record(patch.range))throw notSent('名次范围无效');next.range=clampRankingRange(patch.range.start,patch.range.end);}
      if(patch.gatherConfig!==undefined){if(!record(patch.gatherConfig))throw notSent('采集设置无效');next.gatherConfig=validateRankingGather({...previous.gatherConfig,...patch.gatherConfig});}
      if(patch.speed!==undefined){if(![1,2,3].includes(patch.speed))throw notSent('采集速度无效');next.speed=patch.speed;}
      if(patch.mode!==undefined){if(!['image_1688','miaoshou_link'].includes(patch.mode))throw notSent('采集方式无效');next.mode=patch.mode;}
      await bound.assertCurrent();await storage.set({[PREFS_KEY]:next});await bound.assertCurrent();return next;
    });prefsTail=task;return task;
  }
  function releaseReceipt(key){const gate=receiptGates.get(key);if(gate){receiptGates.delete(key);clearTimeout(gate.timer);gate.release();}}
  function holdReceipt(key,marker,bound,release){
    const gate={marker,release,timer:null};receiptGates.set(key,gate);
    const poll=()=>{gate.timer=setTimeout(()=>{bound.assertCurrent().then(()=>{if(receiptGates.get(key)===gate)poll();},()=>{if(receiptGates.get(key)===gate)releaseReceipt(key);});},500);};poll();
  }
  const storageChanged=(changes,area)=>{if(area==='local')for(const [key,gate] of receiptGates)if(Object.hasOwn(changes,key)&&(!changes[key].newValue||!pendingMatches(gate.marker,JSON.stringify(changes[key].newValue))))releaseReceipt(key);};
  chromeApi.storage.onChanged?.addListener(storageChanged);
  async function sync(options,bound){
    const key=pendingKey(bound.context),previous=writeTails.get(key)||Promise.resolve();let resolveTurn;
    const runs=writeRuns.get(key)||new Map();runs.set(options.runId,(runs.get(options.runId)||0)+1);writeRuns.set(key,runs);
    const turn=new Promise(resolve=>{resolveTurn=resolve;}),tail=previous.catch(()=>{}).then(()=>turn);writeTails.set(key,tail);
    let released=false;
    const unlock=()=>{if(released)return;released=true;resolveTurn();const count=runs.get(options.runId)-1;if(count)runs.set(options.runId,count);else runs.delete(options.runId);if(!runs.size)writeRuns.delete(key);void tail.then(()=>{if(writeTails.get(key)===tail)writeTails.delete(key);});};
    try{
      let ready=false;void previous.finally(()=>{ready=true;}).catch(()=>{});
      while(!ready){let timer;try{await Promise.race([previous.catch(()=>{}),new Promise(resolve=>{timer=setTimeout(resolve,500);})]);}finally{clearTimeout(timer);}await bound.assertCurrent();}
      await bound.verifyCurrent();const result=await runMiaoshouSync({...options,expected:bound.context,verifyCurrent:bound.verifyCurrent},bound.verifyCurrent);
      if(result?.pending?.status==='synced')holdReceipt(key,result.pending,bound,unlock);else unlock();
      return result;
    }catch(error){unlock();throw error;}
  }
  async function collect(options,bound){
    if(!['image_1688','miaoshou_link'].includes(options.mode))throw notSent('采集方式无效');
    if(options.mode==='image_1688'&&options.uploadConfirmed!==true)throw notSent('请先确认本次图搜的图片上传去向。');
    await bound.verifyCurrent();
    const runId=String(options.runId||'');
    const pending=await getPending(bound),sameActiveRun=pending?.runId===runId&&(writeRuns.get(pendingKey(bound.context))?.get(runId)||0)>0;
    if(pending&&!sameActiveRun)return {status:'unknown',stop:true,pending,message:'上次妙手同步仍有待核对记录，请先查看妙手采集箱。'};
    try{
      if(options.mode==='miaoshou_link'){
        const urls=links(options.urls);if(!urls.length||urls.length>50)return {status:'failed',message:'没有有效的 TikTok 商品链接'};
        return await sync({urls,runId},bound);
      }
      const gather=validateRankingGather(options.gatherConfig);
      let image;try{image=new URL(String(options.image||''));}catch{}
      if(image?.protocol!=='https:')return {status:'failed',message:'缺少商品主图'};
      await readAccount({assertCurrent:bound.verifyCurrent,signal:AbortSignal.timeout(120000)});await bound.verifyCurrent();
      const raw=await searchRaw({imageUrl:image.href,maxResults:50,uploadConfirmed:options.uploadConfirmed},{signal:AbortSignal.timeout(120000)});await bound.verifyCurrent();
      if(!Array.isArray(raw))throw notSent('1688 图搜响应缺少商品列表');
      const matches=pickRanking1688Matches(raw,{count:gather.imageGatherCount,priceMin:gather.priceMin,priceMax:gather.priceMax});
      if(!matches.length)return {status:'empty',message:'1688 未找到符合条件的同款'};
      return {...await sync({urls:matches.map(match=>match.url),runId},bound),matches};
    }catch(error){
      if(error.scopeChanged)throw error;
      if(error.requestNotSent||error.code==='miaoshou-login')return {status:'failed',message:error.message,code:error.code,requestNotSent:true};
      throw error;
    }
  }
  const supported=new Set(['RANKING_STATE','RANKING_READ','RANKING_COLLECT','RANKING_PREFS','RANKING_ACK']);
  const listener=(message,sender,respond)=>{
    if(!supported.has(message?.type)||sender.id!==chromeApi.runtime.id)return;
    (async()=>{
      const options=message.options||{},bound=await bindTool(sender,message.contextEpoch,'rankings',options.expected);
      await bound.verifyCurrent();
      if(message.type==='RANKING_PREFS')return savePrefs(options,bound);
      if(message.type==='RANKING_ACK'){
        const key=pendingKey(bound.context),gate=receiptGates.get(key);
        await ackMiaoshouSync(bound.context,options.pendingToken,bound.verifyCurrent);
        if(!gate||pendingMatches(gate.marker,options.pendingToken))releaseReceipt(key);
        return null;
      }
      if(message.type==='RANKING_COLLECT')return collect(options,bound);
      const capture=await captureFor(bound);
      if(message.type==='RANKING_STATE'){
        const saved=await storage.get(PREFS_KEY);await bound.assertCurrent();return {...preferences(saved[PREFS_KEY]),context:bound.context,capture,pending:await getPending(bound)};
      }
      if(!capture)throw notSent('暂未识别到榜单数据，请切换一次榜单或翻页后重试');
      return readProductRankings(options,bound.scope.pageUrl,capture,bound.assertCurrent,(...args)=>readInPage(bound,fetchProductRankingPageInPage,...args));
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,code:error.code,scopeChanged:!!error.scopeChanged,manualVerification:!!error.manualVerification,requestNotSent:!!error.requestNotSent,outcomeUnknown:error.outcomeUnknown===true}));
    return true;
  };
  chromeApi.runtime.onMessage.addListener(listener);
  return ()=>{chromeApi.runtime.onMessage.removeListener?.(listener);chromeApi.storage.onChanged?.removeListener?.(storageChanged);for(const key of receiptGates.keys())releaseReceipt(key);};
}
