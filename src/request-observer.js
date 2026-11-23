// MAIN world/document_start. Read-endpoint metadata only; no responses/auth headers.
(() => {
  const marker='__TK_PERSONAL_REQUEST_CONTEXT_V1__';
  if(window[marker]?.installed)return;
  const cache={installed:true,list:null,metrics:null,opportunities:null};
  Object.defineProperty(window,marker,{value:cache,configurable:true});
  const allowedHost=host=>/(^|\.)(tiktok\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktokshopglobalselling\.com|tokopedia\.com)$/.test(host);
  const paths={'/api/v1/product/local/products/list':'list','/api/v2/insights/seller/ttp/product/list':'metrics','/api/v1/product/oc/seller_product_opportunity/seller/lead/list':'opportunities'};
  function info(value){try{const url=new URL(String(value),location.href);const kind=paths[url.pathname];const sellerId=url.searchParams.get('oec_seller_id');
    if(url.protocol!=='https:'||!allowedHost(url.hostname)||!kind||!/^\d+$/.test(sellerId||''))return null;
    return {kind,origin:url.origin,sellerId};
  }catch{return null;}}
  function safeHeader(name,value){
    const key=String(name).toLowerCase();if(key!=='x-tt-oec-region'&&key!=='agw-js-conv')return null;const text=String(value);
    if(key==='x-tt-oec-region'&&/^[a-zA-Z-]{2,12}$/.test(text))return [key,text];
    if(key==='agw-js-conv'&&text==='str')return [key,text];
    return null;
  }
  function remember(meta,headers){
    if(!meta)return;const previous=cache[meta.kind];
    cache[meta.kind]={origin:meta.origin,sellerId:meta.sellerId,headers:{...headers},at:performance.now()};
    if((meta.kind==='list'||meta.kind==='opportunities'&&headers['x-tt-oec-region'])&&(!previous||previous.sellerId!==meta.sellerId||previous.origin!==meta.origin||previous.headers['x-tt-oec-region']!==headers['x-tt-oec-region'])){
      try{window.dispatchEvent(new CustomEvent('tk-personal-seller-context',{detail:JSON.stringify({sellerId:meta.sellerId,origin:meta.origin,region:headers['x-tt-oec-region']||''})}));}catch{}
    }
  }
  try {
    const original=window.fetch;
    window.fetch=function(...args){
      try{
        const input=args[0],init=args[1];const meta=info(typeof input==='string'||input instanceof URL?input:input?.url);
        if(meta){const headers={};const supplied=new Headers(init?.headers??input?.headers);for(const name of ['x-tt-oec-region','agw-js-conv']){const value=supplied.get(name);const safe=value===null?null:safeHeader(name,value);if(safe)headers[safe[0]]=safe[1];}
          if(meta.kind!=='opportunities'||String(init?.method??input?.method??'GET').toUpperCase()==='POST')remember(meta,headers);
        }
      }catch{/* An observation failure must not change the request. */}
      return Reflect.apply(original,this,args);
    };
  }catch{/* A frozen page API can remain unobserved. */}
  try {
    const prototype=XMLHttpRequest.prototype;const originalOpen=prototype.open,originalHeader=prototype.setRequestHeader,originalSend=prototype.send;const requests=new WeakMap();
    prototype.open=function(...args){const result=Reflect.apply(originalOpen,this,args);try{requests.set(this,{meta:info(args[1]),method:String(args[0]).toUpperCase(),headers:{}});}catch{}return result;};
    prototype.setRequestHeader=function(...args){const result=Reflect.apply(originalHeader,this,args);try{const state=requests.get(this);const safe=safeHeader(args[0],args[1]);if(state&&safe)state.headers[safe[0]]=safe[1];}catch{}return result;};
    prototype.send=function(...args){try{const state=requests.get(this);if(state&&(state.meta?.kind!=='opportunities'||state.method==='POST'))remember(state.meta,state.headers);}catch{}return Reflect.apply(originalSend,this,args);};
  }catch{/* Fetch observation still works when XMLHttpRequest is frozen. */}
})();
