import {selectionMarkup,mountSelection} from './web-selection.js';
import {sampleDetail} from './web-selection-detail.js';

// Public, empty sample shell. Never read a bearer, user name or website
// cookie in this frame. Only the hosting extension can answer on the port.
const host=document.querySelector('.selection-embed #workspace');
const nonce=crypto.randomUUID();
const requests=new Map();
let sequence=0;
const expired=()=>{host.textContent='本机登录已失效，请从插件重新登录。';};
const plugin=location.ancestorOrigins?.[0];
if(parent!==window&&/^chrome-extension:\/\/[a-p]{32}$/.test(plugin)){
  window.addEventListener('message',receive);
  parent.postMessage({source:'xinggui-selection',type:'ready',nonce},plugin);
}

function receive(event){
  if(event.source!==parent||event.origin!==plugin||event.data?.nonce!==nonce||
     event.data.source!=='xinggui-plugin'||event.data.type!=='selection'||event.ports.length!==1)return;
  window.removeEventListener('message',receive);
  const port=event.ports[0];
  port.onmessage=({data})=>{
    if(data?.type==='appearance'){
      const root=document.documentElement;
      root.dataset.xgTheme=data.theme==='dark'?'dark':'light';
      root.dataset.xgDensity=data.density==='compact'?'compact':'standard';
      return;
    }
    const pending=requests.get(data?.seq);
    if(!pending)return;
    requests.delete(data.seq);
    clearTimeout(pending.timer);
    if(data.error)pending.reject(Object.assign(new Error('模拟选品请求未确认。'),{status:data.status}));
    else pending.resolve(data.data);
  };
  function request(path,input){
    const seq=++sequence;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{
        requests.delete(seq);
        reject(new Error('模拟选品请求未确认。'));
      },22000);
      requests.set(seq,{resolve,reject,timer});
      port.postMessage({seq,path,input});
    });
  }
  // Keep the authenticated website preview private. Only sample display
  // fields, never a login or a token, are included in these local documents.
  const links=new Map();
  function preview(link,row,offer){
    const refresh=()=>{
      if(links.has(link))URL.revokeObjectURL(link.href);
      link.href=URL.createObjectURL(new Blob([sampleDetail(row,offer,true)],{type:'text/html;charset=utf-8'}));
    };
    refresh();
    links.set(link,refresh);
  }
  const observe=new MutationObserver(changes=>{
    const appearance=changes.some(change=>change.type==='attributes');
    for(const [link,refresh] of links){
      if(!link.isConnected){URL.revokeObjectURL(link.href);links.delete(link);}
      else if(appearance)refresh();
    }
  });
  observe.observe(host,{childList:true,subtree:true});
  observe.observe(document.documentElement,{attributes:true,attributeFilter:['data-xg-theme','data-xg-density']});
  host.innerHTML=selectionMarkup();
  mountSelection(host,{request,expired,preview,owner:host.hasAttribute('data-owner-list')});
  const form=host.querySelector('form');
  const country=new URL(location.href).searchParams.get('country');
  const selected=[...form.elements.country].find(input=>input.value===country);
  if(selected&&!selected.checked){
    selected.checked=true;
    selected.dispatchEvent(new Event('change',{bubbles:true}));
  }
  port.postMessage({type:'resize',height:host.offsetHeight});
  window.addEventListener('pagehide',()=>{
    port.close();
    observe.disconnect();
    for(const link of links.keys())URL.revokeObjectURL(link.href);
    links.clear();
    for(const pending of requests.values())clearTimeout(pending.timer);
    requests.clear();
    host.replaceChildren();
  },{once:true});
}
