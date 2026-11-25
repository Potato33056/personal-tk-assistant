import {createVideoDownloadWorker,readShoppableVideoCaptureInPage,fetchShoppableVideoPageInPage} from './video-download-adapter.js';
import {createFastMossVideoWorker,readFastMossVideoCaptureInPage,fetchFastMossVideoListInPage,waitForVideoDownloadComplete} from './fastmoss-video-download.js';
import './page-policy.js';

const routes={merchant:/\/shoppable-videos\/inspiration(?:\/|$)/,fastmoss:/\/e-commerce\/hotvideo(?:\/|$)/};
function checkedOptions(value,kind){
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('视频操作参数无效');
  const allowed=new Set(['getTabState','fetchCurrent','downloadBatch','cancelDownload',...(kind==='merchant'?['downloadCurrent']:[])]);
  if(!allowed.has(value.action))throw new Error('未知的视频工具操作');
  const options={action:value.action};
  if(value.runId!==undefined){if(typeof value.runId!=='string'||!value.runId||value.runId.length>128)throw new Error('视频任务标识无效');options.runId=value.runId;}
  if(value.action==='downloadBatch'){
    if(value.limit!==undefined){if(!['string','number'].includes(typeof value.limit))throw new Error('下载数量无效');options.limit=value.limit;}
    if(kind==='merchant'){
      for(const field of ['minViews','minLikes'])if(value[field]!==undefined){if(!['string','number'].includes(typeof value[field]))throw new Error('筛选参数无效');options[field]=value[field];}
      if(value.selectedItemIds!==undefined){if(!Array.isArray(value.selectedItemIds)||value.selectedItemIds.length>300||value.selectedItemIds.some(id=>typeof id!=='string'||!id||id.length>256))throw new Error('所选视频无效');options.selectedItemIds=[...new Set(value.selectedItemIds)];}
    }
  }
  return options;
}
export function installVideoDownloadBridge({bindMerchantTool,bindPublicTool,chrome:api=globalThis.chrome,fetch:fetcher=globalThis.fetch,now}={}){
  const bindings=new Map(),active=new Map();let disposed=false;
  const scopeKey=scope=>JSON.stringify([scope.tabId,scope.documentId,scope.epoch]);
  const find=scope=>{const binding=bindings.get(scopeKey(scope));if(!binding)throw new Error('视频页面已失效，请重新打开工具');return binding;};
  const assertCurrent=async scope=>{if(disposed)throw new Error('视频工具已关闭');await find(scope).assertCurrent();};
  const execute=async(scope,func,args=[])=>{
    const binding=find(scope);await binding.verifyCurrent();
    const results=await api.scripting.executeScript({target:binding.target,world:'MAIN',func,args});
    await binding.verifyCurrent();
    const result=results.find(item=>item.frameId===0&&(!item.documentId||item.documentId===scope.documentId));
    if(!result)throw new Error('视频页面已切换，请重新检测');if(result.error)throw new Error(result.error.message||'读取视频页面失败');return result.result;
  };
  const download=async(request,scope)=>{await assertCurrent(scope);return api.downloads.download(request);};
  const cancelDownload=id=>api.downloads.cancel(id);
  const onProgress=kind=>async(scope,progress)=>{
    try{await assertCurrent(scope);await api.tabs.sendMessage(scope.tabId,{type:'VIDEO_TOOL_PROGRESS',kind,progress,contextEpoch:scope.epoch},{frameId:0,documentId:scope.documentId});}catch{}
  };
  const workers={
    merchant:createVideoDownloadWorker({assertCurrent,download,cancelDownload,now,onProgress:onProgress('merchant'),
      readCapture:scope=>execute(scope,readShoppableVideoCaptureInPage),readPage:(scope,request)=>execute(scope,fetchShoppableVideoPageInPage,[request])}),
    fastmoss:createFastMossVideoWorker({assertCurrent,download,cancelDownload,now,fetch:fetcher,onProgress:onProgress('fastmoss'),
      waitDownload:id=>waitForVideoDownloadComplete(id,api.downloads),readCapture:scope=>execute(scope,readFastMossVideoCaptureInPage),readList:(scope,request)=>execute(scope,fetchFastMossVideoListInPage,[request])})
  };
  const listener=(message,sender,sendResponse)=>{
    if(message?.type!=='VIDEO_TOOL_REQUEST')return false;
    void(async()=>{
      if(disposed||sender.id!==api.runtime.id||sender.frameId!==0||!Number.isInteger(sender.tab?.id)||sender.tab.id<0||!sender.documentId)throw new Error('视频工具来源无效');
      const kind=message.kind;if(!Object.hasOwn(routes,kind))throw new Error('视频工具来源无效');
      if(!Number.isSafeInteger(message.contextEpoch)||message.contextEpoch<0)throw new Error('视频页面版本无效');
      const options=checkedOptions(message.options,kind),binding=await(kind==='merchant'?bindMerchantTool(sender,message.contextEpoch,'videos'):bindPublicTool(sender,message.contextEpoch,'fastmoss'));
      const url=new URL(binding.scope.pageUrl);if(url.protocol!=='https:'||!routes[kind].test(url.pathname)||
        !globalThis.TKPagePolicy.resolve(url.href).tools.some(tool=>tool.id===(kind==='merchant'?'videos':'fastmoss')))throw new Error('当前页面不支持此视频工具');
      const scope=binding.scope;if(scope.tabId!==sender.tab.id||scope.documentId!==sender.documentId||scope.epoch!==message.contextEpoch||scope.origin!==url.origin||new URL(sender.url).origin!==url.origin)throw new Error('视频页面已切换，请重新打开工具');
      const key=scopeKey(scope);bindings.set(key,binding);await binding.assertCurrent();
      if(options.action==='downloadBatch'||options.action==='downloadCurrent')active.set(key,{kind,scope,runId:options.runId});
      try{return await workers[kind].handle(options,scope);}finally{if(active.get(key)?.runId===options.runId&&['downloadBatch','downloadCurrent'].includes(options.action))active.delete(key);}
    })().then(data=>sendResponse({ok:true,data}),error=>sendResponse({ok:false,error:error.message||String(error)}));
    return true;
  };
  api.runtime.onMessage.addListener(listener);
  const cancelTab=async(tabId,epoch)=>{const tasks=[...active.values()].filter(({scope})=>scope.tabId===tabId&&(epoch===undefined||scope.epoch===epoch));
    await Promise.all(tasks.map(({kind,scope,runId})=>workers[kind].handle({action:'cancelDownload',runId},scope).catch(()=>{})));};
  const dispose=()=>{if(disposed)return;for(const {kind,scope,runId} of active.values())void workers[kind].handle({action:'cancelDownload',runId},scope).catch(()=>{});disposed=true;api.runtime.onMessage.removeListener(listener);bindings.clear();active.clear();};
  dispose.dispose=dispose;dispose.cancelTab=cancelTab;return dispose;
}
