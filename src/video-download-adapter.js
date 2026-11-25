import {SHOPPABLE_VIDEO_FEED_PATH,SHOPPABLE_VIDEO_SCRIPT_SKILL_PATH,SHOPPABLE_VIDEO_BENCHMARK_ACCOUNT_PATH,SHOPPABLE_VIDEO_PATHS,
  normalizeShoppableVideoFeedBody,normalizeShoppableVideoScriptSkillBody,normalizeShoppableVideoBenchmarkAccountBody,getShoppableVideoCapturedPage,
  shoppableVideoPageSize,extractShoppableVideos,buildShoppableVideoDownloadPlan,buildShoppableVideoFileName,clampVideoDownloadLimit} from './video-download-tools.js';
import {parseSellerJson} from './product-actions.js';
const dynamicQuery=['msToken','X-Bogus','X-Gnarly','X-Tts-Oec-Bsid'];
const ttl=1800000;
const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const scopeKey=scope=>JSON.stringify([scope.tabId,scope.documentId??'',scope.epoch]);
export function normalizeCapturedVideoRequest(capture,scope,now=Date.now()){
  if(!capture?.url)throw new Error('暂无当前页面视频数据，请先切换筛选或刷新页面');
  if(!capture.capturedAt||now-capture.capturedAt>ttl)throw new Error('当前页面视频数据已过期，请刷新筛选后重试');
  const url=new URL(capture.url),pageUrl=new URL(capture.pageUrl||scope.pageUrl||scope.url||capture.url);
  if(url.protocol!=='https:'||!SHOPPABLE_VIDEO_PATHS.includes(url.pathname)||!/\/shoppable-videos\/inspiration(?:\/|$)/.test(pageUrl.pathname))throw new Error('当前页面不是已支持的视频页面');
  if(scope.origin&&url.origin!==scope.origin&&url.origin!==scope.apiOrigin||scope.pageUrl&&new URL(scope.pageUrl).origin!==pageUrl.origin)throw new Error('商家页面已切换，请重新检测');
  if(capture.sellerId&&String(capture.sellerId)!==String(scope.sellerId))throw new Error('店铺已切换，请重新检测');
  for(const value of [url,pageUrl])for(const key of ['oec_seller_id','seller_id','shop_id'])if(value.searchParams.has(key)&&value.searchParams.get(key)!==String(scope.sellerId))throw new Error('店铺已切换，请重新检测');
  const method=String(capture.method||'GET').toUpperCase();
  if(!['GET','POST'].includes(method)||url.pathname===SHOPPABLE_VIDEO_FEED_PATH&&method!=='POST')throw new Error('视频列表请求格式无效，请刷新页面');
  let body=null;
  if(capture.bodyText){try{body=parseSellerJson(capture.bodyText);}catch{throw new Error('视频列表筛选参数无效，请刷新页面');}}
  if(method==='POST'&&!object(body))throw new Error('视频列表筛选参数无效，请刷新页面');
  for(const key of dynamicQuery)url.searchParams.delete(key);
  return {url:url.href,method,body,capturedAt:capture.capturedAt,pageUrl:pageUrl.href};
}
export function buildShoppableVideoPageRequest(capture,{cursor,count}){
  const url=new URL(capture.url),path=url.pathname;
  const body=path===SHOPPABLE_VIDEO_SCRIPT_SKILL_PATH?normalizeShoppableVideoScriptSkillBody(capture.body,{cursor,count}):
    path===SHOPPABLE_VIDEO_BENCHMARK_ACCOUNT_PATH?normalizeShoppableVideoBenchmarkAccountBody(capture.body,{cursor,count}):normalizeShoppableVideoFeedBody(capture.body,{cursor,count});
  const method=path===SHOPPABLE_VIDEO_FEED_PATH?'POST':capture.method;
  if(method==='GET'){
    const query=path===SHOPPABLE_VIDEO_BENCHMARK_ACCOUNT_PATH?{...body,page:undefined,cursor:body.page?.cursor,count:body.page?.count}:body;
    for(const [key,value] of Object.entries(query))if(value!=null&&typeof value!=='object')url.searchParams.set(key,String(value));
  }
  return {url:url.href,method,...(method==='POST'?{bodyText:JSON.stringify(body)}:{})};
}
// Execute these two functions in the current source document's MAIN world. Root binds the tab/document/epoch.
export function readShoppableVideoCaptureInPage(){
  if(!/\/shoppable-videos\/inspiration(?:\/|$)/.test(location.pathname))return null;
  const capture=window.__TK_PERSONAL_REQUEST_CONTEXT_V1__?.videos;
  return capture&&typeof capture.url==='string'?{url:capture.url,method:capture.method,bodyText:capture.bodyText,capturedAt:capture.capturedAt,pageUrl:capture.pageUrl,sellerId:capture.sellerId}:null;
}
export async function fetchShoppableVideoPageInPage(request){
  const paths=['/api/v1/seller/livecenter/video_feed/list','/api/v1/pop/content/script_skill/list','/api/v1/seller/video_center/benchmark_account/list'];
  const url=new URL(request.url);
  if(!/\/shoppable-videos\/inspiration(?:\/|$)/.test(location.pathname)||url.protocol!=='https:'||!paths.includes(url.pathname)||
    !/(^|\.)(tiktok\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktokshopglobalselling\.com|tokopedia\.com)$/.test(url.hostname))throw new Error('当前页面不是已支持的视频页面');
  const method=request.method;
  if(!['GET','POST'].includes(method)||url.pathname===paths[0]&&method!=='POST')throw new Error('视频列表请求格式无效');
  const headers={accept:'application/json, text/plain, */*'};if(method!=='GET')headers['content-type']='application/json';
  const observer=window.__TK_PERSONAL_REQUEST_CONTEXT_V1__;
  let pending;
  try{if(observer)observer.suppressVideoCapture=(observer.suppressVideoCapture||0)+1;pending=window.fetch(url.href,{method,headers,credentials:'include',...(method==='POST'?{body:request.bodyText}:{})});}
  finally{if(observer)observer.suppressVideoCapture=Math.max(0,(observer.suppressVideoCapture||1)-1);}
  const response=await pending;
  return {ok:response.ok,status:response.status,text:await response.text(),headerChallenge:response.headers.get('x-tt-verify-id')!==null};
}
export function parseShoppableVideoPage(response){
  let payload=response.payload;
  if(payload===undefined){try{payload=parseSellerJson(response.text);}catch{payload=null;}}
  if(response.headerChallenge||String(payload?.code)==='10000')throw new Error('请在商家页面完成人工验证后重新检测');
  if(response.ok===false)throw new Error(`获取视频列表失败：${response.status||'unknown'}`);
  if(payload?.code!==0)throw new Error(payload?.message||payload?.msg||String(response.text||'').slice(0,120)||'获取视频列表失败');
  const videos=extractShoppableVideos(payload),page=payload.data?.page||payload.pagination,total=Number(page?.total??page?.total_count);
  return {payload,videos,page,total:Number.isFinite(total)?total:undefined};
}
export function createVideoDownloadWorker({readCapture,readPage,assertCurrent,download,cancelDownload,onProgress=()=>{},now=()=>Date.now(),brand='TK极光'}={}){
  const progress=new Map(),runs=new Map(),cancelledBeforeStart=new Set();
  const emit=async(scope,state)=>{const key=scopeKey(scope);if(runs.has(key)&&runs.get(key).runId!==state.runId)return;progress.set(key,{...state,updatedAt:now()});await onProgress(scope,progress.get(key));};
  const capture=async scope=>{await assertCurrent(scope);const data=normalizeCapturedVideoRequest(await readCapture(scope),scope,now());await assertCurrent(scope);return data;};
  const page=async(scope,captured,cursor,count)=>{await assertCurrent(scope);const result=parseShoppableVideoPage(await readPage(scope,buildShoppableVideoPageRequest(captured,{cursor,count})));await assertCurrent(scope);return result;};
  const cancelled=()=>Object.assign(new Error('已中断下载'),{cancelled:true});
  const check=async run=>{if(run.cancelled)throw cancelled();await assertCurrent(run.scope);if(run.cancelled)throw cancelled();};
  const current=async scope=>{const captured=await capture(scope),index=getShoppableVideoCapturedPage(captured.url,captured.body),data=await page(scope,captured,index.cursor,index.count);
    return {video:data.videos[0]||null,videos:data.videos,remainingCount:Math.max(0,data.videos.length-1),page:data.page,total:data.total,capturedAt:captured.capturedAt,tabId:scope.tabId};};
  const queue=async(run,video)=>{
    await check(run);if(typeof download!=='function')throw new Error('浏览器下载权限不可用，请重新加载插件后再试');
    let url;try{url=new URL(video.playUrl);}catch{throw new Error('当前视频没有可下载地址');}
    if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw new Error('当前视频没有可下载地址');
    const id=await download({url:video.playUrl,filename:buildShoppableVideoFileName(video,brand),conflictAction:'uniquify',saveAs:false},run.scope);
    run.downloadIds.push(id);if(run.cancelled){try{await cancelDownload?.(id);}catch{}throw cancelled();}await check(run);return id;
  };
  const batch=async(options,scope)=>{
    const selected=[...new Set((options.selectedItemIds??[]).map(String).filter(Boolean))],limit=selected.length||clampVideoDownloadLimit(options.limit);
    const run={runId:String(options.runId||now()),scope,cancelled:false,downloadIds:[],completed:0,total:limit};
    const key=scopeKey(scope),cancelKey=JSON.stringify([key,run.runId]);run.cancelled=cancelledBeforeStart.has(cancelKey);runs.set(key,run);
    const base=()=>({runId:run.runId,running:true,completed:run.completed,total:run.total});
    let scannedCount=0,matched=[],total;
    try{
      const captured=await capture(scope);await check(run);
      await emit(scope,{...base(),phase:'collecting',message:selected.length?'正在匹配勾选视频':'正在筛选视频'});
      let cursor=0;const count=shoppableVideoPageSize(captured.url);
      while(matched.length<limit&&(total==null||cursor<total)){
        await check(run);const cursors=[];for(let index=0;index<2&&(total==null||cursor<total);index++){cursors.push(cursor);cursor+=count;}
        if(!cursors.length)break;
        const pages=[];await Promise.all(cursors.map(async cursor=>{const data=await page(scope,captured,cursor,count);await check(run);pages.push(data);}));
        pages.sort((a,b)=>Number(a.page?.cursor??0)-Number(b.page?.cursor??0));let received=0;
        for(const data of pages){total=data.total??total;received+=data.videos.length;scannedCount+=data.videos.length;
          matched=buildShoppableVideoDownloadPlan([...matched,...data.videos],{...options,selectedItemIds:selected,limit});if(matched.length>=limit)break;}
        if(!received)break;
      }
      await check(run);if(!matched.length)throw new Error(selected.length?'未找到勾选的视频，请刷新列表后重试':'当前筛选和条件下没有可下载视频');
      run.total=matched.length;
      await emit(scope,{...base(),phase:'downloading',matchedCount:matched.length,scannedCount,message:'正在创建下载任务'});
      for(const video of matched){await queue(run,video);run.completed++;await emit(scope,{...base(),running:run.completed<run.total,phase:run.completed===run.total?'done':'downloading',matchedCount:matched.length,scannedCount,
        message:run.completed===run.total?'下载任务已创建完成':`正在创建下载任务 ${run.completed}/${run.total}`});}
      return {video:matched[0]||null,videos:matched,remainingCount:Math.max(0,matched.length-1),total,capturedAt:captured.capturedAt,tabId:scope.tabId,
        downloadedCount:run.downloadIds.length,downloadIds:run.downloadIds,matchedCount:matched.length,scannedCount};
    }catch(error){
      const stopped=run.cancelled||error.cancelled;
      await emit(scope,{...base(),running:false,phase:stopped?'cancelled':'error',matchedCount:matched.length,scannedCount,message:stopped?'已中断下载':error.message});
      if(stopped)return {video:null,cancelled:true,downloadedCount:run.completed,matchedCount:matched.length,scannedCount,tabId:scope.tabId};
      throw error;
    }finally{cancelledBeforeStart.delete(cancelKey);if(runs.get(key)===run)runs.delete(key);}
  };
  return {async handle(options,scope){
    if(options.action==='cancelDownload'){
      if(options.runId)cancelledBeforeStart.add(JSON.stringify([scopeKey(scope),String(options.runId)]));
      const run=runs.get(scopeKey(scope));if(run&&(!options.runId||options.runId===run.runId)){
        run.cancelled=true;for(const id of run.downloadIds)try{await cancelDownload?.(id);}catch{}
        await emit(scope,{runId:run.runId,running:false,phase:'cancelled',completed:run.completed,total:run.total,message:'已中断下载'});
      }
      return {cancelled:true,downloadedCount:run?.completed??0,tabId:scope.tabId};
    }
    await assertCurrent(scope);
    if(options.action==='getTabState')return {tabId:scope.tabId,progress:progress.get(scopeKey(scope))||null};
    if(options.action==='fetchCurrent')return current(scope);
    if(options.action==='downloadBatch')return batch(options,scope);
    if(options.action==='downloadCurrent'){
      const key=scopeKey(scope),run={runId:String(options.runId||now()),scope,cancelled:false,downloadIds:[],completed:0,total:1},cancelKey=JSON.stringify([key,run.runId]);
      run.cancelled=cancelledBeforeStart.has(cancelKey);runs.set(key,run);
      try{await check(run);const data=await current(scope);await check(run);if(!data.video)throw new Error('当前筛选结果没有可下载视频');
        return {...data,downloadId:await queue(run,data.video)};
      }catch(error){if(run.cancelled||error.cancelled)return {cancelled:true,downloadedCount:0,tabId:scope.tabId};throw error;}
      finally{cancelledBeforeStart.delete(cancelKey);if(runs.get(key)===run)runs.delete(key);}
    }
    throw new Error('未知的视频工具操作');
  },getProgress:scope=>progress.get(scopeKey(scope))||null};
}
