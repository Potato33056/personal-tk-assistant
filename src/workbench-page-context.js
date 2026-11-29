// Document functions are serialized by chrome.scripting; keep them self-contained.
export async function readWorkbenchPageContext({expectedUrl, expectedAccountId = '', includeShops = false}) {
  const changed = () => ({error:'执行页面或账号已变化，请核对后重试。',scopeChanged:true,requestNotSent:true});
  if (location.href !== expectedUrl) return changed();
  const source = ['https://www.shein.com.mx','https://shein.com.mx'].includes(location.origin);
  const erp = location.origin === 'https://erp.91miaoshou.com';
  if (!source && !erp) return changed();
  const visible = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const blocked = /\/risk\/challenge|\/captcha|\/login(?:\/|$)/.test(location.pathname) ||
    [...document.querySelectorAll('input[type=password],iframe[src*=captcha]')].some(visible);
  if (blocked) return {href:location.href,connected:false,verification:true,kind:erp?'erp':'source'};
  if (source) return {href:location.href,connected:true,kind:'source'};
  try {
    const response = await fetch('/api/auth/account/getAccountInfo',{credentials:'include',redirect:'error',cache:'no-store'});
    if (!response.ok) return {href:location.href,connected:false,kind:'erp'};
    const data = await response.json();
    if (location.href !== expectedUrl) return changed();
    if (data?.result !== 'success') return {href:location.href,connected:false,kind:'erp'};
    const rawId = data.accountId;
    const accountId = typeof rawId === 'string' ? rawId.trim() : Number.isSafeInteger(rawId) ? String(rawId) : '';
    if (expectedAccountId && expectedAccountId !== accountId) return changed();
    const result = {href:location.href,connected:true,kind:'erp',accountId,shops:[]};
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
        const mx = shop?.site === 'MX' || shop?.siteName === '墨西哥';
        return id && name && mx ? [{id,name,site:'MX'}] : [];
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

export async function readWorkbenchListing({turn = false, previous = '', expectedUrl}) {
  const visible = element => element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible';
  const allowed = () => location.href === expectedUrl && ['https://www.shein.com.mx','https://shein.com.mx'].includes(location.origin);
  const blocked = () => !allowed() || /\/risk\/challenge|\/captcha/.test(location.pathname) ||
    [...document.querySelectorAll('iframe[src*=captcha],input[type=password]')].some(visible);
  const read = () => [...document.querySelectorAll('.bs-product-card')].flatMap(card => {
    const link = card.querySelector('a[href*="-p-"]');
    if (!link) return [];
    const title = card.querySelector('[class*="product-card__title"],.goods-title-link')?.innerText ||
      card.querySelector('img[alt]')?.alt || link.title || '';
    return [{url:link.href,title:title.trim(),text:card.innerText.slice(0,1200)}];
  });
  const blockedResult=()=>!allowed()?{error:'希音选品页面已变化。',scopeChanged:true,requestNotSent:true}:{error:'希音需要登录或安全验证，请在网页处理后重试。',verification:true,requestNotSent:true};
  if (blocked()) return blockedResult();
  const nextButtons = () => [...document.querySelectorAll('.sui-pagination__next')].filter(el =>
    visible(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true' &&
    !/(^|[\s_-])(?:is-)?disabled(?:$|\s)/.test(el.className));
  if (turn) {
    const next = nextButtons();
    if (next.length !== 1) return {cards:[],next:false};
    if (!allowed()) return {error:'希音选品页面已变化。',scopeChanged:true,requestNotSent:true};
    next[0].click();
  }
  const end = Date.now()+11000;
  do {
    if (blocked()) return blockedResult();
    const cards = read();
    if (cards.length && (!turn || cards[0].url !== previous)) return {cards,next:nextButtons().length===1};
    await new Promise(resolve=>setTimeout(resolve,180));
  } while(Date.now()<end);
  return turn ? {cards:[],next:false} : {error:'希音尚未加载可核对的商品卡片。',requestNotSent:true};
}
