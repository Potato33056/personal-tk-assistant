import {installCreatorHookInPage,readCreatorCaptureInPage,downloadCapturedCreatorVideo,isCreatorToolPage} from './creator-adapter.js';

export function installCreatorBridge({bindPublicTool,chromeApi=globalThis.chrome,fetchImpl=globalThis.fetch,waitDownload}={}){
  const active=new Map();let disposed=false;
  const key=scope=>JSON.stringify([scope.tabId,scope.documentId,scope.epoch]);
  const cancelled=()=>Object.assign(new Error('达人页面已切换或工具已关闭'),{scopeChanged:true});
  const stop=run=>{run.cancelled=true;run.controller.abort();for(const id of run.ids)try{void chromeApi.downloads.cancel(id).catch(()=>{});}catch{}};
  const execute=async(bound,func,...args)=>{await bound.assertCurrent();const results=await chromeApi.scripting.executeScript({target:bound.target,world:'MAIN',func,args});await bound.assertCurrent();const result=results.find(item=>(item.frameId===0||item.frameId===undefined)&&(!item.documentId||item.documentId===bound.scope.documentId));if(!result||result.error)throw new Error('达人页面读取失败，请刷新后再试');return result.result;};
  const listener=(message,sender,respond)=>{
    if(!['CREATOR_STATE','CREATOR_DOWNLOAD','CREATOR_CANCEL'].includes(message?.type))return;
    void(async()=>{
      if(disposed||sender.id!==chromeApi.runtime.id||sender.frameId!==0||!sender.documentId)throw new Error('请在 TikTok 达人主页使用此工具');
      const bound=await bindPublicTool(sender,message.contextEpoch,'creator'),scope=bound.scope,scopeKey=key(scope);await bound.assertCurrent();
      if(!isCreatorToolPage(scope.pageUrl))throw new Error('请在 TikTok 达人主页使用此工具');
      if(message.type==='CREATOR_CANCEL'){for(const run of active.get(scopeKey)||[])stop(run);return null;}
      await execute(bound,installCreatorHookInPage);const capture=await execute(bound,readCreatorCaptureInPage,scope.pageUrl);
      if(!capture)throw cancelled();if(message.type==='CREATOR_STATE')return capture;
      const options=message.options||{};if(typeof options.videoId!=='string'||!options.videoId)throw new Error('TikTok 视频ID无效');
      const run={scope,ids:new Set(),controller:new AbortController(),cancelled:false};const runs=active.get(scopeKey)||new Set();runs.add(run);active.set(scopeKey,runs);
      const check=async()=>{if(disposed||run.cancelled)throw cancelled();await bound.assertCurrent();if(run.cancelled)throw cancelled();};
      let poll;
      const watch=()=>{poll=setTimeout(()=>{check().then(()=>{if(runs.has(run))watch();},()=>stop(run));},500);};watch();
      try{return await downloadCapturedCreatorVideo(options,capture,{fetchImpl,downloads:chromeApi.downloads,signal:run.controller.signal,assertCurrent:check,onDownload:id=>{run.ids.add(id);if(run.cancelled)try{void chromeApi.downloads.cancel(id).catch(()=>{});}catch{}},waitDownload});}
      catch(error){if(run.cancelled)throw cancelled();throw error;}
      finally{clearTimeout(poll);runs.delete(run);if(!runs.size)active.delete(scopeKey);}
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:!!error.scopeChanged}));return true;
  };
  chromeApi.runtime.onMessage.addListener(listener);
  const dispose=()=>{disposed=true;for(const runs of active.values())for(const run of runs)stop(run);chromeApi.runtime.onMessage.removeListener?.(listener);};
  dispose.cancelTab=tabId=>{for(const runs of active.values())for(const run of runs)if(run.scope.tabId===tabId)stop(run);};return dispose;
}
