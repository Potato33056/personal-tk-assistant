import {localVideoTypes,videoLimit,coverLimit} from './web-video-model.js';

const reject=(status,message)=>{throw Object.assign(new Error(message),{status});};

// This receiver only counts bytes. It does not persist media, parse paths,
// issue authorization, or forward anything to an external service.
export async function receiveSample(req,cover,sessionValid) {
  const type=req.headers['content-type'];
  if(!req.headers.origin || (cover?type!=='image/jpeg':![...localVideoTypes.values()].includes(type)))
    reject(400,'请核对本机模拟素材类型。');
  const limit=cover?coverLimit:videoLimit;
  const size=Number(req.headers['content-length']);
  if(!Number.isSafeInteger(size)||size<1)reject(400,'请先选择有效文件。');
  if(size>limit)reject(413,'文件超过本机模拟上传限制。');
  let received=0;
  try {
    for await(const block of req) {
      received+=block.length;
      if(received>size)reject(400,'素材大小与上传数据不符。');
    }
  }catch(error){
    if(error.status)throw error;
    reject(400,'模拟传输已中断。');
  }
  if(req.aborted||received!==size)reject(400,'素材尚未完整传输。');
  if(!await sessionValid())reject(401,'请重新登录星轨。');
  return {sample:true,received,type};
}
