// Shoppable tools bjbWO/baxes and FastMoss cbVGx. No author cloud service is involved.
import {nativeDialogCSS,nativeDialogLayout} from './native-dialog-style.js';
export const SHOPPABLE_VIDEO_FEED_PATH='/api/v1/seller/livecenter/video_feed/list';
export const SHOPPABLE_VIDEO_SCRIPT_SKILL_PATH='/api/v1/pop/content/script_skill/list';
export const SHOPPABLE_VIDEO_BENCHMARK_ACCOUNT_PATH='/api/v1/seller/video_center/benchmark_account/list';
export const SHOPPABLE_VIDEO_PATHS=[SHOPPABLE_VIDEO_FEED_PATH,SHOPPABLE_VIDEO_SCRIPT_SKILL_PATH,SHOPPABLE_VIDEO_BENCHMARK_ACCOUNT_PATH];
export const SHOPPABLE_VIDEO_MAX_DOWNLOAD_LIMIT=300;
export const FASTMOSS_HOT_VIDEO_API_PATH='/api/video/hotGoodsVideoGroupByProduct';
const record=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const positive=(value,fallback)=>{const n=Math.floor(Number(value));return Number.isFinite(n)&&n>0?n:fallback;};
const nonnegative=(value,fallback)=>{const n=Math.floor(Number(value));return Number.isFinite(n)&&n>=0?n:fallback;};
const pathname=value=>{try{return new URL(value).pathname;}catch{return String(value||'').split('?')[0];}};
export const isShoppableVideoFeedUrl=value=>SHOPPABLE_VIDEO_PATHS.includes(pathname(value));
export const shoppableVideoPageSize=url=>pathname(url)===SHOPPABLE_VIDEO_SCRIPT_SKILL_PATH?6:pathname(url)===SHOPPABLE_VIDEO_BENCHMARK_ACCOUNT_PATH?10:15;
export function normalizeShoppableVideoFeedBody(body,options){
  const data=record(body)?body:{},page=record(data.page)?data.page:{};
  return {...data,page:{...page,cursor:options?.cursor??0,count:options?.count??page.count??15}};
}
export function normalizeShoppableVideoScriptSkillBody(body,options){
  const data=record(body)?body:{},pagination=record(data.pagination)?data.pagination:{},count=positive(data.page_size??pagination.page_size??options?.count,6);
  const page_no=Math.floor((options?.cursor??0)/count)+1;
  return record(data.pagination)?{...data,pagination:{...pagination,page_no,page_size:count}}:{...data,page_no,page_size:count};
}
export function normalizeShoppableVideoBenchmarkAccountBody(body,options){
  const data=record(body)?body:{},page=record(data.page)?data.page:{};
  return {...data,page:{...page,cursor:options?.cursor??0,count:options?.count??page.count??10}};
}
export function getShoppableVideoCapturedPage(url,body){
  let query={};try{query=Object.fromEntries(new URL(url).searchParams);}catch{query=Object.fromEntries(new URLSearchParams(String(url||'').split('?')[1]||''));}
  const data=record(body)?body:{};
  if(pathname(url)===SHOPPABLE_VIDEO_SCRIPT_SKILL_PATH){
    const pagination=record(data.pagination)?data.pagination:{},count=positive(data.page_size??pagination.page_size??query.page_size,6),page=positive(data.page_no??pagination.page_no??query.page_no,1);
    return {cursor:Math.max(0,(page-1)*count),count};
  }
  const page=record(data.page)?data.page:{};
  return {cursor:nonnegative(page.cursor??query.cursor,0),count:positive(page.count??query.count,shoppableVideoPageSize(url))};
}
export function extractShoppableVideos(payload){
  const data=record(payload)?payload.data:null,result=[];
  const add=(video,account=false)=>{
    if(!record(video))return;
    const playUrl=typeof video.play_url==='string'&&(account||video.play_url)?video.play_url:!account&&Array.isArray(video.play_urls)?video.play_urls.find(value=>typeof value==='string'&&value):'';
    if(playUrl)result.push({itemId:String(video.item_id||'unknown'),playUrl,coverUrl:typeof video.cover_url==='string'?video.cover_url:undefined,
      text:typeof video.text==='string'?video.text:undefined,vv:video.vv!=null?String(video.vv):account&&video.play_cnt!=null?String(video.play_cnt):undefined,
      likeCnt:video.like_cnt!=null?String(video.like_cnt):undefined,durationSec:video.duration_sec!=null?String(video.duration_sec):undefined});
  };
  for(const scene of Array.isArray(data?.scene_type_contents)?data.scene_type_contents:[])for(const video of Array.isArray(scene?.videos)?scene.videos:[])add(video);
  for(const account of Array.isArray(data?.accounts)?data.accounts:[])for(const video of Array.isArray(account?.videos)?account.videos:[])add(video,true);
  for(const stats of Array.isArray(payload?.stats)?payload.stats:[]){
    if(!record(stats))continue;
    const video=record(stats.video_info)?stats.video_info:{},performance=record(stats.item_performance)?stats.item_performance:{};
    if(typeof video.video_url==='string'&&video.video_url)result.push({itemId:String(stats.item_id||video.vid||'unknown'),playUrl:video.video_url,
      coverUrl:typeof video.video_cover_url==='string'?video.video_cover_url:undefined,text:typeof video.title==='string'?video.title:undefined,
      vv:performance.vv!=null?String(performance.vv):undefined,likeCnt:performance.like_cnt!=null?String(performance.like_cnt):undefined,durationSec:video.duration!=null?String(video.duration):undefined});
  }
  return result;
}
export const clampVideoDownloadLimit=value=>{const n=Math.floor(Number(value));return Number.isFinite(n)?Math.max(1,Math.min(300,n)):1;};
const metric=value=>{if(typeof value==='number')return Number.isFinite(value)?value:0;const n=Number(String(value??'').trim().replaceAll(',',''));return Number.isFinite(n)?n:0;};
export function filterShoppableVideos(videos,{minViews,minLikes}={}){
  const views=Number(minViews)>0&&Number.isFinite(Number(minViews))?Number(minViews):undefined;
  const likes=Number(minLikes)>0&&Number.isFinite(Number(minLikes))?Number(minLikes):undefined;
  return videos.filter(video=>!(views!=null&&metric(video.vv)<views||likes!=null&&metric(video.likeCnt)<likes));
}
export function buildShoppableVideoFileName(video,brand='星轨'){
  const id=String(video.itemId||'video').replace(/[\\/:*?"<>|]+/g,'-').replace(/\s+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'').slice(0,80)||'video';
  return `${brand}视频_shoppable_videos/${id}.mp4`;
}
export function buildShoppableVideoDownloadPlan(videos,options={}){
  const selected=new Set((options.selectedItemIds??[]).map(String).filter(Boolean)),limit=selected.size||clampVideoDownloadLimit(options.limit);
  const eligible=selected.size?videos.filter(video=>selected.has(video.itemId)):filterShoppableVideos(videos,options),seen=new Set(),plan=[];
  for(const video of eligible){const key=video.itemId||video.playUrl;if(seen.has(key))continue;seen.add(key);plan.push(video);if(plan.length>=limit)break;}
  return plan;
}
export function extractFastMossVideos(payload){
  const result=[],seen=new Set();
  for(const product of Array.isArray(payload?.data?.product_list)?payload.data.product_list:[]){if(!record(product))continue;
    for(const video of Array.isArray(product.video_list)?product.video_list:[]){if(!record(video))continue;
      const videoId=String(video.video_id||'').trim(),authorUniqueId=String(video.author_unique_id||'').trim();
      if(!videoId||!authorUniqueId||seen.has(videoId))continue;seen.add(videoId);
      result.push({itemId:videoId,videoId,authorUniqueId,tiktokUrl:`https://www.tiktok.com/@${encodeURIComponent(authorUniqueId.replace(/^@+/,''))}/video/${encodeURIComponent(videoId)}`,
        coverUrl:typeof video.cover==='string'?video.cover:undefined,text:typeof video.video_desc==='string'?video.video_desc:undefined,
        productId:product.product_id!=null?String(product.product_id):undefined,productName:typeof product.product_name==='string'?product.product_name:typeof product.title==='string'?product.title:undefined,
        region:typeof product.region==='string'?product.region:undefined,authorNickname:typeof video.author_nickname==='string'?video.author_nickname:undefined,
        playCount:video.play_count_show!=null?String(video.play_count_show):undefined,likeCount:video.digg_count_show!=null?String(video.digg_count_show):undefined});
    }
  }
  return result;
}

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export function renderVideoDownloadTools(state){
  const busy=state.busy||state.progress?.running,progress=state.progress,video=state.video;
  const status=state.loading?'正在检测当前视频':state.error||(!state.detected?'等待页面筛选参数':video?(typeof state.total==='number'?`共 ${state.total} 条`:'已检测到视频'):'当前筛选暂无视频');
  const completed=Math.max(0,Math.min(progress?.completed??0,progress?.total??300)),total=progress?.total??300;
  return `<style>${nativeDialogCSS}dialog[data-video-select]{--native-dialog-width:900px}.tk-native-dialog[data-video-select] .video-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.tk-native-dialog[data-video-select] .video-card{min-width:0;padding:8px;border:1px solid var(--native-line);border-radius:7px;background:var(--native-soft)}.tk-native-dialog[data-video-select] .video-card:has(input:checked){border-color:var(--native-accent);background:var(--native-selected)}.tk-native-dialog[data-video-select] .video-card label{margin:7px 0 4px}.tk-native-dialog[data-video-select] .video-card small{display:block;overflow-wrap:anywhere;color:var(--native-muted);font-size:11px}.tk-native-dialog[data-video-select] [data-select-play]{position:relative;display:block;width:100%;padding:0;overflow:hidden;border:0;background:var(--native-soft)}.tk-native-dialog[data-video-select] [data-select-play] img{width:100%;height:auto;aspect-ratio:16/10;object-fit:cover}.tk-native-dialog[data-video-select] .video-play-label{position:absolute;right:6px;bottom:6px;padding:2px 5px;border-radius:3px;background:#172e52b3;color:#fff;font-size:11px}.tk-native-dialog[data-video-select] video{width:100%;max-height:35vh;margin-bottom:14px}@media(max-width:540px){.tk-native-dialog[data-video-select] .video-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}[data-video-tools]{display:grid;gap:8px}[data-video-tools] .video-meta{display:flex;gap:10px;align-items:center}[data-video-tools] img{width:50px;height:65px;object-fit:cover}[data-video-tools] .video-actions{display:flex;gap:8px;flex-wrap:wrap}[data-video-select]{width:min(720px,calc(100vw - 24px));max-height:85vh;overflow:auto;color:var(--ink);background:var(--surface);border:1px solid var(--line);border-radius:8px}[data-video-select] .video-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px}[data-video-select] img{display:block;width:100%;height:110px;object-fit:cover}[data-video-select] video{width:100%;max-height:35vh}[data-video-select] small{display:block}</style>
    <div data-video-tools><div class="video-meta">${video?.coverUrl?`<img src="${esc(video.coverUrl)}" alt="">`:''}<div><p role="status">${esc(status)}</p><small>${video?.itemId?'ID '+esc(video.itemId):'切换筛选后点刷新'}</small>${state.remainingCount>0?`<small>...剩下${state.remainingCount}条视频</small>`:''}</div><button type="button" data-video-action="detect" title="重新检测" ${state.loading||busy?'disabled':''}>重新检测</button></div>
    <div class="video-actions"><label>播放量 <input type="text" inputmode="numeric" name="minViews" placeholder="不限" value="${esc(state.minViews)}" ${busy?'disabled':''}></label><label>点赞 <input type="text" inputmode="numeric" name="minLikes" placeholder="不限" value="${esc(state.minLikes)}" ${busy?'disabled':''}></label></div>
    ${progress?`<div role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${total>0?Math.round(completed/total*100):0}"><span>${esc(progress.message)} ${completed}/${total}</span><progress max="${total||1}" value="${completed}"></progress></div>`:''}
    <div class="video-actions"><button type="button" data-video-action="${busy?'cancel':'all'}" ${!busy&&(!video||state.loading)?'disabled':''}>${busy?'中断下载':'下载全部视频'}</button><button type="button" data-video-action="select" ${busy||!state.videos.length||state.loading?'disabled':''}>下载指定视频</button></div></div>`;
}
export function mountVideoDownloadTools(container,{request,subscribeProgress,subscribeCapture,isCurrent=()=>container.isConnected}={}){
  const state={video:null,videos:[],remainingCount:0,detected:false,loading:false,busy:false,minViews:'',minLikes:'',error:'',progress:null};
  let disposed=false,revision=0,selectionDialog=null,selectedIds=null;
  const current=()=>!disposed&&isCurrent(),paint=()=>{if(current()){container.innerHTML=renderVideoDownloadTools(state);if(selectionDialog?.open)selectionDialog.querySelector('[data-select-download]').disabled=state.busy||state.progress?.running||!selectedIds?.size;}};
  const apply=data=>{Object.assign(state,{video:data.video??null,videos:data.videos??state.videos,total:data.total,remainingCount:data.remainingCount??0,capturedAt:data.capturedAt,detected:true});};
  const detect=async()=>{const run=++revision;state.loading=true;state.error='';paint();try{const data=await request({action:'fetchCurrent'});if(current()&&run===revision)apply(data);}catch(error){if(current()&&run===revision){state.error=error.message;state.video=null;}}finally{if(current()&&run===revision){state.loading=false;paint();}}};
  const start=async selectedItemIds=>{
    if(state.busy||state.progress?.running)return;
    state.busy=true;state.error='';const runId=crypto.randomUUID();state.runId=runId;paint();
    try{const data=await request({action:'downloadBatch',runId,limit:selectedItemIds?.length||300,...(selectedItemIds?{selectedItemIds}:{minViews:Number(state.minViews)>0?Number(state.minViews):undefined,minLikes:Number(state.minLikes)>0?Number(state.minLikes):undefined})});
      if(current()&&state.runId===runId){if(!data.cancelled)apply(data);if(selectionDialog?.open&&!data.cancelled)selectionDialog.close();}}
    catch(error){if(current()&&state.runId===runId)state.error=error.message;}
    finally{if(current()&&state.runId===runId){state.busy=false;paint();}}
  };
  const select=()=>{
    const dialog=container.ownerDocument.createElement('dialog'),selected=new Set();selectionDialog=dialog;selectedIds=selected;dialog.setAttribute('data-video-select','');
    dialog.innerHTML=`<div class="tool-head"><h3>下载指定视频</h3><button type="button" class="native-dialog-close" tabindex="-1" aria-label="关闭" autofocus data-select-close>×</button></div><div data-select-player></div><div class="video-grid">${state.videos.map((video,index)=>`<div class="video-card"><button type="button" data-select-play="${index}" aria-label="播放视频 ${esc(video.itemId)}">${video.coverUrl?`<img src="${esc(video.coverUrl)}" alt="">`:''}<span class="video-play-label">播放</span></button><label><input type="checkbox" data-select-video="${esc(video.itemId)}">选择</label><small>ID ${esc(video.itemId)}</small><small>播放 ${esc(video.vv||'-')} · 赞 ${esc(video.likeCnt||'-')}</small></div>`).join('')}</div><div class="tool-controls"><span data-select-count>已选 0 个</span><button type="button" class="native-dialog-primary" data-select-download disabled>勾选下载</button></div>`;
    nativeDialogLayout(dialog);
    dialog.addEventListener('change',event=>{const id=event.target.dataset.selectVideo;if(!id)return;event.target.checked?selected.add(id):selected.delete(id);dialog.querySelector('[data-select-count]').textContent=`已选 ${selected.size} 个`;dialog.querySelector('[data-select-download]').disabled=state.busy||!selected.size;});
    dialog.addEventListener('click',event=>{const button=event.target.closest('button');if(!button||button.disabled)return;if(button.hasAttribute('data-select-close'))dialog.close();
      else if(button.hasAttribute('data-select-download')){button.disabled=true;void start([...selected]);}
      else if(button.hasAttribute('data-select-play')){const video=state.videos[Number(button.dataset.selectPlay)];dialog.querySelector('[data-select-player]').innerHTML=`<video src="${esc(video.playUrl)}" controls autoplay ${video.coverUrl?`poster="${esc(video.coverUrl)}"`:''}></video>`;}});
    dialog.addEventListener('close',()=>{dialog.remove();if(selectionDialog===dialog){selectionDialog=null;selectedIds=null;}});
    const surface=container.getRootNode();(surface.nodeType===9?container.ownerDocument.body:surface).append(dialog);dialog.showModal();
  };
  const click=async event=>{const button=event.target.closest?.('[data-video-action]');if(!button||button.disabled)return;switch(button.dataset.videoAction){
    case 'detect':await detect();break;case 'all':await start();break;case 'select':select();break;
    case 'cancel':try{await request({action:'cancelDownload',runId:state.runId||state.progress?.runId});state.busy=false;paint();}catch(error){state.error=error.message;paint();}break;
  }};
  const input=event=>{if(['minViews','minLikes'].includes(event.target.name))state[event.target.name]=event.target.value;};
  container.addEventListener('click',click);container.addEventListener('input',input);
  const unsubscribe=subscribeProgress?.(progress=>{if(current()){state.progress=progress;if(progress?.running&&progress.runId)state.runId=progress.runId;paint();}});
  const uncapture=subscribeCapture?.(()=>{if(!state.busy&&!state.progress?.running)void detect();});
  paint();void request({action:'getTabState'}).then(data=>{if(current()&&data?.progress){state.progress=data.progress;paint();}}).catch(()=>{}).finally(()=>{if(current())void detect();});
  return {state,detect,dispose(){disposed=true;revision++;container.removeEventListener('click',click);container.removeEventListener('input',input);unsubscribe?.();uncapture?.();selectionDialog?.close();}};
}
