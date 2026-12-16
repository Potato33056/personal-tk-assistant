export const localVideoTypes=new Map([['mp4','video/mp4'],['mov','video/quicktime'],['webm','video/webm']]);
export const localCoverTypes=new Set(['image/jpeg','image/png','image/webp']);
export const videoLimit=500*1024*1024;
export const coverLimit=20*1024*1024;

export function inspectFile(file,cover=false) {
  const extension=String(file?.name||'').split('.').pop().toLowerCase();
  const type=String(file?.type||'').trim().toLowerCase();
  const media=cover?localCoverTypes.has(type)?type:({jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'})[extension]:
    localVideoTypes.get(extension)||([...localVideoTypes.values()].includes(type)?type:null);
  if(typeof media!=='string')throw new Error(cover?'请选择 JPG、PNG 或 WebP 图片。':'请选择 MP4、MOV 或 WebM 视频。');
  if(!Number.isSafeInteger(file?.size)||file.size<1)throw new Error('文件为空，请重新选择。');
  if(file.size>(cover?coverLimit:videoLimit))throw new Error(cover?'封面图不能超过 20 MB。':'视频不能超过 500 MB。');
  return media;
}

export function checkDuration(seconds,accountLimit) {
  if(!Number.isFinite(seconds)||seconds<=0)throw new Error('无法读取视频时长，请重新选择。');
  if(seconds<3)throw new Error('视频时长不能少于 3 秒。');
  const limit=Number.isFinite(accountLimit)&&accountLimit>0?Math.min(600,accountLimit):600;
  if(seconds>limit)throw new Error(limit===600?'视频时长不能超过 10 分钟。':'视频超过该账号的 '+limit+' 秒上限。');
  return seconds;
}

export function coverSize(width,height) {
  const small=Math.min(width,height),large=Math.max(width,height);
  if(!Number.isSafeInteger(small)||!Number.isSafeInteger(large)||small<=0)throw new Error('无法读取图片尺寸。');
  if(small<360)throw new Error('图片宽和高都要至少 360 像素。');
  const ratio=Math.min(1,1920/large,1080/small);
  const w=Math.round(width*ratio),h=Math.round(height*ratio);
  if(Math.min(w,h)<360)throw new Error('图片缩小后短边不足 360 像素，请换一张。');
  return {width:w,height:h,scaled:ratio<1};
}

export const lastFrameMs=seconds=>Math.max(0,Math.floor((seconds*1000-100)/100)*100);
export function checkFrame(ms,seconds) {
  if(!Number.isSafeInteger(ms)||!Number.isFinite(seconds)||ms<0||ms>seconds*1000-100)
    throw new Error('所选画面超过视频可用时长，请重新选择。');
  return ms/1000;
}

export function topicLabel(value) {
  return String(value??'').trim().replace(/^#+/u,'').trim();
}
export function appendTopic(current,raw) {
  const next=[...current],seen=new Set(next.map(t=>t.toLowerCase()));
  for(const item of String(raw).split(/[\s#]+/u)){
    const tag=topicLabel(item);
    if(!tag||seen.has(tag.toLowerCase()))continue;
    seen.add(tag.toLowerCase());
    next.push(tag);
  }
  if(next.length>10)throw new Error('最多添加 10 个话题。');
  return next;
}
export function videoCaption(title,topics) {
  const text=title.trim();
  const seen=new Set((text.match(/#[^\s#]+/gu)||[]).map(t=>t.slice(1).toLowerCase()));
  const parts=[text].filter(Boolean);
  for(const tag of topics) {
    const key=tag.toLowerCase();
    if(!seen.has(key))parts.push('#'+tag);
    seen.add(key);
  }
  return parts.join(' ');
}
export function checkCaption(title,topics) {
  if(topics.length>10)throw new Error('最多添加 10 个话题。');
  const caption=videoCaption(title,topics);
  if(caption.length>2200)throw new Error('标题和话题合计不能超过 2200 字。');
  return caption;
}
