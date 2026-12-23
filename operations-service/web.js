import {pages, pageUrl, pathFor, readView, websiteScope, shelfTargets, shelfConfirmed,restrictedPages} from './web-filters.js';
import {renderWebsite,customerCell,list} from './web-dashboard.js';
import {nextOverviewChange,overview,customerClock,customerReminder,watchCustomerUnread} from './web-overview.js';
import {downloadCsv} from './web-csv.js';
import {mountRowSelection} from './web-export.js';
import {confirmShelf, editShopRemark, handleDetails, openDialog} from './web-details.js';
import {financeAction,quoteCurrencies} from './web-finance.js';
import {markConfirmed,markRequest} from './web-money.js';
import {demoShops} from './web-demo.js';
import {demoCatalog} from './web-product-demo.js';
import {catalogView,penaltyProductsFor} from './web-product-model.js';
import {productAction} from './web-products.js';
import {mountSelection} from './web-selection.js';
import {mountPublishing} from './web-publishing.js';
import {mountLocalPreview} from './web-video-editor.js';
import {mountAdvertising} from './web-advertising.js';
import {mountRules} from './web-rules.js';
import {mountCenters} from './web-bc.js';
import {createUiAppearance} from './ui-appearance.js';
import {demoExportGuide,installShell} from './web-shell.js';
import {mountGlobe} from './web-intro.js';
import {installTableTools} from './web-table.js';

const host = document.querySelector('#workspace');
const shell = installShell(document.querySelector('main.operations'));
installTableTools(host);
const status = document.querySelector('#status');
const login = document.querySelector('#login');
const loginError = document.querySelector('#login-error');
const session = document.querySelector('#session');
const retry = document.querySelector('#retry');
const healthGuide = document.querySelector('#health-guide');
const healthButton = healthGuide.querySelector('[data-action="enable-health"]');
const pluginLogin = document.querySelector('#plugin-login');
const pluginButton = pluginLogin.querySelector('[data-action="plugin-login"]');
const pluginSite = document.querySelector('meta[name="xinggui-plugin-site"]')?.content;
const pluginStatus = document.querySelector('#plugin-login-status');
let data, scope, examples, busy = false;
let quoteTimer;
let overviewTimer;
let stopCustomer;
let storeDetails=false;
let healthMore;
let csvDownload;
let publishingState={};
let adState={};
let targets, shelfBlocked = false, markBlocked = false, remarkBlocked = false;
// Keep only the latest local selection draft. History gets an opaque entry
// identifier, never a keyword, a shop name or the selected categories.
let selectionDraft;
let navigationSession = 0;

const fromPlugin = () => location.pathname === '/' && location.search === '?auth=login&from=tk-plugin' && !location.hash;
let pluginTimeout;
function showPluginState(state) {
  clearTimeout(pluginTimeout);
  pluginLogin.hidden = !state;
  pluginButton.hidden = state !== 'ready';
  pluginStatus.dataset.state = state;
  pluginStatus.textContent = ({
    ready: '使用当前网页账号登录此浏览器中的星轨插件。',
    pending: '正在等待星轨插件确认登录…',
    success: '星轨插件已登录。',
    error: '未确认插件登录。请回到星轨插件查看登录状态，如未登录，请从插件重新发起。'
  })[state] || '';
}

// The ready marker only controls the UI. The extension verifies the grant and document.
const pluginReady = () => fromPlugin() && document.documentElement.dataset.xingguiLoginReady === '1';
function onPluginReady() {
  if (!pluginReady() || session.hidden) return;
  if (pluginStatus.dataset.state === 'pending') document.dispatchEvent(new Event('xinggui:website-login'));
  else if (pluginLogin.hidden) showPluginState('ready');
}
function notifyPlugin() {
  if (!fromPlugin() || session.hidden) return;
  showPluginState('pending');
  pluginTimeout = setTimeout(() => showPluginState('error'), 30_000);
  onPluginReady();
}
if (fromPlugin()) {
  document.addEventListener('xinggui:login-ready', onPluginReady);
  login.querySelector('small').textContent = '登录后，此浏览器中的星轨插件将尝试使用同一账号登录。退出网页不影响插件同步。';
  pluginButton.addEventListener('click', () => {
    if (!busy && pluginStatus.dataset.state === 'ready') notifyPlugin();
  });
  for (const [event, state] of [['xinggui:login-ok', 'success'], ['xinggui:login-error', 'error']]) {
    document.addEventListener(event, () => {
      if (pluginStatus.dataset.state === 'pending') showPluginState(state);
    });
  }
}

if (createUiAppearance) {
  const controls = document.querySelector('#appearance');
  const warning = document.querySelector('#appearance-error');
  const sync = state => {
    for (const select of controls.querySelectorAll('select')) {
      select.value = state[select.name];
      select.title = (select.name==='theme'?'主题':'密度')+' · '+select.selectedOptions[0]?.textContent;
    }
  };
  const appearance = createUiAppearance({
    root: document.documentElement, onChange: sync,
    onError: (_, action) => {
      warning.textContent = action === 'save' ? '外观未保存，已恢复原设置。' : '无法读取外观设置，已使用默认外观。';
    }
  });
  appearance.ready.then(state => {sync(state); controls.hidden = false;});
  controls.addEventListener('change', ({target}) => {
    warning.textContent = '';
    void appearance.set({[target.name]: target.value});
  });
}

async function request(route, input, sampleAdRevision) {
  let result, value;
  try {
    const options = input === undefined ? {} : {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(input)
    };
    if(route==='overview')options.headers={'X-Xinggui-Unread':'1'};
    if (route.startsWith('overview?view=customerUnread') || route.startsWith('shops/') || route==='finance/mark' || route.startsWith('keywords/') || route.startsWith('publishing/') || route.startsWith('selection/') ||
        route.startsWith('advertising/') || (route === 'overview' && (shelfBlocked||markBlocked||remarkBlocked)))
      options.signal = AbortSignal.timeout(15_000);
    if(Number.isSafeInteger(sampleAdRevision)&&route.startsWith('advertising/')&&options.headers)
      options.headers['x-xinggui-sample-revision']=String(sampleAdRevision);
    if(route.startsWith('finance/rates?'))options.signal=AbortSignal.timeout(45_000);
    result = await fetch('/api/v1/' + route, options);
    value = await result.json();
  } catch {
    throw Object.assign(new Error('未收到运营中心的有效响应，请检查连接。'), {status: result?.status});
  }
  if (!result.ok) throw Object.assign(new Error(value.error || '运营中心请求失败。'), {status: result.status});
  return value;
}

function signedOut(message = '', explicit = true) {
  stopCustomer?.();
  clearTimeout(quoteTimer);
  csvDownload?.abort();
  navigationSession++;
  if (data && !data.guest) history.replaceState(null,'',pathFor(scope.view.page));
  data = scope = examples = targets = null;
  storeDetails=false;
  healthMore=undefined;
  publishingState.disposePublishing?.();
  publishingState={};
  adState.dispose?.();
  adState={};
  selectionDraft = null;
  shell(null);
  if(explicit) {
    try {sessionStorage.setItem('xinggui.web.signedOut','1');} catch {}
  }
  shelfBlocked = false;
  markBlocked = false;
  remarkBlocked = false;
  clearTimeout(overviewTimer);
  host.replaceChildren();
  host.hidden = session.hidden = healthGuide.hidden = true;
  showPluginState('');
  status.textContent = '';
  login.reset();
  login.hidden = false;
  loginError.textContent = message;
}

function enterLogin() {
  if (busy || !data?.guest) return;
  signedOut('',false);
  login.elements.username.focus();
}
document.querySelector('#guest-login').addEventListener('click',enterLogin);

function initialGuest() {
  if(!location.pathname.startsWith('/tk') || fromPlugin()) return false;
  try {if(sessionStorage.getItem('xinggui.web.signedOut')) return false;} catch {}
  status.textContent='';
  data={guest:true,shops:[]};
  render();
  return true;
}

// A sticky pager can cover a row, and a sliver of a sort button at the
// horizontal edge is enough for native focus scrolling to leave it clipped.
// Reveal only the hidden part on keyboard focus.
host.addEventListener('focusin',({target})=>{
  const list=target.closest('.web-paged-table > .operations-scroll');
  if(!list||target===list||!target.matches(':focus-visible'))return;
  requestAnimationFrame(()=>{
    if(document.activeElement!==target||!target.isConnected)return;
    const frame=list.getBoundingClientRect(),control=target.getBoundingClientRect();
    const left=frame.left+list.clientLeft+6,right=left+list.clientWidth-12;
    if(control.width<=right-left){
      if(control.right>right)list.scrollLeft+=Math.ceil(control.right-right);
      else if(control.left<left)list.scrollLeft-=Math.ceil(left-control.left);
    }
    const footer=list.nextElementSibling;
    if(!footer?.matches('.web-pages')||getComputedStyle(footer).position!=='sticky')return;
    // At the start of the table the pager may still be entering the screen.
    // Reserve its full wrapped height, including on a phone in portrait.
    const bounds=footer.getBoundingClientRect();
    const edge=Math.min(bounds.top,innerHeight-bounds.height);
    const overlap=Math.min(frame.bottom,control.bottom+6)-edge;
    if(overlap>0)window.scrollBy(0,Math.ceil(overlap));
  });
});

function updateWriteButtons() {
  for (const button of host.querySelectorAll('[data-remark-site]')) button.disabled = busy || remarkBlocked;
  for (const button of host.querySelectorAll('[data-shelf-site]')) button.disabled = busy || shelfBlocked;
  for (const button of host.querySelectorAll('[data-money-mark]')) button.disabled = busy || markBlocked;
}

function scheduleOverview(current) {
  clearTimeout(overviewTimer);
  if(current.view.page!=='home'||current.demo||!current.stores.length)return;
  const at=nextOverviewChange(current);
  if(!Number.isFinite(at))return;
  overviewTimer=setTimeout(()=>{
    const panel=host.querySelector('.overview');
    if(scope!==current||!panel||!data)return;
    const focused=panel.contains(document.activeElement)?document.activeElement.getAttribute('href'):null;
    scope=websiteScope(current.shops,current.view,Date.now(),{customer:customerClock(data)});
    scope.healthEnabled=data.healthEnabled;
    panel.outerHTML=overview(scope);
    if(focused)Array.from(host.querySelectorAll('.overview a')).find(a=>a.getAttribute('href')===focused)?.focus({preventScroll:true});
    scheduleOverview(scope);
  },Math.min(2147483647,Math.max(1,at-Date.now())));
}

const quoteRefresh=5*60_000, quoteLifetime=15*60_000, quoteRetry=30_000;
// The user's clock can be ahead of or behind the quote source. Anchor the
// source clock to elapsed time, including the wait for a slow cache read.
function updateQuotes(quotes,key,result) {
  const now=performance.now();
  const epoch=Number.isSafeInteger(result?.asOf)?result.asOf-quotes.started:quotes.epoch??Date.now()-now;
  const rates={},fetchedAt={},stale=[];
  let issue=result?.issue;
  for(const code of key.split(',')) {
    const rate=result?.rates?.[code],at=result?.fetchedAt?.[code];
    const age=epoch+now-at;
    if(Number.isSafeInteger(at)&&Number(rate)>0&&age>=0&&age<quoteLifetime&&
      (!quotes.rates[code]||at>=quotes.fetchedAt[code])) {
      rates[code]=rate;
      fetchedAt[code]=at;
      if(result.stale?.includes(code))stale.push(code);
    } else {
      issue||=age<0?'future':age>=quoteLifetime?'expired':'missing_currency';
      if(!quotes.rates[code])continue;
      rates[code]=quotes.rates[code];
      fetchedAt[code]=quotes.fetchedAt[code];
      stale.push(code);
    }
  }
  const wait=Number.isFinite(result?.nextCheckMs)?Math.min(quoteRefresh,Math.max(5000,result.nextCheckMs)):
    issue?quoteRetry:quoteRefresh;
  Object.assign(quotes,{rates,fetchedAt,stale,issue,epoch,next:now+wait});
}
function expireQuotes(quotes) {
  if(!quotes)return false;
  let changed=false;
  for(const code of Object.keys(quotes.rates)) {
    const age=quotes.epoch+performance.now()-quotes.fetchedAt[code];
    if(age>=0&&age<quoteLifetime) {
      if(age>=quoteRefresh&&!quotes.stale.includes(code)) {
        quotes.stale.push(code);
        changed=true;
      }
      continue;
    }
    delete quotes.rates[code];
    delete quotes.fetchedAt[code];
    quotes.issue||=age<0?'future':'expired';
    quotes.next=Math.min(quotes.next,performance.now()+quoteRetry);
    changed=true;
  }
  return changed;
}

// Keep the first paint independent of the local cache read. A late response
// belongs only to the same signed-in overview and the same currency set.
function scheduleQuotes(snapshot,current) {
  clearTimeout(quoteTimer);
  if(!snapshot.referenceRates||snapshot.guest||!current.valuationByCard)return;
  const key=quoteCurrencies(current).join(',');
  if(!key)return;
  const quotes=snapshot.quotes??={rates:{},fetchedAt:{},stale:[]};
  current.quotes=quotes;
  const active=()=>data===snapshot&&scope===current;
  async function refresh() {
    if(!active())return;
    if(document.hidden)return;
    if(expireQuotes(quotes))return repaint();
    const now=performance.now();
    if(quotes.key===key&&quotes.next>now) {
      quoteTimer=setTimeout(refresh,Math.max(1,Math.min(nextChange,quotes.next)-now));
      return;
    }
    if(Number.isFinite(nextChange))quoteTimer=setTimeout(refresh,Math.max(1,nextChange-now));
    if(!quotes.pending||quotes.key!==key) {
      if(quotes.key!==key)quotes.next=0;
      quotes.key=key;
      quotes.started=now;
      quotes.pending=request('finance/rates?currencies='+key);
    }
    const pending=quotes.pending;
    let result;
    try { result=await pending; }
    catch(error) {
      if(!active())return;
      if(error.status===401)return signedOut('网页登录已失效，请重新登录。');
      result={issue:'request_failed'};
    } finally {
      if(quotes.pending===pending)quotes.pending=null;
    }
    if(!active()||quotes.key!==key)return;
    updateQuotes(quotes,key,result);
    function repaint() {
      if(!active())return;
      clearTimeout(quoteTimer);
      if(busy||host.querySelector('dialog[open],.web-picker-dialog:popover-open,.money-payouts[aria-busy=true]')||
        (current.total&&host.querySelector('[data-read-csv]:disabled'))) {
        quoteTimer=setTimeout(repaint,1000);
        return;
      }
      const positions=tablePositions();
      const focused=document.activeElement?.closest('.money-stores')?-1:pageControls().indexOf(document.activeElement);
      render('',()=>{
        restoreTables(positions);
        if(focused>=0)pageControls()[focused]?.focus({preventScroll:true});
      });
    }
    repaint();
  }
  // An old source tick can expire before the next poll, even during a slow request.
  const nextChange=Math.min(...Object.keys(quotes.rates).map(code=>
    quotes.fetchedAt[code]-quotes.epoch+(quotes.stale.includes(code)?quoteLifetime:quoteRefresh)));
  current.loadingRates=quotes.key!==key||!quotes.next;
  void refresh();
}
function paintCustomer(){
  const customer=customerClock(data);
  scope.customer=customer;
  const slot=host.querySelector('[data-customer-reminder]');
  if(slot){
    const html=customerReminder(scope,slot.dataset.customerReminder);
    if(slot.innerHTML!==html){
      const focused=slot.contains(document.activeElement);
      slot.innerHTML=html;
      if(focused)slot.querySelector('a')?.focus({preventScroll:true});
    }
    return;
  }
  if(scope.view.tag==='customer_unread'){
    // An interruption can temporarily empty the list. Keep the requested
    // page and table scroll until confirmed rows return.
    const view={...scope.view,index:readView(new URL(location.href)).index};
    const next=websiteScope(data.shops,view,scope.now,{customer});
    if(next.total!==scope.total||next.rows.some((shop,i)=>shop!==scope.rows[i])||!next.total){
      const table=host.querySelector('.web-paged-table');
      const focus=table.contains(document.activeElement);
      const saved=scope.customerPosition||{positions:tablePositions(),top:window.scrollY};
      scope.customerPosition=next.total?null:saved;
      Object.assign(scope,next);
      const template=document.createElement('template');
      template.innerHTML=list(scope,targets);
      table.replaceWith(template.content.querySelector('.web-paged-table'));
      host.querySelector('[data-shelf-tab=""]').textContent=template.content.querySelector('[data-shelf-tab=""]').textContent;
      updateWriteButtons();
      if(focus)host.querySelector('.web-paged-table [aria-current="page"]')?.focus({preventScroll:true});
      restoreTables(saved.positions);
      window.scrollTo(0,saved.top);
      return;
    }
  }
  const visible=new Map(scope.visible.map(shop=>[shop.key,shop]));
  for(const cell of host.querySelectorAll('[data-customer-site]')){
    const html=customerCell(visible.get(cell.dataset.customerSite),customer);
    if(cell.innerHTML!==html)cell.innerHTML=html;
  }
}
function scheduleCustomer(immediate=false){
  stopCustomer?.();
  if(busy||document.hidden||!scope?.customer||!data?.shops.length||!customerClock(data)||
     !(scope.view.page==='home'||scope.view.page==='shops'&&!scope.view.shelved))return;
  if(immediate)paintCustomer();
  stopCustomer=watchCustomerUnread(data,request,{paint:paintCustomer,refresh:()=>run('refresh'),
    expired:()=>signedOut('网页登录已失效，请重新登录。')},immediate);
}
document.addEventListener('visibilitychange',()=>{
  scheduleCustomer(true);
  if(document.hidden||!data||!scope?.valuationByCard)return;
  if(expireQuotes(data.quotes))render();
  else scheduleQuotes(data,scope);
});

function render(catalogMessage = '', ready) {
  csvDownload?.abort();
  publishingState.disposePublishing?.();
  publishingState.disposePublishing=null;
  adState.dispose?.();
  adState.dispose=null;
  const empty = !data.shops.length;
  const view=readView(new URL(location.href));
  const library=['keywords','penalty-library'].includes(view.page);
  const isCatalog=view.page==='products'||library;
  // Signed-in libraries belong to the account even before the first binding.
  const firstUse=empty && !restrictedPages.has(view.page) && (!library || data.guest);
  const demo = firstUse && data.guest === true;
  const now = Date.now();
  if (demo && !examples) examples = demoShops(now);
  const sample=demo && (isCatalog||['home','violations','health'].includes(view.page)) ? demoCatalog(examples,now):null;
  if(sample)for(const shop of examples) {
    shop.productRisk=sample.riskBySite.get(shop.key);
    shop.penaltyProducts=penaltyProductsFor(shop,sample.ticketProducts,{demo:true});
  }
  const shops=demo?examples:data.shops;
  // Filters repaint the same health page. Keep only its last review tab,
  // never rows, across those paints. A new overview gets a new shop list.
  const reviewChoice=view.page==='health' && scope?.view.page==='health' && scope.shops===shops
    ? scope.reviewChoice : null;
  // Sorting and filtering repaint the same overview. Never carry payout
  // detail over to a new overview, even if it reuses the demo shop objects.
  const openPayouts=view.page==='funds' && scope?.view.page==='funds' &&
    scope.shops===shops && scope.overviewShops===data.shops ? scope.openPayouts : null;
  const chosen=scope?.shops===shops&&scope.view.page===view.page?scope.chosen:null;
  expireQuotes(data.quotes);
  scope = websiteScope(shops, view, now, {demo,quotes:data.quotes,customer:customerClock(data)});
  scope.healthEnabled=data.healthEnabled;
  scheduleQuotes(data,scope);
  scheduleOverview(scope);
  if(!empty&&!data.guest&&data.ownerExport&&['deposits','funds','violations'].includes(view.page)){
    scope.ownerExport=data.ownerExport;
    scope.chosen=chosen||new Set();
  }
  if(view.page==='funds'){
    scope.overviewShops=data.shops;
    scope.openPayouts=openPayouts||new Map();
  }
  if(view.page==='shops')scope.storeDetails=storeDetails;
  if(view.page==='health'){
    scope.healthMore=healthMore;
    scope.reviewChoice=reviewChoice;
  }
  else healthMore=undefined;
  scope.csvSample=!empty&&!data.guest&&data.csvSample===true;
  if(!empty&&!data.guest&&!scope.csvSample&&['deposits','funds','violations'].includes(view.page)&&
    ['127.0.0.1','localhost','[::1]'].includes(location.hostname)&&/^[a-f0-9]{64}$/.test(data.sheetRevision)&&
    data.shops.every(shop=>shop.origin===location.origin))scope.sheetRevision=data.sheetRevision;
  if(isCatalog)scope.catalogMessage=catalogMessage;
  if(isCatalog && sample) {
    scope.catalog=catalogView(sample,scope.view);
    scope.view.index=scope.catalog.index;
  }
  document.title = pages[scope.view.page] + ' · 星轨 TK运营中心';
  targets = !empty && scope.view.page === 'shops' ? shelfTargets(data.shops, data.bindings) : null;
  shell(scope.view.page,data.guest);
  const paint=()=>{host.innerHTML = renderWebsite(scope, {demo,empty:firstUse,targets,
    guest:data.guest,hasPluginSite:!!pluginSite,publishingSample:data.publishingSample===true,
    advertisingSample:data.advertisingSample===true,adDetached:data.sampleAdScope?.ids?.length===0});};
  paint();
  scheduleCustomer();
  if(scope.ownerExport)mountRowSelection(host,scope);
  const ads=host.querySelector('[data-advertising]');
  const center=host.querySelector('[data-ad-center]');
  const snapshot=data;
  let revision=snapshot.sampleAdScope?.revision;
  const adTools={request:(route,input)=>request(route,input,revision),openDialog,
    syncedScope:scope=>{
      if(snapshot!==data||!ads?.isConnected)return;
      revision=scope.revision;
      snapshot.sampleAdScope=scope;
    },expired:()=>signedOut('网页登录已失效，请重新登录。')};
  if(ads&&!data.guest)void mountAdvertising(ads,adState,adTools,view.advertiser,view.hang);
  if(center&&!data.guest)void mountCenters(center,adState,adTools);
  const rules=host.querySelector('[data-ad-rules]');
  if(rules&&!data.guest)void mountRules(rules,adState,adTools);
  const publisher=host.querySelector('[data-publishing]');
  if(publisher&&!data.guest)void mountPublishing(publisher,view.tab,publishingState,
    {...adTools,showHistory:data.publishingSample===true});
  if(!publisher&&!data.guest&&view.page==='ads/publish'&&!view.tab){
    const tabs=host.querySelector('.web-ads-tabs');
    if(tabs)publishingState.disposePublishing=mountLocalPreview(tabs);
  }
  if(view.page==='selection'&&!data.guest) {
    const form=host.querySelector('[data-selection-form]');
    const sample=data.selectionOwner===true?'owner':data.selectionSample===true;
    if(selectionDraft && history.state?.selectionId===selectionDraft.id&&selectionDraft.sample===sample) {
      form.replaceWith(selectionDraft.form);
    } else {
      const id=crypto.getRandomValues(new Uint32Array(2)).join('-');
      history.replaceState({...history.state,selectionId:id},'');
      mountSelection(form,sample?{request,openDialog,owner:sample==='owner',expired:adTools.expired}:null);
      selectionDraft={id,form,sample};
    }
  }
  const loadingCatalog = isCatalog && !firstUse;
  if (loadingCatalog) {
    const current=scope;
    const initialFocus = document.activeElement;
    void request('products',scope.view).then(result=>{
      if(scope!==current)return;
      if(!Array.isArray(result?.visible))throw new Error('未取得有效的列表，请重新读取。');
      current.catalog=result;
      current.view.index=result.index;
      paint();
    }).catch(error=>{
      if(scope!==current)return;
      if(error.status===401)return signedOut('网页登录已失效，请重新登录。');
      current.catalogError=error.message;
      paint();
    }).then(() => {
      if (scope === current) ready?.(document.activeElement === initialFocus);
    });
  }
  if(scope.view.page==='intro' && demo) mountGlobe(host);
  updateWriteButtons();
  host.hidden = false;
  if (!loadingCatalog) ready?.(true);
}

document.querySelector('#nav-slot').addEventListener('click',event=>{
  const a=event.target.closest('a[href]');
  if(!data || !a || a.target || a.origin!==location.origin || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
  event.preventDefault();
  navigate(a.href,a);
});

const pageControls = () => [...host.querySelectorAll('a,button,input,select')].filter(node=>!node.closest('dialog,.money-inline,[popover]'));
const pageTables = () => [...host.querySelectorAll('.operations-scroll')].filter(node=>!node.closest('dialog,.money-inline'));
const tablePositions = () => pageTables().map(node => [node.scrollLeft, node.scrollTop]);
function restoreTables(positions) {
  pageTables().forEach((table,index) => {
    const [left,top] = positions?.[index] || [0,0];
    table.scrollTo(left,top);
  });
}

function restoreFilters(draft,shopSearch) {
  const form=host.querySelector('[data-ops-filter-form]');
  if(!draft || !form)return;
  for (const [key, value] of draft) {
    const field = form.elements.namedItem(key);
    if (field && field.type !== 'checkbox' && (!field.options || [...field.options].some(option => option.value === value))) field.value = value;
  }
  // Only a complete form also carries the unchecked state. A partial draft
  // must leave the newly applied quick filter alone.
  if (form.elements.unreplied && draft instanceof FormData) form.elements.unreplied.checked = draft.has('unreplied');
  const search = form.querySelector('[data-picker-search]');
  if (search && shopSearch) search.value = shopSearch;
}

function navigate(url, trigger, draft) {
  // Quick filters and sorting must not submit the search draft. Keep it in
  // this render only, never in history, links or the catalog request.
  if (!draft && ['products','keywords','penalty-library','shops','health','violations'].includes(scope?.view?.page) && trigger?.closest('.web-catalog,.web-list') &&
      !trigger.matches('[type=submit],[data-ops-reset]')) {
    const next=readView(new URL(url,location.href));
    const search=host.querySelector('[data-ops-filter-form] [name=keyword]');
    if (search && next.page===scope.view.page && next.keyword===scope.view.keyword) {
      draft=[['keyword',search.value]];
      if(next.page==='health'){
        for(const name of ['region','status','sort','kind']){
          if(next[name]===scope.view[name] && (name!=='sort'||next.direction===scope.view.direction)){
            draft.push([name,search.form.elements.namedItem(name).value]);
          }
        }
      }
    }
  }
  const source = trigger?.closest('dialog') ? host.querySelector('[data-return]') : trigger;
  const left = trigger?.closest('.operations-scroll')?.scrollLeft || 0;
  const top = window.scrollY;
  if (url!==location.pathname+location.search || trigger?.type!=='submit') {
    history.replaceState({...history.state, navigationSession, top,
      tables:tablePositions(),focus:pageControls().indexOf(source)},'');
    history.pushState(null,'',url);
  }
  render('', mayFocus => {
    if (draft) restoreFilters(draft);
    if (mayFocus) focusDestination(trigger, left, top);
  });
}

function focusDestination(trigger, left, top) {
  if (trigger?.matches('[data-only-due],.web-shelf-tabs [data-quick-filter]')) {
    const selector=trigger.matches('[data-only-due]')?'[data-only-due]':`[data-quick-filter="${trigger.dataset.quickFilter}"][aria-pressed=true]`;
    (host.querySelector(selector) || host.querySelector('[data-only-due]'))?.focus({preventScroll:true});
    window.scrollTo(0,top);
    return;
  }
  if(trigger?.matches('[data-shop-pin],[name=unreplied],[data-shop-trigger]')) {
    const selector=trigger.matches('[data-shop-pin]')?'[name=keyword]':trigger.name==='unreplied'?'[name=unreplied]':'[data-shop-trigger]';
    host.querySelector(selector)?.focus({preventScroll:true});
    window.scrollTo(0,top);
    return;
  }
  if (trigger?.matches('[data-page-number]')) {
    host.querySelector('[data-page-number][aria-current="page"]')?.focus({preventScroll:true});
    window.scrollTo(0,top);
    return;
  }
  if (trigger?.matches('[data-page-prev],[data-page-next]')) {
    const list = host.querySelector('.web-records,.money-stores,.catalog-table');
    if (list) {
      list.focus({preventScroll:true});
      list.scrollIntoView({block:'nearest'});
      return;
    }
  }
  if(trigger?.hasAttribute('data-publish-tab')){
    host.querySelector('[data-publish-tab][aria-pressed=true]')?.focus({preventScroll:true});
    return;
  }
  if (trigger?.matches('[data-money-filters] select,[data-money-size],[data-list-size],[data-sort],.web-catalog select,.web-store-list select')) {
    const {sort,table} = trigger.dataset;
    const replacement = sort ? [...host.querySelectorAll('[data-sort]')].find(n=>n.dataset.sort===sort && n.dataset.table===table) :
      [...host.querySelectorAll('select')].find(n=>n.name===trigger.name);
    replacement?.focus({preventScroll:true});
    replacement?.closest('.operations-scroll')?.scrollTo({left});
    window.scrollTo(0,top);
    return;
  }
  const filter = trigger?.closest('[data-ops-filter-form]');
  const tab = trigger?.hasAttribute('data-shelf-tab');
  const target = tab ? host.querySelector('[data-shelf-tab][aria-pressed=true]') :
    filter ? host.querySelector('[name=keyword]') : host.querySelector('.web-title h2');
  target?.focus({preventScroll:true});
  if (!filter && !tab) window.scrollTo(0,0);
}
history.scrollRestoration = 'manual';
window.addEventListener('popstate', event => {
  if (!data) return;
  const entry = event.state?.navigationSession === navigationSession ? event.state : null;
  render('', mayFocus => {
    restoreTables(entry?.tables);
    if (!mayFocus) return;
    pageControls()[entry?.focus]?.focus({preventScroll:true});
    window.scrollTo(0,entry?.top || 0);
  });
});

function confirmedRemark(input,receipt,result) {
  const {key,remark,remarkRevision,bindingKey,revision}=input;
  if(receipt?.ok!==true||receipt.key!==key||receipt.remarkRevision!==remarkRevision+1)return false;
  const owner=shelfTargets(result.shops,result.bindings).get(key);
  if(owner?.binding.bindingKey!==bindingKey||owner.binding.revision!==revision)return false;
  const site=owner.sites.find(s=>s.key===key);
  return site?.remarkRevision===receipt.remarkRevision&&(site.remark||'')===remark;
}

async function run(action, target) {
  if (busy) return;
  const shelf = action === 'shelve';
  const editing=action==='remark';
  if(editing&&(remarkBlocked||targets?.get(target.key)?.binding.bindingKey!==target.bindingKey))return;
  const marking=action==='deposit-mark';
  const marker=marking&&markRequest(target);
  if(marking&&(!marker||markBlocked||!scope?.deposit||!scope.visible.includes(target)))return;
  if (shelf && (!target || shelfBlocked || targets?.get(target.binding.siteKeys[0]) !== target)) return;
  if (action === 'login' && login.hidden) return;
  if (action === 'enable-health' && (session.hidden || healthGuide.hidden || data?.healthEnabled !== false)) return;
  csvDownload?.abort();
  busy = true;
  stopCustomer?.();
  updateWriteButtons();
  retry.hidden = true;
  status.classList.remove('error');
  loginError.textContent = '';
  const submit = login.querySelector('button');
  submit.disabled = healthButton.disabled = pluginButton.disabled = true;
  for (const button of session.querySelectorAll('button')) button.disabled = true;
  host.setAttribute('aria-busy', 'true');
  try {
    if (action === 'logout') {
      status.textContent = '正在退出网页…';
      await request('logout', {});
      signedOut();
      return;
    }
    if (action === 'enable-health') {
      healthButton.textContent = '正在开启…';
      const result = await request('health', {enabled: true});
      if (result?.healthEnabled !== true) throw new Error('未确认健康统计已开启。');
      data.healthEnabled = true;
      healthGuide.hidden = true;
      status.textContent = '健康统计已开启。请保持商家后台登录，已绑定的在用店铺将按权限自动同步。';
      return;
    }
    if (action === 'login') {
      submit.textContent = '正在登录…';
      const credentials = Object.fromEntries(new FormData(login));
      login.elements.password.value = '';
      const result = await request('login', credentials);
      if (result?.ok !== true) throw new Error('未确认网页登录成功，请检查连接。');
      try {sessionStorage.removeItem('xinggui.web.signedOut');} catch {}
      navigationSession++;
      // Sample keys must never become account filters after login.
      if (new URL(location.href).searchParams.get('shop')?.startsWith('demo-')) history.replaceState(null,'',location.pathname);
      login.reset();
      login.hidden = true;
      session.hidden = false;
      notifyPlugin();
    }
    if (shelf) {
      const {bindingKey, revision, shelved} = target.binding;
      shelfBlocked = true;
      status.textContent = shelved ? '正在还原店铺…' : '正在搁置店铺…';
      const result = await request('shops/shelve', {bindingKey, revision, shelved:!shelved});
      if (result?.ok !== true) throw new Error('未收到操作确认。');
    }
    let receipt;
    if(editing){
      remarkBlocked=true;
      status.textContent='正在保存店铺备注…';
      receipt=await request('shops/remark',target);
    }
    if(marking){
      markBlocked=true;
      status.textContent=marker.marked?'正在保存人工标记…':'正在取消人工标记…';
      receipt=await request('finance/mark',marker);
    }
    status.textContent = editing?'正在核对店铺备注…':marking?'正在核对提取标记…':shelf ? '正在核对授权和站点状态…' : '正在读取店铺数据…';
    const started=Date.now();
    const result = await request('overview');
    if (!Array.isArray(result?.shops) || typeof result.healthEnabled !== 'boolean') throw new Error('无法确认店铺列表，请刷新后重试。');
    result.customerStarted=started;
    if (shelf && !shelfConfirmed(target,result)) throw new Error('授权或站点状态未确认。');
    if(marking&&!markConfirmed(marker,receipt,result))throw new Error('提取标记未确认。');
    if(editing&&!confirmedRemark(target,receipt,result))throw new Error('店铺备注未确认。');
    remarkBlocked=false;
    markBlocked=false;
    shelfBlocked = false;
    const switched = data && Boolean(data.shops.length) !== Boolean(result.shops.length);
    if (switched) {
      navigationSession++;
      storeDetails=false;
      healthMore=undefined;
      // Do not carry example shop keys or filters into an actual account, or vice versa.
      const {page,tab}=scope.view;
      history.replaceState(null,'',page==='ads/publish'?pageUrl(page,{tab}):pathFor(page));
      selectionDraft = null;
      examples = null;
    }
    data = result;
    const form = host.querySelector('[data-ops-filter-form]');
    const preserve = !switched && (action === 'refresh' || shelf || marking || editing);
    const draft = preserve && form && new FormData(form);
    const shopSearch = preserve && form?.matches('[data-catalog-query]') && form.querySelector('[data-picker-search]')?.value;
    const positions = preserve && tablePositions();
    const previousTop = window.scrollY;
    session.hidden = false;
    if (pluginReady() && pluginLogin.hidden) showPluginState('ready');
    healthGuide.hidden = data.healthEnabled !== false;
    render('', mayFocus => {
      if (positions) restoreTables(positions);
      if (preserve && mayFocus) window.scrollTo(0,previousTop);
      restoreFilters(draft,shopSearch);
    });
    status.textContent = shelf ? `已${target.binding.shelved ? '还原' : '搁置'} ${target.sites.length} 个站点。` : '';
    if(marking)status.textContent=marker.marked?'已保存人工标记。可在「提取状态」选择「人工标记已提取」查看。':'已取消人工标记。';
    if(editing)status.textContent=target.remark?'已保存店铺备注。':'已清除备注，恢复显示原店名。';
  } catch (error) {
    if (!login.hidden) {
      loginError.textContent = error.message;
      login.elements.password.focus();
    } else if (error.status === 401) {
      if(action==='initial' && initialGuest()) return;
      signedOut(session.hidden || action === 'logout' ? '' : '网页登录已失效，请重新登录。');
    } else {
      if (!shelf&&!marking&&!editing) healthGuide.hidden = true;
      status.classList.add('error');
      const hint = action === 'enable-health' ? '请刷新列表核对开关状态。' :
        action === 'logout' ? '尚未确认退出，请重试。' : data ? '仍显示上次读取的数据。' : '';
      if(remarkBlocked&&(editing||action==='refresh')){
        status.textContent=(error.status===409?'店铺授权或备注已变化。':'尚未确认店铺备注。')+
          '仍显示上次读取的数据，请先刷新列表核对，避免重复提交。';
      } else if(markBlocked&&(marking||action==='refresh')){
        status.textContent=(error.status===409?'授权、资金记录或提取标记已变化。':'尚未确认提取标记。')+
          '仍显示上次读取的数据，请先刷新列表核对，避免重复提交。';
      } else if (shelfBlocked && (shelf || action === 'refresh')) {
        status.textContent = (error.status === 409 ? '授权或关联站点已变化。' : '尚未确认店铺操作结果。') +
          '仍显示上次读取的数据，请先刷新列表核对，避免重复提交。';
      } else status.textContent = error.message + hint;
      retry.hidden = !session.hidden;
    }
  } finally {
    busy = false;
    scheduleCustomer();
    updateWriteButtons();
    if ((shelf||marking||editing) && data) {
      status.tabIndex = -1;
      status.focus();
    }
    host.removeAttribute('aria-busy');
    submit.textContent = '登录';
    healthButton.textContent = '开启健康统计';
    submit.disabled = healthButton.disabled = pluginButton.disabled = false;
    for (const button of session.querySelectorAll('button')) button.disabled = false;
  }
}

login.addEventListener('submit', event => {event.preventDefault(); void run('login');});
retry.addEventListener('click', () => run('refresh'));
healthButton.addEventListener('click', () => run('enable-health'));
session.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (button) void run(button.dataset.action);
});
host.addEventListener('submit', event => {
  event.preventDefault();
  if (!data || !event.target.hasAttribute('data-ops-filter-form')) return;
  const fields = Object.fromEntries(new FormData(event.target));
  const {page, storeQuery, unreplied, storeKind} = scope.view;
  if(event.target.hasAttribute('data-catalog-query')){
    fields.keyword=fields.keyword.trim();
    return navigate(pageUrl(page,{...scope.view,...fields,index:1}),event.submitter);
  }
  fields.size=scope.view.size;
  // The shop menu pins a site that is independent of the editable search text.
  if (page === 'shops') Object.assign(fields,{shop:scope.view.shop,shelved:scope.view.shelved,sort:scope.view.sort,unreplied,storeKind});
  if (page === 'violations') Object.assign(fields,{storeQuery,unreplied,storeKind});
  if (fields.dueDays && !fields.sort && fields.dueDays!==scope.view.dueDays) fields.sort = 'deadline';
  if(page==='violations'&&!fields.dueDays)fields.dueSoon=scope.view.dueSoon;
  if (fields.sort && fields.sort===scope.view.sort && scope.view.direction) fields.direction=scope.view.direction;
  navigate(pageUrl(page,fields),event.submitter);
});
host.addEventListener('change', ({target})=>{
  if(data && scope.view.page==='shops' && target.matches('[data-store-details]')){
    storeDetails=target.checked;
    return;
  }
  if(data && scope.view.page==='shops' && target.matches('.web-store-list [data-ops-filter-form] select')){
    const v=scope.view;
    return navigate(pageUrl('shops',{...v,[target.name]:target.value,index:1}),target);
  }
  if (data && target.matches('[data-only-due]') && scope.view.page==='violations') {
    const v=scope.view;
    // The list checkbox filters the current order. The dashboard's 30-day
    // reminder instead enters nearest-first, and clearing it restores defaults.
    const change=target.checked?{dueSoon:'1',dueDays:''}:
      v.dueDays ? {dueDays:'',dueSoon:'',sort:'',direction:''} : {dueSoon:''};
    return navigate(pageUrl(v.page,{...v,...change,index:1}),target);
  }
  if (data && target.matches('[data-list-size]')) {
    const v=scope.view;
    const draft=new FormData(host.querySelector('[data-ops-filter-form]'));
    return navigate(pageUrl(v.page,{...v,size:target.value,index:1}),target,draft);
  }
  if(data && target.form?.matches('[data-ops-filter-form]') &&
      target.matches('[data-shop-pin],.web-picker [name=shop],input[name=unreplied]')) {
    const v=scope.view;
    const key=target.name||'shop';
    const value=target.type==='checkbox' && !target.checked?'':target.value;
    if(value===v[key])return;
    const draft=new FormData(target.form);
    const trigger=target.name==='shop'?target.form.querySelector('[data-shop-trigger]'):target;
    return navigate(pageUrl(v.page,{...v,[key]:value,index:1}),trigger,draft);
  }
  if(data && target.matches('.web-catalog select')){
    const v=scope.view;
    return navigate(pageUrl(v.page,{...v,[target.name]:target.value,index:1}),target);
  }
  if (!data || !target.matches('[data-money-filters] select,[data-money-filters] input:is([name=issue],[name=shop]),[data-money-size]')) return;
  const {view:v} = scope;
  const fields = {...v,[target.name]:target.type==='checkbox' && !target.checked?'':target.value,index:1};
  if (target.name==='issue' && !target.checked) {
    fields.withdraw='';
    fields.shelf='';
  }
  if (!fields.issue) {
    if (fields.shelf==='all') fields.shelf='';
    if (fields.withdraw==='open') fields.withdraw='';
  }
  const trigger=target.name==='shop'?target.closest('.web-picker').querySelector('[data-shop-trigger]'):target;
  navigate(pageUrl(v.page,fields),trigger);
});
host.addEventListener('click', event => {
  if (!data) return;
  if(event.target.closest('.web-picker,.web-copy-panel')) return;
  const anchor = event.target.closest('a[href]');
  if (anchor && anchor.origin === location.origin && !anchor.target && !event.ctrlKey && !event.shiftKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    navigate(anchor.href,anchor);
    return;
  }
  const button = event.target.closest('button[type=button]');
  if (!button || button.disabled || !host.contains(button)) return;
  if(button.matches('[data-penalty-tip],[data-money-tip]'))return;
  const v = scope.view;
  if (v.page==='health' && button.hasAttribute('data-health-more')) {
    const panel=button.form.querySelector('#health-options');
    healthMore=panel.hidden;
    panel.hidden=!healthMore;
    button.setAttribute('aria-expanded',String(healthMore));
    return;
  }
  if(button.hasAttribute('data-login')) return enterLogin();
  if(button.hasAttribute('data-plugin-site') && pluginSite) {
    window.open(pluginSite,'_blank','noopener,noreferrer');
    return;
  }
  if(!data.guest && v.page==='ads/publish' && button.hasAttribute('data-publish-tab')) {
    const tab=button.dataset.publishTab;
    if(tab!==v.tab && ['','data','accounts'].includes(tab))navigate(pageUrl(v.page,{tab}),button);
    return;
  }
  if(!data.guest&&data.publishingSample===true&&v.page==='ads/publish'&&button.hasAttribute('data-account-stats')){
    publishingState.statsKey=button.dataset.accountStats;
    return navigate(pageUrl(v.page,{tab:'data'}),button);
  }
  if(!data.guest && v.page==='ads/bc'){
    if(button.hasAttribute('data-go-ads'))return navigate(pathFor('ads'),button);
    if(button.hasAttribute('data-bc-refresh')){
      host.querySelector('[data-bc-status]').textContent='尚未连接广告户，暂时无法读取商务中心。';
      return;
    }
  }
  // These pages have no shop list. Local controls (including the category
  // picker and sort headers) are handled by the selection form itself.
  if(restrictedPages.has(v.page))return;
  if(button.hasAttribute('data-product')){
    if(busy)return;
    return productAction(host,scope,button,{openDialog,request,login:data.guest,
      refresh:render,expire:()=>signedOut('网页登录已失效，请重新登录。')});
  }
  if(button.hasAttribute('data-quick-filter')) {
    const key=button.dataset.quickFilter;
    if(key==='tab') {
      if(button.value===v.tab)return;
      return navigate(pageUrl(v.page,{tab:button.value,size:v.size}),button);
    }
    const fields={...v,[key]:button.value,index:1};
    if(key==='dueDays') Object.assign(fields,{dueSoon:'',sort:fields.dueDays?'deadline':'',direction:''});
    return navigate(pageUrl(v.page,fields),button);
  }
  if (button.hasAttribute('data-sort')) {
    if (button.closest('dialog')) return;
    const {table,sort,direction} = button.dataset;
    const resetSort=table==='violations' && v.dueDays?'created':'';
    const patch = table==='currency' ? {groupSort:direction?sort:'',groupDirection:direction} :
      {sort:direction?sort:resetSort,direction,index:1};
    return navigate(pageUrl(v.page,{...v,...patch}),button);
  }
  if(button.matches('[data-read-csv],[data-penalty-sheet]')) {
    if(busy||button.disabled||!(scope.csvSample||scope.sheetRevision||scope.ownerExport))return;
    csvDownload?.abort();
    csvDownload=new AbortController();
    return void downloadCsv(scope,button,csvDownload.signal,()=>signedOut('网页登录已失效，请重新登录。'));
  }
  if (button.matches('[data-violation-export],[data-money-export]') && data.guest) {
    if (busy) return;
    const dialog=openDialog(host,button,'导出 CSV',demoExportGuide(data.guest,!!pluginSite),'menu');
    dialog.querySelector('[data-login]')?.addEventListener('click',()=>dialog.close());
    return;
  }
  if (button.matches('[data-money-detail],[data-money-export],[data-money-mark]')) {
    if (busy) return;
    const overview=data;
    return void financeAction(host,scope,button,{request,openDialog,demo:data.guest===true,
      onMark:row=>void run('deposit-mark',row),
      expire:()=>{if(data===overview)signedOut('网页登录已失效，请重新登录。');}});
  }
  if(v.page==='shops'&&scope.demo&&button.hasAttribute('data-demo-shelf')){
    if(busy)return;
    const dialog=openDialog(host,button,'这是演示数据',demoExportGuide(data.guest,!!pluginSite,'shelf'),'menu');
    dialog.querySelector('[data-login]')?.addEventListener('click',()=>dialog.close());
    return;
  }
  if (v.page === 'shops' && button.hasAttribute('data-remark-site')) {
    if(busy||remarkBlocked)return;
    if(scope.demo){
      const dialog=openDialog(host,button,'店铺备注',demoExportGuide(data.guest,!!pluginSite,'remark'),'menu');
      dialog.querySelector('[data-login]')?.addEventListener('click',()=>dialog.close());
      return;
    }
    const key=button.dataset.remarkSite;
    const owner=targets?.get(key),shop=owner?.sites.find(s=>s.key===key);
    if(!shop?.sellerId||!scope.visible.includes(shop))return;
    const {bindingKey,revision}=owner.binding;
    editShopRemark(host,button,shop,remark=>run('remark',{bindingKey,revision,key,remark,remarkRevision:shop.remarkRevision??0}));
    return;
  }
  if (v.page === 'shops' && button.hasAttribute('data-shelf-tab')) {
    const shelved=button.dataset.shelfTab;
    const region=scope.shops.some(s=>s.region===v.region && !!s.shelved===(shelved==='1'))?v.region:'';
    return navigate(pageUrl('shops',{...v,region,shelved,index:1}),button);
  }
  if (button.hasAttribute('data-shelf-site')) {
    const target = targets?.get(button.dataset.shelfSite);
    if (!busy && !shelfBlocked && target) confirmShelf(host,button,target,() => run('shelve',target));
    return;
  }
  if (button.hasAttribute('data-demo-refresh') && !data.guest) return void run('refresh');
  if (button.hasAttribute('data-ops-reset')) {
    if(v.page==='health')healthMore=true;
    if (v.page==='penalty-library'||v.page==='shops')return navigate(pageUrl(v.page,{size:v.size,shelved:v.shelved,sort:v.sort,direction:v.direction}),button);
    const size=['products','keywords'].includes(v.page)||host.querySelector('[data-list-size]')?v.size:'';
    return navigate(pageUrl(v.page,{shelved:v.shelved,tab:v.tab,size}),button);
  }
  if (button.hasAttribute('data-page-number')) {
    const index=Number(button.dataset.pageNumber);
    if (Number.isSafeInteger(index) && index>0 && index<=(scope.catalog?.pageCount??scope.pageCount) && index!==v.index)
      navigate(pageUrl(v.page,{...v,index}),button);
    return;
  }
  if (button.matches('[data-page-prev],[data-page-next]')) {
    return navigate(pageUrl(v.page,{...v,index:v.index+(button.hasAttribute('data-page-next')?1:-1)}),button);
  }
  if (!button.closest('dialog')) {
    host.querySelector('[data-return]')?.removeAttribute('data-return');
    button.setAttribute('data-return','');
  }
  handleDetails(host,scope,button);
});

void run('initial');
