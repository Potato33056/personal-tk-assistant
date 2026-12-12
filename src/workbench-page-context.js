// Document functions are serialized by chrome.scripting; keep them self-contained.
export const sourceChallengeSelector = [
  'iframe[src*="captcha" i]', 'iframe[src*="challenges.cloudflare.com"]', '#challenge-running',
  '#challenge-stage', '#cf-challenge-running', '#cf-turnstile', '.cf-turnstile', '.shein-captcha-container', '#geetest_holder',
  '.geetest_popup_wrap', '.verify-sub-title', '[role="dialog"] [class*="captcha" i]', '[role="dialog"][class*="login" i]', 'input[type=password]'
].join(',');

export async function readWorkbenchPageContext({expectedUrl, expectedAccountId = '', includeShops = false, challengeSelector = 'input[type=password],iframe[src*=captcha]', checkSourceReady = false}) {
  const changed = () => ({error:'执行页面或账号已变化，请核对后重试。',scopeChanged:true,requestNotSent:true});
  const source = ['https://www.shein.com.mx','https://shein.com.mx'].includes(location.origin);
  const erp = location.origin === 'https://erp.91miaoshou.com';
  if (!source && !erp) return changed();
  if (location.href !== expectedUrl) {
    if (!source || !URL.canParse(expectedUrl)) return changed();
    const sid=location.pathname.match(/-p-(\d{1,20})\.html$/)?.[1],expected=new URL(expectedUrl);
    if (!sid || expected.origin!==location.origin || expected.pathname.match(/-p-(\d{1,20})\.html$/)?.[1]!==sid) return changed();
  }
  const visible = el => {
    if (!el.getClientRects().length || getComputedStyle(el).visibility !== 'visible') return false;
    for (let node = el; node; node = node.parentElement) {
      if (node.hidden || node.getAttribute('aria-hidden') === 'true' || getComputedStyle(node).opacity === '0') return false;
    }
    return true;
  };
  const blocked = /\/risk\/challenge|\/captcha|\/(?:user\/auth|login)(?:\/|$)/i.test(location.pathname) ||
    [...document.querySelectorAll(source ? challengeSelector : 'input[type=password],iframe[src*=captcha]')].some(visible);
  if (blocked) return {href:location.href,connected:false,verification:true,kind:erp?'erp':'source'};
  if (source) {
    const result={href:location.href,connected:true,kind:'source',readyState:document.readyState};
    if (checkSourceReady) {
      const product=/(?:-p-|\/p-p-)\d{1,20}\.html$/.test(location.pathname);
      result.sourceReady=product
        ? [...document.querySelectorAll('.product-intro__head-name,[data-testid=product-title],h1')].some(el=>visible(el)&&el.textContent.trim())
        : [...document.querySelectorAll('.bs-product-card a[href*="-p-"]')].some(visible);
    }
    return result;
  }
  try {
    const response = await fetch('/api/auth/account/getAccountInfo',{credentials:'include',redirect:'error',cache:'no-store'});
    if (!response.ok) return {href:location.href,connected:false,kind:'erp'};
    const data = await response.json();
    if (location.href !== expectedUrl) return changed();
    if (data?.result !== 'success') return {href:location.href,connected:false,kind:'erp'};
    const rawId = data.accountId;
    const accountId = typeof rawId === 'string' ? rawId.trim() : Number.isSafeInteger(rawId) ? String(rawId) : '';
    if (expectedAccountId && expectedAccountId !== accountId) return changed();
    const result = {href:location.href,connected:true,kind:'erp',accountId,shops:[],readyState:document.readyState};
    if (includeShops && accountId) {
      const response = await fetch('/api/platform/tiktok/move/collect_box/getAccountShopList',{
        method:'POST',body:'',headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8'},
        credentials:'include',redirect:'error',cache:'no-store'});
      if (!response.ok) return {...result,message:'妙手店铺列表暂不可读取，请稍后刷新。'};
      const raw = await response.json(), value = raw?.data ?? raw, list = value?.shopList ?? value;
      if (!Array.isArray(list)) return {...result,message:'妙手店铺列表格式尚未就绪。'};
      result.shops = list.flatMap(shop => {
        const rawId = shop?.shopId;
        const id = typeof rawId === 'string' ? rawId.trim() : Number.isSafeInteger(rawId) ? String(rawId) : '';
        const name = typeof shop?.platformShopName === 'string' ? shop.platformShopName.trim() : '';
        const nick = typeof shop?.shopNick === 'string' ? shop.shopNick.trim() : '';
        const mx = shop?.site === 'MX' || shop?.siteName === '墨西哥';
        return id && (name||nick) && mx ? [{id,name:name||nick,nick,label:nick||name,site:'MX'}] : [];
      });
      // Re-check the account after the independently awaited shop request.
      const again = await fetch('/api/auth/account/getAccountInfo',{credentials:'include',redirect:'error',cache:'no-store'});
      const current = again.ok ? await again.json() : null;
      if (String(current?.accountId ?? '') !== accountId || current?.result !== 'success') return changed();
    }
    return location.href === expectedUrl ? result : changed();
  } catch {
    return {href:location.href,connected:false,kind:'erp',message:'妙手登录状态读取失败，请检查已登录页面。'};
  }
}

export async function readWorkbenchListing({turn = false, previous = '', expectedUrl, observation = false, requireControls = false, challengeSelector = 'iframe[src*=captcha],input[type=password]'}) {
  const visible = element => element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible';
  const allowed = () => location.href === expectedUrl && ['https://www.shein.com.mx','https://shein.com.mx'].includes(location.origin);
  const blocked = () => !allowed() || /\/risk\/challenge|\/captcha|\/(?:user\/auth|login)(?:\/|$)/i.test(location.pathname) ||
    [...document.querySelectorAll(challengeSelector)].some(el => {
      if (!visible(el)) return false;
      for (let node = el; node; node = node.parentElement) {
        if (node.hidden || node.getAttribute('aria-hidden') === 'true' || getComputedStyle(node).opacity === '0') return false;
      }
      return true;
    });
  let mounting=false;
  const read = () => [...document.querySelectorAll('.bs-product-card')].flatMap(card => {
    const link = card.querySelector('a[href*="-p-"]');
    if (!link) return [];
    if(requireControls&&card.querySelectorAll('.earth-wxt-collect-status').length!==1)mounting=true;
    const title = card.querySelector('[class*="product-card__title"],.goods-title-link')?.innerText ||
      card.querySelector('img[alt]')?.alt || link.title || '';
    const collected = Boolean(card.querySelector('.earth-wxt-collect-status.is-collected'));
    return [{url:link.href,title:title.trim(),collected}];
  });
  const signature = cards => cards.map(card=>{
    try{return new URL(card.url).pathname.match(/-p-(\d{1,20})\.html$/)?.[1]||'-';}catch{return '-';}
  }).join(',');
  const blockedResult=()=>!allowed()?{error:'希音选品页面已变化。',scopeChanged:true,requestNotSent:true}:{error:'希音需要登录或安全验证，请在网页处理后重试。',verification:true,requestNotSent:true};
  if (blocked()) return blockedResult();
  const nextButtons = () => [...document.querySelectorAll('.sui-pagination__next')].filter(el =>
    visible(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true' &&
    !/(^|[\s_-])(?:is-)?disabled(?:$|\s)/.test(el.className));
  if (turn) {
    const next = nextButtons();
    if (next.length !== 1 || !previous || signature(read()) !== previous) return {error:'希音下一页按钮或商品列表已变化，请重新核对选款。',scopeChanged:true,requestNotSent:true};
    // Return the click authorization before a full navigation destroys this document.
    setTimeout(() => {
      const [current,...others]=nextButtons();
      if(!blocked()&&next[0].isConnected&&current===next[0]&&!others.length&&signature(read())===previous){
        globalThis.__tkWorkbenchLastPageTurn=previous;
        next[0].click();
      }
    }, 0);
    return {scheduled:true};
  }
  const end = Date.now()+(requireControls?35000:11000);
  do {
    if (blocked()) return blockedResult();
    mounting=false;
    const cards = read();
    const key=signature(cards);
    // SHEIN appends cards well past DOMContentLoaded. Do not freeze a partial
    // list (or its pagination controls) before Miaoshou has mounted.
    if (cards.length && key !== previous && !mounting) {
      const count = nextButtons().length;
      return count > 1 ? {error:'希音出现多个下一页按钮，请核对选款页面。',requestNotSent:true} :
        {cards,signature:key,next:count===1,clicked:!!previous&&globalThis.__tkWorkbenchLastPageTurn===previous};
    }
    if (!cards.length && !previous && [...document.querySelectorAll('.sui-empty,.bs-product-list__empty')]
      .some(el=>visible(el)&&/no (?:se (?:han )?encontr|hay (?:productos|resultados))|no (?:products|results)/i.test(el.innerText)))
      return {cards:[],signature:'',next:false};
    if (observation) return {waiting:true,mounting,empty:!cards.length&&!nextButtons().length};
    await new Promise(resolve=>setTimeout(resolve,180));
  } while(Date.now()<end);
  if(mounting)return {error:'妙手查重控件尚未加载完整，请检查插件后继续。',code:'WORKBENCH_LISTING_UNCHECKED',requestNotSent:true};
  return {error:'希音尚未加载可核对的商品卡片。',requestNotSent:true};
}

// Executes in the isolated listing document. The extension batches hover checks
// itself. Observe only these checks; never call its endpoint or a collect button.
export async function checkWorkbenchListingBadges({expectedUrl,items,challengeSelector='iframe[src*=captcha],input[type=password]'}) {
  const fail=(error,extra={})=>({error,code:'WORKBENCH_LISTING_UNCHECKED',requestNotSent:true,...extra});
  const origins=['https://www.shein.com.mx','https://shein.com.mx'];
  const sourceId=href=>{
    try{
      const u=new URL(href);
      if(origins.includes(u.origin)&&!u.username&&!u.password)return u.pathname.match(/-p-(\d{1,20})\.html$/)?.[1];
    }catch{}
  };
  const scope=()=>{
    if(location.href!==expectedUrl||!origins.includes(location.origin))
      return fail('希音选款页已变化，请重新核对。',{scopeChanged:true});
    if(/\/risk\/challenge|\/captcha|\/(?:user\/auth|login)(?:\/|$)/i.test(location.pathname)||
       [...document.querySelectorAll(challengeSelector)].some(el=>{
         if(!el.getClientRects().length||getComputedStyle(el).visibility!=='visible')return false;
         for(let p=el;p;p=p.parentElement)if(p.hidden||p.getAttribute('aria-hidden')==='true'||getComputedStyle(p).opacity==='0')return false;
         return true;
       }))return fail('希音需要登录或安全验证。',{verification:true});
  };
  const ids=Array.isArray(items)?items.map(item=>item?.sid):[];
  if(!ids.length||ids.length>12||new Set(ids).size!==ids.length||ids.some(id=>!/^\d{1,20}$/.test(id)))return fail('妙手查重缺少有效货源。');
  const cardId=card=>sourceId(card.querySelector('a[href*="-p-"]')?.href);
  const marked=status=>status.classList.contains('is-collected');
  const mounted=new Map(),deadline=Date.now()+30000;
  while(true){
    const error=scope();if(error)return error;
    mounted.clear();
    for(const card of document.querySelectorAll('.bs-product-card')){
      const sid=cardId(card);
      if(!ids.includes(sid))continue;
      const nodes=card.querySelectorAll('.earth-wxt-collect-status');
      if(nodes.length!==1)continue;
      const status=nodes[0];
      if(!mounted.has(sid)||marked(status))mounted.set(sid,{card,status});
    }
    if(mounted.size===ids.length)break;
    if(Date.now()>=deadline)return fail('未找到全部商品对应的妙手查重控件，请核对榜单后继续。');
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  const expected=new Map(),requests=new Map();
  const validRow=row=>row?.source==='shein'&&row.site==='mx'&&typeof row.itemId==='string'&&sourceId(row.itemUrl)===row.itemId;
  for(const [sid,{status}] of mounted)if(marked(status))expected.set(sid,true);
  return new Promise(resolve=>{
    let timer,finished=false;
    const observer=new MutationObserver(check);
    const end=Date.now()+12000;
    function finish(value){
      if(finished)return;
      finished=true;
      clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener('message',receive);
      resolve(value);
    }
    function check(){
      if(finished)return;
      clearTimeout(timer);
      const error=scope();if(error)return finish(error);
      const cards=[];
      for(const sid of ids){
        const {card,status}=mounted.get(sid);
        const current=card.querySelectorAll('.earth-wxt-collect-status');
        if(!card.isConnected||!status.isConnected||cardId(card)!==sid||current.length!==1||current[0]!==status)
          return finish(fail('查重期间商品卡片发生变化，请重新核对。',{scopeChanged:true}));
        const collected=marked(status);
        if(expected.get(sid)===collected)cards.push({sid,collected});
      }
      if(cards.length===ids.length)return finish({cards});
      if(Date.now()>=end)return finish(fail('妙手查重回执或已采集标记未确认，请检查插件后继续。'));
      timer=setTimeout(check,200);
    }
    function receive(event){
      if(event.source!==window||event.origin!==location.origin)return;
      const {type,message}=event.data||{};
      const uuid=message?.uuid;
      if(message?.['__$$__MESSAGE__$$__']!==true||message.key!=='plwFetch'||typeof uuid!=='string'||!/^[\w-]{1,64}$/.test(uuid))return;
      if(type==='__$$earth_browser_extension$$__service_request_key__'){
        const params=message.data?.params?.[0],list=params?.data?.sourceInfoList;
        if(params?.method!=='POST'||params.url!=='https://erp.91miaoshou.com/api/open/niu/batch_check_item_has_fetch'||!Array.isArray(list))return;
        const covered=list.filter(row=>validRow(row)&&mounted.has(row.itemId)&&!expected.has(row.itemId)).map(row=>row.itemId);
        if(covered.length)requests.set(uuid,covered);
      }else if(type==='__$$earth_browser_extension$$__service_response_key__'&&requests.has(uuid)){
        const result=message.response?.result,list=result?.sourceInfoList;
        if(message.response?.error||result?.result!=='success'||!Array.isArray(list))return finish(fail('妙手商品查重失败，请检查登录状态后继续。'));
        for(const sid of requests.get(uuid)){
          const rows=list.filter(row=>row?.itemId===sid);
          if(rows.length!==1||!validRow(rows[0])||![0,1].includes(rows[0].hasFetch))return finish(fail('妙手查重回执与货源不一致，请重新核对。'));
          expected.set(sid,rows[0].hasFetch===1);
        }
        requests.delete(uuid);
        // A response arrives before the corresponding class mutation.
        clearTimeout(timer);
        timer=setTimeout(check,0);
      }
    }
    window.addEventListener('message',receive);
    for(const [sid,{card,status}] of mounted){
      observer.observe(status,{attributes:true,attributeFilter:['class']});
      if(!expected.has(sid))card.dispatchEvent(new MouseEvent('mouseenter',{view:window,bubbles:false}));
    }
    check();
  });
}

// Read the same unpublished rows shown by the native TikTok box. Return only
// identifiers and the requested records across the isolated-world boundary.
export async function readWorkbenchNativePage({pageNo,items,expectedUrl,box='tiktok',status='notPublished',captureSourceIds=false}) {
  const common=box==='common',route=common?'/common_collect_box/items':'/tiktok/collect_box/items';
  if(location.href!==expectedUrl||expectedUrl!=='https://erp.91miaoshou.com'+route||
    !(common?['noClaimed','claimed','collectFail']:['notPublished','published']).includes(status))
    return {error:'原生商品核对页已切换。',scopeChanged:true,requestNotSent:true};
  const query={pageNo:String(pageNo),pageSize:'1000'};
  const body=common?{...query,'filter[tabPaneName]':status}:{...query,claimPublishShopStatus:'published',titleType:'multi',
    remarkType:'multi',status,filterCidSite:'TIKTOKGLOBAL'};
  const response=await fetch(common?'/api/move/common_collect_box/searchDetailList':'/api/platform/tiktok/move/collect_box/searchCollectBoxDetail',{
    method:'POST',credentials:'include',redirect:'error',cache:'no-store',
    headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8'},
    body:new URLSearchParams(body).toString()
  });
  if(!response.ok)return {error:'无法读取妙手 TikTok 待发布记录。',verification:[401,403].includes(response.status),requestNotSent:true};
  // This function is injected into an isolated document. Preserve the original
  // JSON integer token before converting native product/shop/source IDs to strings.
  const raw=JSON.parse(await response.text(),(_key,value,context)=>
    typeof value==='number'&&!Number.isSafeInteger(value)&&/^-?\d+$/.test(context?.source||'')?context.source:value);
  const outer=raw?.data??raw,data=outer?.data??outer,count=outer?.total??data?.total;
  if(location.href!==expectedUrl||raw?.result&&raw.result!=='success'||outer?.result&&outer.result!=='success'||
     !Array.isArray(data?.detailList)||count==null||count===''||!Number.isSafeInteger(Number(count))||Number(count)<0)
    return {error:'妙手没有返回可核对的原生商品列表及总数。',requestNotSent:true};
  const ids=[],matches=[],sourceIds=new Set();
  const identity=value=>typeof value==='string'?value.trim():Number.isSafeInteger(value)?String(value):'';
  for(const row of data.detailList){
    const id=identity(common?row?.commonCollectBoxDetailId:row?.collectBoxDetailId);
    if(!/^\d{1,20}$/.test(id))return {error:'妙手列表返回的商品 ID 无法精确核对。',requestNotSent:true};
    ids.push(id);
    let sid='',sourceUrl='';
    try{
      const url=new URL(row.sourceItemUrl);
      if(['https://www.shein.com.mx','https://shein.com.mx'].includes(url.origin)&&!url.username&&!url.password){
        sid=url.pathname.match(/-p-(\d{1,20})\.html$/)?.[1]||'';
        url.search='';url.hash='';sourceUrl=sid?url.href:'';
      }
    }catch{}
    const listedSourceId=identity(row.sourceItemId);
    if(captureSourceIds){
      if(sid)sourceIds.add(sid);
      if(/^\d{1,20}$/.test(listedSourceId))sourceIds.add(listedSourceId);
    }
    if(!items.some(item=>item.id===id||item.sid===sid||item.sid===listedSourceId))continue;
    if(row.sourceItemId!=null&&listedSourceId!==sid)return {error:'妙手商品的货源 ID 与来源链接不一致。',scopeChanged:true,requestNotSent:true};
    const shops=Array.isArray(row.collectBoxDetailShopList)?row.collectBoxDetailShopList:[],
      scopes=shops.map(shop=>({shopId:identity(shop?.shopId),site:String(shop?.site||'').toUpperCase(),
        shopName:String(shop?.shopName||shop?.platformShopName||'').trim()}));
    if(!shops.length&&row.editModel!=='shop')scopes.push({shopId:'',shopName:'',site:String(row.site||'TIKTOKGLOBAL').toUpperCase()});
    if(common&&status==='claimed'&&!Array.isArray(row.platformList))return {error:'认领记录未返回可核对的平台。',requestNotSent:true};
    const recordAt=typeof row.gmtCreate==='string'?row.gmtCreate.trim().slice(0,40):'';
    matches.push({id,sid,sourceUrl,scopes,...(recordAt?{recordAt}:{}),tiktok:common&&status==='claimed'&&row.platformList.some(value=>String(value).toLowerCase()==='tiktok'),
      title:typeof row.title==='string'?row.title.trim().slice(0,400):'',
      image:typeof row.listThumbnail==='string'?row.listThumbnail:''});
  }
  return {total:Number(count),ids,matches,...(captureSourceIds?{sourceIds:[...sourceIds]}:{})};
}
