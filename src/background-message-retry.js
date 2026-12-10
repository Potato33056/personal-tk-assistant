// Aurora v3.3.2 retry applies only to Chrome reporting that no receiver exists.
const notDelivered=/Could not establish connection\.?\s*Receiving end does not exist/i;
const delays=[250,500,1000,1500,2000,2500,3000];
const unavailable='插件后台没有响应（浏览器刚启动或插件正在加载），请稍等几秒再试；一直出现请在浏览器扩展管理里重新加载插件，或重启浏览器';

export async function sendBackgroundMessage(message,{initialError,send=request=>chrome.runtime.sendMessage(request),
  wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
  for(let attempt=0;;attempt++){
    try{
      if(attempt===0&&initialError)throw initialError;
      return await send(message);
    }
    catch(error){
      if(!notDelivered.test(typeof error==='string'?error:error?.message??''))throw error;
      if(attempt===delays.length)throw new Error(unavailable,{cause:error});
      await wait(delays[attempt]);
    }
  }
}
