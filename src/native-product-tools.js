import {nativeDialogCSS,nativeDialogLayout} from './native-dialog-style.js';
export const NATIVE_PRODUCT_ID_SELECTOR='span[data-id="product.manage.table.columns.id"]';
export const NATIVE_PRODUCT_DAYS=[['今天',1],['7天',7],['15天',15],['30天',30]];
export const NATIVE_PRODUCT_CONFIG_KEY='xg_product_manage_config-new-2',NATIVE_PRODUCT_REGION_KEY='ai_title_region_key';
export const LEGACY_PRODUCT_CONFIG_KEY='jg_product_manage_config-new-2';
// The editor, title workspace and native panel must choose the same preferences.
export async function readNativeProductConfig(storage){
  const current=(await storage.get(NATIVE_PRODUCT_CONFIG_KEY))[NATIVE_PRODUCT_CONFIG_KEY];
  if(current!==undefined)return {key:NATIVE_PRODUCT_CONFIG_KEY,raw:current??{}};
  const legacy=(await storage.get(LEGACY_PRODUCT_CONFIG_KEY))[LEGACY_PRODUCT_CONFIG_KEY];
  return {key:legacy===undefined?NATIVE_PRODUCT_CONFIG_KEY:LEGACY_PRODUCT_CONFIG_KEY,raw:legacy??{}};
}
export const NATIVE_PRODUCT_TOGGLES=[['isAiTitle','AI优化标题'],['smartFilter','精准过滤（违禁词、品牌词）'],['closeSizeTable','关闭尺码表'],['nativeAi','官方AI优化(免费)']];
export const NATIVE_PRODUCT_ORIGINS=['中国','本地','美国','日本','中国台湾','墨西哥','越南','泰国','英国','德国','新西兰','欧美','哥伦比亚','欧洲','加拿大','UK','印度','美国','法国','South Africa','印度尼西亚','孟加拉国','瑞典','巴西','阿根廷','马来西亚','菲律宾','澳大利亚','智利','韩国','新加坡'];
export const NATIVE_PRODUCT_REGIONS={US:'美国',GB:'英国',UK:'英国',JP:'日本',DE:'德国',ES:'西班牙',FR:'法国',IT:'意大利',IE:'爱尔兰',MY:'马来西亚',VN:'越南',PH:'菲律宾',SG:'新加坡',TH:'泰国',ID:'印度尼西亚',SA:'沙特阿拉伯',NO:'挪威',BR:'巴西',MX:'墨西哥',PL:'波兰',NL:'荷兰',BE:'比利时',CZ:'捷克',AT:'奥地利',GR:'希腊',PT:'葡萄牙',HU:'匈牙利'};
export const NATIVE_PRODUCT_CONFIG_DEFAULTS={showExposureInfo:false,showAiTitle:false,showDay:30,isAiTitle:false,smartFilter:false,closeSizeTable:false,nativeAi:true,autoSelect:false,originPreset:'中国',removeBrand:true,enableCustomPrompt:false,customPrompt:''};
export function cleanNativeProductConfig(value={},defaults={}){const config={...NATIVE_PRODUCT_CONFIG_DEFAULTS};for(const key of Object.keys(config)){if(typeof defaults?.[key]===typeof config[key])config[key]=defaults[key];if(typeof config[key]==='boolean'&&typeof value?.[key]==='boolean')config[key]=value[key];}if([1,7,15,30].includes(value?.showDay))config.showDay=value.showDay;if(typeof value?.originPreset==='string')config.originPreset=value.originPreset.trim()||'中国';if(typeof value?.customPrompt==='string')config.customPrompt=value.customPrompt;return config;}
export function nativeProductOperationConfig(value){const config=cleanNativeProductConfig(value);return Object.fromEntries(['isAiTitle','smartFilter','closeSizeTable','nativeAi','autoSelect','originPreset','removeBrand','enableCustomPrompt','customPrompt'].map(key=>[key,config[key]]));}
export const NATIVE_PRODUCT_STAT_LABELS={order_cnt:'订单数',gmv:'交易总额',unit_sold_cnt:'成交件数',impression_cnt:'商品卡曝光次数',product_card_pv:'商品卡浏览次数',product_card_ctr:'商品卡点击率',product_card_cvr:'商品卡转化率',product_card_gmv:'商品卡交易总额',product_card_unit_sold_cnt:'商品卡成交件数',product_card_uv:'去重页面浏览次数',product_card_order_cnt:'去重客户数'};
const ownRow='.tk-native-exposure-row',ownPanel='.tk-native-exposure';
export function nativeProductRows(doc=globalThis.document){return [...doc.querySelectorAll(NATIVE_PRODUCT_ID_SELECTOR)].map(element=>{const id=element.textContent?.split(':')[1]?.trim(),tr=element.closest('tr');return id&&tr?{id,tr,element,checkboxElement:tr.querySelector('input[type="checkbox"]')}:null;}).filter(Boolean);}
export const isCurrentNativeProductRow=(row,id)=>row.isConnected&&row.querySelector(NATIVE_PRODUCT_ID_SELECTOR)?.textContent?.split(':')[1]?.trim()===id;
export function nativeTitleTargets(rows,doc=globalThis.document){
  const selected=rows.filter(row=>row.tr.classList.contains('core-table-row-checked'));
  if(selected.length)return {selectedIds:selected.map(row=>row.id),targetIds:selected.map(row=>row.id),salesCount:0};
  const column=[...doc.querySelectorAll('th')].findIndex(node=>['销量','Sales'].some(label=>(node.innerText||node.textContent||'').includes(label)));let salesCount=0;
  const targetIds=rows.filter(row=>{if(column<0)return true;const value=(row.tr.querySelector(`td:nth-child(${column+1})`)?.textContent||'').trim(),match=value.match(/([\d.]+)\s*([KM]?)/i),sold=match?Math.round(parseFloat(match[1])*(match[2].toUpperCase()==='K'?1000:match[2].toUpperCase()==='M'?1e6:1)):0;if(sold>0){salesCount++;return false;}return true;}).map(row=>row.id);
  return {selectedIds:[],targetIds,salesCount};
}
export function resolveNativeProductTargets(snapshot){
  if(snapshot?.status!=='ready')throw new Error(snapshot?.error||'商品列表尚未就绪，请稍后重试');const products=new Map(snapshot.products.map(row=>[row.productId,row])),ids=[...new Set(snapshot.selectedProductIds.length?snapshot.selectedProductIds:products.keys())];
  if(ids.some(id=>!products.has(id)))throw new Error('部分勾选商品已不在当前列表，请重新勾选');const targets=ids.slice(0,100);if(!targets.length)throw new Error('当前页没有可处理的商品');return {ids:targets,products:targets.map(id=>products.get(id)),...(ids.length>100?{sourceProductIds:ids,truncated:{total:ids.length,max:100}}:{})};
}
export function nativeExposureFields(stats){return Object.entries(NATIVE_PRODUCT_STAT_LABELS).flatMap(([key,label])=>{let value=stats?.[key];if(value&&typeof value==='object'&&'amount_formatted' in value)value=value.amount_formatted;if(value==null||value==='')return [];if(label.includes('率')&&!Number.isNaN(parseFloat(value)))value=(100*parseFloat(value)).toFixed(2)+'%';return [{key,label,value:String(value)}];});}
function cleanupNumber(stats,key){if(!(key in stats))return 0;const value=stats[key];return typeof value==='object'&&value?.amount_formatted?parseFloat(value.amount_formatted.replace(/[^\d.]/g,''))||0:parseFloat(String(value))||0;}
export function isNativeNoTraffic(stats,filter={}){
  if(!stats)return null;
  const range=key=>{const value=['product_card_ctr','product_card_cvr'].includes(key)?100*cleanupNumber(stats,key):cleanupNumber(stats,key),min=filter[key+'_range_min'],max=filter[key+'_range_max'];return min!=null&&max!=null?value>=min&&value<=max:min!=null?value>=min:max!=null?value<=max:value===0;};
  if(!filter.isShowDetailConfigs)return range('order_cnt')&&range('impression_cnt');
  const keys=[...new Set(Object.keys(filter).filter(key=>/_range_(min|max)$/.test(key)&&filter[key]!=null).map(key=>key.replace(/_range_(min|max)$/,'')))];
  return keys.length?keys.every(range):(stats.order_cnt||0)===0&&(stats.impression_cnt||0)===0;
}
export function selectNativeNoTraffic(rows,statsById,filter={},isCurrent=()=>true){let selectedCount=0,unselectedCount=0,skippedCount=0;const results=[];for(const row of rows){if(!isCurrent()||!isCurrentNativeProductRow(row.tr,row.id))break;const matched=isNativeNoTraffic(statsById[row.id],filter);if(matched===null){skippedCount++;results.push({productId:row.id,isNoTraffic:null,action:'skipped'});continue;}const box=row.checkboxElement;if(!box){results.push({productId:row.id,isNoTraffic:matched,action:'no-checkbox'});continue;}if(matched&&!box.checked){box.click();selectedCount++;results.push({productId:row.id,isNoTraffic:true,action:'selected'});}else if(!matched&&box.checked){box.click();unselectedCount++;results.push({productId:row.id,isNoTraffic:false,action:'unselected'});}else results.push({productId:row.id,isNoTraffic:matched,action:'no-change'});}return {selectedCount,unselectedCount,skippedCount,results};}
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export function renderNativeExposure(rows,statsById,showDay,{doc=globalThis.document,isCurrent=()=>true}={}){
  for(const orphan of doc.querySelectorAll(ownRow)){const row=orphan.previousElementSibling;if(!row||!isCurrentNativeProductRow(row,orphan.dataset.productId))orphan.remove();}
  for(const {id,tr} of rows){if(!isCurrent()||!isCurrentNativeProductRow(tr,id))continue;const fields=nativeExposureFields(statsById[id]);let next=tr.nextElementSibling;
    if(next?.matches(ownRow)&&next.dataset.productId!==id){next.remove();next=tr.nextElementSibling;}
    const existing=next?.classList.contains('core-table-expand-content')?next.querySelector('.core-table-td'):null;
    existing?.querySelector(ownPanel)?.remove();if(!fields.length){if(next?.matches(ownRow))next.remove();continue;}let container=existing;
    if(!container){next=doc.createElement('tr');next.className='core-table-expand-content tk-native-exposure-row';next.dataset.productId=id;container=doc.createElement('td');container.className='core-table-td';container.colSpan=[...tr.children].reduce((sum,td)=>sum+(td.colSpan||1),0)||1;next.append(container);tr.after(next);}
    const panel=doc.createElement('div');panel.className='tk-native-exposure';panel.dataset.productId=id;panel.dataset.showDay=String(showDay);panel.innerHTML=`<strong>${showDay===1?'今天':'近'+showDay+'天'} 数据分析 (ID: ${esc(id)})</strong><div>${fields.map(field=>`<span>${field.label}: <b>${esc(field.value)}</b></span>`).join('')}</div>`;container.append(panel);
  }
}
export function removeNativeExposure(doc=globalThis.document){doc.querySelectorAll(ownPanel).forEach(node=>node.remove());doc.querySelectorAll(ownRow).forEach(node=>node.remove());}

const paginationPrefixes=['theme-arco','core','arco'],nativeWait=milliseconds=>new Promise(resolve=>setTimeout(resolve,milliseconds));
export function nativeProductPageSnapshot(doc=globalThis.document){const main=doc.querySelector('main'),active=main?.querySelector(paginationPrefixes.map(prefix=>'.'+prefix+'-pagination-item.'+prefix+'-pagination-item-active').join(',')),ids=[...main?.querySelectorAll(NATIVE_PRODUCT_ID_SELECTOR)||[]].filter(element=>element.closest('tr')).map(element=>element.textContent?.split(':')[1]?.trim()).filter(Boolean),pendingRows=[...main?.querySelectorAll('#product-table-container tr[data-deferred-table-row="true"]')||[]].some(row=>!row.querySelector(NATIVE_PRODUCT_ID_SELECTOR)?.textContent?.split(':')[1]?.trim());return {main,page:active?.textContent?.trim()||null,ids:new Set(ids),hasProducts:ids.length>0,pendingRows};}
const nativePageLoading=main=>!!main?.querySelector(paginationPrefixes.flatMap(prefix=>['.'+prefix+'-spin-icon','.'+prefix+'-spin-loading','.'+prefix+'-skeleton-content']).join(','));
export async function ensureNativeProductRowsRendered(shouldStop,{document:doc=globalThis.document,now=Date.now,wait=nativeWait}={}){
  const container=doc.querySelector('#product-table-container'),rows=[...container?.querySelectorAll('tr[data-deferred-table-row="true"]')||[]],rowId=row=>row.querySelector(NATIVE_PRODUCT_ID_SELECTOR)?.textContent?.split(':')[1]?.trim();if(!rows.some(row=>!rowId(row)))return true;const known=new Map(rows.map(row=>[row,rowId(row)])),scroll=[];for(let element=rows[0].parentElement;element;element=element.parentElement)if(element.scrollHeight>element.clientHeight||element.scrollWidth>element.clientWidth)scroll.push({element,top:element.scrollTop,left:element.scrollLeft});const deadline=now()+15000;
  try{for(;;){if(await shouldStop())return false;const current=[...container.querySelectorAll('tr[data-deferred-table-row="true"]')];if(!container.isConnected||current.length!==rows.length||rows.some((row,index)=>current[index]!==row||known.get(row)&&rowId(row)!==known.get(row)))throw new Error('商品列表已变化，请在当前页重新开始优化');const missing=rows.find(row=>!rowId(row));if(!missing)return true;if(now()>=deadline)throw new Error('当前页商品尚未加载完整，请等待页面加载后重试');rows.forEach(row=>{if(rowId(row))known.set(row,rowId(row));});missing.scrollIntoView({block:'center',behavior:'auto'});await wait(100);}}
  finally{for(const {element,top,left} of scroll)if(element.isConnected)element.scrollTo({top,left,behavior:'auto'});}
}
export async function waitNativeProductPageReady(shouldStop,{document:doc=globalThis.document,now=Date.now,wait=nativeWait}={}){const deadline=now()+30000,check=()=>{if(now()>=deadline)throw new Error('等待商品页面加载超时，请等待页面加载完成后重新开始优化');};for(;;){if(await shouldStop())return false;check();const before=nativeProductPageSnapshot(doc);if((before.hasProducts||before.pendingRows)&&!nativePageLoading(before.main)){if(!await ensureNativeProductRowsRendered(async()=>{const stop=await shouldStop();if(!stop)check();return stop;},{document:doc,now,wait})||await shouldStop())return false;check();const after=nativeProductPageSnapshot(doc);if(after.hasProducts&&!after.pendingRows&&after.page===before.page&&!nativePageLoading(after.main))return true;}await wait(100);}}
export async function advanceNativeProductPage(shouldStop,{document:doc=globalThis.document,now=Date.now,wait=nativeWait}={}){if(!await waitNativeProductPageReady(shouldStop,{document:doc,now,wait})||await shouldStop())return 'stopped';const before=nativeProductPageSnapshot(doc),next=before.main?.querySelector(paginationPrefixes.map(prefix=>'.'+prefix+'-pagination-item.'+prefix+'-pagination-item-next').join(','));if(!next)throw new Error('未找到商品列表的下一页按钮，请等待页面加载完成后重试');if(paginationPrefixes.some(prefix=>next.classList.contains(prefix+'-pagination-item-disabled'))||next.hasAttribute('disabled')||next.getAttribute('aria-disabled')==='true')return 'end';if(!before.page||!before.hasProducts)throw new Error('无法识别当前商品页码，请等待页面加载完成后重试');next.click();const deadline=now()+30000,changed=snapshot=>[...snapshot.ids].some(id=>!before.ids.has(id)),check=()=>{if(now()>=deadline)throw new Error('等待商品页面加载超时，请等待页面加载完成后重新开始优化');};for(;;){if(await shouldStop())return 'stopped';check();const current=nativeProductPageSnapshot(doc);if(current.page&&current.page!==before.page&&(changed(current)||current.pendingRows)&&!nativePageLoading(current.main)){if(!await ensureNativeProductRowsRendered(async()=>{const stop=await shouldStop();if(!stop)check();return stop;},{document:doc,now,wait})||await shouldStop())return 'stopped';check();const after=nativeProductPageSnapshot(doc);if(after.page===current.page&&!after.pendingRows&&changed(after)&&!nativePageLoading(after.main))return 'advanced';}await wait(100);}}

const productToolbarStyle = `
  .tk-native-controls .tk-risk-summary { display:flex; align-items:center; flex-wrap:wrap; gap:4px 10px;
    padding:6px 8px; margin:0 0 8px; border-radius:6px; font-size:12px; line-height:18px;
    background:var(--xg-surface,#fff); color:var(--xg-ink,#17243b) }
  .tk-native-controls .tk-risk-summary[data-hit] { background:var(--xg-warning-wash,#fff3df); color:var(--xg-warning,#9b5600) }
  .tk-native-controls .tk-risk-summary a { color:var(--xg-accent,#285ed1) }
  .tool[data-page-tool="products"] {
    width:min(476px,calc(100vw - 48px)); max-width:100%; padding:0;
    border:1px solid #526c83; border-radius:12px; color:#eaf5fe;
    background:radial-gradient(ellipse at 100% 0,#2c3356,transparent 48%),linear-gradient(112deg,#152b3a,#172539 65%);
    box-shadow:0 7px 22px #10243d37,inset 0 1px #a5d9e74a;
  }
  .tool[data-page-tool="products"] .tool-head { justify-content:start; gap:9px; padding:7px 11px; }
  .tool[data-page-tool="products"] .tool-head h3 { display:flex; align-items:center; gap:8px; font-size:13px; color:#e5faff; }
  .tool[data-page-tool="products"] .tool-head h3::before {
    content:""; display:block; width:16px; height:16px; flex:none;
    background:linear-gradient(135deg,#b6fff1,#82cfff 65%,#cbbaff);
    clip-path:polygon(50% 0,62% 36%,100% 50%,62% 63%,50% 100%,38% 63%,0 50%,38% 37%);
  }
  .tool[data-page-tool="products"] .tk-native-selection { display:inline; min-width:0; color:#c3d4e0; font-size:12px; }
  .tool[data-page-tool="products"] .close-tool {
    flex:none; margin-left:auto; min-height:28px; padding:3px 7px;
    border:1px solid transparent; color:#b1e5f4; background:transparent; font-size:12px;
  }
  .tool[data-page-tool="products"] .close-tool:hover { color:#effbff; border-color:#627a92; background:#283e52; }
  .tool[data-page-tool="products"] .tool-controls { margin:0; border-top:1px solid #3e5164; padding:7px 11px 10px; }
  .tk-native-controls { width:100%; min-width:0; }
  .tk-native-controls .tk-native-toolbar { display:flex; flex-wrap:wrap; gap:6px 9px; align-items:center; }
  .tk-native-controls label { display:inline-flex; align-items:center; gap:6px; }
  .tk-native-controls .tk-native-options { gap:8px 16px; margin-bottom:8px; }
  .tk-native-options label { font-size:12px; cursor:pointer; }
  .tk-native-options [role="switch"] {
    appearance:none; box-sizing:border-box; display:inline-grid; align-items:center; flex:none;
    width:28px; height:17px; margin:0; padding:2px; border:1px solid #73879c; border-radius:10px; background:#526579; cursor:pointer;
  }
  .tk-native-options [role="switch"]::before { content:""; display:block; width:11px; height:11px; border-radius:50%; background:#f8fcff; }
  .tk-native-options [role="switch"]:checked { justify-content:end; background:#8ce0e7; border-color:#b5f4fc; }
  .tk-native-options [role="switch"]:checked::before { background:#173543; }
  .tk-native-controls .tk-native-actions { display:flex; flex-wrap:wrap; gap:6px; }
  .tk-native-controls .tk-native-actions button {
    display:inline-flex; flex:1 1 auto; align-items:center; justify-content:center; gap:5px;
    min-height:30px; padding:4px 8px; border:1px solid #53657c; border-radius:7px; background:#29394d; color:#eff6fc;
    font:inherit; font-size:12px; line-height:1.4; white-space:nowrap;
  }
  .tk-native-controls .tk-native-actions button[data-native-action="download"] {
    border-color:#bdeef0; background:linear-gradient(110deg,#99f2ec,#9cd9ff); color:#132d40; font-weight:650;
  }
  .tk-native-controls .tk-native-actions svg { width:14px; height:14px; flex:none; }
  .tk-native-controls .tk-native-actions button:enabled:hover { filter:brightness(1.13); }
  .tk-native-controls .tk-native-actions button:disabled { opacity:.66; cursor:default; }
  .tk-native-controls .tk-native-ai-settings { margin-top:10px; padding-top:9px; border-top:1px solid #506075; }
  .tk-native-controls .tk-native-ai-settings h3 { margin:0 0 6px; font-size:13px; }
  .tk-native-controls .tk-native-ai-settings .tk-native-toolbar + .tk-native-toolbar { margin-top:8px; }
  .tool[data-page-tool="products"] .tk-native-controls :is(select, input:not([type="checkbox"]), .tk-native-ai-settings button, [data-native-action="ack"]) {
    color-scheme:dark; color:#eff6fc; background:#25374b; border:1px solid #596d81; border-radius:6px; font:inherit; font-size:12px; padding:4px 7px; max-width:100%;
  }
  .tool[data-page-tool="products"] .tk-native-controls label { max-width:100%; }
  .tool[data-page-tool="products"] .tk-native-controls [data-native-region] { width:86px; min-width:0; }
  .tool[data-page-tool="products"] .tk-native-controls p { margin:8px 0 0; font-size:12px; overflow-wrap:anywhere; }
  .tool[data-page-tool="products"] :is(button,input,select):focus-visible { outline:2px solid #9fe6ff; outline-offset:2px; }
  @media(max-width:540px) { .tool[data-page-tool="products"] { width:min(476px,calc(100vw - 24px)); } }
  @media(forced-colors:active) { .tk-native-options [role="switch"] { appearance:auto; } .tk-native-options [role="switch"]::before { display:none; } }
`;

const productActionIcons = {
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="1.3"/><path d="m4 17 5-5 3 3 3-4 5 6"/>',
  video: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M3 7V5l17-3 1 4-18 3m5-5 3 3m3-4 3 3"/>',
  cleanup: '<path d="M3 6h18M6 12h12m-8 6h4"/>',
};
function productActionIcon(action) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${productActionIcons[action]}</svg>`;
}

// Render only in the extension's own spans. Native product IDs stay untouched
// for selection, metrics and title actions, including virtualized merchant rows.
const riskSelector='[data-xg-native-risk]';
function nativeRiskRows(doc,appearanceHost,signal){
  const nodes=new Map();
  const win=doc.defaultView;
  let result=null,risks=new Map(),opened=null;
  function dismiss(){
    if(!opened)return;
    opened.removeAttribute('data-open');
    opened.removeAttribute('aria-describedby');
    opened=null;
  }
  function place(){
    if(!opened)return;
    const info=opened.firstElementChild,rect=opened.getBoundingClientRect();
    if(!opened.isConnected||rect.bottom<=0||rect.top>=win.innerHeight||
        rect.right<=0||rect.left>=win.innerWidth)return dismiss();
    const top=rect.bottom+info.offsetHeight+8<=win.innerHeight?rect.bottom:rect.top-info.offsetHeight;
    info.style.left=Math.max(8,Math.min(rect.left,win.innerWidth-info.offsetWidth-8))+'px';
    info.style.top=Math.max(8,Math.min(top,win.innerHeight-info.offsetHeight-8))+'px';
  }
  function show(badge){
    if(badge!==opened){
      dismiss();
      opened=badge;
      badge.dataset.open='true';
      badge.setAttribute('aria-describedby',badge.querySelector('ul').id);
    }
    place();
  }
  const clear=()=>{dismiss();for(const node of nodes.values())node.remove();nodes.clear();};
  win.addEventListener('resize',place,{signal});
  doc.addEventListener('scroll',place,{signal,capture:true,passive:true});
  doc.addEventListener('pointerdown',event=>{
    if(opened&&!opened.contains(event.target))dismiss();
  },{signal,capture:true});
  doc.addEventListener('keydown',event=>{
    if(!opened||event.defaultPrevented||event.key!=='Escape')return;
    const badge=opened;
    if(badge.contains(event.target)){
      event.preventDefault();event.stopPropagation();
      if(event.target!==badge)badge.focus({preventScroll:true});
    }else if(event.target!==doc.body&&event.target!==doc.documentElement)return;
    dismiss();
  },{signal});
  function appearance(){
    if(!appearanceHost)return;
    const tokens=doc.defaultView.getComputedStyle(appearanceHost);
    for(const node of nodes.values()){
      for(const token of ['ink','surface','line','warning','warning-wash','danger','danger-wash','accent']){
        const value=tokens.getPropertyValue('--xg-'+token).trim();
        if(value)node.style.setProperty('--xg-'+token,value);
      }
      node.style.setProperty('--xg-badge-pad',appearanceHost.dataset.xgDensity==='compact'?'1px 5px':'2px 6px');
    }
    place();
  }
  if(appearanceHost){
    const observer=new doc.defaultView.MutationObserver(appearance);
    observer.observe(appearanceHost,{attributes:true,attributeFilter:['data-xg-theme','data-xg-density']});
    signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  }
  signal.addEventListener('abort',clear,{once:true});
  function attach(element,risk){
    const badge=doc.createElement('span'),high=risk.level==='high';
    badge.dataset.xgNativeRisk=risk.product_id;
    badge.dataset.level=high?'high':'medium';
    if(risk.removed)badge.dataset.removed='true';
    badge.textContent=high?'疑似侵权':'风险提示';
    badge.tabIndex=0;
    badge.setAttribute('role','group');
    badge.setAttribute('aria-label',badge.textContent+'，商品 '+risk.product_id);
    const info=doc.createElement('span'),head=doc.createElement('b'),list=doc.createElement('ul');
    list.id='xg-product-reasons-'+crypto.randomUUID();
    head.textContent=high?'疑似侵权原因':'风险提示原因';
    const reasons=risk.reasons?.length?[...risk.reasons]:[high?'与判罚商品高度相似':'与判罚商品部分相似'];
    if(risk.removed)reasons.push('该商品已下架 / 删除');
    for(const reason of reasons){
      const row=doc.createElement('li');
      row.textContent=reason;
      list.append(row);
    }
    const link=doc.createElement('a');
    link.href=result.centerUrl;
    link.target='_blank';
    link.rel='noopener noreferrer';
    link.textContent='去运营中心查看';
    info.append(head,list,link);
    badge.append(info);
    badge.addEventListener('mouseenter',()=>show(badge));
    badge.addEventListener('mouseleave',()=>{
      if(opened===badge&&!badge.contains(doc.activeElement))dismiss();
    });
    badge.addEventListener('focusin',()=>show(badge));
    badge.addEventListener('focusout',event=>{
      if(opened===badge&&!badge.contains(event.relatedTarget))dismiss();
    });
    badge.addEventListener('keydown',event=>{
      if(event.target!==badge||!['Enter',' '].includes(event.key))return;
      event.preventDefault();event.stopPropagation();show(badge);
    });
    badge.addEventListener('click',event=>{
      event.stopPropagation();
      if(event.target===badge)show(badge);
    });
    element.after(badge);
    nodes.set(element,badge);
  }
  function prune(){
    for(const [element,node] of nodes){
      if(!element.isConnected||node!==element.nextElementSibling||
          node.dataset.xgNativeRisk!==element.textContent?.split(':')[1]?.trim()){
        if(opened===node)dismiss();
        node.remove();nodes.delete(element);
      }
    }
  }
  function draw(){
    if(!risks.size)return;
    let added=false;
    prune();
    for(const {id,element} of nativeProductRows(doc)){
      const risk=risks.get(id);
      if(risk&&!nodes.has(element)){attach(element,risk);added=true;}
    }
    if(added)appearance();
  }
  return {draw,clear,prune,set(value){
    clear();
    result=value;
    risks=new Map((value?.risks||[]).map(row=>[row.product_id,row]));
  }};
}

function riskSummary(result){
  const info=result?.summary;
  if(info?.detected_at==null||info.days_ago==null)return '';
  const date=info.days_ago===0?'今天':info.days_ago+' 天前';
  return `<p class="tk-risk-summary" role="status" ${info.total?'data-hit':''}>
    <span>侵权检测：上次同步 ${esc(date)}，${info.total?'发现 '+esc(info.total)+' 个疑似侵权商品（'+esc(info.on_sale)+' 个仍在售）':'未发现疑似侵权商品'}</span>
    ${info.total?' <a href="'+esc(result.centerUrl)+'" target="_blank" rel="noopener noreferrer">去运营中心查看</a>':''}</p>`;
}

export function mountNativeProductTools(host,{bridge,isCurrent=()=>host.isConnected,onBusy=()=>{},selectionStatus}={}){
  const doc=host.ownerDocument,win=doc.defaultView,controller=new AbortController(),signal=controller.signal,toolbar=doc.createElement('section'),dialog=doc.createElement('dialog'),style=doc.createElement('style'),pageStyle=doc.createElement('style');let state={},snapshot={status:'loading',products:[],selectedProductIds:[]},showExposure=false,showAi=false,showDay=30,filter={isShowDetailConfigs:false,impression_cnt_range_min:0,impression_cnt_range_max:0},config=cleanNativeProductConfig(),titleRegion='',busy=false,titleRunning=false,stopRequested=false,disposed=false,message='',revision=0,refreshing=false,refreshAgain=false,timer,dialogKind='',promptDraft='',pending=null,pointerGesture=null,paintQueued=false,settingsRefreshQueued=false;
  style.textContent='.tk-native-toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.tk-native-toolbar label{display:flex;gap:6px;align-items:center}.tk-native-cleanup{box-sizing:border-box;width:min(650px,calc(100vw - 32px));max-height:85vh;overflow:auto;padding:22px;border:1px solid var(--line,#dce3ed);border-radius:12px;background:var(--surface,#fff);color:var(--ink,#142236);font:inherit}.tk-native-ranges{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.tk-native-ranges label{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.tk-native-ranges input{width:70px}.tk-native-cleanup footer{display:flex;justify-content:flex-end;gap:10px;margin-top:20px}.tk-native-cleanup button{white-space:nowrap}';
  style.textContent+=nativeDialogCSS+'dialog.tk-native-cleanup{--native-dialog-width:680px}.tk-native-dialog .tk-native-ranges{display:grid;grid-template-columns:1fr;gap:14px}.tk-native-dialog .tk-native-ranges fieldset{min-width:0;margin:0;padding:0;border:0}.tk-native-dialog .tk-native-ranges legend{font-size:13px;color:var(--native-ink)}.tk-native-dialog .tk-native-ranges label{margin:6px 0 0}.tk-native-dialog .tk-native-ranges input{width:100%}.tk-native-dialog [data-native-prompt]{min-height:180px}';
  style.textContent+=productToolbarStyle;
  const selectionLabel=selectionStatus||doc.createElement('small');
  selectionLabel.classList.add('tk-native-selection');
  selectionLabel.setAttribute('aria-live','polite');
  toolbar.className='tk-native-controls';
  if(!selectionStatus)host.append(selectionLabel);
  pageStyle.textContent='.tk-native-exposure{padding:12px;background:#f5f8ff;color:#142236;font:12px system-ui}.tk-native-exposure>div{display:flex;flex-wrap:wrap;gap:8px 16px;margin-top:8px}.tk-native-exposure span{white-space:nowrap}';host.append(style,toolbar,dialog);doc.head.append(pageStyle);
  // The exposure panels live in merchant table rows outside the extension shadow.
  // Copy only their presentation values, without changing the table or fetching metrics.
  const appearanceHost=host.getRootNode().host;
  pageStyle.textContent+=`
    ${riskSelector}{display:inline-flex; margin-left:6px; border-radius:4px; padding:var(--xg-badge-pad,2px 6px);
      font:600 12px/16px system-ui; white-space:nowrap; cursor:help; background:var(--xg-warning-wash,#fff3df); color:var(--xg-warning,#9b5600)}
    ${riskSelector}[data-level="high"]{background:var(--xg-danger-wash,#fdeef0); color:var(--xg-danger,#bf3541)}
    ${riskSelector}[data-removed]:not([data-open]){opacity:.65}
    ${riskSelector}:focus-visible,${riskSelector} a:focus-visible{outline:2px solid var(--xg-accent,#285ed1);outline-offset:2px}
    ${riskSelector}>span{display:none;position:fixed;z-index:2147483646;box-sizing:border-box;
      width:min(300px,calc(100vw - 16px));max-height:50vh;overflow:auto;white-space:normal;
      padding:12px;border-radius:8px;border:1px solid var(--xg-line,#e2e7ef);color:var(--xg-ink,#17243b);
      background:var(--xg-surface,#fff);font:400 13px/20px system-ui;text-align:left;overflow-wrap:anywhere;box-shadow:0 4px 14px #10243d26}
    ${riskSelector}[data-open]>span{display:block}
    ${riskSelector} ul{list-style:disc;margin:6px 0;padding-left:18px}
    ${riskSelector} a{color:var(--xg-accent,#285ed1);text-decoration:underline}`;
  const riskRows=nativeRiskRows(doc,appearanceHost,signal);
  let riskResult=null,riskRevision=0;
  async function refreshRisks(clearOnly=false){
    if(!active()||!bridge.risks)return;
    const serial=++riskRevision;
    riskResult=null;
    riskRows.set(null);
    paint();
    if(clearOnly||!state.context)return;
    try{
      const value=await bridge.risks(state.context);
      if(!active()||serial!==riskRevision||!value?.enabled)return;
      riskResult=value;
      riskRows.set(value);
      if(snapshot.status==='ready')riskRows.draw();
      paint();
    }catch{/* Badge reads never block existing merchant actions. */}
  }
  if(appearanceHost){
    const syncExposureAppearance=()=>{
      if(!pageStyle.sheet)return;
      const [panel,fields]=pageStyle.sheet.cssRules,tokens=win.getComputedStyle(appearanceHost);
      panel.style.backgroundColor=tokens.getPropertyValue('--xg-accent-wash').trim()||'#f5f8ff';
      panel.style.color=tokens.getPropertyValue('--xg-ink').trim()||'#142236';
      panel.style.padding=tokens.getPropertyValue('--xg-row-pad').trim()||'12px';
      fields.style.columnGap=tokens.getPropertyValue('--xg-gap').trim()||'16px';
    };
    const appearanceObserver=new win.MutationObserver(syncExposureAppearance);
    appearanceObserver.observe(appearanceHost,{attributes:true,attributeFilter:['data-xg-theme','data-xg-density']});
    signal.addEventListener('abort',()=>appearanceObserver.disconnect(),{once:true});
    syncExposureAppearance();
  }
  const active=()=>!disposed&&isCurrent(),sameContext=value=>!state.context||value&&['sellerId','region','origin'].every(key=>value[key]===state.context[key]);
  let previousMarkup='';
  function paint(){if(!active())return;if(pointerGesture){paintQueued=true;return;}const ready=snapshot.status==='ready';
    const selection=ready?`已选 ${snapshot.selectedProductIds.length} 件`:snapshot.status==='loading'?'正在读取商品…':'商品列表未就绪';
    if(selectionLabel.textContent!==selection)selectionLabel.textContent=selection;
    const markup=`${riskSummary(riskResult)}<div class="tk-native-toolbar tk-native-options">
        <label><input type="checkbox" role="switch" data-native-exposure ${showExposure?'checked':''} ${busy?'disabled':''}>显示曝光</label>
        <label><input type="checkbox" role="switch" data-native-ai ${showAi?'checked':''}>显示AI优化</label>
        ${showExposure?`<label>天数<select data-native-day ${busy?'disabled':''}>${NATIVE_PRODUCT_DAYS.map(([label,value])=>`<option value="${value}" ${showDay===value?'selected':''}>${label}</option>`).join('')}</select></label>`:''}
      </div>
      <div class="tk-native-actions">
        <button type="button" data-native-action="download" ${busy||!ready?'disabled':''}>${productActionIcon('download')}下载商品原图</button>
        <button type="button" data-native-action="image" ${busy||!ready?'disabled':''}>${productActionIcon('image')}AI图片优化</button>
        <button type="button" data-native-action="video" disabled title="星轨暂未接入视频生成服务">${productActionIcon('video')}生成AI带货视频</button>
        <button type="button" data-native-action="cleanup" ${busy?'disabled':''}>${productActionIcon('cleanup')}清理无流量</button>
        ${state.materialImportEnabled===true?'<button type="button" data-native-action="material" disabled title="星轨暂不支持从商品页导入素材">存入素材库</button>':''}
      </div>
      ${showAi?`<section class="tk-native-ai-settings" aria-label="AI商品优化"><h3>AI商品优化</h3><div class="tk-native-toolbar">${NATIVE_PRODUCT_TOGGLES.map(([key,label])=>`<label><input type="checkbox" data-native-config="${key}" ${config[key]?'checked':''}>${label}</label>`).join('')}<label>当前地区<input data-native-region list="tk-native-regions" value="${esc(titleRegion)}" placeholder="选择搜索"></label><datalist id="tk-native-regions">${Object.entries(NATIVE_PRODUCT_REGIONS).map(([value,label])=>`<option value="${value}" label="${label}"></option>`).join('')}</datalist></div>
      ${config.isAiTitle?`<div class="tk-native-toolbar"><label><input type="checkbox" data-native-config="enableCustomPrompt" ${config.enableCustomPrompt?'checked':''}>自定义AI指令</label>${config.enableCustomPrompt?'<button type="button" data-native-action="prompt">配置</button>':''}</div>`:''}
      <div class="tk-native-toolbar">${titleRunning?`<button type="button" data-native-action="stop" ${state.canStop===false||!bridge.stop?'disabled':''}>结束优化</button>`:`<button type="button" data-native-action="start" ${busy||!ready||pending?'disabled':''}>开始优化页面商品</button>`}<button type="button" disabled title="请在星轨「插件配置」的「清除缓存」中管理本机标题结果">清除缓存</button><button type="button" data-native-action="settings" aria-label="AI商品优化设置">设置</button></div></section>`:''}
      ${pending?`<p role="alert">商品 ${esc(pending.productId)} 更新结果待核对。</p><button type="button" data-native-action="ack" ${busy?'disabled':''}>我已核对商品更新</button>`:''}${message?`<p role="status">${esc(message)}</p>`:''}`;
    if(markup!==previousMarkup){
      const focused=toolbar.getRootNode().activeElement;
      const focusKey=toolbar.contains(focused)&&focused.getAttributeNames().find(key=>key.startsWith('data-native-'));
      toolbar.innerHTML=markup;
      previousMarkup=markup;
      if(focusKey){
        const selector='['+focusKey+'="'+CSS.escape(focused.getAttribute(focusKey))+'"]';
        toolbar.querySelector(selector)?.focus({preventScroll:true});
      }
    }
  }
  function applyState(value){if(value.context&&!sameContext(value.context))throw new Error('店铺已切换，请重新打开商品管理工具');state={...state,...value};if(value.config)config=cleanNativeProductConfig(value.config);if([1,7,15,30].includes(value.showDay))showDay=value.showDay;if(value.filter)filter={...value.filter};if(value.titleRegion!==undefined)titleRegion=value.titleRegion;if(value.pending!==undefined)pending=value.pending;showExposure=config.showExposureInfo;showAi=config.showAiTitle;}
  async function refreshState(){
    const value=await bridge.getState();
    if(!active())return;
    if(!value?.context||state.context&&!sameContext(value.context)){
      void refreshRisks(true);
      throw new Error(value?.context?'店铺已切换，请重新打开商品管理工具':'未取得当前店铺身份，请刷新后重试');
    }
    const previous=showExposure,day=showDay;
    applyState(value);
    if(previous&&!showExposure||day!==showDay)removeNativeExposure(doc);
    paint();
    if(dialog.open&&dialogKind==='settings'){if(pointerGesture)settingsRefreshQueued=true;else showSettings();}
    if(showExposure&&snapshot.status==='ready')await refresh();
  }
  async function save(value,{preserveRegionInput=false}={}){try{const result=await bridge.savePreferences?.(value);if(active()&&result){applyState(result);if(preserveRegionInput){const field=toolbar.querySelector('[data-native-region]');if(field)field.value=titleRegion;}else paint();}return result;}catch(error){if(active()){message='设置保存失败：'+error.message;paint();}return null;}}
  async function refresh(){
    if(refreshing){refreshAgain=true;return;}
    refreshing=true;
    const current=revision;
    try{
      do{
        refreshAgain=false;
        const result=await bridge.selection();
        if(!active()||current!==revision)return;
        if(result.context&&!sameContext(result.context)){
          void refreshRisks(true);
          throw new Error('店铺已切换，请重新打开商品管理工具');
        }
        snapshot=result;
        if(snapshot.status==='ready')riskRows.draw();else riskRows.clear();
        paint();
        if(showExposure)await exposure(current);
      }while(refreshAgain&&active()&&current===revision);
    }catch(error){
      if(active()&&current===revision){
        if(error.scopeChanged)void refreshRisks(true);
        snapshot={status:'unavailable',products:[],selectedProductIds:[],error:error.message};
        message=error.message;removeNativeExposure(doc);riskRows.clear();paint();
      }
    }finally{refreshing=false;if(refreshAgain&&active()){refreshAgain=false;void refresh();}}
  }
  async function metricRows(rows,current){const result=await bridge.metrics({visibleIds:rows.map(row=>row.id),showDay,expected:state.context});if(!active()||current!==revision||!sameContext(result.context))throw new Error('页面或店铺已切换，本次曝光已丢弃');return Object.fromEntries(result.stats||[]);}
  async function exposure(current){const rows=nativeProductRows(doc).filter(row=>{const panel=row.tr.nextElementSibling?.querySelector(ownPanel);return !panel||panel.dataset.productId!==row.id||Number(panel.dataset.showDay)!==showDay;});if(!rows.length)return;const day=showDay,stats=await metricRows(rows,current);if(active()&&current===revision&&showExposure&&showDay===day)renderNativeExposure(rows,stats,day,{doc,isCurrent:()=>active()&&current===revision});}
  async function open(action){if(busy)return;busy=true;onBusy(true);paint();try{const result=await bridge.selection();if(!active())return;if(result.context&&!sameContext(result.context))throw new Error('店铺已切换，请重新打开工具');snapshot=result;const target=resolveNativeProductTargets(snapshot);if(target.truncated)message=`单次最多获取 ${target.truncated.max} 个商品，已按当前顺序选取前 ${target.truncated.max} 个（共 ${target.truncated.total} 个）`;
      await bridge.open({action,selectedIds:[...snapshot.selectedProductIds],visibleIds:snapshot.products.map(product=>product.productId),targetIds:target.ids,...(target.sourceProductIds?{sourceProductIds:target.sourceProductIds}:{}),detailMode:'advanced',expected:state.context});
    }catch(error){message=error.message;}finally{busy=false;onBusy(false);paint();}}
  async function startTitle(){if(busy||pending)return;busy=true;titleRunning=true;stopRequested=false;onBusy(true);const fixedConfig=nativeProductOperationConfig(config),fixedRegion=titleRegion,confirmed=new Set();let successCount=0,failCount=0,lastReason='';const stopped=async()=>stopRequested||!active();paint();
    try{while(!await stopped()){
      if(!await waitNativeProductPageReady(stopped,{document:doc}))break;const rows=nativeProductRows(doc),target=nativeTitleTargets(rows,doc),targetIds=target.selectedIds.length?target.targetIds:target.targetIds.filter(id=>!confirmed.has(id));
      if(targetIds.length){message='正在优化 '+targetIds.length+' 个商品';paint();const summary=await bridge.open({action:'title',visibleIds:rows.map(row=>row.id),selectedIds:target.selectedIds,targetIds,confirmedProductIds:[...confirmed],salesCount:target.salesCount,expectedConfig:fixedConfig,expectedTitleRegion:fixedRegion,expected:state.context});if(!active())break;if(!Number.isSafeInteger(summary?.successCount)||!Number.isSafeInteger(summary?.failCount))throw new Error('商品优化未返回实际结果，请重新读取后重试');successCount+=summary.successCount;failCount+=summary.failCount;for(const id of summary.succeededIds||[])if(targetIds.includes(id))confirmed.add(id);lastReason=summary.failed?.at(-1)?.reason||lastReason;if(summary.pending){pending=summary.pending;message=summary.message||'商品更新结果待核对，已停止后续商品';stopRequested=true;break;}if(summary.stop){stopRequested=true;break;}}
      message=`已优化 ${successCount} 个商品，失败 ${failCount} 个`+(lastReason?' · '+lastReason:'');paint();if(target.selectedIds.length)break;const next=await advanceNativeProductPage(stopped,{document:doc});if(next==='stopped')break;if(next==='end'){message=`已经到最后一页，优化完成！成功 ${successCount} 个，失败 ${failCount} 个`+(lastReason?' · '+lastReason:'');break;}
    }if(stopRequested&&!pending)message=`已结束优化，成功 ${successCount} 个，失败 ${failCount} 个`;
    }catch(error){message=error.message;if(error.configChanged)try{await refreshState();}catch{}finally{message=error.message;}}
    finally{busy=false;titleRunning=false;onBusy(false);paint();if(active())await refresh();}
  }
  async function stopTitle(){stopRequested=true;message='结束优化，等待在途商品实际结果';paint();try{await bridge.stop?.({expected:state.context});}catch(error){message=error.message;paint();}}
  function layoutDialog(){
    const close=doc.createElement('button');close.type='button';close.dataset.nativeAction='close-dialog';close.className='native-dialog-close';close.tabIndex=-1;close.setAttribute('aria-label','关闭');close.textContent='×';
    nativeDialogLayout(dialog,{closeButton:close});dialog.querySelector('footer button:last-child')?.classList.add('native-dialog-primary');
  }
  // Storage/selection notifications may arrive between pointerdown and click.
  // Keep the pressed native control connected until that click has been handled.
  host.addEventListener('pointerdown',event=>{const button=event.target.closest?.('button');if(event.button===0&&button&&!button.disabled)pointerGesture={};},{signal});
  const finishPointer=()=>{const gesture=pointerGesture;if(!gesture)return;win.setTimeout(()=>{if(pointerGesture!==gesture)return;pointerGesture=null;if(paintQueued){paintQueued=false;paint();}if(settingsRefreshQueued){settingsRefreshQueued=false;if(active()&&dialog.open&&dialogKind==='settings')showSettings();}},0);};
  win.addEventListener('pointerup',finishPointer,{signal});win.addEventListener('pointercancel',finishPointer,{signal});win.addEventListener('blur',finishPointer,{signal});
  function showSettings(){dialogKind='settings';dialog.className='tk-native-cleanup';dialog.setAttribute('aria-label','AI商品优化设置');dialog.innerHTML=`<h3>星轨 · AI商品优化设置</h3><h4>勾选设置</h4><label><input type="checkbox" data-native-config="autoSelect" ${config.autoSelect?'checked':''}>属性自动填充</label><p>目前仅保留此设置，尚未接入自动填充。</p><label>原产地<input data-native-origin list="tk-native-origins" value="${esc(config.originPreset)}" placeholder="选择或输入原产地"></label><datalist id="tk-native-origins">${NATIVE_PRODUCT_ORIGINS.map(value=>`<option value="${esc(value)}"></option>`).join('')}</datalist><footer><button type="button" data-native-action="cancel">取消</button><button type="button" data-native-action="save-settings">保存设置</button></footer>`;layoutDialog();if(!dialog.open)dialog.showModal();}
  function showPrompt(){dialogKind='prompt';promptDraft=config.customPrompt;dialog.className='tk-native-cleanup';dialog.setAttribute('aria-label','AI标题优化 - Prompt设置');dialog.innerHTML=`<h3>AI标题优化 - Prompt设置</h3><label><input type="checkbox" data-native-config="removeBrand" ${config.removeBrand?'checked':''}>去除品牌信息</label><p>开启后，AI会自动移除标题中的品牌名称和商标</p><h4>自定义AI提示词指令 - Prompt</h4><textarea data-native-prompt maxlength="1500" rows="12" style="width:100%;box-sizing:border-box" placeholder="输入自定义Prompt...">${esc(promptDraft)}</textarea><p>可以直接在Prompt中添加关键词。</p><footer><button type="button" data-native-action="save-prompt">保存并关闭</button></footer>`;layoutDialog();if(!dialog.open)dialog.showModal();}
  async function closeDialog(){if(dialogKind==='prompt')await save({config:{customPrompt:promptDraft}});dialog.close();dialogKind='';}
  function showCleanup(){dialogKind='cleanup';dialog.innerHTML=`<h3>星轨 · 筛选无流量商品</h3><p>默认勾选没有曝光和订单的商品，可自行定义筛选条件</p><h4>勾选设置</h4><label><input type="checkbox" data-native-detail ${filter.isShowDetailConfigs?'checked':''}>显示详细设置</label><div class="tk-native-ranges">${Object.entries(NATIVE_PRODUCT_STAT_LABELS).filter(([key])=>filter.isShowDetailConfigs||['order_cnt','impression_cnt'].includes(key)).map(([key,label])=>`<fieldset><legend>${label}</legend><div class="native-dialog-grid"><label>最小${label}<input type="number" data-native-range="${key}_range_min" value="${esc(filter[key+'_range_min']??'')}" placeholder="最小${label}" step="${/ctr|cvr/.test(key)?'.01':'1'}"></label><label>最大${label}<input type="number" data-native-range="${key}_range_max" value="${esc(filter[key+'_range_max']??'')}" placeholder="最大${label}" step="${/ctr|cvr/.test(key)?'.01':'1'}"></label></div></fieldset>`).join('')}</div><p><button type="button" data-native-action="clear-filter">清空选项</button></p><label>天数阈值<select data-native-cleanup-day>${NATIVE_PRODUCT_DAYS.map(([label,value])=>`<option value="${value}" ${showDay===value?'selected':''}>${label}</option>`).join('')}</select></label><p>筛选 ${showDay} 天之内的流量数据</p><footer><button type="button" data-native-action="cancel">取消</button><button type="button" data-native-action="confirm-cleanup">确认勾选</button></footer>`;dialog.className='tk-native-cleanup';dialog.setAttribute('aria-label','筛选无流量商品');layoutDialog();if(!dialog.open)dialog.showModal();}
  async function cleanup(){if(busy)return;busy=true;onBusy(true);dialog.querySelectorAll('button,input,select').forEach(node=>node.disabled=true);paint();const current=++revision;try{const rows=nativeProductRows(doc),stats=await metricRows(rows,current);if(!active()||current!==revision)return;const result=selectNativeNoTraffic(rows,stats,filter,()=>active()&&current===revision);message=`成功勾选 ${result.selectedCount} 个无流量商品`+(result.skippedCount?`，跳过 ${result.skippedCount} 个无数据产品`:'');dialog.close();await refresh();}catch(error){message=error.message;}finally{busy=false;onBusy(false);dialog.querySelectorAll('button,input,select').forEach(node=>node.disabled=false);paint();}}
  host.addEventListener('click',async event=>{const button=event.target.closest('button');if(!button||button.disabled)return;const action=button.dataset.nativeAction;if(['download','image'].includes(action))await open(action);if(action==='start')await startTitle();if(action==='stop')await stopTitle();if(action==='settings')showSettings();if(action==='prompt')showPrompt();if(['cancel','close-dialog','save-settings','save-prompt'].includes(action))await closeDialog();if(action==='cleanup')showCleanup();if(action==='confirm-cleanup')await cleanup();if(action==='clear-filter'){for(const key of Object.keys(filter))if(key.includes('_range_'))delete filter[key];void save({filter});showCleanup();}if(action==='ack'){if(!bridge.ackPending){message='商品更新核对入口尚未接入';paint();return;}try{await bridge.ackPending({expected:state.context,pendingToken:JSON.stringify(pending)});pending=null;await refreshState();}catch(error){message=error.message;paint();}}},{signal});
  host.addEventListener('input',event=>{if(event.target.hasAttribute('data-native-prompt'))promptDraft=event.target.value;},{signal});
  host.addEventListener('focusout',event=>{if(event.target.hasAttribute('data-native-prompt'))void save({config:{customPrompt:promptDraft}});},{signal});
  host.addEventListener('change',async event=>{const input=event.target;if(input.hasAttribute('data-native-exposure')){showExposure=input.checked;config.showExposureInfo=showExposure;revision++;if(!showExposure)removeNativeExposure(doc);paint();await save({config:{showExposureInfo:showExposure}});await refresh();}if(input.hasAttribute('data-native-ai')){showAi=input.checked;config.showAiTitle=showAi;paint();await save({config:{showAiTitle:showAi}});}if(input.hasAttribute('data-native-day')||input.hasAttribute('data-native-cleanup-day')){showDay=Number(input.value);config.showDay=showDay;revision++;removeNativeExposure(doc);void save({showDay});paint();if(dialog.open&&dialogKind==='cleanup')showCleanup();if(showExposure)await refresh();}if(input.hasAttribute('data-native-detail')){filter.isShowDetailConfigs=input.checked;void save({filter});showCleanup();}if(input.dataset.nativeRange){filter[input.dataset.nativeRange]=input.value===''?undefined:Number(input.value);void save({filter});}if(input.dataset.nativeConfig){config[input.dataset.nativeConfig]=input.checked;if(input.dataset.nativeConfig==='autoSelect')message='仅保存此设置，暂不自动填充商品属性。';paint();await save({config:{[input.dataset.nativeConfig]:input.checked}});}if(input.hasAttribute('data-native-origin')){config.originPreset=input.value.trim()||'中国';await save({config:{originPreset:config.originPreset}});}if(input.hasAttribute('data-native-region')){titleRegion=input.value.trim().replace('LOCAL-','')||state.context.region;await save({titleRegion},{preserveRegionInput:true});}},{signal});
  dialog.addEventListener('cancel',event=>{event.preventDefault();void closeDialog();},{signal});
  const schedule=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(active()&&!busy)void refresh();},250);};doc.addEventListener('change',event=>{if(event.target.closest?.('#product-table-container'))schedule();},{signal});
  const ownNodes=[ownPanel,ownRow,riskSelector].join(',');
  const observer=new MutationObserver(records=>{if(records.some(record=>{
    const node=record.target.nodeType===1?record.target:record.target.parentElement;
    const changes=[...record.addedNodes,...record.removedNodes];
    if(changes.length&&changes.every(node=>node.nodeType===1&&node.matches(ownNodes)))return false;
    return node&&!node.closest?.(ownNodes)&&!host.contains(node)&&(node.closest?.('#product-table-container')||
      changes.some(node=>node.nodeType===1&&(node.id==='product-table-container'||node.querySelector?.('#product-table-container'))));
  })){riskRows.prune();schedule();}});
  observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','aria-busy','aria-checked','checked'],characterData:true});
  paint();void(async()=>{try{await refreshState();void refreshRisks();await refresh();}catch(error){if(active()){message=error.message;paint();}}})();
  return {refresh,refreshState,refreshRisks,get busy(){return busy;},destroy(){if(titleRunning)void Promise.resolve(bridge.stop?.({expected:state.context})).catch(()=>{});disposed=true;stopRequested=true;revision++;clearTimeout(timer);controller.abort();observer.disconnect();if(dialog.open)dialog.close();removeNativeExposure(doc);pageStyle.remove();style.remove();toolbar.remove();dialog.remove();if(!selectionStatus)selectionLabel.remove();}};
}
