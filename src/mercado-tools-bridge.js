import {parseSellerJson} from './seller-json.js';
import {readAiHistoryTask} from './ai-history.js';
import {MERCADO_PATHS,normalizeMercadoConfig,mercadoCapturedParams} from './mercado-tools-model.js';
import {createMercadoToolsWorker,emptyMercadoState} from './mercado-tools-worker.js';
export function readMercadoCaptureInPage(){
  if(location.origin!=='https://erp.91miaoshou.com'||!location.pathname.includes('mercadolibre/collect_box/items'))return null;
  const capture=window.__TK_PERSONAL_MERCADO_CONTEXT_V1__?.capture;return capture?{url:capture.url,method:capture.method,headers:capture.headers,body:capture.body,capturedAt:capture.capturedAt,pageUrl:capture.pageUrl}:null;
}
export async function requestMercadoInPage(operation,bodyText,pageUrl,sourceHeaders){
  const paths={account:'/api/auth/account/getAccountInfo',list:'/api/platform/mercadolibre/move/collect_box/searchCollectBoxDetail',detail:'/api/platform/mercadolibre/move/collect_box/getSiteCollectItemInfo',save:'/api/platform/mercadolibre/move/collect_box/saveSiteCollectItemInfo'};
  if(location.origin!=='https://erp.91miaoshou.com'||location.href!==pageUrl||!Object.hasOwn(paths,operation))throw Object.assign(new Error('ERP文档或请求操作已变化'),{requestNotSent:true,scopeChanged:true});
  const headers={accept:'application/json, text/plain, */*'};if(operation!=='account')headers['content-type']='application/x-www-form-urlencoded; charset=UTF-8';
  if(operation==='list'&&sourceHeaders)for(const [key,value]of Object.entries(sourceHeaders))if(['accept','x-requested-with'].includes(key.toLowerCase()))headers[key.toLowerCase()]=String(value);
  const cache=window.__TK_PERSONAL_MERCADO_CONTEXT_V1__;let pending;
  try{if(cache)cache.suppressCapture=(cache.suppressCapture||0)+1;pending=window.fetch(location.origin+paths[operation],{method:operation==='account'?'GET':'POST',headers,credentials:'include',redirect:'error',...(operation==='account'?{}:{body:bodyText}),signal:AbortSignal.timeout(120000)});}
  finally{if(cache)cache.suppressCapture=Math.max(0,(cache.suppressCapture||1)-1);}
  const response=await pending,text=await response.text();if(location.href!==pageUrl)throw Object.assign(new Error('ERP文档已变化，请核验当前操作结果'),{scopeChanged:true});return {ok:response.ok,status:response.status,text};
}
const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const configKey='mercado-tools-config:v1';
const cleanConfig=value=>{const config=normalizeMercadoConfig(object(value)?value:{});return Object.fromEntries(['customPrompt','enableCustomPrompt','customDescPrompt','enableDescPrompt','mercadoBrandName','mercadoForceBrand'].map(key=>[key,config[key]]));};
const accountScope=async id=>'mercado:'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id))),byte=>byte.toString(16).padStart(2,'0')).join('');
const stateKey=scope=>'mercado-tools-state:v1:'+scope;
const docKey=scope=>JSON.stringify([scope.tabId,scope.documentId??'',scope.epoch]);
export function installMercadoToolsBridge({bindPublicTool,generateText,getAiDefaults=async()=>({}),chrome:api=globalThis.chrome,readTask=readAiHistoryTask,now=()=>Date.now(),createId=()=>crypto.randomUUID()}={}){
  const mutations=new Map(),runs=new Map(),activeAccounts=new Set(),earlyStop=new Set();let disposed=false;
  const loadConfig=async()=>cleanConfig((await api.storage.local.get(configKey))[configKey]);
  const getState=async scope=>{const value=(await api.storage.local.get(stateKey(scope)))[stateKey(scope)];return {cache:object(value?.cache)?value.cache:{},pending:object(value?.pending)?value.pending:{}};};
  const mutate=async(scope,operation)=>{const before=mutations.get(scope)||Promise.resolve(),pending=before.catch(()=>{}).then(async()=>{const state=await getState(scope);await operation(state);await api.storage.local.set({[stateKey(scope)]:state});return state;});mutations.set(scope,pending);try{return await pending;}finally{if(mutations.get(scope)===pending)mutations.delete(scope);}};
  const execute=async(bound,func,args)=>{if(disposed)throw new Error('美客多工具已关闭');await bound.assertCurrent();const results=await api.scripting.executeScript({target:bound.target,world:'MAIN',func,args});await bound.assertCurrent();const result=results.find(item=>item.frameId===0&&(!bound.scope.documentId||!item.documentId||item.documentId===bound.scope.documentId));if(!result||result.error)throw new Error(result?.error?.message||'ERP原文档已失效');return result.result;};
  const transport=async(bound,operation,body,headers)=>{if(!Object.hasOwn(MERCADO_PATHS,operation))throw new Error('ERP操作无效');const response=await execute(bound,requestMercadoInPage,[operation,body??null,bound.scope.pageUrl,headers??null]);let payload;
    try{payload=parseSellerJson(response.text);}catch{throw new Error('ERP响应格式无法确认（'+(response?.status||'unknown')+'）');}if(response.ok===false)throw new Error(payload?.reason||payload?.message||'ERP请求失败：'+response.status);return payload;};
  const account=async(bound,requireId=false)=>{await bound.verifyCurrent();const payload=await transport(bound,'account');await bound.verifyCurrent();if(payload?.result!=='success')throw Object.assign(new Error('当前ERP暂未登录，请重新登录'),{requestNotSent:true,scopeChanged:true});
    const id=payload.accountId==null?'':String(payload.accountId).trim();if(requireId&&!id)throw Object.assign(new Error('当前ERP没有返回实际accountId，可读取但暂不能核验写入账号'),{requestNotSent:true});return {id,scope:id?await accountScope(id):null};};
  const listener=(message,sender,respond)=>{
    if(message?.type!=='MERCADO_TOOL_REQUEST')return false;
    void(async()=>{
      const options=object(message.options)?message.options:{},action=options.action;
      if(disposed||sender.id!==api.runtime.id||sender.frameId!==0||!sender.tab?.id||!['state','refresh','start','stop','getConfig','saveConfig','clearCache','clearLogs','ack'].includes(action)||!Number.isSafeInteger(message.contextEpoch))throw new Error('美客多工具来源或操作无效');
      if(new URL(sender.url).origin!=='https://erp.91miaoshou.com')throw new Error('请在美客多采集箱打开工具');
      const bound=await bindPublicTool(sender,message.contextEpoch,'mercado'),key=docKey(bound.scope);
      const url=new URL(bound.scope.pageUrl);if(url.origin!=='https://erp.91miaoshou.com'||!url.pathname.includes('mercadolibre/collect_box/items'))throw new Error('请在美客多采集箱打开工具');
      if(action==='stop'){if(options.runId)earlyStop.add(key+':'+options.runId);return runs.get(key)?.worker.stop()||{stopping:true,message:'已触发停止，等待当前信息保存完成...'};}
      if(action==='getConfig')return loadConfig();
      if(action==='saveConfig'){const config=cleanConfig(options.config);await bound.assertCurrent();await api.storage.local.set({[configKey]:config});return config;}
      if(action==='clearLogs'){runs.get(key)?.worker.clearLogs();return {cleared:true};}
      const identity=await account(bound,action==='start'||action==='clearCache'||action==='ack');
      const verifyCurrent=async()=>{await bound.verifyCurrent();const actual=await account(bound,true);if(actual.id!==identity.id)throw Object.assign(new Error('ERP账号已切换，本次旧账号任务已停止'),{scopeChanged:true,requestNotSent:true});await bound.verifyCurrent();};
      const paidBound={...bound,scope:{...bound.scope,accountScope:identity.scope},verifyCurrent};
      const request=async(operation,body,headers)=>{try{await verifyCurrent();}catch(error){error.requestNotSent=true;throw error;}const result=await transport(bound,operation,body,headers);try{await verifyCurrent();}catch(error){error.requestNotSent=operation!=='save';if(operation==='save')error.outcomeUnknown=true;throw error;}if(result?.result&&result.result!=='success'&&operation!=='save')throw new Error(result.reason||'ERP读取失败');return result;};
      const capture=await execute(bound,readMercadoCaptureInPage,[]);
      if(capture){const address=new URL(capture.url);if(address.origin!==url.origin||address.pathname!==MERCADO_PATHS.list||capture.method!=='POST'||!mercadoCapturedParams(capture.body))throw new Error('采集箱捕获样本无效，请重新触发搜索');
        const capturedPage=new URL(capture.pageUrl);if(capturedPage.origin!==url.origin||capturedPage.pathname!==url.pathname)throw new Error('采集箱页面已变化，请重新搜索');}
      if(action==='ack'){
        if(activeAccounts.has(identity.scope))throw new Error('请等待当前优化任务完成后核对');return mutate(identity.scope,state=>{const token=options.pendingToken,marker=object(token)?state.pending[token.operationId]:null;if(!marker||marker.startedAt!==token.startedAt)throw new Error('待核对记录已更新，请重新读取');delete state.pending[token.operationId];if(state.cache[marker.detailId])state.cache[marker.detailId].acknowledgedAt=now();});
      }
      if(action==='clearCache'){await mutate(identity.scope,state=>{state.cache={};});return {cleared:true};}
      const persisted=identity.scope?await getState(identity.scope):emptyMercadoState(),current=runs.get(key),config=await loadConfig();
      const counts={title:Object.values(persisted.cache).filter(item=>item.optimizedTitle).length,description:Object.values(persisted.cache).filter(item=>item.optimizedDesc).length};
      if(action==='state'){const ai=await getAiDefaults();await bound.assertCurrent();return {captured:!!capture,capturedAt:capture?.capturedAt,config,counts,pending:Object.values(persisted.pending),accountVerified:!!identity.id,accountScope:identity.scope,
        ai:{model:typeof ai?.textModel==='string'?ai.textModel:typeof ai?.model==='string'?ai.model:''},...(current?.accountScope===identity.scope?current.worker.getSnapshot():{})};}
      if(!capture)throw new Error('请先在妙手ERP美客多采集箱触发一次搜索或翻页');
      const worker=createMercadoToolsWorker({getState:()=>getState(identity.scope),mutateState:operation=>mutate(identity.scope,operation),request,generateText,readTask,verifyCurrent,now,createId,
        publish:async data=>{try{await bound.assertCurrent();await api.tabs.sendMessage(bound.scope.tabId,{type:'MERCADO_TOOL_PROGRESS',contextEpoch:message.contextEpoch,accountScope:identity.scope,...data},{frameId:0,...(bound.scope.documentId?{documentId:bound.scope.documentId}:{})});}catch{}}});
      if(action==='refresh'){
        // An authenticated session without accountId may read; it cannot claim cross-account write verification.
        if(!identity.id){const params=mercadoCapturedParams(capture.body),result=await transport(bound,'list',params.toString(),capture.headers),data=result.data??result;return {captured:true,total:Number.isFinite(Number(data.total))?Number(data.total):null,accountVerified:false};}
        return worker.refresh(capture);
      }
      if(activeAccounts.has(identity.scope))throw new Error('当前ERP账号已有美客多优化任务，请等待或停止当前任务');const runId=typeof options.runId==='string'?options.runId:createId(),stopKey=key+':'+runId;
      activeAccounts.add(identity.scope);runs.set(key,{worker,accountScope:identity.scope,runId});
      try{const result=await worker.run({capture,config,bound:paidBound,initialStopped:earlyStop.has(stopKey)});await verifyCurrent();const saved=await getState(identity.scope);return {...result,pending:Object.values(saved.pending),counts:{title:Object.values(saved.cache).filter(item=>item.optimizedTitle).length,description:Object.values(saved.cache).filter(item=>item.optimizedDesc).length},accountScope:identity.scope};}
      finally{earlyStop.delete(stopKey);activeAccounts.delete(identity.scope);}
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message||String(error),scopeChanged:error.scopeChanged===true,requestNotSent:error.requestNotSent===true,...(error.origins?{origins:error.origins}:{})}));return true;
  };
  api.runtime.onMessage.addListener(listener);return ()=>{disposed=true;for(const run of runs.values())run.worker.stop();api.runtime.onMessage.removeListener(listener);};
}
