import {checkDuration,checkFrame,coverSize,inspectFile} from './web-video-model.js';

const cancelled=()=>new DOMException('已取消','AbortError');
function ready(element,event,signal,begin,timeout=10000) {
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const stop=error=>{
      clearTimeout(timer);
      element.removeEventListener(event,done);
      element.removeEventListener('error',fail);
      signal.removeEventListener('abort',abort);
      if(error)reject(error);else resolve();
    };
    const fail=()=>stop(new Error(element instanceof HTMLVideoElement?'浏览器无法播放此视频，请换用可播放的 MP4、MOV 或 WebM。':'图片打不开，请换一张。'));
    const done=()=>stop(),abort=()=>stop(cancelled());
    const timer=setTimeout(fail,timeout);
    element.addEventListener(event,done,{once:true});
    element.addEventListener('error',fail,{once:true});
    signal.addEventListener('abort',abort,{once:true});
    try{begin();}catch{fail();}
  });
}

export function releaseVideo(video) {
  if(!video)return;
  video.pause();
  video.removeAttribute('src');
  video.load();
}

export async function readVideo(file,signal) {
  const type=inspectFile(file);
  const url=URL.createObjectURL(file);
  const video=document.createElement('video');
  video.muted=true;
  video.preload='auto';
  video.playsInline=true;
  try {
    await ready(video,'loadeddata',signal,()=>{video.src=url;});
    if(!video.videoWidth||!video.videoHeight)throw new Error('没有读到视频画面。');
    // Some MediaRecorder files only have a final timestamp after seeking.
    if(video.duration===Infinity){
      await ready(video,'seeked',signal,()=>{video.currentTime=1e8;});
      await ready(video,'seeked',signal,()=>{video.currentTime=0;});
    }
    const seconds=checkDuration(video.duration);
    return {type,url,seconds,video};
  }catch(err){
    releaseVideo(video);URL.revokeObjectURL(url);
    throw err;
  }
}

function draw(source,width,height) {
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw new Error('浏览器无法读取图片。');
  ctx.drawImage(source,0,0,width,height);
  return canvas;
}

export async function getFrame(clip,ms,signal,thumbnail=false) {
  const {video,seconds}=clip;
  const time=checkFrame(ms,seconds);
  signal.throwIfAborted();
  if(video.seeking||Math.abs(video.currentTime-time)>0.005)
    await ready(video,'seeked',signal,()=>{video.currentTime=time;},5000);
  if(video.readyState<2)await ready(video,'loadeddata',signal,()=>{},5000);
  signal.throwIfAborted();
  const ratio=Math.min(1,(thumbnail?140:1080)/Math.max(video.videoWidth,video.videoHeight));
  return draw(video,Math.max(1,Math.round(video.videoWidth*ratio)),Math.max(1,Math.round(video.videoHeight*ratio)));
}

export async function readCover(file,signal) {
  inspectFile(file,true);
  const img=new Image();
  const url=URL.createObjectURL(file);
  try{
    await ready(img,'load',signal,()=>{img.src=url;});
    const size=coverSize(img.naturalWidth,img.naturalHeight);
    const canvas=draw(img,size.width,size.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.92));
    signal.throwIfAborted();
    if(!blob?.size)throw new Error('无法生成封面，请更换图片。');
    return {...size,blob,canvas};
  }finally{URL.revokeObjectURL(url);}
}

// Only the explicit, authenticated loopback demo accepts these uploads.
// No filenames, account details or task parameters leave the browser.
export function sendSample(file,type,signal,progress,cover=false) {
  return new Promise((resolve,reject)=>{
    if(!['127.0.0.1','localhost','[::1]'].includes(location.hostname))
      throw new Error('仅限本机模拟服务。');
    signal.throwIfAborted();
    const xhr=new XMLHttpRequest();
    const abort=()=>xhr.abort();
    const finish=error=>{
      signal.removeEventListener('abort',abort);
      if(error)reject(error);else resolve();
    };
    xhr.open('POST','/api/v1/publishing/'+(cover?'cover':'video'));
    xhr.timeout=120000;
    xhr.setRequestHeader('Content-Type',type);
    xhr.responseType='json';
    xhr.upload.onprogress=event=>progress(Math.min(99,Math.floor(event.loaded/file.size*100)));
    xhr.onload=()=>{
      const receipt=xhr.response;
      if(xhr.status===200&&receipt?.sample===true&&receipt.type===type&&receipt.received===file.size)finish();
      else finish(Object.assign(new Error('没有收到完整的模拟传输回执。'),{status:xhr.status}));
    };
    xhr.onabort=()=>finish(cancelled());
    xhr.onerror=xhr.ontimeout=()=>finish(new Error('模拟传输未完成，请重试。'));
    signal.addEventListener('abort',abort,{once:true});
    xhr.send(file);
  });
}
