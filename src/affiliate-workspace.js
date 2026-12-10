// Source shell: AffiliateWorkspaceDrawer 7uAJb, identity e8Qfo, useDrag 8atRl.
import {nativeDialogCSS} from './native-dialog-style.js';
export const AFFILIATE_AUTO_OPEN_PARAM='jufeng_auto_open';
// Self-contained MAIN reader: args [actualPageUrl, null, true], never an author API.
export function resolveAffiliateWorkspaceIdentity(address,storage=null,requireCurrent=false){
  let url;try{url=new URL(String(address||''));}catch{return null;}
  if(url.protocol!=='https:'||url.username||url.password||url.port)return null;
  if(requireCurrent&&globalThis.location?.href!==url.href)return null;
  const affiliate=/^affiliate(?:[.-][a-z0-9-]+)*\.(?:tiktokshopglobalselling\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktok\.com|tokopedia\.com)$/i;
  const seller=/^seller(?:[.-][a-z0-9-]+)*\.(?:tiktokshopglobalselling\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktok\.com|tokopedia\.com)$/i;
  const sellerAffiliate=seller.test(url.hostname)&&/^\/affiliate(?:\/|$)/i.test(url.pathname);
  if(!affiliate.test(url.hostname)&&!sellerAffiliate)return null;
  const id=value=>/^\d+$/.test(String(value||'').trim())?String(value).trim():'';
  const region=value=>{const normalized=String(value||'').trim().toUpperCase().replace(/^LOCAL-/,'');return normalized==='UK'?'GB':normalized;};
  const identity=(shopId,shopRegion)=>shopId&&shopRegion?{shopId,shopRegion,sellerKey:shopId+shopRegion}:null;
  const explicit=identity(id(url.searchParams.get('shop_id')),region(url.searchParams.get('shop_region')));if(explicit)return explicit;
  const global=url.hostname.toLowerCase()==='affiliate.tiktokshopglobalselling.com'||sellerAffiliate&&/\.(?:tiktokshopglobalselling\.com|tiktokglobalshop\.com)$/i.test(url.hostname);
  if(global||url.searchParams.has('shop_id')||url.searchParams.getAll('shop_region').length>1)return null;
  if(storage===null)try{storage=globalThis.location?.origin===url.origin?globalThis.localStorage:null;}catch{return null;}
  try{
    // Keep a raw long native shop_id intact; never round it through Number.
    const raw=storage?.getItem('ecom_seller_base_account_info')||'null';
    const account=JSON.parse(raw.replace(/("shop_id"\s*:\s*)(\d{16,})(?=\s*[,}])/g,'$1"$2"'))?.value?.data?.shop;
    const shopId=id(account?.shop_id),shopRegion=region(account?.region),requestedRegion=region(url.searchParams.get('shop_region'));
    if(!shopId||!shopRegion||requestedRegion&&requestedRegion!==shopRegion)return null;return identity(shopId,shopRegion);
  }catch{return null;}
}

const styles=nativeDialogCSS+`.affiliate-entry{position:fixed;z-index:2147483500;display:flex;align-items:center;gap:9px;padding:7px 12px 7px 7px;background:var(--surface,#fff);color:var(--ink,#142236);border:1px solid var(--line,#dce3ed);border-radius:9px;box-shadow:0 5px 18px #17273d24;cursor:pointer;touch-action:none;user-select:none;font:600 14px/1.5 "Segoe UI","Microsoft YaHei UI",sans-serif}.affiliate-entry span:first-child{display:grid;place-items:center;width:34px;height:34px;border-radius:7px;background:var(--accent,#1954c9);color:var(--on-accent,#fff);font-size:18px}.affiliate-shell-dialog{position:fixed;inset:0 0 0 auto;box-sizing:border-box;margin:0;padding:0;width:90vw;max-width:90vw;height:100dvh;max-height:100dvh;border:0;background:var(--surface,#fff);color:var(--ink,#142236);box-shadow:-12px 0 38px #0a152733;font:14px/1.5 "Segoe UI","Microsoft YaHei UI",sans-serif}.affiliate-shell-dialog::backdrop{background:#0a152773}.affiliate-shell-dialog header{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:16px 22px;border-bottom:1px solid var(--line,#dce3ed)}.affiliate-shell-dialog h2{display:inline;margin:0;font-size:18px}.affiliate-shell-dialog .affiliate-heading{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.affiliate-shell-dialog .affiliate-region{font-size:12px;color:var(--muted,#53647a)}.affiliate-shell-dialog button{font:inherit;color:inherit;border:1px solid var(--line,#dce3ed);border-radius:8px;background:var(--surface,#fff);padding:7px 10px;cursor:pointer}.affiliate-shell-dialog button:focus-visible,.affiliate-entry:focus-visible{outline:2px solid var(--accent,#1954c9);outline-offset:2px}.affiliate-shell-body{padding:24px;overflow:auto;max-height:calc(100dvh - 75px);box-sizing:border-box}.affiliate-shell-body [role=alert]{padding:16px;border:1px solid var(--line,#dce3ed);border-radius:8px;background:var(--soft,#eef2f7)}.affiliate-shell-body h3{font-size:15px;margin:0 0 8px}.affiliate-shell-body p{margin:0 0 10px}.affiliate-shell-dependency{max-width:68ch;color:var(--muted,#53647a)}`+`.tk-native-dialog.affiliate-shell-dialog{position:fixed;inset:0 0 0 auto;margin:0;width:90vw;max-width:90vw;height:100dvh;max-height:100dvh;border-radius:12px 0 0 12px;background:#fff;color:#172e52}.tk-native-dialog.affiliate-shell-dialog .affiliate-shell-body{min-height:0;max-height:none;flex:1;overflow:auto;background:#fff}.tk-native-dialog.affiliate-shell-dialog .affiliate-region{color:#536d90}.tk-native-dialog.affiliate-shell-dialog .affiliate-shell-body [role=alert]{border-color:#dce5f0;background:#edf2f8}.affiliate-entry{background:#fff;color:#172e52;border-color:#dce5f0}.affiliate-entry span:first-child{background:#285ed1;color:#fff}@media(max-width:540px){.tk-native-dialog.affiliate-shell-dialog{width:90vw;max-width:90vw;border-radius:10px 0 0 10px}.affiliate-shell-dialog .affiliate-heading{gap:6px}.affiliate-shell-dialog .affiliate-heading strong{display:none}.affiliate-shell-dialog .affiliate-heading>span[aria-hidden]{display:none}}`;
export function mountAffiliateWorkspace(host,{readIdentity=async()=>resolveAffiliateWorkspaceIdentity(host.ownerDocument.defaultView.location.href),isCurrent=()=>host.isConnected,onAutoOpenConsumed=()=>{}}={}){
  const root=host.ownerDocument,win=root.defaultView,abort=new AbortController(),signal=abort.signal;
  const guideStyle=root.createElement('style');
  guideStyle.textContent='.core-tooltip.pulse-tr,.core-tooltip[class*="pulse-"]{visibility:hidden!important;pointer-events:none!important}';
  const state={open:false,identity:null,error:''};let disposed=false,poll=null,serial=0,overflow=null,drag=null,moved=false;
  host.innerHTML='<style>'+styles+'</style><button type="button" class="affiliate-entry" data-affiliate-open aria-expanded="false"><span aria-hidden="true">✦</span><span>星轨 | 达人邀约</span></button><dialog class="affiliate-shell-dialog tk-native-dialog" aria-labelledby="affiliate-shell-title"><header class="native-dialog-head"><div class="affiliate-heading"><strong>星轨</strong><span aria-hidden="true">|</span><h2 id="affiliate-shell-title">达人邀约工作台</h2><span class="affiliate-region" data-affiliate-region></span></div><button type="button" data-affiliate-collapse>收起 <span aria-hidden="true">››</span></button></header><div class="affiliate-shell-body native-dialog-body" data-affiliate-body></div></dialog>';
  const entry=host.querySelector('[data-affiliate-open]'),dialog=host.querySelector('dialog'),body=host.querySelector('[data-affiliate-body]');
  const current=()=>!disposed&&isCurrent();
  const position={x:Math.max(0,Math.min(260,(root.documentElement.clientWidth||win.innerWidth)-260)),y:Math.max(0,(root.documentElement.clientHeight||win.innerHeight)-220)};
  const place=()=>{const rectangle=entry.getBoundingClientRect();position.x=Math.max(0,Math.min((root.documentElement.clientWidth||win.innerWidth)-rectangle.width,position.x));position.y=Math.max(0,Math.min((root.documentElement.clientHeight||win.innerHeight)-rectangle.height,position.y));entry.style.left=position.x+'px';entry.style.top=position.y+'px';};
  function paint(){if(!current())return;entry.setAttribute('aria-expanded',String(state.open));host.querySelector('[data-affiliate-region]').textContent=state.identity?.shopRegion||'';body.replaceChildren();
    if(!state.identity){const warning=root.createElement('div');warning.setAttribute('role','alert');const heading=root.createElement('h3');heading.textContent='还没有读到当前 Affiliate 店铺信息';const message=root.createElement('p');message.textContent='请等页面加载完成，或从 Seller Center 的“达人邀约”入口重新打开。';warning.append(heading,message);if(state.error){const detail=root.createElement('p');detail.textContent=state.error;warning.append(detail);}body.append(warning);}
    const dependency=root.createElement('p');dependency.className='affiliate-shell-dependency';dependency.dataset.affiliateDependency='';dependency.textContent='达人邀约工作台的正文来自原作者远程 CRM，需要其账号和授权；个人版暂缓接入。当前已恢复原浮动入口和抽屉，未加载远程达人、邀约或消息数据。';body.append(dependency);
  }
  const watchMissing=()=>{if(!poll)poll=setInterval(()=>{if(current()&&!state.identity)void refresh();},1000);};
  async function refresh(){const request=++serial;try{const identity=await readIdentity();if(!current()||request!==serial)return;state.identity=identity??null;state.error='';if(state.identity&&poll){clearInterval(poll);poll=null;}if(!state.identity)watchMissing();paint();}catch(error){if(!current()||request!==serial)return;state.identity=null;state.error=error.message;watchMissing();paint();}}
  function open(){if(!current())return;state.open=true;paint();if(!dialog.open){overflow=root.documentElement.style.overflow;root.documentElement.style.overflow='hidden';dialog.showModal();root.head.append(guideStyle);}void refresh();}
  function collapse(){state.open=false;if(dialog.open)dialog.close();guideStyle.remove();if(overflow!==null){root.documentElement.style.overflow=overflow;overflow=null;}entry.setAttribute('aria-expanded','false');if(current())entry.focus({preventScroll:true});}
  entry.addEventListener('pointerdown',event=>{if(event.button!==0)return;drag={x:event.clientX,y:event.clientY,position:{...position}};moved=false;entry.setPointerCapture?.(event.pointerId);},{signal});
  entry.addEventListener('pointermove',event=>{if(!drag)return;const dx=event.clientX-drag.x,dy=event.clientY-drag.y;if(Math.abs(dx)>=3||Math.abs(dy)>=3)moved=true;if(moved){position.x=drag.position.x+dx;position.y=drag.position.y+dy;place();}},{signal});
  entry.addEventListener('pointerup',()=>drag=null,{signal});entry.addEventListener('pointercancel',()=>drag=null,{signal});entry.addEventListener('click',()=>{if(moved){moved=false;return;}open();},{signal});
  host.querySelector('[data-affiliate-collapse]').addEventListener('click',collapse,{signal});dialog.addEventListener('cancel',event=>{event.preventDefault();collapse();},{signal});
  dialog.addEventListener('click',event=>{const box=dialog.getBoundingClientRect();if(event.target===dialog&&(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom))collapse();},{signal});
  win.addEventListener('resize',place,{signal});win.addEventListener('storage',event=>{if(event.key==='ecom_seller_base_account_info')void refresh();},{signal});
  place();paint();void refresh();watchMissing();
  const address=new URL(win.location.href);if(address.searchParams.get(AFFILIATE_AUTO_OPEN_PARAM)==='1'){address.searchParams.delete(AFFILIATE_AUTO_OPEN_PARAM);win.history.replaceState(win.history.state,'',address.pathname+address.search+address.hash);onAutoOpenConsumed(address.href);open();}
  return {state,refresh,open,collapse,destroy(){if(disposed)return;collapse();disposed=true;serial++;clearInterval(poll);abort.abort();host.replaceChildren();}};
}
