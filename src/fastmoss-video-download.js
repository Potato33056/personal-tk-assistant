// FastMoss 2EvIR/3APnz, public TikTok HTML parser 34fee, and downloader 51069.
import {FASTMOSS_HOT_VIDEO_API_PATH,extractFastMossVideos,clampVideoDownloadLimit} from './video-download-tools.js';
import {parseSellerJson} from './seller-json.js';
const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const unique=items=>[...new Set(items.map(value=>String(value||'').trim()).filter(Boolean))];
export const isDirectTikTokVideoDownloadUrl=url=>/mime_type=video_mp4|\/video\/tos\/|\.mp4/i.test(String(url||''));
const compatible=(url,videoId)=>/\/aweme\/v1\/play|mime_type=video_mp4|\/video\/tos\/|\.mp4/i.test(url)&&!/format=webvtt|mime_type=text/i.test(url)&&
  (!videoId||url.includes('item_id='+videoId)||url.includes('itemId='+videoId)||url.includes(videoId)||!url.includes('item_id='));
const rawVideoUrls=(html,id)=>unique([...String(html||'').replace(/\\u002F/gi,'/').replace(/\\u0026/gi,'&').replace(/\\\//g,'/').matchAll(/https?:\/\/[^"'<>\\\s]+/g)].map(match=>match[0])).filter(url=>compatible(url,id));
function nestedUrls(value){
  if(typeof value==='string')return value?[value]:[];if(Array.isArray(value))return value.flatMap(nestedUrls);if(!object(value))return [];
  return ['UrlList','urlList','URLList','urls','Urls','url','URL','uri','Uri','PlayAddr','playAddr','DownloadAddr','downloadAddr','PlayAddrStruct'].flatMap(key=>key in value?nestedUrls(value[key]):[]);
}
export function extractTikTokVideoDownloadInfo(html,videoId){
  const script=String(html||'').match(/<script[^>]+id=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script>/i)?.[1]||'';
  let item=null,parsed;try{parsed=script?parseSellerJson(script):null;}catch{}
  if(parsed){const seen=new WeakSet(),stack=[parsed];while(stack.length){const candidate=stack.pop();if(!object(candidate)||seen.has(candidate))continue;seen.add(candidate);
    if(String(candidate.id||candidate.awemeId||candidate.itemId||'')===String(videoId||'')&&object(candidate.video)){item=candidate;break;}
    for(const value of Object.values(candidate))if(value&&typeof value==='object')stack.push(value);
  }}
  const video=item?.video,structured=object(video)?unique([video.downloadAddr,video.playAddr,video.PlayAddrStruct,video.bitrateInfo].flatMap(nestedUrls)).filter(url=>/^https?:\/\//i.test(url)):[];
  const candidates=unique([...structured,...rawVideoUrls(html,videoId)]).filter(url=>/^https?:\/\//i.test(url)&&compatible(url,''));
  const play=candidates.filter(url=>url.includes('www.tiktok.com/aweme/v1/play'));
  const direct=candidates.filter(url=>!url.includes('www.tiktok.com/aweme/v1/play')&&isDirectTikTokVideoDownloadUrl(url));
  const downloadUrls=unique([...play,...direct,...candidates.filter(url=>!play.includes(url)&&!direct.includes(url))]);
  const id=String(item?.id||videoId||'');
  if(!id||!downloadUrls[0]){
    const title=String(html||'').match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim();
    const reason=[`len=${String(html||'').length}`,`universal=${String(html||'').includes('__UNIVERSAL_DATA_FOR_REHYDRATION__')?1:0}`,`target=${videoId&&String(html||'').includes(videoId)?1:0}`,`rawUrl=${rawVideoUrls(html,videoId).length?1:0}`,title?`title=${title.slice(0,40)}`:''].filter(Boolean).join(', ');
    throw new Error(`未解析到 TikTok 视频下载地址（${reason}）`);
  }
  return {videoId:id,downloadUrl:downloadUrls[0],downloadUrls,coverUrl:typeof video?.cover==='string'?video.cover:typeof video?.originCover==='string'?video.originCover:undefined};
}
export function isPublicHttpsVideoUrl(value){
  try{const url=new URL(value),host=url.hostname;return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&host.includes('.')&&!/^\d+\.\d+\.\d+\.\d+$/.test(host)&&
    !/(?:^|\.)(?:localhost|local|internal|home\.arpa)\.?$/i.test(host)&&!host.includes(':');}catch{return false;}
}
export function isMp4VideoPrefix(bytes){
  if(!bytes?.length)return false;const text=Array.from(bytes.slice(0,32),byte=>String.fromCharCode(byte)).join('');
  return !text.startsWith('<')&&!text.startsWith('WEBVTT')&&!text.startsWith('ID3')&&text.includes('ftyp');
}
export async function readVideoProbePrefix(response,limit=1024){
  const reader=response.body?.getReader();if(!reader)return new Uint8Array(await response.arrayBuffer()).slice(0,limit);
  const chunks=[];let size=0;
  try{while(size<limit){const {done,value}=await reader.read();if(done||!value?.length)break;const part=value.slice(0,limit-size);chunks.push(part);size+=part.length;}}
  finally{try{await reader.cancel();}catch{}}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
}
export async function probeTikTokVideoUrl(url,{fetch:fetcher=globalThis.fetch,signal}={}){
  if(!isPublicHttpsVideoUrl(url))return null;
  const response=await fetcher(url,{method:'GET',headers:{accept:'video/mp4,video/*;q=0.9,*/*;q=0.8',Range:'bytes=0-1023'},credentials:'omit',redirect:'follow',signal});
  const prefix=await readVideoProbePrefix(response),range=response.headers.get('content-range')||'',match=range.match(/\/(\d+)$/),rangeTotal=match?Number(match[1]):0;
  const totalBytes=Number.isFinite(rangeTotal)?rangeTotal||Number(response.headers.get('content-length')||0):Number(response.headers.get('content-length')||0);
  const target=response.url||url;
  if(![200,206].includes(response.status)||!isMp4VideoPrefix(prefix)||totalBytes&&totalBytes<100000||!isPublicHttpsVideoUrl(target))return null;
  return {url:target,sourceUrl:url,totalBytes:totalBytes||undefined};
}
export function waitForVideoDownloadComplete(id,downloads=globalThis.chrome?.downloads,timeout=120000){
  return new Promise((resolve,reject)=>{
    let settled=false,timer;
    const done=error=>{if(settled)return;settled=true;downloads.onChanged.removeListener(changed);clearTimeout(timer);error?reject(error):resolve();};
    const changed=async delta=>{if(delta.id!==id)return;if(delta.state?.current==='complete')done();else if(delta.state?.current==='interrupted'){
      const error=delta.error?.current||(await downloads.search({id}).catch(()=>[]))[0]?.error||'unknown';done(new Error('Chrome 下载中断：'+error));
    }};
    downloads.onChanged.addListener(changed);timer=setTimeout(()=>done(new Error('Chrome 下载超时')),timeout);
    downloads.search({id}).then(items=>{const item=items[0];if(item?.state==='complete')done();else if(item?.state==='interrupted')done(new Error(item.error?'Chrome 下载中断：'+item.error:'Chrome 下载中断'));}).catch(()=>{});
  });
}
export function buildFastMossVideoFileName(video,brand='TK极光'){
  const safe=value=>String(value||'').replace(/[\\/:*?"<>|]+/g,'-').replace(/\s+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'').slice(0,80)||'video';
  return `${brand}视频_fastmoss/${safe(video.authorUniqueId||'author')}_${safe(video.videoId||video.itemId||'video')}.mp4`;
}
const fastHeaders=['accept','accept-language','fm-sign','lang','region','source'];
export function normalizeFastMossVideoCapture(capture,scope,now=Date.now()){
  if(!capture?.url)throw new Error('暂无 FastMoss 视频数据，请刷新或切换筛选后重试');
  if(!capture.capturedAt||now-capture.capturedAt>900000)throw new Error('FastMoss 视频数据已过期，请刷新或切换筛选后重试');
  const url=new URL(capture.url),page=new URL(capture.pageUrl||scope.pageUrl||scope.url);
  if(url.protocol!=='https:'||!['www.fastmoss.com','fastmoss.com'].includes(url.hostname)||url.pathname!==FASTMOSS_HOT_VIDEO_API_PATH||
    !['www.fastmoss.com','fastmoss.com'].includes(page.hostname)||!/\/e-commerce\/hotvideo(?:\/|$)/.test(page.pathname)||url.origin!==page.origin||String(capture.method||'GET').toUpperCase()!=='GET')throw new Error('当前页面不是 FastMoss 带货视频页面');
  if(scope.origin&&page.origin!==scope.origin)throw new Error('FastMoss 页面已切换，请重新检测');
  const source=Object.fromEntries(Object.entries(capture.headers??{}).map(([key,value])=>[key.toLowerCase(),String(value)])),headers={};
  for(const key of fastHeaders)if(source[key])headers[key]=source[key];
  if(!headers['fm-sign'])throw new Error('未捕获到 FastMoss 签名，请刷新页面后重试');
  headers.accept||='application/json, text/plain, */*';headers.lang||='ZH_CN';headers.source||='pc';
  return {url:url.href,method:'GET',headers,capturedAt:capture.capturedAt,pageUrl:page.href};
}
export function readFastMossVideoCaptureInPage(){
  if(!['www.fastmoss.com','fastmoss.com'].includes(location.hostname)||!/\/e-commerce\/hotvideo(?:\/|$)/.test(location.pathname))return null;
  const capture=window.__TK_PERSONAL_REQUEST_CONTEXT_V1__?.fastMossVideos;
  return capture&&typeof capture.url==='string'?{url:capture.url,method:capture.method,headers:capture.headers,capturedAt:capture.capturedAt,pageUrl:capture.pageUrl}:null;
}
export async function fetchFastMossVideoListInPage(request){
  const url=new URL(request.url),keys=['accept','accept-language','fm-sign','lang','region','source'];
  if(!['www.fastmoss.com','fastmoss.com'].includes(location.hostname)||!/\/e-commerce\/hotvideo(?:\/|$)/.test(location.pathname)||url.origin!==location.origin||url.pathname!=='/api/video/hotGoodsVideoGroupByProduct'||request.method!=='GET')throw new Error('当前页面不是 FastMoss 带货视频页面');
  const headers={};for(const key of keys)if(request.headers?.[key])headers[key]=request.headers[key];
  const observer=window.__TK_PERSONAL_REQUEST_CONTEXT_V1__;let pending;
  try{if(observer)observer.suppressVideoCapture=(observer.suppressVideoCapture||0)+1;pending=window.fetch(url.href,{method:'GET',headers,credentials:'include'});}
  finally{if(observer)observer.suppressVideoCapture=Math.max(0,(observer.suppressVideoCapture||1)-1);}
  const response=await pending;return {ok:response.ok,status:response.status,text:await response.text()};
}
export function parseFastMossVideoList(response){
  let payload=response.payload;if(payload===undefined)try{payload=parseSellerJson(response.text);}catch{}
  if(response.ok===false)throw new Error(`获取 FastMoss 视频列表失败：${response.status||'unknown'}`);
  if(payload?.code!==200)throw new Error(String(payload?.code)==='MAG_AUTH_3019'?'FastMoss 登录状态失效（MAG_AUTH_3019），请重新登录后刷新页面':payload?.msg||payload?.message||String(payload?.code||'')||String(response.text||'').slice(0,120)||'获取 FastMoss 视频列表失败');
  return extractFastMossVideos(payload);
}
export function createFastMossVideoWorker({readCapture,readList,assertCurrent,fetch:fetcher=globalThis.fetch,download,cancelDownload,waitDownload,
  onProgress=()=>{},now=()=>Date.now(),brand='TK极光'}={}){
  const runs=new Map(),progress=new Map(),earlyCancelled=new Set();
  const key=scope=>JSON.stringify([scope.tabId,scope.documentId??'',scope.epoch]);
  const emit=async(scope,value)=>{if(runs.has(key(scope))&&runs.get(key(scope)).runId!==value.runId)return;progress.set(key(scope),{...value,updatedAt:now()});await onProgress(scope,progress.get(key(scope)));};
  const check=async run=>{if(run.cancelled)throw new Error('已中断下载');await assertCurrent(run.scope);if(run.cancelled)throw new Error('已中断下载');};
  const list=async scope=>{await assertCurrent(scope);const captured=normalizeFastMossVideoCapture(await readCapture(scope),scope,now());await assertCurrent(scope);
    const videos=parseFastMossVideoList(await readList(scope,captured));await assertCurrent(scope);return {captured,videos};};
  const resolveAndDownload=async(video,run)=>{
    await check(run);const link=new URL(video.tiktokUrl);
    if(link.protocol!=='https:'||link.hostname!=='www.tiktok.com'||!/^\/@[^/]+\/video\/[^/]+$/.test(link.pathname)||decodeURIComponent(link.pathname.split('/').at(-1))!==video.videoId)throw new Error('TikTok 视频链接无效');
    const controller=new AbortController();run.controllers.add(controller);
    let html;
    try{const response=await fetcher(link.href,{headers:{accept:'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8','accept-language':'zh-CN,zh;q=0.9,en;q=0.8'},credentials:'include',signal:controller.signal});
      html=await response.text();if(!response.ok)throw new Error(`解析 TikTok 视频失败：${response.status||'unknown'}`);
    }finally{run.controllers.delete(controller);}
    await check(run);const info=extractTikTokVideoDownloadInfo(html,video.videoId);let chosen,lastError='';
    for(const candidate of info.downloadUrls){
      await check(run);if(!isPublicHttpsVideoUrl(candidate))continue;
      const controller=new AbortController();run.controllers.add(controller);
      try{chosen=await probeTikTokVideoUrl(candidate,{fetch:fetcher,signal:controller.signal});if(chosen)break;}
      catch(error){await check(run);lastError||=error.message;}finally{run.controllers.delete(controller);}
    }
    if(!chosen)throw new Error(lastError?'没有可用的 TikTok 视频地址：'+lastError:'没有可用的 TikTok 视频地址');
    await check(run);if(typeof download!=='function')throw new Error('浏览器下载权限不可用，请重新加载插件后再试');
    const id=await download({url:chosen.url,filename:buildFastMossVideoFileName(video,brand),conflictAction:'uniquify',saveAs:false},run.scope);run.downloadIds.add(id);
    if(run.cancelled){try{await cancelDownload?.(id);}catch{}throw new Error('已中断下载');}
    try{await (waitDownload?waitDownload(id):waitForVideoDownloadComplete(id));await check(run);return id;}
    finally{run.downloadIds.delete(id);}
  };
  const batch=async(options,scope)=>{
    const run={runId:String(options.runId||now()),scope,cancelled:false,controllers:new Set(),downloadIds:new Set(),completed:0,total:clampVideoDownloadLimit(options.limit),succeeded:[],failedCount:0};
    const cancelKey=JSON.stringify([key(scope),run.runId]);run.cancelled=earlyCancelled.has(cancelKey);runs.set(key(scope),run);
    let videos=[],targets=[],firstError='';
    const result=cancelled=>({video:targets[0]||null,videos:targets,total:videos.length,capturedAt:run.capturedAt,downloadIds:run.succeeded,downloadedCount:run.succeeded.length,
      matchedCount:videos.length,failedCount:run.failedCount,tabId:scope.tabId,...(cancelled?{cancelled:true}:{})});
    const base=()=>({runId:run.runId,running:true,completed:run.completed,total:run.total,matchedCount:videos.length,failedCount:run.failedCount});
    try{
      await check(run);await emit(scope,{...base(),phase:'collecting',message:'正在读取当前筛选视频'});
      const data=await list(scope);run.capturedAt=data.captured.capturedAt;videos=data.videos;targets=videos.slice(0,run.total);await check(run);
      if(!targets.length)throw new Error('当前筛选结果没有可下载视频');run.total=targets.length;
      await emit(scope,{...base(),phase:'resolving',message:'正在解析 TikTok 视频地址'});
      for(const video of targets){
        await check(run);try{run.succeeded.push(await resolveAndDownload(video,run));}catch(error){if(run.cancelled)throw error;await assertCurrent(scope);run.failedCount++;firstError||=error.message;}
        run.completed++;await check(run);await emit(scope,{...base(),running:run.completed<run.total,phase:run.completed===run.total?'done':'downloading',
          message:run.completed===run.total?'下载完成':`正在下载 ${run.completed}/${run.total}${firstError?'，最近失败：'+firstError:''}`});
      }
      if(!run.succeeded.length)throw new Error(firstError?'没有成功下载视频：'+firstError:'没有成功下载视频，请刷新页面后重试');
      await emit(scope,{...base(),running:false,phase:'done',message:run.failedCount?`已完成 ${run.succeeded.length} 个视频，失败 ${run.failedCount} 个`:'下载完成'});return result(false);
    }catch(error){await emit(scope,{...base(),running:false,phase:run.cancelled?'cancelled':'error',message:run.cancelled?'已中断下载':error.message});if(run.cancelled)return result(true);throw error;}
    finally{earlyCancelled.delete(cancelKey);if(runs.get(key(scope))===run)runs.delete(key(scope));}
  };
  return {async handle(options,scope){
    if(options.action==='cancelDownload'){
      if(options.runId)earlyCancelled.add(JSON.stringify([key(scope),String(options.runId)]));const run=runs.get(key(scope));
      if(run&&(!options.runId||options.runId===run.runId)){run.cancelled=true;for(const controller of run.controllers)controller.abort();for(const id of run.downloadIds)try{await cancelDownload?.(id);}catch{}
        await emit(scope,{runId:run.runId,running:false,phase:'cancelled',completed:run.completed,total:run.total,failedCount:run.failedCount,message:'已中断下载'});}
      return {cancelled:true,downloadedCount:run?.succeeded.length??0,tabId:scope.tabId};
    }
    await assertCurrent(scope);
    if(options.action==='getTabState')return {tabId:scope.tabId,progress:progress.get(key(scope))||null};
    if(options.action==='fetchCurrent'){const {captured,videos}=await list(scope);return {video:videos[0]||null,videos,total:videos.length,capturedAt:captured.capturedAt,matchedCount:videos.length,remainingCount:Math.max(0,videos.length-1),tabId:scope.tabId};}
    if(options.action==='downloadBatch')return batch(options,scope);
    throw new Error('未知的视频工具操作');
  },getProgress:scope=>progress.get(key(scope))||null};
}

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export function renderFastMossVideoTools(state){
  const busy=state.busy||state.progress?.running,progress=state.progress,completed=Math.max(0,Math.min(progress?.completed??0,progress?.total??state.limit)),total=progress?.total??state.limit;
  return `<div data-fastmoss-tools><div class="tool-controls">${state.video?.coverUrl?`<img src="${esc(state.video.coverUrl)}" alt="" style="width:50px;height:65px;object-fit:cover">`:''}<div><p role="status">${esc(state.loading?'正在检测 FastMoss 视频':state.error||(!state.detected?'等待页面筛选参数':state.video?`共 ${state.total} 条`:'当前筛选暂无视频'))}</p><small>${state.video?.authorUniqueId?'@'+esc(state.video.authorUniqueId):'切换筛选后点刷新'}</small>${state.total>1?`<small>...剩下${state.total-1}条视频</small>`:''}</div><button type="button" data-fast-action="detect" ${state.loading||busy?'disabled':''}>重新检测</button></div>
    <label>下载数量 <input type="text" inputmode="numeric" name="fastLimit" value="${state.limit}" ${busy?'disabled':''}></label>
    ${progress?`<div role="progressbar" aria-valuenow="${total>0?Math.round(completed/total*100):0}" aria-valuemin="0" aria-valuemax="100">${esc(progress.message)} ${completed}/${total}<progress max="${total||1}" value="${completed}"></progress></div>`:''}
    <div class="tool-controls"><button type="button" data-fast-action="${busy?'cancel':'download'}" ${!busy&&(!state.video||state.loading)?'disabled':''}>${busy?'中断下载':'下载视频'}</button></div></div>`;
}
export function mountFastMossVideoTools(container,{request,subscribeProgress,subscribeCapture,isCurrent=()=>container.isConnected}={}){
  const state={video:null,total:0,limit:30,busy:false,loading:false,error:'',detected:false,progress:null};let disposed=false,revision=0;
  const current=()=>!disposed&&isCurrent(),paint=()=>{if(current())container.innerHTML=renderFastMossVideoTools(state);};
  const detect=async()=>{const run=++revision;state.loading=true;state.error='';paint();try{const data=await request({action:'fetchCurrent'});if(current()&&run===revision)Object.assign(state,{video:data.video,total:data.total,detected:true});}catch(error){if(current()&&run===revision){state.error=error.message;state.video=null;}}finally{if(current()&&run===revision){state.loading=false;paint();}}};
  const click=async event=>{const button=event.target.closest?.('[data-fast-action]');if(!button||button.disabled)return;
    if(button.dataset.fastAction==='detect'){await detect();return;}
    if(button.dataset.fastAction==='cancel'){try{await request({action:'cancelDownload',runId:state.runId||state.progress?.runId});state.busy=false;paint();}catch(error){state.error=error.message;paint();}return;}
    if(state.busy||state.progress?.running)return;state.busy=true;state.error='';const runId=crypto.randomUUID();state.runId=runId;paint();
    try{const data=await request({action:'downloadBatch',limit:state.limit,runId});if(current()&&state.runId===runId&&!data.cancelled)Object.assign(state,{video:data.video,total:data.total});}
    catch(error){if(current()&&state.runId===runId)state.error=error.message;}
    finally{if(current()&&state.runId===runId){state.busy=false;paint();}}
  };
  const input=event=>{if(event.target.name==='fastLimit'){state.limit=clampVideoDownloadLimit(event.target.value);event.target.value=state.limit;}};
  container.addEventListener('click',click);container.addEventListener('input',input);
  const unprogress=subscribeProgress?.(data=>{if(current()){state.progress=data;if(data?.running&&data.runId)state.runId=data.runId;paint();}});
  const uncapture=subscribeCapture?.(()=>{if(!state.busy&&!state.progress?.running)void detect();});
  paint();void request({action:'getTabState'}).then(data=>{if(current()&&data?.progress){state.progress=data.progress;paint();}}).catch(()=>{}).finally(()=>{if(current())void detect();});
  return {state,detect,dispose(){disposed=true;revision++;container.removeEventListener('click',click);container.removeEventListener('input',input);unprogress?.();uncapture?.();}};
}
