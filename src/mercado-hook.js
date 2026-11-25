// MAIN document_start: observe only the native Mercado collect-box search request.
(() => {
  if(location.origin!=='https://erp.91miaoshou.com'||window.__TK_PERSONAL_MERCADO_HOOKED__)return;window.__TK_PERSONAL_MERCADO_HOOKED__=true;
  const cache=window.__TK_PERSONAL_MERCADO_CONTEXT_V1__??={suppressCapture:0},path='/api/platform/mercadolibre/move/collect_box/searchCollectBoxDetail';
  const privateKeys=new Set(['authorization','cookie','setcookie','accesstoken','refreshtoken','idtoken','token','password','secret','sessionid','signature','sign']);
  const matches=(value,method)=>{try{const url=new URL(typeof value==='string'?value:value.url,location.href);return method==='POST'&&url.origin===location.origin&&url.pathname===path;}catch{return false;}};
  const headers=value=>{const output={};try{for(const [key,item]of new Headers(value||{}))if(['accept','x-requested-with','content-type'].includes(key.toLowerCase()))output[key.toLowerCase()]=item;}catch{}return output;};
  const body=value=>{if(value instanceof URLSearchParams)return {kind:'urlsearchparams',text:value.toString()};if(typeof value==='string')return {kind:'text',text:value};if(value instanceof FormData){const entries=[];for(const [key,item]of value){if(typeof item!=='string')return null;entries.push({key,value:{kind:'text',text:item}});}return {kind:'formdata',entries};}return null;};
  const publish=(value,sourceHeaders)=>{if(!value)return;const params=value.kind==='formdata'?value.entries.map(entry=>[entry.key,entry.value.text]):[...new URLSearchParams(value.text)];if(params.some(([key])=>privateKeys.has(key.toLowerCase().replace(/[-_]/g,''))))return;
    cache.capture={url:location.origin+path,method:'POST',headers:headers(sourceHeaders),body:value,capturedAt:Date.now(),pageUrl:location.origin+location.pathname};window.dispatchEvent(new CustomEvent('tk-personal-mercado-context',{detail:JSON.stringify({at:Date.now()})}));};
  const nativeFetch=window.fetch;window.fetch=function(input,init){const method=String(init?.method||input?.method||'GET').toUpperCase();if(!cache.suppressCapture&&matches(input,method)){
    const sourceHeaders=init?.headers??input?.headers,value=body(init?.body);if(value)publish(value,sourceHeaders);else if(typeof Request!=='undefined'&&input instanceof Request&&!init?.body)try{const pageUrl=location.href;void input.clone().text().then(text=>{if(location.href===pageUrl)publish({kind:'text',text},sourceHeaders);}).catch(()=>{});}catch{}
  }return nativeFetch.apply(this,arguments);};
  const proto=XMLHttpRequest.prototype,nativeOpen=proto.open,nativeSet=proto.setRequestHeader,nativeSend=proto.send,states=new WeakMap();
  proto.open=function(method,url){states.set(this,{method:String(method).toUpperCase(),url,headers:{}});return nativeOpen.apply(this,arguments);};
  proto.setRequestHeader=function(key,value){const state=states.get(this);if(state&&['accept','x-requested-with','content-type'].includes(String(key).toLowerCase()))state.headers[String(key).toLowerCase()]=String(value);return nativeSet.apply(this,arguments);};
  proto.send=function(value){const state=states.get(this);if(!cache.suppressCapture&&state&&matches(state.url,state.method))publish(body(value),state.headers);return nativeSend.apply(this,arguments);};
})();
