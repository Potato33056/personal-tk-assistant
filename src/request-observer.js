// MAIN world/document_start. Read-endpoint metadata only; no responses/auth headers.
(() => {
  const marker='__TK_PERSONAL_REQUEST_CONTEXT_V1__';
  if(window[marker]?.installed)return;
  const cache={installed:true,list:null,metrics:null,opportunities:null,rankings:null,videos:null,fastMossVideos:null};
  let captureOrder=0;const lastCaptured={};
  Object.defineProperty(window,marker,{value:cache,configurable:true});
  const allowedHost=host=>/(^|\.)(tiktok\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktokshopglobalselling\.com|tokopedia\.com)$/.test(host);
  const paths={'/api/v1/product/local/products/list':'list','/api/v2/insights/seller/ttp/product/list':'metrics','/api/v1/product/oc/seller_product_opportunity/seller/lead/list':'opportunities'};
  const rankingPrefix='/api/v1/pop/product_growth/top_selling/product/';
  const videoPaths=['/api/v1/seller/livecenter/video_feed/list','/api/v1/pop/content/script_skill/list','/api/v1/seller/video_center/benchmark_account/list'];
  function info(value){try{const url=new URL(String(value),location.href);let kind=paths[url.pathname];const sellerId=url.searchParams.get('oec_seller_id');
    if(url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&['www.fastmoss.com','fastmoss.com'].includes(url.hostname)&&['www.fastmoss.com','fastmoss.com'].includes(location.hostname||new URL(location.href).hostname)&&location.pathname.includes('/e-commerce/hotvideo')&&url.pathname==='/api/video/hotGoodsVideoGroupByProduct')return {kind:'fastMossVideos',origin:url.origin,url:url.href,pageUrl:location.href,order:++captureOrder,capturedAt:Date.now()};
    if(!kind&&location.pathname.includes('compass/marketing/product-rankings')&&url.pathname.startsWith(rankingPrefix)&&/^[a-z0-9_]+$/i.test(url.pathname.slice(rankingPrefix.length).replace(/\/+$/,'')))kind='rankings';
    if(!kind&&location.pathname.includes('shoppable-videos/inspiration')&&videoPaths.includes(url.pathname))kind='videos';
    if(url.protocol!=='https:'||url.port||url.username||url.password||!allowedHost(url.hostname)||!kind||!['rankings','videos'].includes(kind)&&!/^\d+$/.test(sellerId||''))return null;
    return {kind,origin:url.origin,sellerId:/^\d+$/.test(sellerId||'')?sellerId:'',url:url.href,pageUrl:location.href,order:++captureOrder,capturedAt:Date.now()};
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
  function rememberRead(meta,method,body,headers){
    if(location.href!==meta.pageUrl||meta.order<(lastCaptured[meta.kind]||0)||meta.kind==='rankings'&&cache.suppressRankingCapture||['videos','fastMossVideos'].includes(meta.kind)&&cache.suppressVideoCapture)return;
    if(meta.kind==='fastMossVideos'){
      if(method!=='GET')return;lastCaptured[meta.kind]=meta.order;cache.fastMossVideos={url:meta.url,method,headers:{...headers},capturedAt:meta.capturedAt,pageUrl:meta.pageUrl,origin:meta.origin};
      try{window.dispatchEvent(new CustomEvent('tk-personal-fastmoss-video-context',{detail:JSON.stringify({at:meta.capturedAt})}));}catch{}return;
    }
    const feed=meta.url.includes('/api/v1/seller/livecenter/video_feed/list');
    if(meta.kind==='rankings'||feed){if(method!=='POST')return;}
    else if(!['GET','POST'].includes(method))return;
    let bodyText='';
    if(method==='POST'){
      if(typeof body!=='string'||!body)return;
      try{const parsed=JSON.parse(body);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return;}catch{return;}
      bodyText=body;
    }
    const url=new URL(meta.url);for(const key of ['msToken','X-Bogus','X-Gnarly','X-Tts-Oec-Bsid'])url.searchParams.delete(key);
    const previous=cache[meta.kind],region=headers['x-tt-oec-region']||'';
    lastCaptured[meta.kind]=meta.order;cache[meta.kind]={url:url.href,method,bodyText,capturedAt:meta.capturedAt,pageUrl:meta.pageUrl,origin:meta.origin,sellerId:meta.sellerId,region};
    if(meta.sellerId&&(!previous||previous.sellerId!==meta.sellerId||previous.origin!==meta.origin||previous.region!==region)){
      try{window.dispatchEvent(new CustomEvent('tk-personal-seller-context',{detail:JSON.stringify({sellerId:meta.sellerId,origin:meta.origin,region})}));}catch{}
    }
    try{window.dispatchEvent(new CustomEvent(meta.kind==='videos'?'tk-personal-video-context':'tk-personal-ranking-context',{detail:JSON.stringify({at:Date.now()})}));}catch{}
  }
  try {
    const original=window.fetch;
    window.fetch=function(...args){
      try{
        const input=args[0],init=args[1];const meta=info(typeof input==='string'||input instanceof URL?input:input?.url);
        if(meta){const headers={};const supplied=new Headers(init?.headers??input?.headers);for(const name of meta.kind==='fastMossVideos'?['accept','accept-language','fm-sign','lang','region','source']:['x-tt-oec-region','agw-js-conv']){const value=supplied.get(name);const safe=value===null?null:meta.kind==='fastMossVideos'?[name,value]:safeHeader(name,value);if(safe)headers[safe[0]]=safe[1];}
          const method=String(init?.method??input?.method??'GET').toUpperCase();
          if(['rankings','videos','fastMossVideos'].includes(meta.kind)){
            if(init?.body!==undefined||method==='GET')rememberRead(meta,method,init?.body,headers);
            else if(typeof Request!=='undefined'&&input instanceof Request){try{void input.clone().text().then(body=>rememberRead(meta,method,body,headers)).catch(()=>{});}catch{}}
          }else if(meta.kind!=='opportunities'||method==='POST')remember(meta,headers);
        }
      }catch{/* An observation failure must not change the request. */}
      return Reflect.apply(original,this,args);
    };
  }catch{/* A frozen page API can remain unobserved. */}
  try {
    const prototype=XMLHttpRequest.prototype;const originalOpen=prototype.open,originalHeader=prototype.setRequestHeader,originalSend=prototype.send;const requests=new WeakMap();
    prototype.open=function(...args){const result=Reflect.apply(originalOpen,this,args);try{requests.set(this,{meta:info(args[1]),method:String(args[0]).toUpperCase(),headers:{}});}catch{}return result;};
    prototype.setRequestHeader=function(...args){const result=Reflect.apply(originalHeader,this,args);try{const state=requests.get(this),name=String(args[0]).toLowerCase();const safe=state?.meta?.kind==='fastMossVideos'?['accept','accept-language','fm-sign','lang','region','source'].includes(name)?[name,String(args[1])]:null:safeHeader(args[0],args[1]);if(state&&safe)state.headers[safe[0]]=safe[1];}catch{}return result;};
    prototype.send=function(...args){try{const state=requests.get(this);if(['rankings','videos','fastMossVideos'].includes(state?.meta?.kind))rememberRead(state.meta,state.method,args[0],state.headers);else if(state&&(state.meta?.kind!=='opportunities'||state.method==='POST'))remember(state.meta,state.headers);}catch{}return Reflect.apply(originalSend,this,args);};
  }catch{/* Fetch observation still works when XMLHttpRequest is frozen. */}
})();
