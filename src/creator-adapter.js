import './creator-hook.js';
import {normalizeCreatorPayload,mergeCreatorVideos,selectCreatorDownloadUrls,creatorVideoFilename,creatorIdFromPath} from './creator-tools.js';
import {probeTikTokVideoUrl,readVideoProbePrefix,isMp4VideoPrefix,waitForVideoDownloadComplete} from './fastmoss-video-download.js';
export const installCreatorHookInPage=globalThis.TKCreatorHook.installCreatorHookInPage;
export function readCreatorCaptureInPage(pageUrl){
  if(location.href!==pageUrl)return null;
  let id;try{id=decodeURIComponent(/^\/@([^/?#]+)(?:\/video\/[^/?#]+\/?)?$/.exec(location.pathname)?.[1]||'');}catch{return null;}
  const cache=window.__TK_PERSONAL_CREATOR_CAPTURE_V1__;
  if(!id||cache?.creatorId!==id)return {creatorId:id,payloads:[],capturedAt:null,last:null};
  return {creatorId:id,payloads:Object.values(cache.items||{}).map(value=>({itemList:[value.item],tkOrder:value.order})),capturedAt:cache.capturedAt,last:cache.last};
}
export function creatorVideosFromCapture(capture){let videos=[];for(const payload of capture?.payloads||[])videos=mergeCreatorVideos(videos,normalizeCreatorPayload(payload).videos.filter(row=>!row.authorUniqueId||row.authorUniqueId===capture.creatorId));return videos;}
const publicUrl=value=>{try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password&&!url.port&&url.hostname.includes('.')&&!/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)&&!/(?:^|\.)(?:localhost|local|internal|home\.arpa)\.?$/i.test(url.hostname);}catch{return false;}};
export async function probeCreatorVideoUrl(url,{fetchImpl=globalThis.fetch,signal}={}){
  if(!publicUrl(url))return null;
  if(url.startsWith('https:'))return probeTikTokVideoUrl(url,{fetch:fetchImpl,signal});
  const response=await fetchImpl(url,{method:'GET',headers:{accept:'video/mp4,video/*;q=0.9,*/*;q=0.8',Range:'bytes=0-1023'},credentials:'omit',redirect:'follow',signal});
  const bytes=await readVideoProbePrefix(response),match=(response.headers.get('content-range')||'').match(/\/(\d+)$/),total=Number(match?.[1]||response.headers.get('content-length')||0),target=response.url||url;
  return [200,206].includes(response.status)&&isMp4VideoPrefix(bytes)&&(!total||total>=100000)&&publicUrl(target)?{url:target}:null;
}
export async function downloadCapturedCreatorVideo(options,capture,{assertCurrent=async()=>{},fetchImpl=globalThis.fetch,downloads=globalThis.chrome?.downloads,signal,onDownload=()=>{},waitDownload}={}){
  const video=creatorVideosFromCapture(capture).find(row=>row.id===options.videoId);
  if(!video)throw new Error('视频不在当前达人已捕获数据中，请滚动刷新后再试');
  const urls=[...new Set(selectCreatorDownloadUrls(video).map(url=>String(url||'').trim()).filter(url=>/^https?:\/\//i.test(url)))];
  if(!urls.length)throw new Error('TikTok 视频下载地址无效');if(!downloads?.download)throw new Error('浏览器下载权限不可用，请重新加载插件后再试');
  let chosen,error='';
  for(const url of urls){await assertCurrent();try{chosen=await probeCreatorVideoUrl(url,{fetchImpl,signal});await assertCurrent();if(chosen)break;}catch(cause){await assertCurrent();error||=cause.message;}}
  if(!chosen)throw new Error(error?'没有可用的 TikTok 视频地址：'+error:'没有可用的 TikTok 视频地址');
  await assertCurrent();const id=await downloads.download({url:chosen.url,filename:creatorVideoFilename(video),conflictAction:'uniquify',saveAs:false});onDownload(id);
  await (waitDownload?waitDownload(id):waitForVideoDownloadComplete(id,downloads));await assertCurrent();return {downloadId:id};
}

export function isCreatorToolPage(address){try{const url=new URL(address);return url.protocol==='https:'&&/(^|\.)tiktok\.com$/.test(url.hostname)&&!!creatorIdFromPath(url.pathname);}catch{return false;}}
