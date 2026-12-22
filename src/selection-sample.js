import {sendBackgroundMessage} from './background-message-retry.js';
import {normalizeOperationsOrigin,packagedOrigin} from './operations-model.js';

const channel='OPERATIONS_SELECTION';
const routes=new Map([['selection/list','list'],['selection/favorite','favorite'],['selection/sources','sources']]);
const appearance=()=>{
  const {xgTheme,xgDensity}=document.documentElement.dataset;
  return {type:'appearance',theme:xgTheme==='dark'?'dark':'light',density:xgDensity==='compact'?'compact':'standard'};
};

export function validSelectionInput(path,input,owner=false){
  if(!routes.has(path)||!input||typeof input!=='object'||Array.isArray(input)||
    typeof input.site!=='string'||!/^[A-Z]{2}$/.test(input.site))return false;
  const length=Object.keys(input).length;
  if(path==='selection/list')return length===1;
  if(typeof input.id!=='string'||!(owner?/^[a-zA-Z0-9_-]+$/:/^demo-\d{2}$/).test(input.id))return false;
  if(path==='selection/sources')return length===2;
  return length===4&&typeof input.marked==='boolean'&&Number.isSafeInteger(input.revision)&&input.revision>=0;
}

export function selectionPath(region){
  const country=String(region||'').trim().replace(/^LOCAL-/i,'').toUpperCase();
  return '/embed/tiktok-selection?country='+(/^[A-Z]{2}$/.test(country)?country:'TH')+'&scroll=inner';
}

// Only an explicitly enabled local list can open the credentialless frame.
export function mountSampleRanking(host,region){
  const status=host.querySelector('[role=status]');
  const empty='暂无可用的选品清单。如需采集或导出热卖榜，请在已登录的商家后台打开商品热卖榜，使用星轨工具条。';
  if(!globalThis.chrome?.runtime?.id){status.textContent=empty;return;}
  let disposed=false,teardown,changed=false;
  const active=()=>!disposed&&host.isConnected;
  const onChange=(changes,area)=>{
    if(area==='local'&&changes.operationsAccountSession)changed=true;
  };
  const begin=async()=>{
    status.textContent='正在检查选品来源…';
    chrome.storage.onChanged.addListener(onChange);
    try{
      const response=await sendBackgroundMessage({type:channel,action:'open'});
      if(!active())return;
      if(changed||!response?.ok)throw new Error();
      const session=response.data;
      let origin=packagedOrigin;
      if(session){
        origin=normalizeOperationsOrigin(session.origin);
        if(!session.selectionId||!['127.0.0.1','localhost','[::1]'].includes(new URL(origin).hostname))throw new Error();
      }else if(!origin){
        const profile=await sendBackgroundMessage({type:'OPERATIONS_CONNECTION'});
        if(!active())return;
        if(changed||!profile?.ok)throw new Error();
        if(profile.data?.origin)origin=normalizeOperationsOrigin(profile.data.origin);
      }
      if(origin){
        const link=document.createElement('a');
        link.href=origin+'/tk/selection';
        link.target='_blank';
        link.rel='noopener noreferrer';
        link.textContent='在运营中心打开 ↗';
        status.after(link);
      }
      if(session)teardown=embed(host,selectionPath(region),{...session,origin});
      else status.textContent=empty;
    }catch{
      if(!active())return;
      status.setAttribute('role','alert');
      status.textContent='未能确认当前登录，请重新打开销量榜单。';
    }finally{
      chrome.storage.onChanged.removeListener(onChange);
    }
  };
  void begin();
  return ()=>{disposed=true;chrome.storage.onChanged.removeListener(onChange);teardown?.();};
}

function embed(host,path,{origin,selectionId,owner=false}){
  const status=host.querySelector('[role=status]');
  const frame=document.createElement('iframe');
  frame.src=origin+path;
  frame.title='销量榜单';
  frame.referrerPolicy='no-referrer';
  frame.setAttribute('credentialless','');
  // Submit events drive the shared form. HTTP form submission stays blocked
  // by the embedded document's form-action policy.
  frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads');
  status.textContent=owner?'正在加载自备清单…':'正在加载本机模拟榜单…';
  let port,ended=false,last=0;
  const active=()=>!ended&&host.isConnected&&frame.isConnected;
  const observe=new MutationObserver(()=>{if(active())port?.postMessage(appearance());});
  const end=message=>{
    if(ended)return;
    ended=true;
    clearTimeout(timer);
    observe.disconnect();
    window.removeEventListener('message',connect);
    chrome.storage.onChanged.removeListener(change);
    port?.close();
    frame.remove();
    if(message&&host.isConnected){
      if(message===changed)host.querySelector('.ranking-panel-head a')?.remove();
      status.setAttribute('role','alert');
      status.textContent=message;
    }
  };
  const changed='本机选品登录已变化，请重新打开销量榜单。';
  function change(changes,area){
    if(area==='local'&&changes.operationsAccountSession&&
      changes.operationsAccountSession.newValue?.selectionId!==selectionId)end(changed);
  }
  async function receive({data}){
    if(!active())return;
    if(data?.type==='resize'&&Number.isFinite(data.height)&&data.height>0){
      clearTimeout(timer);
      status.textContent=(owner?'自备选品清单':'本机模拟榜单')+' · 与运营中心共用收藏';
      return;
    }
    const {seq,path,input}=data||{};
    if(!Number.isSafeInteger(seq)||seq<=last||!validSelectionInput(path,input,owner))return;
    last=seq;
    const result=await sendBackgroundMessage({type:channel,action:routes.get(path),input,selectionId}).catch(()=>null);
    if(!active())return;
    if(result?.status===401)return end(changed);
    if(result?.ok&&(owner?result.data?.owner===true:result.data?.sample===true)&&result.data.site===input.site){
      port.postMessage({seq,data:result.data});
    }else port.postMessage({seq,error:true,status:result?.status});
  }
  function connect(event){
    if(port||!active()||event.source!==frame.contentWindow||event.origin!==origin||
       event.data?.source!=='xinggui-selection'||event.data.type!=='ready'||
       typeof event.data.nonce!=='string'||!/^[a-f0-9-]{36}$/.test(event.data.nonce))return;
    const pipe=new MessageChannel();
    port=pipe.port1;
    port.onmessage=receive;
    frame.contentWindow.postMessage({source:'xinggui-plugin',type:'selection',nonce:event.data.nonce},
      origin,[pipe.port2]);
    port.postMessage(appearance());
    observe.observe(document.documentElement,{attributes:true,attributeFilter:['data-xg-theme','data-xg-density']});
  }
  const failed=()=>end(owner?'自备选品清单加载失败，请确认运营中心服务仍在运行，再重新打开销量榜单。':'本机模拟榜单加载失败，请确认模拟服务仍在运行，再重新打开销量榜单。');
  const timer=setTimeout(failed,15000);
  chrome.storage.onChanged.addListener(change);
  window.addEventListener('message',connect);
  frame.addEventListener('error',failed,{once:true});
  host.querySelector('.ranking-panel-body').append(frame);
  return ()=>end();
}
