// MAIN world, public creator page only. Observe the four source list/detail paths; never issue requests.
((global)=>{
  function installCreatorHookInPage(){
    const creator=()=>{try{return /(^|\.)tiktok\.com$/.test(location.hostname)?decodeURIComponent(/^\/@([^/?#]+)(?:\/video\/[^/?#]+\/?)?$/.exec(location.pathname)?.[1]||''):'';}catch{return '';}};
    if(!creator())return false;
    const marker='__TK_PERSONAL_CREATOR_CAPTURE_V1__';if(window[marker]?.installed)return true;
    const cache={installed:true,creatorId:creator(),items:{},capturedAt:null,last:null};Object.defineProperty(window,marker,{value:cache,configurable:true});
    function info(input){try{const address=typeof input==='string'?input:input?.url||String(input),url=new URL(address,location.href),id=creator();
      if(!id||url.origin!==location.origin||!/^\/api\/(?:post\/item_list(?:\/v1)?|creator\/item_list|item\/detail)\/?$/.test(url.pathname))return null;
      const type=url.searchParams.get('post_item_list_request_type'),order=type==='1'?'Popular':type==='2'||['2','LoadPrevious'].includes(url.searchParams.get('type'))?'Oldest':'Latest';
      return {creatorId:id,pageUrl:location.href,eventName:url.pathname.startsWith('/api/item/detail')?'userVideoDetail':'userVideoList',order};
    }catch{return null;}}
    function remember(meta,payload){
      if(!meta||creator()!==meta.creatorId||!payload||typeof payload!=='object')return;
      const detail=payload.itemInfo?.itemStruct||payload.item_info?.item_struct||payload.data?.itemInfo?.itemStruct||payload.data?.item_info?.item_struct;
      const rows=payload.itemList||payload.item_list||payload.user_list||(detail?[detail]:null)||payload.data?.itemList||payload.data?.item_list||(Array.isArray(payload.data)?payload.data.map(item=>item?.item||item):[])||[];
      if(!Array.isArray(rows)||!rows.some(item=>item?.id||item?.video?.id))return;
      if(cache.creatorId!==meta.creatorId){cache.creatorId=meta.creatorId;cache.items={};}
      const items=rows.filter(item=>item?.id||item?.video?.id);
      for(const item of items)cache.items[String(item.id||item.video.id)]={item,order:meta.order};
      const event={__from:'tk-personal-creator-hook',creatorId:meta.creatorId,eventName:meta.eventName,detail:{itemList:items,hasMore:!!(payload.hasMore??payload.has_more),tkOrder:meta.order}};
      cache.capturedAt=Date.now();cache.last={eventName:meta.eventName,order:meta.order,count:items.length,hasMore:event.detail.hasMore};
      try{window.postMessage(event,location.origin);}catch{}
    }
    try{const native=window.fetch;window.fetch=function(...args){const meta=info(args[0]),promise=Reflect.apply(native,this,args);
      if(meta)void promise.then(response=>{try{if(response.ok&&(response.headers.get('content-type')||'').includes('application/json'))void response.clone().json().then(payload=>setTimeout(()=>remember(meta,payload),200),()=>{});}catch{}},()=>{});return promise;
    };}catch{}
    try{const proto=XMLHttpRequest.prototype,open=proto.open,send=proto.send,requests=new WeakMap();
      proto.open=function(...args){const previous=requests.get(this);if(previous?.listener)this.removeEventListener('loadend',previous.listener);const result=Reflect.apply(open,this,args);requests.set(this,{meta:info(args[1])});return result;};
      proto.send=function(...args){const state=requests.get(this);if(state?.meta){state.listener=()=>{if(requests.get(this)!==state)return;try{if(this.status>=200&&this.status<300)remember(state.meta,this.responseType==='json'?this.response:JSON.parse(this.responseText));}catch{}};this.addEventListener('loadend',state.listener,{once:true});}return Reflect.apply(send,this,args);};
    }catch{}
    return true;
  }
  global.TKCreatorHook={installCreatorHookInPage};
  if(typeof window!=='undefined'&&typeof location!=='undefined')installCreatorHookInPage();
})(globalThis);
