import * as platform from './platform.js';
import {navIcon} from './nav-icons.js';
import {presets} from './providers.js';
import {filterProducts,sortProducts,formatMetric,metricNumber,selectMetric} from './model.js';
import {prepareProductCache,saveProductPages,discardProductCache,getMetricCache,saveMetricCache,clearProductSnapshots} from './product-cache.js';
import {OPPORTUNITIES_PAGE_SIZE,OPPORTUNITY_PAGE_SIZE_OPTIONS,opportunityColumns,sortOpportunityRows,opportunityCsv,opportunityCategorySelection} from './opportunity-model.js';
import {FLASH_PAGE_SIZE,FLASH_GROUP_SIZE,FLASH_MAX_GROUP_SIZE,previewFlashPrices,buildFlashSaleProducts,flashSaleSchedule} from './flash-sale-model.js';
import {runFlashSaleBatch} from './flash-sale-task.js';

const root=document.getElementById('app'),modal=document.getElementById('modal');
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const safeUrl=value=>{try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}};
const btn=(label,action='',extra='')=>'<button type="button" '+(action?'data-action="'+esc(action)+'"':'disabled title="初版尚未接通"')+' '+extra+'>'+esc(label)+'</button>';
const notice=(text,type='')=>'<p class="notice '+type+'">'+esc(text)+'</p>';
const option=(value,label,selected)=>'<option value="'+esc(value)+'"'+(String(value)===String(selected)?' selected':'')+'>'+esc(label)+'</option>';
let ui,metrics,saved,ctx={connected:false};
let state={view:'products',products:[],selected:new Set(),selectedMetrics:[],page:1,pageSize:50,total:null,hasMore:false,loading:false,error:'',warnings:[],context:null,metricsLoaded:false,loadedAt:null,showFilters:false,showExposure:false,filters:{keyword:'',categoryId:'',days:'',updateDays:'',duplicateTitleOnly:false,exposure:[]},sort:{},settings:{preset:'openai',type:'openai',baseUrl:presets[0].baseUrl,textModel:'',imageModel:'',imageProtocol:''},apiKey:'',tasks:[],models:[],studioType:'',studioPrompt:'',studioImage:'',studioSize:'1024x1024',studioCount:1,titleProduct:null,titlePrompt:'',titleResult:''};
const active=new Map();
const newOpportunityState=()=>({items:[],page:1,pageSize:OPPORTUNITIES_PAGE_SIZE,total:null,
  hasMore:false,loaded:false,loading:false,error:'',keyword:'',failedRequest:null,
  categoryDraft:[],categories:null,types:[],opportunityType:undefined,sort:{}});
let opportunities=newOpportunityState();
let opportunityExport=null;
let productMetricsLoading=false;
let productListLoading=false,productMetricsSerial=0,productStats=new Map(),reloadClearedMetrics=false;
let productCategories=[],productCategoryDraft=[],productCategorySelection=[];
let productWrite=null,productWriteBusy=false,titleQueue=[],trafficFilter=null;
let officialQueue=[];
const newFlashSaleState=()=>({items:[],ids:new Set(),selected:new Set(),total:null,nextPage:1,page:1,keyword:'',loading:false,
  error:'',context:null,pending:null,config:{groupSize:FLASH_GROUP_SIZE,skuOverrides:{},...Object.fromEntries(
    (ui?.pages.flashsales.fields??[]).filter(field=>field.default!=null).map(field=>[field.key,field.default]))}});
let flashSale=newFlashSaleState();
let flashPlan=null,flashTask=null;
const productPageSizes=[50,100,500,1000];
const productFetchPageSize=50;
let toastTimer,scopeGeneration=0,loadSerial=0,lastRenderedView=null,navCollapsed=false;
const scrollPositions=new Map();
const embeddedPanelId=new URLSearchParams(location.search).get('panel')||'';
const trialVersion=platform.isExtension?chrome.runtime.getManifest().version:'0.2.24';
function notifyPanel(){
  const scope=state.view==='opportunities'?opportunities.context:state.view==='flashsales'?flashSale.context:state.context;
  if(platform.isExtension&&embeddedPanelId)chrome.runtime.sendMessage({type:'PANEL_STATE',panelId:embeddedPanelId,busy:active.size>0||productWriteBusy||flashTask?.running===true,sellerId:scope?.sellerId||'',apiOrigin:scope?.origin||'',region:scope?.region||''}).catch(()=>{});
}
function toast(text){const node=document.getElementById('toast');node.textContent=text;node.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove('visible'),5000);}
function rows(){return sortProducts(filterProducts(state.products,state.filters),state.sort);}
function productPage(data=rows()){const start=(state.page-1)*state.pageSize;return data.slice(start,start+state.pageSize);}
function preferences(){return {view:state.view,selectedMetrics:state.selectedMetrics,pageSize:state.pageSize,navCollapsed};}
async function persistPreferences(){await platform.saveLocal({preferences:preferences()});}
async function persistTasks(){await platform.saveLocal({tasks:state.tasks.slice(0,30)});}
function headings(){return ui.pages[state.view]||{};}
function metricLabel(key){return metrics.options.find(item=>item.key===key)?.label||key;}
function recentProductDates(days=7){
  const today=new Date(),start=new Date(today);
  start.setDate(start.getDate()-days);
  return [start,today].map(date=>[date.getFullYear(),date.getMonth()+1,date.getDate()].map(value=>String(value).padStart(2,'0')).join('-'));
}
let dateRange=recentProductDates();
function render(){
  const oldMain=root.querySelector('.main'),oldSidebar=root.querySelector('.nav-items'),oldTable=root.querySelector('.table-wrap');
  if(oldMain&&lastRenderedView)scrollPositions.set(lastRenderedView,{top:oldMain.scrollTop,tableTop:oldTable?.scrollTop||0,tableLeft:oldTable?.scrollLeft||0});
  const sidebarTop=oldSidebar?.scrollTop||0,sidebarLeft=oldSidebar?.scrollLeft||0;
  let previous='';
  const nav=ui.menu.map(item=>{const group=item.group===previous?'':'<div class="caption">'+esc(item.group)+'</div>';previous=item.group;return group+'<button type="button" class="nav" data-nav="'+esc(item.id)+'" '+(state.view===item.id?'aria-current="page"':'')+' title="'+esc(item.label)+'" aria-label="'+esc(item.label)+'">' +navIcon(item.id)+'<span class="nav-label">'+esc(item.label)+'</span></button>';}).join('');
  const item=ui.menu.find(item=>item.id===state.view)||ui.menu[0];
  root.innerHTML='<div class="shell'+(navCollapsed?' nav-collapsed':'')+(embeddedPanelId?' embedded':'')+'"><header class="chrome"><a class="skip-link" href="#workspace">跳到当前页面内容</a><div class="brand"><span class="logo" aria-hidden="true">极</span>'+esc(ui.brand||'TK极光')+'<span class="version">个人试用版 '+esc(trialVersion)+'</span></div><div class="connection" data-connected="'+ctx.connected+'">'+esc(ctx.connected?(state.context?'店铺 '+state.context.sellerId:'商家页面已连接'):'本地试运行 · 店铺未连接')+'</div></header><div class="layout"><nav class="sidebar" aria-label="主菜单"><div class="nav-items">'+nav+'</div>'+'<button type="button" class="nav-collapse" data-action="nav-collapse" aria-label="折叠菜单" title="'+(navCollapsed?'展开菜单':'收起菜单')+'" aria-expanded="'+(!navCollapsed)+'">'+navIcon(navCollapsed?'expand':'collapse')+'<span class="nav-label">收起菜单</span></button>'+'</nav><main class="main" id="workspace" tabindex="-1"><div class="heading"><h1>'+esc(state.titleProduct&&state.view==='products'?'AI 标题优化工作台':item.label)+'</h1>'+'</div>'+renderBody()+'</main></div></div>';
  const position=scrollPositions.get(state.view);const main=root.querySelector('.main');if(position&&main)main.scrollTop=position.top;const side=root.querySelector('.nav-items');if(side){side.scrollTop=sidebarTop;side.scrollLeft=sidebarLeft;}const table=root.querySelector('.table-wrap');if(position&&table){table.scrollTop=position.tableTop;table.scrollLeft=position.tableLeft;}lastRenderedView=state.view;notifyPanel();
}
function renderBody(){
  if(state.view==='products')return state.titleProduct?titleWorkspace():products();
  if(state.view==='opportunities')return opportunityWorkspace();
  if(state.view==='flashsales')return flashSaleWorkspace();
  if(state.view==='settings')return settings()+cacheSettings(headings());
  if(state.view==='studio')return studio();
  if(state.view==='updates')return updates();
  return originalPage();
}
function opportunityWorkspace(){
  const o=opportunities,canRead=ctx.canReadOpportunities;
  const columns=opportunityColumns(o.typeConfig,o.items);
  const type2=columns.includes('搜索次数');
  const disabled=!canRead||o.loading;
  const empty=o.loading?'正在读取商机…':o.loaded?'暂无商机数据':'尚未读取商机';
  const status=canRead?'':notice('请在已登录的商家后台打开商品机会。');
  return `${status}
    ${o.error?`<div class="retry-notice" role="alert">${notice(o.error,'error')}${canRead?btn('重试','retry-opportunities'):''}</div>`:''}
    <form id="opportunity-search" class="toolbar">
      <input name="keyword" aria-label="商机名称" placeholder="请输入商机名称" value="${esc(o.keyword)}" ${disabled?'disabled':''}>
      ${btn(o.categoryDraft.length?'商机类目（'+o.categoryDraft.length+'）':'选择商机类目','choose-opportunity-categories',disabled?'disabled':'')}
      <button type="submit" class="primary" ${disabled?'disabled':''}>搜索</button>
      ${btn('清空','clear-opportunities',disabled?'disabled':'')}
    </form>
    <div class="toolbar" aria-label="商机操作">
      ${o.types.length?`<div class="page-steps" role="group" aria-label="商机类型">${o.types.map((type,index)=>{
        const selected=type.val===o.opportunityType;
        return btn(type.name,'switch-opportunity-type',`data-type-index="${index}" aria-pressed="${selected}" ${selected?'class="primary"':''} ${disabled?'disabled':''}`);
      }).join('')}</div>`:''}
      ${btn('提报功能说明','opportunity-help')}${btn('提报记录')}
      <label class="check" title="提报功能待接入"><input type="checkbox" checked disabled>不重复提报</label>
      ${btn('一键提报全店商品')}${btn('批量采集')}${btn('导出商机','export-opportunities',disabled?'disabled':'')}
    </div>
    <div class="table-wrap" tabindex="0" role="region" aria-label="商品机会列表" aria-busy="${o.loading}">
      <table class="opportunity-table" style="--opportunity-columns:${columns.length}">
        <thead><tr>${columns.map(label=>opportunityHead(label,o.sort)).join('')}</tr></thead>
        <tbody>${o.items.length?sortOpportunityRows(o.items,o.sort.key,o.sort.direction).map(row=>opportunityRow(row,type2)).join(''):`<tr><td class="empty" colspan="${columns.length}"><span class="empty-message">${esc(empty)}</span></td></tr>`}</tbody>
      </table>
    </div>
    <div class="pagination">
      <span class="select-count">${o.total===null?'':'共 '+esc(o.total)+' 条商机'}</span>
      <select data-opportunity-size aria-label="每页商机数量" ${disabled?'disabled':''}>${OPPORTUNITY_PAGE_SIZE_OPTIONS.map(size=>option(size,size+' / 页',o.pageSize)).join('')}</select>
      <div class="page-steps">
        ${btn('上一页','previous-opportunities',disabled||o.page<=1?'disabled':'')}
        ${opportunityPages(o,disabled)}
        ${btn('下一页','next-opportunities',disabled||!o.hasMore?'disabled':'')}
      </div>
    </div>`;
}

function opportunityHead(label,sort){
  const key={'搜索次数':'search_volume','在售商品':'online_products'}[label];
  if(!key)return `<th scope="col">${esc(label)}</th>`;
  const direction=sort.key===key?sort.direction:null;
  return `<th scope="col" aria-sort="${direction==='asc'?'ascending':direction==='desc'?'descending':'none'}">
    ${btn(label+(direction==='asc'?' ↑':direction==='desc'?' ↓':' ↕'),'sort-opportunities',`data-key="${key}" aria-label="按${label}排序"`)}
  </th>`;
}

function opportunityPages(o,disabled){
  return numberedPages(o.page,Math.ceil(o.total/o.pageSize),'jump-opportunity-page',disabled);
}

function numberedPages(current,totalPages,action,disabled){
  if(totalPages<2)return `<span>第 ${esc(current)} 页</span>`;
  const start=Math.max(1,Math.min(current-2,totalPages-4));
  const range=Array.from({length:Math.min(5,totalPages)},(_,i)=>start+i);
  const pageButton=page=>btn(String(page),action,`data-page="${page}" aria-label="第 ${page} 页" ${page===current?'aria-current="page" disabled':disabled?'disabled':''}`);
  return `${start>1?pageButton(1)+(start>2?'<span>…</span>':''):''}${range.map(pageButton).join('')}${range.at(-1)<totalPages?(range.at(-1)<totalPages-1?'<span>…</span>':'')+pageButton(totalPages):''}`;
}

function opportunityRow(row,type2){
  const image=safeUrl(Array.isArray(row.pic_url)?row.pic_url[0]:'');
  const title=esc(row.lead_name);
  const metrics=[...(!type2&&row.search_volume&&row.search_volume!=='0'?[`搜索：${opportunityCount(row.search_volume)} 次`]:[]),
    ...(row.l30d_sales_volume&&row.l30d_sales_volume!=='0'?[`30天销量：${opportunityCount(row.l30d_sales_volume)}`]:[])];
  return `<tr data-lead-id="${esc(row.lead_id)}">
    <td><div class="product-info">
      ${image?`<img src="${esc(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}
      <div class="product-details"><p class="product-title" title="${title}">${title}</p>
        ${row.category_path?`<small>${esc(row.category_path)}</small>`:''}
        <div class="opportunity-tags">${row.clue_tag_info_list.map(tag=>tag.tag_name?`<span class="pill">${esc(tag.tag_name)}</span>`:'').join('')}</div>
      </div></div></td>
    ${type2?`<td>${opportunityTrend(row.search_volume,row.search_volume_ring_ratio)}</td><td>${opportunityTrend(row.online_products,row.online_products_ring_ratio)}</td>`:''}
    <td>${metrics.map(value=>`<div>${esc(value)}</div>`).join('')}</td>
    <td class="muted">-</td>
    <td><div class="opportunity-actions">${btn('以图搜款(1688)')}${btn('以图搜款(亚马逊)')}</div></td>
  </tr>`;
}

function opportunityCount(value){return typeof value==='number'?value.toFixed(0):String(value);}
function opportunityTrend(value,trend){
  const label=esc(String(value??'').trim()||'-');
  const raw=String(trend??'').trim();
  const number=Number.parseFloat(raw.replaceAll(',',''));
  if(!Number.isFinite(number))return label;
  const percent=raw.endsWith('%')?number:number*100;
  const indicator=percent>0?'▲ ':percent<0?'▼ ':'';
  const tone=percent>0?'stock-positive':percent<0?'stock-low':'muted';
  return `${label}<small class="opportunity-trend ${tone}">${indicator}${Math.abs(percent).toFixed(2)}%</small>`;
}

function requestOpportunity(o,options){
  return platform.readOpportunities({...options,contextEpoch:ctx.epoch,
    expectedSellerId:o.context?.sellerId,expectedRegion:o.context?.region,expectedOrigin:o.context?.origin});
}

async function loadOpportunities({page=1,pageSize=opportunities.pageSize,
  keyword=opportunities.keyword,categoryInfos=opportunities.categoryDraft,opportunityType=opportunities.opportunityType}={}){
  const o=opportunities;
  if(!ctx.canReadOpportunities||o.loading)return;
  o.loading=true;
  o.error='';
  render();
  try{
    const data=await requestOpportunity(o,{page,pageSize,keyword,categoryInfos,opportunityType});
    if(o!==opportunities)return;
    Object.assign(o,{types:data.types,typeConfig:data.typeConfig,opportunityType:data.opportunityType});
    if(data.readError)throw new Error(data.readError);
    Object.assign(o,{items:data.opportunities,page:data.page,pageSize:data.pageSize,total:data.total,
      hasMore:data.hasMore,context:data.context,keyword:data.keyword,categoryDraft:data.categoryInfos,loaded:true,failedRequest:null});
    notifyPanel();
  }catch(error){
    if(o===opportunities){
      Object.assign(o,{items:[],total:null,hasMore:false,loaded:false,error:error.message,failedRequest:{page,pageSize,keyword,categoryInfos,opportunityType}});
    }
  }finally{
    if(o===opportunities){
      o.loading=false;
      if(state.view==='opportunities')render();
    }
  }
}

async function openOpportunityCategories(){
  const o=opportunities;
  modal.innerHTML=`<div class="modal-head"><h2>选择商机类目</h2>${btn('关闭','close-modal')}</div>
    <label class="field">筛选类目<input id="opportunity-category-search" placeholder="输入类目名称"></label>
    <p id="opportunity-category-status" class="muted" role="status"></p>
    <div id="opportunity-category-options"></div><div class="modal-foot">${btn('清空类目','clear-opportunity-categories')}${btn('完成','close-modal','class="primary"')}</div>`;
  modal.showModal();
  const list=modal.querySelector('#opportunity-category-options');
  const update=()=>{if(o===opportunities&&list.isConnected)renderOpportunityCategories();};
  if(!o.categories){
    list.textContent='正在加载类目…';
    try{o.categories=(await requestOpportunity(o,{categories:true})).categories;}
    catch(error){if(list.isConnected)list.textContent=error.message;return;}
  }
  update();
}

function renderOpportunityCategories(){
  const list=modal.querySelector('#opportunity-category-options'),status=modal.querySelector('#opportunity-category-status');
  const o=opportunities;
  if(!list||!o.categories)return;
  const query=modal.querySelector('#opportunity-category-search').value.trim().toLowerCase();
  const selected=opportunityCategorySelection(o.categories,o.categoryDraft);
  const matches=o.categories.filter(item=>item.label.toLowerCase().includes(query));
  status.textContent=`已选 ${o.categoryDraft.length} 项`;
  list.innerHTML=matches.map(item=>`<label class="check"><input type="checkbox" data-opportunity-category="${esc(item.id)}" ${selected.get(item.id)==='checked'?'checked':''}>${esc(item.label)}</label>`).join('')||'<p class="muted">没有匹配的类目</p>';
  for(const input of list.querySelectorAll('[data-opportunity-category]')){
    input.indeterminate=selected.get(input.dataset.opportunityCategory)==='partial';
  }
}

async function exportOpportunities(){
  const o=opportunities;
  if(opportunityExport)return;
  if(!o.items.length){toast('当前没有商机数据可导出');return;}
  const task={cancelled:false};
  opportunityExport=task;
  const pages=Math.ceil(o.total/OPPORTUNITIES_PAGE_SIZE);
  const {keyword,categoryDraft:categoryInfos,opportunityType}=o;
  const items=[];
  modal.innerHTML=`<div class="modal-head"><h2>导出商机数据</h2>${btn('取消导出','cancel-opportunity-export')}</div>
    <p id="opportunity-export-progress" role="status"></p>`;
  modal.showModal();
  try{
    for(let page=1;page<=pages&&!task.cancelled&&o===opportunities;page++){
      modal.querySelector('#opportunity-export-progress').textContent=`正在读取第 ${page} / ${pages} 页`;
      const data=await requestOpportunity(o,{page,pageSize:OPPORTUNITIES_PAGE_SIZE,keyword,categoryInfos,opportunityType,exportPage:true});
      if(task.cancelled||o!==opportunities)return;
      if(data.readError)throw new Error(data.readError);
      items.push(...data.opportunities);
    }
    if(task.cancelled||o!==opportunities)return;
    if(!items.length){toast('没有获取到商机数据');return;}
    platform.download(opportunityCsv(items,o.typeConfig),`商机数据_${Date.now()}.csv`,'text/csv;charset=utf-8');
    toast(`已导出 ${items.length} 条商机`);
  }catch(error){if(!task.cancelled&&o===opportunities)toast(error.message);}
  finally{
    if(opportunityExport===task){opportunityExport=null;if(modal.querySelector('#opportunity-export-progress')&&modal.open)modal.close();}
  }
}
function products(){
  const page=ui.pages.products||{},data=rows();
  const supported={'筛选商品':'toggle-filter','曝光筛选':'toggle-exposure','列':'columns','数据导出':'export','AI图片优化':'open-image',
    '清理无流量':'open-traffic-filter','批量优化激活':'optimize-selected','侵权检测':'infringement-info'};
  const toolbar=(page.buttons||[]).map(label=>{
    if(label==='秒杀引流')return btn(label,'flash-lead-info');
    const action=supported[label];
    const expanded=action==='toggle-filter'?state.showFilters:action==='toggle-exposure'?state.showExposure:null;
    return btn(label,action,expanded===null?'':'aria-pressed="'+expanded+'"');
  }).join('');
  return (!ctx.connected?notice('本地试运行可检查界面和配置 AI。读取真实商品时，请在已登录的商家后台打开网页内的 TK极光。'):'')+
    (state.error?'<div class="retry-notice" role="alert">'+notice(state.error,'error')+(ctx.canReadProducts?btn('重试','load-products'):'')+'</div>':'')+
    '<div data-product-warnings>'+state.warnings.map(w=>notice(w)).join('')+'</div>'+
    (ctx.canReadProducts?'<div class="product-status-grid" data-product-summary>'+productSummary()+'</div>':'')+
    '<div class="toolbar">'+toolbar+'</div>'+(state.showFilters?productFilters():'')+(state.showExposure?exposureFilters():'')+infringementFilters(page)+
    productTable(productPage(data))+
    '<div class="pagination" data-product-pagination>'+productPagination(data.length)+'</div>'+
    (state.selected.size?`<div class="footer">${btn('批量下架','write-selected',`data-kind="deactivate" ${productWriteDisabled()}`)}${btn('批量删除','write-selected',`data-kind="delete" ${productWriteDisabled()}`)}</div>`:'');
}
function flashSaleRows(f=flashSale){
  const keyword=f.keyword.trim().toLowerCase();
  return !keyword?f.items:f.items.filter(product=>String(product.name??'').toLowerCase().includes(keyword)||
    product.id===keyword||product.skus?.some(sku=>String(sku.sku_id)===keyword));
}
function flashActivityUrl(){return new URL('/promotion/marketing-tools/management?tab=3',ctx.url).href;}
function flashSaleWorkspace(){
  const f=flashSale;
  if(!ctx.canReadProducts)return notice('请在已登录的商家后台打开秒杀管理。');
  const rows=flashSaleRows(),pageCount=Math.max(1,Math.ceil(rows.length/FLASH_PAGE_SIZE));
  const current=rows.slice((f.page-1)*FLASH_PAGE_SIZE,f.page*FLASH_PAGE_SIZE);
  const complete=f.total!==null&&f.items.length===f.total&&!f.error;
  const status=f.loading?`正在读取秒杀商品${f.total===null?'':` · ${f.items.length}/${f.total}`}`:
    f.total===null?'尚未读取秒杀商品':`已读取 ${f.items.length}/${f.total} 件候选商品`;
  const fields=Object.fromEntries(headings().fields.map(field=>[field.key,renderField(field)]));
  function renderField(field){
    if(field.key==='limitUser')return '<label class="field">客户限购<input type="number" disabled aria-describedby="flash-limit-help"></label>';
    const value=f.config[field.key]??field.default??'';
    const dependency=Object.entries(field.visibleWhen||{})[0];
    const hidden=dependency&&dependency[1]!==f.config[dependency[0]];
    const attributes=dependency?`data-flash-dependency="${esc(dependency[0])}" data-flash-value="${esc(dependency[1])}" ${hidden?'hidden':''}`:'';
    if(field.options)return `<label class="field flash-mode">${esc(field.label)}<select name="${field.key}">${field.options.map(item=>option(item.value,item.label,value)).join('')}</select></label>`;
    if(field.type==='datetime-range')return `<fieldset class="flash-date-range" ${attributes}><legend>${esc(field.label)}</legend>
      <label class="field">开始<input type="datetime-local" name="start" value="${esc(f.config.start)}" required ${hidden?'disabled':''}></label>
      <label class="field">结束<input type="datetime-local" name="end" value="${esc(f.config.end)}" required ${hidden?'disabled':''}></label></fieldset>`;
    return `<label class="field" ${attributes}>${esc(field.label)}<input name="${field.key}" type="number" value="${esc(value)}"
      ${field.min!=null?`min="${field.min}"`:''} ${field.max!=null?`max="${field.max}"`:''} step="${field.step??(['lowestSkuDiscount','otherSkuDiscount','lowestSkuReduction','otherSkuReduction'].includes(field.key)?'any':1)}"
      ${field.default!=null?'required':''} ${hidden?'disabled':''}></label>`;
  }
  const all=current.length>0&&current.every(row=>f.selected.has(row.id));
  return `<div class="flash-workspace">${f.error?`<div role="alert">${notice(f.error,'error')}</div>`:''}
    ${f.pending?`<div class="surface" role="alert"><p>「${esc(f.pending.name)}」创建结果待确认。</p><div class="actions">
      <a href="${esc(flashActivityUrl())}" target="_blank" rel="noopener">查看商家活动记录</a>${btn('我已核对活动记录','ack-flash')}</div></div>`:''}
    <form id="flash-activity" class="surface flash-config" aria-labelledby="flash-config-title">
      <div class="flash-config-head"><h2 id="flash-config-title">秒杀活动配置</h2>
        <label class="flash-group-size">每组商品数<input name="groupSize" type="number" min="10" max="${FLASH_MAX_GROUP_SIZE}" value="${esc(f.config.groupSize)}" required></label></div>
      <div class="flash-config-groups">
        <section class="flash-config-group" aria-labelledby="flash-time-title"><h3 id="flash-time-title">时间设置</h3>
          <div class="flash-controls">${fields.timeType}${fields.timeRange}${fields.hours}${fields.extensionCount}</div></section>
        <section class="flash-config-group" aria-labelledby="flash-price-title"><h3 id="flash-price-title">价格模式</h3>
          <div class="flash-controls">${fields.mode}${fields.lowestSkuDiscount}${fields.otherSkuDiscount}${fields.lowestSkuReduction}${fields.otherSkuReduction}</div></section>
        <section class="flash-config-group" aria-labelledby="flash-limit-title"><h3 id="flash-limit-title">限购设置</h3>
          <div class="flash-controls">${fields.limitTotal}${fields.limitUser}</div>
          <small id="flash-limit-help">当前创建仅提交 SKU 总限购量。</small></section>
      </div>
    </form>
    <form id="flash-search" class="surface toolbar flash-search"><label class="field">商品标题、商品 ID 或 SKU ID
      <input type="search" name="keyword" value="${esc(f.keyword)}"></label>
      <button type="submit">搜索</button>${btn(f.error?'重试读取':'重新加载','load-flash',f.loading?'disabled':'')}
      <span role="status" class="muted">${esc(status)}</span></form>
    <section class="flash-results" aria-labelledby="flash-results-title">
      <div class="flash-results-head"><div><h2 id="flash-results-title">候选商品</h2>
        <small>${f.context?.timeZone?`店铺时区 ${esc(f.context.timeZone)}`:'读取到店铺时区后可提交创建'}</small></div>
        <div class="actions"><a href="${esc(flashActivityUrl())}" target="_blank" rel="noopener">查看店铺活动</a>
        <button class="primary" type="submit" form="flash-activity" ${!f.loading&&rows.length?'':'disabled'}>预览活动${f.selected.size?`（已选 ${f.selected.size} 件）`:''}</button></div></div>
    <div class="table-wrap flash-table-wrap" tabindex="0" role="region" aria-label="秒杀候选商品"><table class="flash-table">
      <colgroup><col class="flash-select-col"><col class="flash-product-col"><col class="flash-stock-col"><col class="flash-price-col"><col class="flash-sku-col"><col><col class="flash-action-col"></colgroup>
      <thead><tr>
      <th><input type="checkbox" data-flash-all aria-label="勾选本页商品" ${all?'checked':''} ${current.length?'':'disabled'}></th>
      <th>商品信息</th><th class="numeric">库存</th><th>原价</th><th class="numeric">SKU</th><th>关联活动</th><th>操作</th></tr></thead><tbody>
      ${current.length?current.map(product=>{
        const {lowest_price:low,highest_price:high}=product.priceRange??{};
        const image=safeUrl(product.image),title=esc(product.name||'未知商品');
        const activities=product.activities??[];
        return `<tr><td><input type="checkbox" data-flash-select="${product.id}" aria-label="勾选商品 ${product.id}" ${f.selected.has(product.id)?'checked':''}></td>
          <td><div class="product-info">${image?`<img src="${esc(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}
            <div class="product-details"><p class="product-title" title="${title}">${title}</p>
            <small class="product-id">ID: <span>${product.id}</span></small></div></div></td>
          <td class="numeric">${esc(product.stock??'—')}</td><td>${esc(low?high&&low!==high?`${low} ~ ${high}`:low:'—')}</td>
          <td class="numeric">${Array.isArray(product.skus)?product.skus.length:'—'}</td>
          <td>${activities.length?`<span class="pill flash-promotion-name" title="${esc(activities.join('、'))}">${esc(activities[0])}</span>${activities.length>1?` <small>+${activities.length-1}</small>`:''}`:
            product.overlapping?'<span class="pill">存在重叠活动</span>':'—'}</td>
          <td>${btn('预览 SKU','preview-flash-skus',`data-id="${product.id}" ${product.skus?.length?'':'disabled'}`)}</td></tr>`;
      }).join(''):`<tr><td class="empty" colspan="7"><span class="empty-message">${f.error?'读取失败':f.loading?'正在读取…':complete?(f.keyword?'没有符合搜索条件的商品':'暂无符合条件的秒杀候选商品'):'尚未读取'}</span></td></tr>`}
    </tbody></table></div><div class="pagination">${btn('上一页','flash-page',`data-page="${f.page-1}" ${f.page<=1?'disabled':''}`)}
      <span>${f.page} / ${pageCount}</span>${btn('下一页','flash-page',`data-page="${f.page+1}" ${f.page>=pageCount?'disabled':''}`)}</div></section></div>`;
}
async function loadFlashSale({reload=false}={}){
  if(!ctx.canReadProducts||flashSale.loading)return;
  if(reload)flashSale={...newFlashSaleState(),config:{...flashSale.config,skuOverrides:{}},keyword:flashSale.keyword};
  const f=flashSale;
  f.loading=true;f.error='';
  const redraw=()=>{if(f===flashSale&&state.view==='flashsales')render();};
  redraw();
  try{
    do{
      const data=await platform.readFlashSaleProducts(f.nextPage,f.context,ctx.epoch);
      if(f!==flashSale)return;
      if(f.total!==null&&f.total!==data.total)throw new Error('平台商品总数已变化，请重新加载候选商品。');
      if(data.products.some(product=>f.ids.has(product.id)))throw new Error('平台返回跨页重复商品，请重新加载候选商品。');
      f.context=data.context;f.total=data.total;f.pending=data.pending;
      for(const product of data.products){f.ids.add(product.id);f.items.push(product);}
      f.nextPage++;
      redraw();
    }while(f.items.length<f.total);
  }catch(error){
    if(f!==flashSale)return;
    if(error.scopeChanged||/重新加载候选商品/.test(error.message))Object.assign(f,newFlashSaleState(),{config:{...f.config,skuOverrides:{}},keyword:f.keyword});
    f.error=error.message;
  }finally{f.loading=false;redraw();}
}
function flashFormValues(form){
  const values=Object.fromEntries(new FormData(form));
  return {...flashSale.config,...values};
}
function showFlashSalePreview(product){
  const f=flashSale,config=f.config;
  const products=product?[product]:f.selected.size?f.items.filter(row=>f.selected.has(row.id)):flashSaleRows(f);
  const groups=Math.ceil(products.length/Number(config.groupSize));
  const prices=products.flatMap(row=>previewFlashPrices(row,config,f.context?.region));
  const count=prices.filter(row=>row.price!==null).length;
  const missing=products.filter(row=>!row.skus?.length).length;
  flashPlan=null;
  let schedule=[],issue='';
  if(!product){
    try{
      schedule=flashSaleSchedule(config,f.context?.timeZone);
      const payload=buildFlashSaleProducts(products,config,f.context.region);
      const size=Number(config.groupSize),batches=[];
      for(let index=0;index<payload.length;index+=size)batches.push(payload.slice(index,index+size));
      if(f.pending)throw new Error('请先到商家后台核对上一笔创建结果。');
      flashPlan={scope:f,expected:f.context,schedule,batches,recovery:{timeType:config.timeType,hours:Number(config.hours)}};
    }catch(error){issue=error.message;}
  }
  const time=schedule.length?`预计 ${schedule.length*groups} 场。`:
    config.timeType==='hours'?`每场 ${config.hours} 小时，顺延 ${config.extensionCount} 次。`:'';
  const editOptions=[['','沿用活动设置'],['discount','折扣 (% OFF)'],['price_cut','立减金额'],['fixed_price','指定秒杀价']];
  modal.innerHTML=`<div class="modal-head"><h2>${product?'SKU 价格预览':'秒杀活动预览'}</h2>${btn('关闭','close-modal')}</div>
    <p>${product?esc(product.name||product.id):`共 ${products.length} 件商品，分 ${groups} 组。${esc(time)}`}</p>
    <p>${count}/${prices.length} 个 SKU 可计算秒杀价。${missing?`${missing} 件商品缺少 SKU 数据。`:''}平台会校验历史最低价和活动冲突。</p>
    ${product?'':`<p>平台明确拒绝时，将排除点名的价格异常或冲突商品后重试。${config.timeType==='hours'?`整组时段冲突时，每次顺延 ${esc(config.hours)} 小时，最多 5 次。`:'指定时间模式不自动顺延。'}创建结果不明确时停止，请到商家后台核对。</p>`}
    ${product?`<form id="flash-sku-settings" class="table-wrap" tabindex="0" aria-label="SKU 价格"><table><thead><tr><th>SKU</th><th>原价</th><th>库存</th><th>预计秒杀价</th><th>价格设置</th><th>SKU 总限购量</th></tr></thead><tbody>
      ${prices.map(({sku,lowest,price,limitTotal})=>{const override=config.skuOverrides?.[product.id]?.[sku.sku_id];
        return `<tr data-flash-sku="${esc(sku.sku_id)}"><td>${esc(sku.sku_name||sku.sku_id)} <small>${esc(sku.sku_id)}${lowest?' · 最低价 SKU':''}</small></td>
        <td>${esc(sku.sale_price_range?.lowest_price??sku.sale_price_range?.lowest_price_value??'—')}</td><td>${esc(sku.inventory_quantity??'—')}</td>
        <td>${esc(price??'价格数据缺失')}</td><td><select aria-label="SKU ${esc(sku.sku_id)} 价格模式" data-flash-sku-mode>
          ${editOptions.map(([value,label])=>option(value,label,override?.price?.mode??'')).join('')}</select>
          <input type="number" step="any" min="0" data-flash-sku-price aria-label="SKU ${esc(sku.sku_id)} 价格数值" value="${esc(override?.price?.value??'')}" ${override?.price?'required':'disabled'}></td>
        <td><input type="number" data-flash-sku-limit min="0" max="999" placeholder="${esc(limitTotal||'不限购')}" aria-label="SKU ${esc(sku.sku_id)} 总限购量" value="${esc(override?.limitTotal??'')}"></td></tr>`;
      }).join('')}</tbody></table></form><div class="actions">${btn('保存 SKU 设置','save-flash-skus',`data-id="${product.id}" class="primary"`)}</div>`:
      `${schedule.length?`<div class="table-wrap" tabindex="0" role="region" aria-label="店铺活动时间"><table><thead><tr><th>开始（${esc(f.context.timeZone)}）</th><th>结束</th></tr></thead><tbody>
        ${schedule.map(window=>`<tr><td>${esc(window.label)}</td><td>${esc(window.endLabel)}</td></tr>`).join('')}</tbody></table></div>`:''}
        ${issue?notice(issue):`<div class="actions"><label class="field">活动名称前缀<input id="flash-title-prefix" maxlength="30" placeholder="极光秒杀"></label>
        ${btn('确认创建活动','confirm-flash','class="primary"')}</div>`}`}`;
  if(!modal.open)modal.showModal();
}
function saveFlashSkuSettings(product){
  const form=modal.querySelector('#flash-sku-settings');
  if(!product||!form.reportValidity())return;
  const config=flashSale.config,overrides={};
  for(const row of form.querySelectorAll('[data-flash-sku]')){
    const id=row.dataset.flashSku,mode=row.querySelector('[data-flash-sku-mode]').value;
    const value=Number(row.querySelector('[data-flash-sku-price]').value),limit=row.querySelector('[data-flash-sku-limit]').value;
    if(mode==='discount'&&(value<1||value>89))throw new Error(`SKU ${id} 的折扣须为 1% 到 89% OFF。`);
    if(mode||limit!=='')overrides[id]={...(mode?{price:{mode,value}}:{}),...(limit!==''?{limitTotal:Number(limit)}:{})};
  }
  const next={...config,skuOverrides:{...config.skuOverrides,[product.id]:overrides}};
  const invalid=previewFlashPrices(product,next,flashSale.context.region).find(item=>overrides[item.sku.sku_id]?.price&&item.price===null);
  if(invalid)throw new Error(`SKU ${invalid.sku.sku_id} 的秒杀价取整后须大于 0 且低于原价。`);
  flashSale.config=next;showFlashSalePreview(product);
}
function renderFlashTask(task){
  const counts={created:0,failed:0,unknown:0,stopped:0};
  for(const row of task.results)counts[row.status]++;
  const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:decodeURIComponent(task.timeZone),year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const time=value=>clock.format(new Date(value*1000));
  modal.innerHTML=`<div class="modal-head"><h2>${task.running?'正在创建秒杀活动':'秒杀活动结果'}</h2>
    ${task.running?btn('停止后续批次','stop-flash',task.stop?'disabled':''):btn('关闭','close-modal')}</div>
    <p role="status">成功 ${counts.created}，失败 ${counts.failed}，待确认 ${counts.unknown}，未提交 ${task.total-task.results.length+counts.stopped}。</p>
    ${task.currentAttempt?`<p>本批已请求 ${task.currentAttempt} 次。</p>`:''}
    ${counts.unknown?`<p><a href="${esc(flashActivityUrl())}" target="_blank" rel="noopener">查看商家活动记录</a></p>`:''}
    <div class="table-wrap" tabindex="0" role="region" aria-label="秒杀批次结果"><table><thead><tr><th>活动</th><th>结果</th></tr></thead><tbody>
    ${task.results.map(result=>`<tr><td>${esc(result.name)}<div>${esc(time(result.start))} — ${esc(time(result.end))}（${esc(task.timeZone)}）</div>
    ${result.delayCount?`<div>冲突后顺延 ${result.delayCount} 次</div>`:''}</td><td>${esc(result.status==='created'?`已创建${result.id?` · ${result.id}`:''}`:result.message||'已停止后续请求')}
    ${result.recoveryMessage?`<div>${esc(result.recoveryMessage)}</div>`:''}
    ${(result.excluded??[]).map(item=>`<div>已排除 ${esc(item.id)} · ${esc(item.type==='price'?'价格异常':'活动冲突')}：${esc(item.message)}</div>`).join('')}
    ${(result.details??[]).map(item=>`<div>${esc(item.id)} ${esc(item.message)}</div>`).join('')}</td></tr>`).join('')}</tbody></table></div>`;
}
async function submitFlashPlan(){
  const plan=flashPlan;
  if(!plan||plan.scope!==flashSale||flashTask?.running)return;
  const prefix=modal.querySelector('#flash-title-prefix').value.trim()||'极光秒杀';
  const nameClock=new Intl.DateTimeFormat('sv-SE',{timeZone:decodeURIComponent(plan.expected.timeZone),year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const task={total:plan.schedule.length*plan.batches.length,results:[],running:true,stop:false,timeZone:plan.expected.timeZone};
  flashPlan=null;flashTask=task;notifyPanel();renderFlashTask(task);
  try{
    for(const [windowIndex,window] of plan.schedule.entries()){
      for(const [batchIndex,products] of plan.batches.entries()){
        if(task.stop||plan.scope!==flashSale)return;
        const batchLabel=`活动${windowIndex+1}/${plan.schedule.length}-批次${batchIndex+1}/${plan.batches.length}`;
        const nameForWindow=({start})=>`${prefix}-${nameClock.format(new Date(start*1000)).slice(5)} (${batchLabel})`;
        const name=`${nameForWindow(window)} - ${crypto.randomUUID().slice(0,5)}`;
        let result,lastRequest={name,start:window.start,end:window.end,products,expected:plan.expected};
        task.currentAttempt=0;
        try{result=await runFlashSaleBatch(lastRequest,plan.recovery,{
          create:options=>{lastRequest=options;task.currentAttempt++;if(plan.scope===flashSale)renderFlashTask(task);
            return platform.createFlashSaleBatch(options,ctx.epoch);},
          shouldStop:()=>task.stop||plan.scope!==flashSale,nameForWindow
        });}
        catch(error){result={...error.flashSaleRecovery,name:lastRequest.name,start:lastRequest.start,end:lastRequest.end,
          status:error.outcomeUnknown?'unknown':'failed',message:error.message,stop:true,
          ...(error.outcomeUnknown?{pending:{name:lastRequest.name,start:lastRequest.start,end:lastRequest.end}}:{})};}
        if(plan.scope!==flashSale)return;
        if(result.pending)plan.scope.pending=result.pending;
        task.results.push(result);renderFlashTask(task);
        if(result.stop||result.status==='stopped')return;
      }
    }
  }finally{
    task.running=false;
    if(flashTask===task&&plan.scope===flashSale){render();renderFlashTask(task);}
  }
}
function infringementFilters(page){
  const [statusLabel,proportionLabel]=page.infringementLabel;
  return `<div class="toolbar" role="group" aria-label="${esc(statusLabel)}" aria-describedby="infringement-status">
    ${page.infringementOptions.map(item=>btn(item.label,'',`aria-pressed="${item.value==='all'}"`)).join('')}
    <select aria-label="${esc(proportionLabel)}" disabled>${page.infringementProportions.map(item=>option(item.value,item.label,0)).join('')}</select>
    <span class="muted" id="infringement-status">侵权检测待接入</span></div>`;
}
function productSummary(){
  const loaded=state.products.length,total=state.total;
  const completion=total==null?'-':`${total>0?Math.min(100,Math.round(loaded/total*100)):100}%`;
  const withExposure=state.products.filter(product=>(metricNumber(product.gmvInfos?.stats?.impression_cnt)??0)>0).length;
  const coverage=state.metricsLoaded&&total===loaded?(loaded>0?Math.round(withExposure/loaded*100):0)+'%':'-';
  return `<section class="surface product-status"><div role="status"><strong>${productListLoading?'商品加载中':'商品数据'}</strong>
    <span>商品 ${loaded}/${total??'-'}</span><span>完成 ${completion}</span></div>
    ${btn('重新加载','load-products',`data-force="true" aria-label="重新加载商品数据" ${productListLoading?'disabled':''}`)}</section>
    <section class="surface product-status"><div role="status"><strong>${productMetricsLoading?'GMV加载中':'GMV数据'}</strong>
    <span>总数 ${total??'-'}</span><span>有数据 ${state.metricsLoaded?withExposure:'-'}</span><span>曝光覆盖率 ${coverage}</span></div>
    ${btn('重新加载','reload-product-metrics',`aria-label="重新加载 GMV 数据" ${productMetricsLoading||!state.context?'disabled':''}`)}</section>`;
}
function productPagination(count){
  const totalPages=Math.max(1,Math.ceil(count/state.pageSize));
  return `<span class="select-count">已选 ${state.selected.size} 项 · 共 ${count} 条</span>
    <div class="page-steps">${btn('上一页','previous',state.page<=1?'disabled':'')}
    ${numberedPages(state.page,totalPages,'jump-product-page',false)}${btn('下一页','next',state.page>=totalPages?'disabled':'')}</div>
    <select data-page-size aria-label="每页商品数量">${productPageSizes.map(size=>option(size,size+' 条/页',state.pageSize)).join('')}</select>`;
}
function setProductPage(page){
  state.page=Math.max(1,Math.min(page,Math.ceil(rows().length/state.pageSize)));
  state.selected.clear();
  render();
}
function refreshProductMetricsView(listChanged=false){
  if(state.view!=='products'||state.titleProduct)return;
  const status=root.querySelector('[data-product-summary]');
  if(status)status.innerHTML=productSummary();
  const warnings=root.querySelector('[data-product-warnings]');
  if(warnings)warnings.innerHTML=state.warnings.map(value=>notice(value)).join('');
  const table=root.querySelector('.product-table-wrap');
  if(!table)return;
  if(!listChanged&&!state.filters.exposure.length&&!state.selectedMetrics.includes(state.sort.key)){
    const byId=new Map(state.products.map(product=>[product.id,product]));
    for(const row of table.querySelectorAll('tbody tr')){
      const product=byId.get(row.querySelector('[data-select]')?.dataset.select);
      if(!product)continue;
      row.querySelectorAll('.metric-value').forEach((cell,index)=>{
        const key=state.selectedMetrics[index];
        cell.textContent=formatMetric(product.gmvInfos?.stats?.[key],metricLabel(key));
      });
    }
    return;
  }
  const focused=document.activeElement;
  const focusKey=table.contains(focused)&&focused.closest('tbody')?{select:focused.dataset.select,id:focused.dataset.id,action:focused.dataset.action}:null;
  // Refresh rows and metric-based sort/filter without resetting any open search fields.
  const template=document.createElement('template');
  const filtered=rows();
  state.page=Math.max(1,Math.min(state.page,Math.ceil(filtered.length/state.pageSize)));
  template.innerHTML=productTable(productPage(filtered));
  root.querySelector('[data-product-pagination]').innerHTML=productPagination(filtered.length);
  table.querySelector('tbody').replaceWith(template.content.querySelector('tbody'));
  table.querySelector('[data-select-all]').checked=template.content.querySelector('[data-select-all]').checked;
  table.querySelector('[data-select-all]').disabled=template.content.querySelector('[data-select-all]').disabled;
  if(focusKey){
    const button=[...table.querySelectorAll('tbody button,tbody input')].find(node=>focusKey.select!==undefined?
      node.dataset.select===focusKey.select:focusKey.id!==undefined&&node.dataset.id===focusKey.id&&node.dataset.action===focusKey.action);
    (button||table).focus({preventScroll:true});
  }
}
function sortButton(label,key){return '<button data-sort="'+esc(key)+'">'+esc(label)+(state.sort.key===key?(state.sort.direction==='asc'?' ↑':' ↓'):'')+'</button>';}
function productTable(products) {
  const metricColumns=state.selectedMetrics;
  const allSelected=products.length>0&&products.every(product=>state.selected.has(product.id));
  const empty=state.loading?'加载中...':state.loadedAt?'暂无数据':'尚未读取店铺商品';
  return `<div class="table-wrap product-table-wrap" tabindex="0" role="region" aria-label="商品列表">
    <table class="product-table" style="--metric-count:${metricColumns.length}">
      <colgroup>
        <col class="col-select"><col><col class="col-price"><col class="col-stock">
        ${metricColumns.map(()=>'<col class="col-metric">').join('')}
        <col class="col-actions">
      </colgroup>
      <thead><tr>
        <th scope="col" class="cell-select"><input type="checkbox" data-select-all aria-label="选择本页商品" ${allSelected?'checked':''} ${products.length?'':'disabled'}></th>
        <th scope="col" class="cell-product">${sortButton('商品信息','product')}</th>
        <th scope="col">价格/促销价</th>
        <th scope="col" class="numeric">${sortButton('库存','stock')}</th>
        ${metricColumns.map(key=>`<th scope="col" class="numeric metric-data">${sortButton(metricLabel(key),key)}</th>`).join('')}
        <th scope="col">操作</th>
      </tr></thead>
      <tbody>${products.length?products.map(productRow).join(''):`<tr><td colspan="${5+metricColumns.length}" class="empty"><span class="empty-message">${esc(empty)}</span></td></tr>`}</tbody>
    </table>
  </div>`;
}
function dateLabel(value) {
  const timestamp=Number(value)*1000;
  const date=new Date(timestamp);
  if(!value||!Number.isFinite(date.getTime()))return '';
  const two=part=>String(part).padStart(2,'0');
  const day=[date.getFullYear(),two(date.getMonth()+1),two(date.getDate())].join('-');
  const time=[date.getHours(),date.getMinutes(),date.getSeconds()].map(two).join(':');
  return day+' '+time+'｜'+Math.ceil((Date.now()-timestamp)/86400000)+'天';
}
function productRow(product) {
  const image=safeUrl(product.image);
  const title=esc(product.title);
  const productId=esc(product.id);
  const published=dateLabel(product.create_time);
  const modified=dateLabel(product.update_time);
  return `<tr>
    <td class="cell-select"><input type="checkbox" data-select="${productId}" aria-label="选择商品 ${productId}" ${state.selected.has(product.id)?'checked':''}></td>
    <td class="cell-product">
      <div class="product-info">
        ${image?`<img src="${esc(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}
        <div class="product-details">
          <p class="product-title" title="${title}">${title}</p>
          ${product.categoryName?`<small>${esc(product.categoryName)}</small>`:''}
          <small class="product-id">ID: ${productId}</small>
        </div>
      </div>
      <div class="product-dates">
        ${published?`<span>上架：${esc(published)}</span>`:''}
        ${modified?`<span>修改：${esc(modified)}</span>`:''}
        ${published||modified?'':'<span>-</span>'}
      </div>
    </td>
    <td><div class="product-price">
      <span class="price-regular">${esc(product.price||'-')}</span>
      ${product.promotionPrice?`<span class="pill">促销价：${esc(product.promotionPrice)}</span>
        ${product.discount_ratio?`<small>${esc(product.discount_ratio)}</small>`:''}
        ${product.display_promotion?`<small>${esc(product.display_promotion)}</small>`:''}`:''}
    </div></td>
    <td class="numeric"><span class="stock-value ${Number(product.stock)>0?'stock-positive':'stock-low'}">${esc(product.stock??0)}</span></td>
    ${state.selectedMetrics.map(key=>`<td class="numeric metric-value">${esc(formatMetric(product.gmvInfos?.stats?.[key],metricLabel(key)))}</td>`).join('')}
    <td><div class="row-actions">${btn('下架商品','write-product',`data-kind="deactivate" data-id="${productId}" ${productWriteDisabled()}`)}${btn('删除商品','write-product',`data-kind="delete" data-id="${productId}" ${productWriteDisabled()}`)}
      ${btn('优化激活','optimize','data-id="'+productId+'"')}
      ${btn('下载图片','download-image','data-id="'+productId+'" '+(!image?'disabled':''))}
      ${btn('存入素材库')}${btn('AI换图','row-image','data-id="'+productId+'"')}${btn('AI视频')}
    </div></td>
  </tr>`;
}
function productFilters(){
  const shortcuts=[7,15,30].map(days=>btn('近'+days+'天','product-date-shortcut',`data-days="${days}"`)).join('');
  return '<form id="product-filters" class="filter"><div class="fields"><label class="field"><span>商品名称 / 商品 ID</span><input name="keyword" placeholder="请输入商品名称 / 商品 ID" value="'+esc(state.filters.keyword)+'"></label><div class="field"><span>商品类目</span><div data-product-category-picker>'+productCategoryPicker()+'</div></div><label class="field"><span>上架超过（天）</span><input name="days" type="number" min="0" value="'+esc(state.filters.days)+'"></label><label class="field"><span>修改超过（天）</span><input name="updateDays" type="number" min="0" value="'+esc(state.filters.updateDays)+'"></label><label class="field"><span>曝光数据时间：</span><input type="date" name="dateStart" value="'+esc(dateRange[0])+'"></label><label class="field"><span>至</span><input type="date" name="dateEnd" value="'+esc(dateRange[1])+'"></label></div><div class="filter-actions">'+shortcuts+'<label class="check"><input name="duplicateTitleOnly" type="checkbox" '+(state.filters.duplicateTitleOnly?'checked':'')+'>筛选重复商品</label><button type="submit" class="primary">搜索</button>'+btn('重置','reset-filter')+'</div></form>';
}
function productCategoryPicker(){
  const label=productCategorySelection.length?`选择类目（${productCategorySelection.length}）`:'选择类目';
  return btn(label,'choose-product-categories',ctx.canReadProducts?'':'disabled');
}
function updateProductCategoryMarks(){
  const marks=opportunityCategorySelection(productCategories,productCategoryDraft);
  for(const input of modal.querySelectorAll('[data-product-category]')){
    input.checked=marks.get(input.dataset.productCategory)==='checked';
    input.indeterminate=marks.get(input.dataset.productCategory)==='partial';
  }
}
async function chooseProductCategories(){
  const generation=scopeGeneration;
  productCategoryDraft=productCategorySelection.slice();
  modal.innerHTML=`<div class="modal-head"><h2>选择商品类目</h2>${btn('取消','close-modal')}</div>
    <div class="product-category-tree" data-product-category-tree>正在读取类目…</div>
    <div class="modal-foot">${btn('清空类目','clear-product-categories')}${btn('完成','confirm-product-categories','class="primary"')}</div>`;
  modal.showModal();
  const tree=modal.querySelector('[data-product-category-tree]');
  try{
    if(!productCategories.length){
      const response=await platform.readOpportunities({...productReadOptions(),categories:true});
      if(generation!==scopeGeneration)return;
      productCategories=response.categories;
    }
    if(!tree.isConnected)return;
    const grouped=new Map();
    for(const item of productCategories){
      const parent=item.path.at(-2);
      if(!grouped.has(parent))grouped.set(parent,[]);
      grouped.get(parent).push(item);
    }
    const branch=parent=>(grouped.get(parent)||[]).map(item=>{
      const label=`<label><input type="checkbox" data-product-category="${esc(item.id)}"> ${esc(item.label.split(' / ').at(-1))}</label>`;
      return grouped.has(item.id)?`<details><summary>${label}</summary><div>${branch(item.id)}</div></details>`:`<div>${label}</div>`;
    }).join('');
    tree.innerHTML=branch(undefined)||'<p>暂无类目</p>';
    updateProductCategoryMarks();
  }catch(error){if(tree.isConnected)tree.textContent=error.message;}
}
function exposureOptions(){
  const page=ui.pages.products||{};return page.exposureFields||page.exposure?.fields||[];
}
function exposureFilters(){
  const fields=exposureOptions();
  return '<form id="exposure-filters" class="filter"><h2>曝光筛选</h2><div class="fields">'+fields.map(field=>{const key=field.key||field.field;const current=state.filters.exposure.find(item=>item.key===key)||{operator:'lt',value:''};return '<label class="exposure-row"><span>'+esc(field.label)+(field.unit?' ('+esc(field.unit)+')':'')+'</span><select name="op:'+esc(key)+'">'+option('lt','小于',current.operator)+option('gt','大于',current.operator)+option('eq','等于',current.operator)+'</select><input aria-label="'+esc(field.label)+'" name="val:'+esc(key)+'" type="number" step="any" value="'+esc(current.value)+'"></label>';}).join('')+'</div><div class="filter-actions"><button type="submit" class="primary">筛选</button>'+btn('重置','reset-exposure')+'</div></form>';
}
function originalPage(){
  const page=headings();
  return '<div class="original-view">'+notice('初版尚未接通此页业务。以下按原代码展示已核对的控件；没有读取到记录，不能作为真实空列表。')+
    (page.headings||[]).map(label=>'<h2 class="section">'+esc(label)+'</h2>').join('')+
    '<div class="toolbar">'+(page.buttons||[]).map(label=>btn(label)).join('')+'</div>'+renderOriginalFields(page.fields||[])+
    (page.columns?.length?'<div class="table-wrap" tabindex="0" role="region" aria-label="'+esc(ui.menu.find(item=>item.id===state.view)?.label||'')+'"><table><thead><tr>'+page.columns.map(label=>'<th>'+esc(label)+'</th>').join('')+'</tr></thead><tbody><tr><td class="empty" colspan="'+page.columns.length+'"><span class="empty-message">尚未接通</span></td></tr></tbody></table></div>':'')+
    (page.sections||[]).map(section=>'<section class="section"><h2>'+esc(section.title||section.label||'')+'</h2><div class="actions">'+(section.buttons||[]).map(label=>btn(label)).join('')+'</div></section>').join('')+
    '<div class="footer">'+(page.bottom||[]).map(label=>btn(label)).join('')+'</div></div>';
}
function renderOriginalFields(fields){return '<div class="fields">'+fields.map(field=>{
  if(typeof field==='string')return '<label class="field">'+esc(field)+'<input disabled></label>';
  const type=field.type||'text';
  const label=field.label||field.placeholder||field.key;
  if(type==='checkbox'||type==='switch')return '<label class="check"><input type="checkbox" disabled '+(field.default?'checked':'')+'>'+esc(label)+'</label>';
  return '<label class="field"><span>'+esc(label)+'</span>'+(field.options?.length?'<select disabled>'+field.options.map(item=>typeof item==='string'?option(item,item,field.default):option(item.value??item.key,item.label??item.name??item.value,field.default)).join('')+'</select>':'<input type="'+(['number','date','datetime-local'].includes(type)?type:'text')+'" disabled value="'+esc(field.default??'')+'" placeholder="'+esc(field.placeholder||'')+'">')+'</label>';
}).join('')+'</div>';}
function settings(){
  const s=state.settings,page=headings();
  return '<div class="settings-block"><section class="surface"><h2>AI 服务配置</h2>'+notice('使用你自己的服务地址和 Key。Key 仅保留在本次浏览器会话；保存配置不会发送生成请求。')+'<form id="ai-settings"><div class="fields"><label class="field">服务商<select name="preset" id="provider-preset">'+presets.map(p=>option(p.id,p.name,s.preset)).join('')+'</select></label><label class="field">接口地址<input name="baseUrl" type="url" required value="'+esc(s.baseUrl)+'" placeholder="https://api.openai.com/v1"></label><label class="field">API Key<input type="password" name="apiKey" autocomplete="off" spellcheck="false" value="'+esc(state.apiKey)+'"></label><label class="field">文字模型 ID<input name="textModel" value="'+esc(s.textModel)+'" list="model-options" placeholder="填写服务商提供的模型 ID"></label><label class="field">图片模型 ID<input name="imageModel" value="'+esc(s.imageModel)+'" list="model-options" placeholder="填写图片生成模型 ID"></label>'+(s.type==='compatible'?'<label class="field">图片接口协议<select name="imageProtocol">'+option('','不启用（仅文字）',s.imageProtocol)+option('openai-images','服务商明确支持 OpenAI Images',s.imageProtocol)+'</select></label>':'')+'</div><datalist id="model-options">'+state.models.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('')+'</datalist><div class="actions"><button type="submit" class="primary">保存</button>'+btn('获取模型列表','models')+btn('清除 Key','clear-key')+'</div></form></section><section class="surface"><h2>原插件配置</h2>'+notice('业务基础参数尚未接通；页面按钮控制已接通，修改后立即生效。原作者服务线路与账号付费暂缓。')+renderOriginalFields(page.fields||[])+(page.controls||[]).map(control=>'<label class="settings-row"><span>'+esc(control.label)+'</span><input type="checkbox" data-page-tool="'+esc(control.key)+'" '+(state.pageTools?.[control.key]!==false?'checked':'')+'></label>').join('')+'</section></div>';
}
const cacheKinds={productList:'products',metrics:'metrics'};
function cacheSettings(page){
  return `<section class="surface"><h2>清除缓存</h2><form id="cache-settings"><div class="fields">${(page.cacheOptions||[]).map(item=>
    `<label class="check"><input type="checkbox" name="cache" value="${esc(item.key)}" ${platform.isExtension&&Object.hasOwn(cacheKinds,item.key)?'':'disabled'}> ${esc(item.label)}</label>`).join('')}</div>
    <div class="footer"><button type="submit" disabled>清除选中缓存</button></div></form></section>`;
}
async function clearSelectedCaches(form){
  const keys=new FormData(form).getAll('cache');
  const kinds=new Set(keys.filter(key=>Object.hasOwn(cacheKinds,key)).map(key=>cacheKinds[key]));
  if(!kinds.size)return;
  const submit=form.querySelector('[type="submit"]');
  submit.disabled=true;
  if(kinds.has('products'))loadSerial++;
  if(kinds.has('metrics'))productMetricsSerial++;
  try{
    await clearProductSnapshots(kinds);
    if(kinds.has('products')){
      productListLoading=false;
      Object.assign(state,{products:[],loadedAt:null,total:null,page:1,loading:false,error:''});
      state.selected.clear();
    }
    if(kinds.has('metrics')){
      productMetricsLoading=false;productStats=new Map();reloadClearedMetrics=true;
      state.metricsLoaded=false;state.products=state.products.map(productWithMetrics);
    }
    form.reset();
    toast('已清除 '+(ui.pages.settings.cacheOptions||[]).filter(item=>keys.includes(item.key)).map(item=>item.label).join('、'));
  }finally{
    if(kinds.has('products')){productListLoading=false;state.loading=false;}
    if(kinds.has('metrics'))productMetricsLoading=false;
    submit.disabled=!form.querySelector('input[name="cache"]:checked');
  }
}
function studioTypes(){return ui.pages.studio?.fields?.find(field=>field.key==='feature')?.options||[];}
function studio(){
  const page=ui.pages.studio||{},types=studioTypes();
  if(!state.studioType&&types.length)state.studioType=typeof types[0]==='string'?types[0]:types[0].value||types[0].key;
  const currentLabel=types.map(item=>typeof item==='string'?{value:item,label:item}:item).find(item=>(item.value||item.key)===state.studioType)?.label||state.studioType;
  const supported=/自由创作/.test(currentLabel||'');
  return notice('初版接通自己的 AI 图片生成；套图、A+、批量套图等原流程仍待接通。视频任务暂未接入。')+
    '<div class="toolbar">'+btn('图片创作','studio-image','class="primary"')+btn('视频创作')+'</div><div class="type-list">'+types.map(item=>{const value=typeof item==='string'?item:item.value||item.key;const label=typeof item==='string'?item:item.label;return '<button data-studio-type="'+esc(value)+'" aria-pressed="'+(state.studioType===value)+'">'+esc(label)+'</button>';}).join('')+'</div>'+
    '<div class="studio-workspace"><form id="image-form" class="studio-fields surface">'+(!supported?notice('此创作类型的原参数及生成流程尚未接通。可切换自由创作试用图片生成。'):'')+'<div class="fields"><label class="field">模型<input name="model" value="'+esc(state.settings.imageModel)+'" placeholder="请先选择模型"></label><label class="field">参考图<input name="image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" '+(!supported?'disabled':'')+'></label></div>'+(state.studioImage?'<img class="preview-image" src="'+esc(state.studioImage)+'" alt="已选参考图">':'')+'<label class="field"><span>提示词</span><textarea name="prompt" placeholder="'+esc(page.fields?.find(field=>field.key==='prompt')?.placeholder||'')+'" '+(!supported?'disabled':'')+'>'+esc(state.studioPrompt)+'</textarea></label><div class="parameters"><label>尺寸<input name="size" list="image-size-options" value="'+esc(state.studioSize)+'" placeholder="auto 或服务商支持的尺寸"><datalist id="image-size-options">'+['auto','1024x1024','1024x1536','1536x1024'].map(size=>'<option value="'+size+'"></option>').join('')+'</datalist></label><label>生成数量<input name="count" type="number" value="'+esc(state.settings.type==='gemini'?1:state.studioCount)+'" min="1" step="1" '+(state.settings.type==='gemini'?'disabled title="当前 Gemini 图片协议未接入数量参数"':'')+' class="quantity"></label></div><div class="actions"><button type="submit" class="primary" '+(!supported?'disabled':'')+'>提交任务</button>'+'</div></form><section class="studio-history surface"><h2>任务记录</h2><div class="task-list">'+(state.tasks.filter(task=>task.kind==='image').length?state.tasks.filter(task=>task.kind==='image').map(taskCard).join(''):'<p class="empty">还没有任务记录，提交任务后会显示在这里</p>')+'</div></section></div>';
}
function taskCard(task){return '<article class="task"><div class="task-title"><span>'+esc(task.prompt.slice(0,100))+'</span><span class="pill">'+esc(task.status)+'</span></div><small>'+esc(task.model)+' · '+esc(new Date(task.createdAt).toLocaleString())+'</small>'+(task.error?notice(task.error,'error'):'')+(task.text?'<div class="result">'+esc(task.text)+'</div>':'')+(task.images||[]).map((img,index)=>'<div class="image-result"><img src="'+esc(img.url)+'" alt="生成结果" loading="lazy">'+btn('下载','download-result','data-task="'+esc(task.id)+'" data-index="'+index+'"')+'</div>').join('')+(active.has(task.id)?'<div class="footer">'+btn('停止','stop-task','data-task="'+esc(task.id)+'"')+'</div>':'')+'</article>';}
function titleWorkspace(){
  const p=state.titleProduct;
  const picker=titleQueue.length>1?`<select data-title-product aria-label="选择待优化商品" ${state.titleBusy||productWriteBusy?'disabled':''}>${titleQueue.map(id=>{
    const product=state.products.find(item=>item.id===id);
    return product?option(id,product.title,p.id):'';
  }).join('')}</select>`:'';
  return '<div class="workspace-stack"><div class="toolbar">'+btn('返回商品管理','back-products')+picker+btn('生成新标题','generate-title','class="primary" '+(state.titleBusy?'disabled':''))+btn('清除生成的标题','clear-title')+'</div><div class="split"><section><h2>商品信息</h2><div class="result">'+esc(p.title)+'<br><small>ID: '+esc(p.id)+'</small></div></section><section><h2>AI 生成新标题</h2><div class="result">'+esc(state.titleResult||'点击开始生成标题预览')+'</div><p class="muted">中文意思: '+esc(ui.titleWorkspace.labels.noTranslation)+'</p><div class="footer">'+btn('立即修改','write-title',state.titleResult&&state.titleResult!==p.title?productWriteDisabled():'disabled')+'</div></section></div><div class="surface title-instructions"><label class="field"><span>自定义AI优化指令</span><textarea id="title-prompt" placeholder="输入标题优化指令">'+esc(state.titlePrompt)+'</textarea></label><div class="footer">'+btn('恢复默认','restore-title')+'</div></div></div>';
}
function updates(){return notice('初版尚未接通原版更新信息源，未编写替代的极光更新记录。')+'<p class="surface empty">'+esc(ui.pages.updates?.empty||'暂无版本信息')+'</p>';}
function productReadOptions(){
  return {dateRange,expectedSellerId:state.context?.sellerId,expectedRegion:state.context?.region,expectedOrigin:state.context?.origin,contextEpoch:ctx.epoch};
}
function productWithMetrics(product){
  return {...product,gmvInfos:{stats:productStats.get(product.id)??{}}};
}
async function loadStoreMetrics(read,{force=false}={}){
  const revision=++productMetricsSerial;
  const context=state.context,range=[...dateRange];
  productMetricsLoading=true;
  state.metricsLoaded=false;
  refreshProductMetricsView();
  try{
    const cached=force?null:await getMetricCache(context,range).catch(()=>null);
    if(revision!==productMetricsSerial)return;
    const data=cached?{stats:cached,warnings:[]}:await read();
    if(revision!==productMetricsSerial)return;
    productStats=new Map(data.stats);
    state.products=state.products.map(productWithMetrics);
    state.metricsLoaded=true;
    state.warnings=state.warnings.filter(warning=>!warning.startsWith('加载曝光数据失败：'));
    state.warnings.push(...data.warnings);
    if(!cached)void saveMetricCache(context,range,data.stats).catch(()=>{});
  }catch(error){
    if(revision!==productMetricsSerial)return;
    if(error.scopeChanged){invalidateContext(ctx.epoch);return;}
    state.warnings.push('加载曝光数据失败：'+error.message);
  }finally{
    if(revision===productMetricsSerial){productMetricsLoading=false;refreshProductMetricsView();}
  }
}
async function reloadProductMetrics(){
  if(!ctx.canReadProducts||!state.context)return;
  await loadStoreMetrics(()=>platform.readProducts({...productReadOptions(),metricsOnly:true}),{force:true});
}
async function loadProducts({force=false}={}){
  if(productListLoading||productWriteBusy||!ctx.canReadProducts)return;
  const serial=++loadSerial,generation=scopeGeneration;
  const stillCurrent=()=>serial===loadSerial&&generation===scopeGeneration;
  const initialLoad=state.loadedAt===null;
  productListLoading=true;
  Object.assign(state,{loading:true,error:'',page:1});
  state.selected.clear();
  render();
  try{
    const data=await platform.readProducts({...productReadOptions(),page:1,pageSize:productFetchPageSize,
      storeList:true,storeMetrics:true,includeMetrics:initialLoad});
    if(!stillCurrent())return;
    if(!Array.isArray(data.products))throw new Error('商品返回格式无效');
    Object.assign(state,{products:data.products.map(productWithMetrics),total:data.total,context:data.context,warnings:data.warnings||[],loadedAt:Date.now(),loading:false});
    if(data.metricsToken)void loadStoreMetrics(()=>platform.readProductMetrics(data.metricsToken));
    else if(data.total===0)state.metricsLoaded=true;
    refreshProductMetricsView(true);
    const cached=await prepareProductCache(data,force).catch(()=>null);
    if(!stillCurrent())return;
    const loadedPages=cached?.pages??new Map([[1,data.products]]);
    const pageCount=Math.ceil(data.total/data.pageSize);
    const showPages=()=>{
      const items=[...loadedPages].sort(([a],[b])=>a-b).flatMap(([,products])=>products);
      state.products=[...new Map(items.map(product=>[product.id,productWithMetrics(product)])).values()];
      refreshProductMetricsView(true);
    };
    showPages();
    const missingPages=Array.from({length:Math.max(0,pageCount-1)},(_,index)=>index+2).filter(page=>!loadedPages.has(page));
    for(let offset=0;offset<missingPages.length&&stillCurrent();offset+=2){
      const pages=missingPages.slice(offset,offset+2);
      const batches=await Promise.allSettled(pages.map(batch=>platform.readProducts({...productReadOptions(),page:batch,pageSize:data.pageSize,storeList:true,includeMetrics:false})));
      if(!stillCurrent())return;
      const successful=[];
      let firstError;
      for(const [index,batch] of batches.entries()){
        const page=pages[index];
        if(batch.status==='rejected'){firstError??=`第 ${page} 页加载失败：${batch.reason.message}`;continue;}
        if(batch.value.total!==data.total||batch.value.pageSize!==data.pageSize){
          if(cached)await discardProductCache(data.context,cached.generation).catch(()=>{});
          throw new Error('加载期间商品总量或接口分页发生变化，请重新加载。');
        }
        loadedPages.set(page,batch.value.products);
        successful.push([page,batch.value.products]);
      }
      showPages();
      if(cached&&successful.length)await saveProductPages(data.context,cached.generation,successful).catch(()=>{});
      if(firstError)throw new Error(firstError);
    }
    if(stillCurrent()&&state.products.length!==data.total){
      if(cached)await discardProductCache(data.context,cached.generation).catch(()=>{});
      throw new Error('商品列表没有加载完整，请重新加载。');
    }
  }catch(error){
    if(stillCurrent()){state.error=error.message;render();}
  }finally{
    if(stillCurrent()){state.loading=false;productListLoading=false;refreshProductMetricsView(true);}
  }
}
function invalidateContext(epoch){
  scopeGeneration++;loadSerial++;ctx={...ctx,epoch,connected:false,canReadProducts:false,canReadOpportunities:false};
  opportunities=newOpportunityState();
  flashSale=newFlashSaleState();
  flashPlan=null;flashTask=null;
  productCategories=[];productCategoryDraft=[];productCategorySelection=[];
  productWrite=null;productWriteBusy=false;titleQueue=[];trafficFilter=null;
  officialQueue=[];
  productMetricsSerial++;
  productMetricsLoading=false;productListLoading=false;productStats=new Map();reloadClearedMetrics=false;
  for(const controller of active.values())controller.abort();
  Object.assign(state,{products:[],selected:new Set(),total:null,loading:false,context:null,metricsLoaded:false,loadedAt:null,titleProduct:null,titleResult:'',error:'页面或店铺已切换，旧页面数据已清除。请从网页内入口重新打开。',warnings:[]});
  if(modal.open)modal.close();render();
}
if(platform.isExtension)chrome.runtime.onMessage.addListener((message,sender)=>{if(sender.id===chrome.runtime.id&&message?.type==='PAGE_CONTEXT_INVALIDATED'&&ui&&message.epoch>ctx.epoch)invalidateContext(message.epoch);});

function showColumns(){
  modal.innerHTML='<div class="modal-head"><h2>商品数据列显示设置</h2>'+btn('取消','close-modal')+'</div><div class="group-head"><span>自定义显示列</span><span id="metric-count">已选 '+state.selectedMetrics.length+' 项</span></div>'+[['basic','基础数据'],['video','视频数据'],['card','商品卡数据']].map(([key,label])=>'<div class="column-group"><div class="group-head"><h3>'+label+'</h3><div class="actions">'+btn('全选','metric-all','data-group="'+key+'"')+btn('取消全选','metric-none','data-group="'+key+'"')+'</div></div><div class="columns">'+metrics.options.filter(item=>item.category===key).map(item=>'<label class="metric-label"><input type="checkbox" data-metric="'+item.key+'" '+(state.selectedMetrics.includes(item.key)?'checked':'')+'>'+esc(item.label)+'</label>').join('')+'</div></div>').join('')+'<p class="warning" id="metric-warning" role="status"></p>';if(!modal.open)modal.showModal();
}
async function changeMetrics(next){if(next.length<4){document.getElementById('metric-warning').textContent='至少需要选择 4 个字段';modal.querySelectorAll('[data-metric]').forEach(input=>input.checked=state.selectedMetrics.includes(input.dataset.metric));return;}state.selectedMetrics=next;await persistPreferences();render();showColumns();}
function optimize(ids){
  const selected=ids.map(id=>state.products.find(item=>item.id===id)).filter(Boolean);
  if(!selected.length)throw new Error('请先选择要优化的商品。');
  titleQueue=selected.map(item=>item.id);
  const selection=selected.length===1?selected[0].title:`已选择 ${selected.length} 件商品`;
  modal.innerHTML='<div class="modal-head"><h2>选择标题优化方式</h2>'+btn('取消','close-modal')+'</div><p class="muted">'+esc(selection)+'</p><div class="parameters"><label class="check"><input type="radio" name="mode" value="native" checked>官方AI建议（免费）</label><label class="check"><input type="radio" name="mode" value="ai">AI优化标题（消耗AI额度）</label></div>'+notice('官方建议在商家编辑页应用，检查后可点更新。AI 优化标题进入预览工作台。')+'<div class="modal-foot">'+btn('确认并继续','enter-title','data-id="'+esc(titleQueue[0])+'" class="primary"')+'</div>';
  if(!modal.open)modal.showModal();
}
async function openNextOfficialEditor(button){
  if(!officialQueue.length||!state.context)return;
  const generation=scopeGeneration,productId=officialQueue[0];
  button.disabled=true;
  try{
    await platform.openOfficialEditor(productId,state.context,ctx.epoch);
    if(scopeGeneration!==generation)return;
    officialQueue.shift();
    if(!officialQueue.length){modal.close();return;}
    modal.innerHTML=`<div class="modal-head"><h2>官方 AI 建议</h2>${btn('关闭','close-modal')}</div>
      <p>已打开商品编辑页。检查完当前商品后可继续，还剩 ${officialQueue.length} 件。</p>
      <div class="modal-foot">${btn('打开下一件','official-next','class="primary"')}</div>`;
  }finally{if(button.isConnected)button.disabled=false;}
}
function selectTitleProduct(id){
  state.titleProduct=state.products.find(p=>p.id===id);
  state.titlePrompt=defaultTitlePrompt();
  state.titleResult=state.tasks.find(task=>task.kind==='title'&&task.productId===id&&task.sellerId===state.context?.sellerId&&task.status==='已完成')?.text||'';
}
function trafficItems(){
  if(!trafficFilter?.stats)return [];
  const form=modal.querySelector('#traffic-filters');
  if(!form?.checkValidity())return [];
  const values=new FormData(form);
  const now=Date.now(),days=Number(values.get('days')),updated=Number(values.get('updated')),limit=Number(values.get('limit'));
  const age=value=>Math.ceil(Math.abs(now-Number(value)*1000)/86400000);
  return state.products.filter(product=>age(product.create_time)>=days&&(!product.update_time||age(product.update_time)>=updated)&&
    (metricNumber(trafficFilter.stats.get(product.id)?.impression_cnt)??0)<=limit);
}
function refreshTrafficPreview(){
  const form=modal.querySelector('#traffic-filters');
  if(!form||!trafficFilter)return;
  const items=trafficItems(),list=form.querySelector('output');
  list.textContent=trafficFilter.loading?`正在读取近 ${trafficFilter.days} 天的曝光数据…`:
    trafficFilter.error||`符合条件 ${items.length} 件`;
  for(const button of form.querySelectorAll('[data-traffic-action]'))button.disabled=!items.length;
  for(const button of form.querySelectorAll('[data-action="traffic-range"]'))button.setAttribute('aria-pressed',String(Number(button.dataset.days)===trafficFilter.days));
}
async function readTrafficRange(days){
  const view=trafficFilter;
  if(!view||view.loading)return;
  const range=recentProductDates(days),context=state.context;
  Object.assign(view,{days,loading:true,error:'',stats:null});
  refreshTrafficPreview();
  try{
    const cached=await getMetricCache(context,range).catch(()=>null);
    const stats=cached??(await platform.readProducts({...productReadOptions(),dateRange:range,metricsOnly:true})).stats;
    if(view!==trafficFilter)return;
    view.stats=new Map(stats);
    if(!cached)void saveMetricCache(context,range,stats).catch(()=>{});
  }catch(error){if(view===trafficFilter)view.error=error.message;}
  finally{if(view===trafficFilter){view.loading=false;refreshTrafficPreview();}}
}
async function openTrafficFilter(){
  if(productWriteDisabled())throw new Error('请等当前商品数据加载或操作完成。');
  trafficFilter={days:7,stats:null,error:'',loading:false};
  const choices=[7,15,30].map(days=>btn(days+'天','traffic-range',`data-days="${days}"`)).join('');
  modal.innerHTML=`<div class="modal-head"><h2>清理无流量商品</h2>${btn('关闭','close-modal')}</div>
    <form id="traffic-filters"><div class="fields">
      <label class="field">上架超过（天）<input name="days" type="number" min="1" value="7" required></label>
      <label class="field">修改超过（天）<input name="updated" type="number" min="1" value="7" required></label>
      <label class="field">总曝光（小于等于）<input name="limit" type="number" min="0" value="0" required></label>
    </div><div class="toolbar" role="group" aria-label="统计天数">${choices}</div><output role="status"></output>
    <div class="modal-foot">${btn('一键下架','traffic-deactivate','data-traffic-action disabled')}${btn('一键激活','traffic-optimize','data-traffic-action disabled')}</div></form>`;
  modal.showModal();
  await readTrafficRange(7);
}
function productWriteDisabled(){return !ctx.canReadProducts||!state.context||productListLoading||productWriteBusy?'disabled':'';}
function confirmProductAction(action,ids,title){
  if(productWriteDisabled())throw new Error('请等当前商品数据加载或操作完成。');
  const items=state.products.filter(p=>ids.includes(p.id));
  if(!items.length)throw new Error('请先选择商品。');
  const label={delete:'删除',deactivate:'下架',title:'修改标题'}[action];
  productWrite={action,productIds:items.map(p=>p.id),expected:state.context,title,previousTitle:action==='title'?items[0].title:undefined};
  modal.innerHTML=`<div class="modal-head"><h2>确认${label}</h2>${btn('取消','close-modal')}</div>
    <p>将在当前店铺${label} ${items.length} 件商品。</p>
    ${action==='delete'?'<p class="warning">删除后无法恢复。</p>':''}
    ${title?`<p>新标题：${esc(title)}</p>`:''}
    <ul class="product-action-list">${items.map(p=>`<li>${esc(p.title)} <small>ID ${esc(p.id)}</small></li>`).join('')}</ul>
    <div class="modal-foot">${btn('确认'+label,'confirm-product-write','class="primary"')}</div>`;
  if(!modal.open)modal.showModal();
}
async function commitProductAction(button){
  const operation=productWrite;
  if(!operation||productWriteDisabled())return;
  productWriteBusy=true;button.disabled=true;notifyPanel();
  const generation=scopeGeneration;
  try{
    const outcome=await platform.writeProducts(operation,ctx.epoch);
    if(scopeGeneration!==generation)return;
    if(outcome.succeeded.length||outcome.unknown.length)await discardProductCache(operation.expected).catch(()=>{});
    if(scopeGeneration!==generation)return;
    const succeeded=new Set(outcome.succeeded);
    state.products=operation.action==='title'?
      state.products.map(p=>succeeded.has(p.id)&&outcome.status==='updated'?{...p,title:operation.title}:p):
      state.products.filter(p=>!succeeded.has(p.id));
    if(operation.action!=='title')state.total-=succeeded.size;
    else if(succeeded.has(state.titleProduct?.id)&&outcome.status==='updated')state.titleProduct=state.products.find(p=>p.id===state.titleProduct.id);
    for(const id of succeeded)state.selected.delete(id);
    productWrite=null;
    state.page=Math.max(1,Math.min(state.page,Math.ceil(rows().length/state.pageSize)));
    render();
    const pending=outcome.unknown.length>0;
    const failed=outcome.failed.length>0;
    modal.innerHTML=`<div class="modal-head"><h2>商品操作结果</h2>${btn('关闭','close-modal')}</div>
      <p>${outcome.status==='pending_review'?'已提交审核':`成功 ${succeeded.size} 件`}${failed?`，失败 ${outcome.failed.length} 件`:''}${pending?`，待核验 ${outcome.unknown.length} 件`:''}</p>
      ${outcome.reason?`<p role="status">${esc(outcome.reason)}</p>`:''}
      ${failed?`<ul>${outcome.failed.map(item=>`<li>${esc(item.id)} · ${esc(item.reason)}</li>`).join('')}</ul>`:''}`;
    if(!modal.open)modal.showModal();
  }catch(error){
    if(scopeGeneration!==generation)return;
    void discardProductCache(operation.expected).catch(()=>{});
    productWrite=null;
    modal.innerHTML=`<div class="modal-head"><h2>商品操作未完成</h2>${btn('关闭','close-modal')}</div><p role="alert">${esc(error.message)}</p>`;
    if(!modal.open)modal.showModal();
  }finally{if(scopeGeneration===generation){productWriteBusy=false;render();}}
}
function defaultTitlePrompt(){return ui.titleWorkspace?.defaultPrompt||ui.pages.products?.titleWorkspace?.defaultPrompt||'';}
function readSettingsForm(){const form=document.getElementById('ai-settings');if(!form)return;const values=Object.fromEntries(new FormData(form));const preset=presets.find(item=>item.id===values.preset)||presets[0];state.settings={preset:preset.id,type:preset.type,baseUrl:values.baseUrl.trim(),textModel:values.textModel.trim(),imageModel:values.imageModel.trim(),imageProtocol:values.imageProtocol||''};state.apiKey=values.apiKey.trim();}
async function saveSettings(){readSettingsForm();await platform.allowProvider(state.settings.baseUrl);await platform.saveLocal({settings:state.settings});await platform.saveKey(state.apiKey);toast('配置已保存；Key 仅保留在本次浏览器会话。');}
function config(){return {...state.settings,apiKey:state.apiKey};}
async function runTask(kind,input,model){
  if(!state.apiKey)throw new Error('请先在插件配置中填写 API Key。');if(!model)throw new Error('请先在插件配置中填写本次使用的模型 ID。');
  await platform.allowProvider(state.settings.baseUrl);
  const id=crypto.randomUUID(),controller=new AbortController();
  const task={id,kind,prompt:input.prompt,model,status:'生成中',createdAt:Date.now(),...(kind==='title'?{productId:state.titleProduct?.id,sellerId:state.context?.sellerId}: {})};state.tasks.unshift(task);active.set(id,controller);render();
  try{
    try{await persistTasks();}catch{toast('本地记录存储已满；本次生成完成后请及时下载。');}
      const result=await platform.callAI(kind==='image'?'generateImage':'generateText',{...config(),model,...(kind==='image'?{imageModel:model}:{textModel:model})},input,controller.signal);
    task.status='已完成';task.text=result.text||'';task.images=result.images||[];task.remoteId=result.id||'';
    if(kind==='title'){
      task.text=String(result.text||'').trim().slice(0,ui.titleWorkspace?.titleMaxLength||255);
      if(task.text.length<(ui.titleWorkspace?.titleMinLength||30))throw new Error('生成的新标题少于30个字符，请核对生成结果后再决定是否重试。');
      if(state.titleProduct?.id===task.productId&&state.context?.sellerId===task.sellerId)state.titleResult=task.text;
    }
    return result;
  }catch(error){task.status=controller.signal.aborted?'待核对':'生成失败';task.error=error.message;throw error;}
  finally{active.delete(id);try{await persistTasks();}catch{task.error=(task.error?task.error+'；':'')+'结果较大，未能保存到本机，请及时下载。';}render();}
}
async function generateTitle(){
  if(state.titleBusy)return;
  state.titlePrompt=document.getElementById('title-prompt')?.value||state.titlePrompt;
  if(!state.titlePrompt.trim())throw new Error('请输入标题优化指令。');
  state.titleBusy=true;
  try{await runTask('title',{system:state.titlePrompt,prompt:state.titleProduct.title},state.settings.textModel);}finally{state.titleBusy=false;render();}
}
const csvHeaders=['商品ID','商品名称','类目','最低价','最高价','总库存','总曝光','商品卡曝光','浏览量','商品卡点击率(%)','销量','商品卡GMV','商品卡销售件数','商品卡转化率(%)','视频曝光','视频浏览','视频独立访客','视频购买人数','视频订单数','视频点击率(%)','视频转化率(%)','视频GMV','视频销售件数','商品卡浏览','商品卡独立访客','商品卡购买人数','加入购物车用户数'];
const csvMetricKeys=['impression_cnt','product_card_listing_impression_cnt','pv','product_card_ctr','unit_sold_cnt','product_card_gmv','product_card_unit_sold_cnt','product_card_cvr','video_listing_impression_cnt','video_pv','video_uv','video_buyer_cnt','video_order_cnt','video_ctr','video_cvr','video_gmv','video_unit_sold_cnt','product_card_pv','product_card_uv','product_card_buyer_cnt','add_to_cart_users_cnt'];
function exportProducts(){
  const selected=state.selected.size>0;const data=state.products.filter(p=>!selected||state.selected.has(p.id));if(!data.length)throw new Error('暂无商品数据可导出。');
  data.sort((a,b)=>(metricNumber(b.gmvInfos?.stats?.impression_cnt)||0)-(metricNumber(a.gmvInfos?.stats?.impression_cnt)||0));
  const records=[csvHeaders,...data.map(p=>[p.id,p.title,p.categoryName,p.minPrice??'-',p.maxPrice??'-',formatMetric(p.stock,'总库存',false),...csvMetricKeys.map((key,i)=>formatMetric(p.gmvInfos?.stats?.[key],csvHeaders[i+6],false))])];
  const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
  platform.download('\ufeff'+records.map(row=>row.map(quote).join(',')).join('\r\n'),(selected?'选中商品':'商品')+'数据导出_'+new Date().toISOString().replaceAll(':','-')+'.csv','text/csv;charset=utf-8');toast('成功导出 '+data.length+' 个商品数据');
}
async function downloadImage(url,name){
  if(!url)throw new Error('没有可下载的图片。');
  if(url.startsWith('data:')){const r=await fetch(url);platform.download(await r.blob(),name);return;}
  const parsed=safeUrl(url);if(!parsed)throw new Error('图片地址无效。');
  if(platform.isExtension)await platform.allowProvider(new URL(parsed).origin);
  const response=await fetch(parsed,{credentials:'omit'});if(!response.ok)throw new Error('图片下载失败：'+response.status);platform.download(await response.blob(),name);
}
root.addEventListener('submit',async event=>{
  event.preventDefault();
  try{
    if(event.target.id==='ai-settings'){await saveSettings();return;}
    if(event.target.id==='cache-settings'){await clearSelectedCaches(event.target);return;}
    if(event.target.id==='flash-search'){
      const keyword=String(new FormData(event.target).get('keyword')??'');
      Object.assign(flashSale,{keyword,page:1,selected:new Set()});render();return;
    }
    if(event.target.id==='flash-activity'){
      flashSale.config=flashFormValues(event.target);
      if(flashSale.config.timeType==='custom'&&flashSale.config.start>=flashSale.config.end)throw new Error('结束时间应晚于开始时间。');
      showFlashSalePreview();return;
    }
    if(event.target.id==='opportunity-search'){
      await loadOpportunities({page:1,keyword:String(new FormData(event.target).get('keyword')??''),categoryInfos:opportunities.categoryDraft});
      return;
    }
    if(event.target.id==='product-filters'){
      const f=new FormData(event.target),range=[f.get('dateStart'),f.get('dateEnd')];
      if(!range[0]||!range[1]||range[0]>range[1])throw new Error('请选择有效的曝光数据时间。');
      const categoryIds=new Set(productCategorySelection.map(item=>String(item.cate_id)));
      const categories=productCategories.filter(item=>item.path.some(id=>categoryIds.has(id))).map(item=>item.id);
      state.filters={...state.filters,keyword:f.get('keyword'),categoryIds:categories,days:f.get('days'),updateDays:f.get('updateDays'),duplicateTitleOnly:f.has('duplicateTitleOnly')};
      const changed=range.join()!==dateRange.join();dateRange=range;
      setProductPage(1);
      if(changed&&ctx.connected)await reloadProductMetrics();
      return;
    }
    if(event.target.id==='exposure-filters'){const f=new FormData(event.target);state.filters.exposure=exposureOptions().map(field=>{const key=field.key||field.field;return {key,operator:f.get('op:'+key),value:f.get('val:'+key)};}).filter(item=>item.value!=='');setProductPage(1);return;}
    if(event.target.id==='image-form'){
      const f=new FormData(event.target);state.studioPrompt=String(f.get('prompt')||'');state.studioSize=String(f.get('size'));
      state.studioCount=Number(f.get('count')??1);
      const model=String(f.get('model')||'').trim();
      await runTask('image',{prompt:state.studioPrompt,image:state.studioImage||undefined,size:state.studioSize,count:state.studioCount},model);
    }
  }catch(error){toast(error.message);}
});
async function handleClick(event){
  const button=event.target.closest('button');if(!button||button.disabled)return;
  try{
    if(button.dataset.nav){
      state.view=button.dataset.nav;state.titleProduct=null;await persistPreferences();render();
      if(state.view==='products'&&ctx.canReadProducts){
        const reloadMetrics=reloadClearedMetrics;reloadClearedMetrics=false;
        if(!state.loadedAt)await loadProducts();
        else if(reloadMetrics)await reloadProductMetrics();
      }
      if(state.view==='opportunities'&&!opportunities.loaded&&!opportunities.error)await loadOpportunities();
      if(state.view==='flashsales'&&flashSale.total===null&&!flashSale.error)await loadFlashSale();
      return;
    }
    if(button.dataset.sort){state.sort={key:button.dataset.sort,direction:state.sort.key===button.dataset.sort&&state.sort.direction==='asc'?'desc':'asc'};render();return;}
    if(button.dataset.studioType){state.studioPrompt=document.querySelector('#image-form textarea')?.value||state.studioPrompt;state.studioType=button.dataset.studioType;render();return;}
    switch(button.dataset.action){
      case 'nav-collapse':navCollapsed=!navCollapsed;await persistPreferences();render();break;
      case 'load-products':await loadProducts({force:button.dataset.force==='true'});break;
      case 'flash-lead-info':{
        modal.innerHTML=`<div class="modal-head"><h2>秒杀引流</h2>${btn('关闭','close-modal')}</div>
          <p>进入「秒杀管理」后，使用当前商家会话读取候选商品并预览活动。可用商品、价格和活动权限以 TikTok 返回结果为准。</p>
          <div class="actions">${btn('前往秒杀管理','go-flash','class="primary"')}</div>`;
        if(!modal.open)modal.showModal();break;
      }
      case 'go-flash':modal.close();state.view='flashsales';await persistPreferences();render();
        if(flashSale.total===null&&!flashSale.error)await loadFlashSale();break;
      case 'load-flash':await loadFlashSale({reload:!flashSale.error});break;
      case 'flash-page':flashSale.page=Number(button.dataset.page);render();break;
      case 'preview-flash-skus':{
        const product=flashSale.items.find(item=>item.id===button.dataset.id);
        if(product)showFlashSalePreview(product);break;
      }
      case 'save-flash-skus':saveFlashSkuSettings(flashSale.items.find(item=>item.id===button.dataset.id));break;
      case 'confirm-flash':await submitFlashPlan();break;
      case 'stop-flash':if(flashTask?.running){flashTask.stop=true;button.disabled=true;}break;
      case 'ack-flash':{
        const f=flashSale;
        button.disabled=true;
        try{await platform.acknowledgeFlashSale(f.context,ctx.epoch);if(f===flashSale){f.pending=null;render();}}
        finally{button.disabled=false;}
        break;
      }
      case 'reload-product-metrics':await reloadProductMetrics();break;
      case 'previous':setProductPage(state.page-1);break;
      case 'next':setProductPage(state.page+1);break;
      case 'jump-product-page':setProductPage(Number(button.dataset.page));break;
      case 'product-date-shortcut':{
        const [start,end]=recentProductDates(Number(button.dataset.days));
        const form=button.closest('form');
        form.elements.dateStart.value=start;form.elements.dateEnd.value=end;
        break;
      }
      case 'retry-opportunities':await loadOpportunities(opportunities.failedRequest||{});break;
      case 'previous-opportunities':await loadOpportunities({page:opportunities.page-1});break;
      case 'next-opportunities':await loadOpportunities({page:opportunities.page+1});break;
      case 'jump-opportunity-page':await loadOpportunities({page:Number(button.dataset.page)});break;
      case 'switch-opportunity-type':{
        const type=opportunities.types[Number(button.dataset.typeIndex)];
        if(type&&type.val!==opportunities.opportunityType)await loadOpportunities({opportunityType:type.val});
        break;
      }
      case 'sort-opportunities':{
        const key=button.dataset.key,sort=opportunities.sort;
        opportunities.sort={key,direction:sort.key===key&&sort.direction==='asc'?'desc':'asc'};
        render();root.querySelector(`[data-action="sort-opportunities"][data-key="${key}"]`)?.focus();break;
      }
      case 'clear-opportunities':opportunities.keyword='';opportunities.categoryDraft=[];render();root.querySelector('#opportunity-search input')?.focus();break;
      case 'choose-opportunity-categories':await openOpportunityCategories();break;
      case 'clear-opportunity-categories':opportunities.categoryDraft=[];renderOpportunityCategories();break;
      case 'export-opportunities':await exportOpportunities();break;
      case 'cancel-opportunity-export':if(opportunityExport)opportunityExport.cancelled=true;modal.close();break;
      case 'opportunity-help':{
        modal.innerHTML=`<div class="modal-head"><h2>提报功能说明</h2>${btn('知道了','close-modal')}</div>
          <h3>提报逻辑</h3><p>原版根据全店商品匹配商机，也支持提报选中的商机。热门商品和热门关键词分别提报，并可勾选“不重复提报”。部分类型的提报会同时更新商品标题。</p>
          <p>提报、提报记录和同款采集保留入口，原版账号或服务授权暂缓接入。</p>`;
        modal.showModal();break;
      }
      case 'columns':showColumns();break;
      case 'close-modal':modal.close();break;
      case 'metric-all':await changeMetrics([...new Set([...state.selectedMetrics,...metrics.options.filter(item=>item.category===button.dataset.group).map(item=>item.key)])]);break;
      case 'metric-none':await changeMetrics(state.selectedMetrics.filter(key=>!metrics.options.some(item=>item.category===button.dataset.group&&item.key===key)));break;
      case 'toggle-filter':state.showFilters=!state.showFilters;render();break;
      case 'choose-product-categories':await chooseProductCategories();break;
      case 'clear-product-categories':productCategoryDraft=[];updateProductCategoryMarks();break;
      case 'confirm-product-categories':{
        productCategorySelection=productCategoryDraft;
        root.querySelector('[data-product-category-picker]').innerHTML=productCategoryPicker();
        modal.close();break;
      }
      case 'toggle-exposure':state.showExposure=!state.showExposure;render();break;
      case 'reset-filter':productCategorySelection=[];state.filters={...state.filters,keyword:'',categoryId:'',categoryIds:[],days:'',updateDays:'',duplicateTitleOnly:false};setProductPage(1);break;
      case 'reset-exposure':state.filters.exposure=[];setProductPage(1);break;
      case 'export':exportProducts();break;
      case 'ai-settings':state.view='settings';render();break;
      case 'models':readSettingsForm();await platform.allowProvider(state.settings.baseUrl);toast('正在获取模型列表…');{const result=await platform.callAI('listModels',config(),{});state.models=result.models;render();toast('已获取 '+result.models.length+' 个模型。'+(result.hasMore?'当前服务还有后续结果，可手动填写模型 ID。':'列表不代表全部能力可用。'));}break;
      case 'clear-key':state.apiKey='';await platform.saveKey('');render();toast('Key 已清除。');break;
      case 'infringement-info':{
        modal.innerHTML=`<div class="modal-head"><h2>侵权检测</h2>${btn('关闭','close-modal')}</div><p>检测及结果筛选已保留入口。原版通过极光账号和配额调用检测服务，授权暂缓接入。</p>`;
        modal.showModal();break;
      }
      case 'open-traffic-filter':await openTrafficFilter();break;
      case 'traffic-range':await readTrafficRange(Number(button.dataset.days));break;
      case 'traffic-deactivate':confirmProductAction('deactivate',trafficItems().map(p=>p.id));break;
      case 'traffic-optimize':optimize(trafficItems().map(p=>p.id));break;
      case 'write-product':confirmProductAction(button.dataset.kind,[button.dataset.id]);break;
      case 'write-selected':confirmProductAction(button.dataset.kind,[...state.selected]);break;
      case 'write-title':confirmProductAction('title',[state.titleProduct.id],state.titleResult);break;
      case 'confirm-product-write':await commitProductAction(button);break;
      case 'optimize':optimize([button.dataset.id]);break;
      case 'optimize-selected':optimize(state.selected.size?[...state.selected]:productPage().map(p=>p.id));break;
      case 'enter-title':
        if(modal.querySelector('[name="mode"]:checked')?.value==='native'){
          officialQueue=titleQueue.slice();await openNextOfficialEditor(button);
        }else{selectTitleProduct(button.dataset.id);modal.close();render();}
        break;
      case 'official-next':await openNextOfficialEditor(button);break;
      case 'back-products':state.titleProduct=null;titleQueue=[];render();break;
      case 'restore-title':state.titlePrompt=defaultTitlePrompt();render();break;
      case 'clear-title':state.titleResult='';render();break;
      case 'generate-title':await generateTitle();break;
      case 'row-image':{const p=state.products.find(item=>item.id===button.dataset.id);state.studioPrompt=p?.title||'';state.studioImage='';state.view='studio';render();toast('已带入商品标题。请手动选择有权使用的参考图，初版尚未自动读取全部主图。');}break;
      case 'open-image':state.view='studio';render();break;
      case 'studio-image':break;
      case 'clear-studio':state.studioImage='';state.studioPrompt='';render();break;
      case 'download-image':{const p=state.products.find(item=>item.id===button.dataset.id);await downloadImage(p?.image,'商品_'+p.id+'.png');}break;
      case 'download-result':{const task=state.tasks.find(t=>t.id===button.dataset.task),image=task?.images?.[Number(button.dataset.index)];await downloadImage(image?.url,'AI_'+task.id+'_'+button.dataset.index+'.png');}break;
      case 'stop-task':active.get(button.dataset.task)?.abort();break;
    }
  }catch(error){toast(error.message);}
}
root.addEventListener('click',handleClick);modal.addEventListener('click',handleClick);
root.addEventListener('input',event=>{if(event.target.matches('#opportunity-search input[name="keyword"]'))opportunities.keyword=event.target.value;});
modal.addEventListener('input',event=>{
  if(event.target.id==='opportunity-category-search')renderOpportunityCategories();
  if(event.target.closest('#traffic-filters'))refreshTrafficPreview();
});
modal.addEventListener('submit',event=>event.preventDefault());
modal.addEventListener('change',event=>{
  if(event.target.hasAttribute('data-flash-sku-mode')){
    const input=event.target.closest('tr').querySelector('[data-flash-sku-price]');
    input.disabled=!event.target.value;input.required=!!event.target.value;
  }
  if(event.target.dataset.productCategory){
    productCategoryDraft=opportunityCategorySelection(productCategories,productCategoryDraft,{id:event.target.dataset.productCategory,checked:event.target.checked});
    updateProductCategoryMarks();return;
  }
  const id=event.target.dataset.opportunityCategory;
  if(!id)return;
  const o=opportunities;
  if(!o.categories)return;
  o.categoryDraft=opportunityCategorySelection(o.categories,o.categoryDraft,{id,checked:event.target.checked});
  renderOpportunityCategories();
  [...modal.querySelectorAll('[data-opportunity-category]')].find(input=>input.dataset.opportunityCategory===id)?.focus();
});
modal.addEventListener('cancel',event=>{
  if(flashTask?.running)event.preventDefault();
  if(modal.querySelector('#opportunity-export-progress')&&opportunityExport)opportunityExport.cancelled=true;
});
modal.addEventListener('close',()=>{if(state.view==='opportunities'&&modal.querySelector('#opportunity-category-options'))render();});
modal.addEventListener('change',async event=>{if(event.target.dataset.metric){try{await changeMetrics(selectMetric(state.selectedMetrics,event.target.dataset.metric,event.target.checked));}catch(error){document.getElementById('metric-warning').textContent=error.message;event.target.checked=state.selectedMetrics.includes(event.target.dataset.metric);}}});
root.addEventListener('change',async event=>{
  const input=event.target;
  if(input.form?.id==='flash-activity'){
    flashSale.config=flashFormValues(input.form);
    for(const field of input.form.querySelectorAll('[data-flash-dependency]')){
      field.hidden=flashSale.config[field.dataset.flashDependency]!==field.dataset.flashValue;
      for(const control of field.querySelectorAll('input'))control.disabled=field.hidden;
    }
  }
  if(input.hasAttribute('data-flash-select')){
    if(input.checked)flashSale.selected.add(input.dataset.flashSelect);else flashSale.selected.delete(input.dataset.flashSelect);
    render();return;
  }
  if(input.hasAttribute('data-flash-all')){
    const start=(flashSale.page-1)*FLASH_PAGE_SIZE;
    for(const row of flashSaleRows().slice(start,start+FLASH_PAGE_SIZE)){
      if(input.checked)flashSale.selected.add(row.id);else flashSale.selected.delete(row.id);
    }
    render();return;
  }
  if(input.name==='cache'&&input.form?.id==='cache-settings')input.form.querySelector('[type="submit"]').disabled=!input.form.querySelector('input[name="cache"]:checked');
  if(input.hasAttribute('data-title-product')){selectTitleProduct(input.value);render();}
  if(input.hasAttribute('data-opportunity-size'))await loadOpportunities({page:1,pageSize:Number(input.value)});
  if(input.dataset.pageTool){state.pageTools={...state.pageTools,[input.dataset.pageTool]:input.checked};await platform.saveLocal({pageTools:state.pageTools});}
  if(input.hasAttribute('data-select')){input.checked?state.selected.add(input.dataset.select):state.selected.delete(input.dataset.select);render();}
  if(input.hasAttribute('data-select-all')){for(const p of productPage())input.checked?state.selected.add(p.id):state.selected.delete(p.id);render();}
  if(input.hasAttribute('data-page-size')){state.pageSize=Number(input.value);setProductPage(1);await persistPreferences();}
  if(input.id==='provider-preset'){readSettingsForm();const p=presets.find(p=>p.id===input.value);state.settings={...state.settings,preset:p.id,type:p.type,baseUrl:p.baseUrl,imageProtocol:'',textModel:'',imageModel:''};state.apiKey='';await platform.saveKey('');state.models=[];render();}
  if(input.name==='baseUrl'&&state.apiKey){
    try{if(new URL(input.value).origin!==new URL(state.settings.baseUrl).origin){state.apiKey='';await platform.saveKey('');document.querySelector('[name="apiKey"]').value='';toast('服务地址已切换，请填写对应服务的 Key。');}}catch{}
  }
  if(input.name==='image'){
    const file=input.files?.[0];if(!file)return;if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)){toast('请选择 PNG、JPEG、WebP 或 GIF 图片。');input.value='';return;}
    state.studioPrompt=document.querySelector('#image-form textarea')?.value||state.studioPrompt;
    state.studioSize=document.querySelector('#image-form [name="size"]')?.value||state.studioSize;
    state.studioCount=Number(document.querySelector('#image-form [name="count"]')?.value??1);
    state.studioImage=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('图片读取失败'));reader.readAsDataURL(file);});render();
  }
});
window.addEventListener('beforeunload',event=>{if(active.size){event.preventDefault();event.returnValue='';}});
window.addEventListener('keydown',event=>{if(event.key==='Escape'&&!modal.open&&platform.isExtension&&embeddedPanelId){event.preventDefault();chrome.runtime.sendMessage({type:'PANEL_CLOSE',panelId:embeddedPanelId}).catch(()=>{});}});

async function boot(){
  const [schema,fields,data,context]=await Promise.all([fetch('./original-ui.json').then(r=>r.json()),fetch('./product-metrics.json').then(r=>r.json()),platform.loadSaved(),platform.context()]);
  ui=schema;metrics=fields;saved=data;ctx=context;
  flashSale=newFlashSaleState();
  state.selectedMetrics=Array.isArray(saved.preferences?.selectedMetrics)?[...new Set(saved.preferences.selectedMetrics)].filter(key=>metrics.options.some(item=>item.key===key)):[];
  if(state.selectedMetrics.length<4)state.selectedMetrics=[...metrics.defaultMetrics];
  if(ui.menu.some(item=>item.id===saved.preferences?.view))state.view=saved.preferences.view;
  if(productPageSizes.includes(saved.preferences?.pageSize))state.pageSize=saved.preferences.pageSize;
  if(saved.settings){const {apiKey,key,...settings}=saved.settings;state.settings={...state.settings,...settings};}
  state.apiKey=saved.apiKey||'';
  state.pageTools=Object.fromEntries((ui.pages.settings.controls||[]).map(control=>[control.key,typeof saved.pageTools?.[control.key]==='boolean'?saved.pageTools[control.key]:control.default]));
  navCollapsed=saved.preferences?.navCollapsed===true;
  const requestedView=new URLSearchParams(location.search).get('view');if(ui.menu.some(item=>item.id===requestedView))state.view=requestedView;
  state.tasks=(saved.tasks||[]).map(task=>task.status==='生成中'?{...task,status:'待核对',error:'页面已关闭或重载，生成结果未核对；请先检查服务商记录，避免重复提交。'}:task);
  render();
  if(ctx.canReadProducts&&state.view==='products')await loadProducts();
  if(state.view==='opportunities')await loadOpportunities();
  if(state.view==='flashsales')await loadFlashSale();
}
boot().catch(error=>{root.innerHTML='<p class="boot error-text">加载失败：'+esc(error.message)+'。请使用启动试用脚本或加载完整扩展目录。</p>';});
