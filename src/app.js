import * as platform from './platform.js';
import {sendBackgroundMessage} from './background-message-retry.js';
import {afterPointerClick} from './pointer-update.js';
import {navIcon} from './nav-icons.js';
import {createUiAppearance} from './ui-appearance.js';
import {appearanceSettings,appearanceToggle,bindAppearanceControls,syncAppearanceControls} from './ui-appearance-controls.js';
import {normalizeBaseUrl,presets} from './providers.js';
import {filterProducts,sortProducts,formatMetric,metricNumber,selectMetric,countDuplicateProducts,selectTitleOptimizeDefaultCandidates} from './model.js';
import {recentProductDates} from './operations-product-values.js';
import {hasProductCache,getCachedProducts,prepareProductCache,saveProductPages,discardProductCache,getMetricCache,saveMetricCache,clearProductSnapshots,getOptimizedTitleIds,saveOptimizedTitleIds} from './product-cache.js';
import {createReadScheduler,createPagedProductDataset,createMemoizedProductRows,createBatchedRefresh} from './core-data-pipeline.js';
import {OPPORTUNITIES_PAGE_SIZE,OPPORTUNITY_PAGE_SIZE_OPTIONS,opportunityColumns,sortOpportunityRows,opportunityCsv,opportunityCategorySelection} from './opportunity-model.js';
import {FLASH_PAGE_SIZE,FLASH_GROUP_SIZE,FLASH_MAX_GROUP_SIZE,DISCOUNT_GROUP_SIZE,filterFlashSaleProducts,
  buildFlashSaleProducts,buildDiscountProducts,discountSchedule,applyDiscountTimeDefaults,prepareDiscountConfirmation,createFlashSaleTimeline,flashSaleTimelineWindow} from './flash-sale-model.js';
import {discountDuration,flashPlanEstimate,flashEquivalent,renderFlashSettings,updateFlashHints} from './flash-workspace-ui.js';
import {appendFlashSaleNameSuffix,flashSaleSplitRetry,loadFlashSaleOccupancy,planFlashSaleWindows,runFlashSaleBatch,waitForNextPromotionBatch} from './flash-sale-task.js';
import {defaultFlashSchedule,flashContinueStart,flashRenewWindow,flashScheduleKeys,storedFlashSchedule,flashScheduleReminder,mergeCreatedFlashPeriods,readFlashSchedule,shouldRefreshFlashSchedule,validateFlashAutoRenew} from './flash-sale-schedule.js';
import {FLASH_SKU_MODES,flashSkuEntries,flashSkuPage,resolveFlashSkuSetting,validFlashSkuValue,flashSkuPrice,editFlashSkuEntry,applyFlashSkuChanges} from './flash-sku-editor.js';
import {mountCurrencyWorkspace,clearCurrencyRateCache,currencyInfoForRegion} from './currency-rates.js';
import {mountCollectionWorkspace,readCollectionRecords,collectedOpportunityPlatforms,readCollectedOpportunityPlatforms,addCollectionRecords} from './collection-workspace.js';
import {readMerchantProductMedia,assertMerchantProductMediaScope,resolveProductMediaTargets,clearProductImage} from './product-media.js';
import {openProductImageBatch} from './product-image-batch.js';
import {openProductOriginalDownload} from './product-original-download.js';
import {buildStudioRequests} from './studio-workflows.js';
import {loadAiHistory,putAiTask,readAiHistoryTask,deleteAiTask,aiHistoryShopKey,aiHistoryTaskShops,matchesAiHistoryShop} from './ai-history.js';
import * as aiHistory from './ai-history.js';
import {renderPendingPage} from './pending-pages.js';
import {rankingPanel,mountRankingPanel,domesticThumbnail,openDomesticMatch} from './selection-panel.js';
import {promotionPreferenceKey,restorePromotionPreferences} from './promotion-preferences.js';
import {readNativeProductConfig} from './native-product-tools.js';
import {summarizePromotionTask,promotionResultRecords} from './promotion-results.js';
import {normalizePromotionNumber,stepPromotionNumber} from './promotion-number.js';
import {mountPromotionCategory,mountPromotionExclusions,normalizeProductCategories} from './promotion-filter-controls.js';
import {mountShopHealthWorkspace} from './shop-health-workspace.js';
import {mountOperationsWorkspace, openOperationsWebsite} from './operations-workspace.js';
import {mountOperationsSettings} from './operations-settings.js';
import {tkCheckLookup,matchesTkCheck,tkCheckScope,tkCheckScopeMarkup,tkCheckDisplay} from './tk-infringement.js';
import {recoverTkChecks} from './tk-check-recovery.js';
import {createOwnChecks} from './tk-own-check.js';
import {mountOwnCheck} from './tk-own-check-ui.js';
import {createImageStudioDraft,transitionImageStudioMode,renderImageStudioForm,mountImageStudioForm,IMAGE_STUDIO_MODES} from './image-studio-form.js';
import {buildSourceStudioSetRequests,sourceStudioAspectSize,SOURCE_STUDIO_SET_MODES} from './studio-set-workflows.js';
import {openImageStudioResource} from './image-studio-resources.js';
import {mountImageStudioPicker} from './image-studio-picker.js';
import {mountVersionUpdates} from './version-updates.js';
import {mountTitleWorkspace,normalizeTitleWorkspaceResult} from './title-workspace.js';
import {mountProductImageReplacementDialog} from './product-image-replacement.js';
import {merchantEditorPendingStorageKey} from './merchant-editor-tools.js';
import {mountProductWorkbench} from './workbench-workspace.js';
import {mountDuohongWorkspace} from './duohong-desk.js';
import {detectMiaoshouPageSource,MIAOSHOU_PAGE_SOURCES,mountMiaoshouPageTools} from './miaoshou-page-tools.js';
import {WORKBENCH_MENU,isWorkbenchView,requestWorkbench} from './workbench-client.js';
import {renderOpportunityActions,bindOpportunityActions,readOpportunitySubmissionState,applyOpportunitySubmissionRecords,
  runOpportunitySubmission,runOpportunityCollection,collectOpportunityProducts,OPPORTUNITY_SKIP_REPEAT_KEY,OPPORTUNITY_ID_PREFIXES,
  OPPORTUNITY_CATEGORY_LIMIT_KEY,OPPORTUNITY_CATEGORY_LIMIT_DEFAULT} from './opportunity-actions.js';
import {openOpportunityProductPicker} from './opportunity-product-picker.js';

const root=document.getElementById('app'),modal=document.getElementById('modal');
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const safeUrl=value=>{try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}};
const btn=(label,action='',extra='')=>'<button type="button" '+(action?'data-action="'+esc(action)+'"':'disabled title="初版尚未接通"')+' '+extra+'>'+esc(label)+'</button>';
function flashActionIcon(action){
  const paths={
    'flash-help':'<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4m.1 3h.01"/>',
    'sync-flash':'<path d="M3 10a9 9 0 0 1 15.5-5.5L21 7M21 3v4h-4M21 14a9 9 0 0 1-15.5 5.5L3 17m0 4v-4h4"/>',
    'open-flash-activities':'<path d="M15 3h6v6m0-6L10 14M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6"/>',
    'flash-schedule':'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M7 3v4m10-4v4M7 14h3m-3 3h6"/>',
    'open-flash-sku-batch':'<path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z"/>',
    'flash-more':'<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
    'flash-bolt':'<path d="M13 2 3 14h8l-1 8 11-12h-9z"/>',
    'flash-clock':'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    create:'<path d="M12 5v14M5 12h14"/>'
  };
  return paths[action]?`<svg class="flash-action-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[action]}</svg>`:'';
}
function flashActionButton(label,action,extra=''){
  return `<button type="button" data-action="${esc(action)}" aria-label="${esc(label)}" ${extra}>${flashActionIcon(action)}<span>${esc(label)}</span></button>`;
}
function flashPageButton(label,page,disabled,direction){
  const properties=`data-page="${page}" ${disabled?'disabled':''}`;
  return `<button type="button" data-action="flash-page" aria-label="${label}" title="${label}" ${properties}>${navIcon(direction)}</button>`;
}
function dialogLayout(title,body,{header=btn('×','close-modal','class="modal-close" aria-label="关闭" title="关闭"'),footer='',size='',attributes=''}={}){
  return `<section class="modal-layout${size?` modal-layout--${size}`:``}" ${attributes} aria-labelledby="app-modal-title">
    <header class="modal-head"><h2 id="app-modal-title">${esc(title)}</h2>${header}</header>
    <div class="modal-body">${body}</div>
    ${footer?`<footer class="modal-foot">${footer}</footer>`:''}
  </section>`;
}
const notice=(text,type='')=>'<p class="notice '+type+'">'+esc(text)+'</p>';
const option=(value,label,selected)=>'<option value="'+esc(value)+'"'+(String(value)===String(selected)?' selected':'')+'>'+esc(label)+'</option>';
let ui,metrics,saved,ctx={connected:false};
let state={view:'products',products:[],selected:new Set(),selectedMetrics:[],page:1,pageSize:50,total:null,hasMore:false,loading:false,error:'',warnings:[],context:null,metricsLoaded:false,loadedAt:null,showFilters:false,showExposure:false,filters:{keyword:'',categoryId:'',days:'',updateDays:'',duplicateTitleOnly:false,exposure:[]},sort:{},settings:{preset:'openai',type:'openai',baseUrl:presets[0].baseUrl,textModel:'',imageModel:'',imageProtocol:''},apiKey:'',tasks:[],models:[],studioType:'',studioPrompt:'',studioImage:'',studioSize:'1024x1024',studioCount:1,titleProduct:null,titlePrompt:'',titleResult:''};
const active=new Map();
let settingsDraft=null;
const unsavedTasks=new Set();
const studioSourceDrafts=new Map(),studioSourceModes=new Set(IMAGE_STUDIO_MODES);
let sharedStudioDraft=null;
const structuredUploads=new Map();
function structuredUploadStatus(token,phase,kind='images',count=1){
  if(phase==='start')structuredUploads.set(token,{kind,count});else structuredUploads.delete(token);
  const submit=root.querySelector('[data-image-studio-form] [type="submit"]');
  if(submit&&state.studioType!=='free')submit.disabled=studioSubmitting||structuredUploads.size>0;
}
const pendingStructuredCount=kind=>[...structuredUploads.values()].filter(task=>task.kind===kind).reduce((total,task)=>total+task.count,0);
const studioHistoryFilter={query:'',status:'',limit:8,shop:'current'};
let studioHistoryShop=null;
let studioHistoryPage={hasMore:false,imageCount:0},studioHistorySerial=0,studioHistoryTimer;
const paintStudioHistory=afterPointerClick(root,{accept:node=>!!node.closest?.('[data-studio-history-list]')});
let studioSubmitting=false,freeStudioModel='';
const newOpportunityState=()=>({items:[],page:1,pageSize:OPPORTUNITIES_PAGE_SIZE,total:null,
  hasMore:false,loaded:false,loading:false,error:'',keyword:'',failedRequest:null,
  categoryDraft:[],categories:null,types:[],opportunityType:undefined,sort:{},collected:new Map(),collectionRead:0,selectedProductIds:[],
  actions:{skipRepeat:true,submissionRunning:false,collectionRunning:false,pending:false,stop:false,progress:null,logs:[],results:[]}});
let opportunities=newOpportunityState();
let opportunityExport=null;
let opportunityMatch=null;
let productMetricsLoading=false;
let currencyRegion=null;
let unmountRanking;
let collectionScope=null,collectionLoading=false,collectionError='',collectionBusy=false;
let productListLoading=false,checkingProductCount=false,productMetricsSerial=0,productStats=new Map(),reloadClearedMetrics=false;
const coreReads=createReadScheduler();
let productDataset=null,productPageLoader=null,productSnapshotAt=0,productCacheRevalidating=false;
let productLookupSource=null,productLookup=new Map(),pendingProductPaint=false,productPointerDown=false;
let pendingMetricsPaint=false,visibleMetricsSession=null;
const derivedProductRows=createMemoizedProductRows(filterProducts,sortProducts);
const productPaint=createBatchedRefresh(()=>{if(productPageLoader?.commit)productPageLoader.commit();if(pendingMetricsPaint){pendingMetricsPaint=false;state.products=state.products.map(productWithMetrics);}const changed=pendingProductPaint;pendingProductPaint=false;refreshProductMetricsView(changed);});
function scheduleProductPaint(changed=false){pendingProductPaint||=changed;productPaint.request();}
function readScope(){return JSON.stringify([scopeGeneration,ctx.epoch,state.context?.origin,state.context?.region,state.context?.sellerId]);}
function scheduledProductRead(options,priority=0,scope=readScope()){return coreReads.run(['products',options],()=>platform.readProducts(options),{scope,priority});}
function productById(){if(productLookupSource!==state.products){productLookupSource=state.products;productLookup=new Map(state.products.map(product=>[product.id,product]));}return productLookup;}
let checkStatus='all',checkMinimum=0;
function checkFiltered(){return checkStatus!=='all'||checkMinimum>0;}
// Model receipts stay scoped to the current profile and merchant site.
// The standalone preview keeps its existing read-only receipt source.
let ownChecks,ownCheckBusy=false,ownCheckEpoch=0;
const ownChecksEnabled=platform.isExtension&&typeof platform.ownCheckSettings==='function';
function checkLookup(){return tkCheckLookup(state.context,ownChecks?.snapshot??platform.infringementSnapshot?.());}
async function restoreOwnChecks(context){
  if(!ownChecksEnabled||!context?.sellerId||!context.region||!context.origin)return;
  const token=++ownCheckEpoch,epoch=ctx.epoch;
  const {account,login}=await platform.ownCheckSettings();
  const engine=createOwnChecks({context,account,storage:chrome.storage.local,locks:navigator.locks,
    settings:platform.ownCheckSettings,verify:()=>assertMerchantProductMediaScope(context,epoch),
    generate:(provider,input,signal)=>platform.callAI('generateText',provider,input,signal),
    share:(revision,receipt)=>platform.shareOwnCheck(login,context,epoch,revision,receipt)});
  await engine.restore();
  if(token!==ownCheckEpoch||state.context!==context||ctx.epoch!==epoch)return;
  ownChecks=engine;
  refreshProductMetricsView(true);
  return engine;
}
if(ownChecksEnabled)chrome.storage.onChanged.addListener((changes,area)=>{
  if(area!=='local'||!changes.operationsAccountSession)return;
  ownChecks=undefined;ownCheckEpoch++;checkStatus='all';checkMinimum=0;
  if(modal.querySelector('[data-own-check]'))modal.close();
  if(state.view==='products'){refreshProductMetricsView(true);void restoreOwnChecks(state.context).catch(()=>{});}
});
async function openOwnChecks(){
  if(ownCheckBusy)throw new Error('上一件商品正在处理，请稍后查看。');
  const context=state.context,epoch=ctx.epoch,serial=loadSerial;
  if(!context?.sellerId||!context.region||!context.origin)throw new Error('请在当前商家页面读取商品。');
  const engine=ownChecks??await restoreOwnChecks(context);
  const settings=await platform.ownCheckSettings();
  if(!engine||engine!==ownChecks||settings.account!==engine.snapshot.account||context!==state.context||
      serial!==loadSerial||epoch!==ctx.epoch||state.view!=='products')return;
  modal.innerHTML=dialogLayout('侵权检测','<div data-own-check></div>'+btn('去运营中心查看','open-risk-products'),{size:'compact'});
  modal.showModal();
  const host=modal.querySelector('[data-own-check]');
  mountOwnCheck({host,engine,context,settings,esc,products:rows(),selected:state.selected,loaded:state.products.length,
    total:state.total,loading:productListLoading,getProduct:id=>productById().get(id),
    live:()=>modal.open&&host.isConnected&&engine===ownChecks&&context===state.context&&ctx.epoch===epoch&&state.view==='products'&&serial===loadSerial,
    changed:()=>refreshProductMetricsView(true),busy:value=>{ownCheckBusy=value;notifyPanel();},
    prepare:()=>platform.shareOwnCheck(settings.login,context,epoch)});
}
function sourcePageView(){const f=state.filters;return !!productDataset&&!checkFiltered()&&!state.sort.key&&!String(f.keyword||'').trim()&&!f.categoryId&&!f.categoryIds?.length&&!Number(f.days)&&!Number(f.updateDays)&&!f.duplicateTitleOnly&&!f.exposure?.length;}
function productDisplayCount(fallback=rows().length){return sourcePageView()?productDataset.total:fallback;}
let productCategories=[],productCategoryChildren=new Map(),productCategorySelection=[],productCategoryRequest=null;
let productFilterPopup=null;
let productSearchDraft=null,productExposureDraft=null;
let productWrite=null,productWriteBusy=false,titleQueue=[],trafficFilter=null;
let titleWorkspaceController=null,titleWorkspaceHost=null,titleWorkspaceIdentity='',titleWorkspaceBusy=false;
let trafficInputs={days:7,updated:7,limit:0};
let optimizedTitleIds=new Set();
let productMediaBusy=false;
let replacementState={records:[],pending:null},replacementExpected=null;
let healthBusy=false;
let nativeEditorPending=null;
const promotionView=()=>['flashsales','discounts'].includes(state.view);
const flashDisplaySizes=[50,100,200,500,1000];
const flashListPageSize=f=>f.kind==='discounts'?FLASH_PAGE_SIZE:flashDisplaySizes.includes(saved?.flashListPageSize)?saved.flashListPageSize:100;
const groupSizeKey=kind=>kind==='discounts'?'discountGroupSize':'flashGroupSize';
const newFlashSaleState=(kind='flashsales')=>({kind,items:[],ids:new Set(),selected:new Set(),excluded:new Map(),showExcluded:false,
  total:null,nextPage:1,page:1,query:{keyword:'',productIds:'',categoryId:''},draft:{},sort:'',promotionTypes:[],loading:false,
  error:'',context:null,pending:null,fullShop:null,snapshotReady:false,snapshotError:'',categoryError:'',failedCategoryQuery:null,categoryLoading:false,categoryProgress:null,
  config:{groupSize:saved?.[groupSizeKey(kind)]??(kind==='discounts'?DISCOUNT_GROUP_SIZE:FLASH_GROUP_SIZE),
    skuOverrides:{},timeType:'custom',mode:'discount',...Object.fromEntries(
    (ui?.pages[kind].fields??[]).filter(field=>field.default!=null).map(field=>[field.key,field.default])),
    ...restorePromotionPreferences(kind,saved?.[promotionPreferenceKey(kind)])}});
let flashSale=newFlashSaleState();
let flashPlan=null,flashTask=null,flashSkuBatch=null,flashFullRead=null;
let flashSchedule=null,flashScheduleTimer,flashScheduleReading=false;
const flashRowHeight=f=>f.kind==='discounts'?84:60,flashWindowSize=24;
let promotionFilterControllers=[];
let flashTableWindow=null,flashScrollFrame=0;
let flashNumberHold=null;
let stopFlashExclusionWatch=null,flashExclusionWatchContext='';
const flashExclusionReads=new Set();
const productPageSizes=[50,100,500,1000];
const productFetchSizes=[50,100];
let productFetchPageSize=50;
let hotSales=1,opportunityCategoryLimit=OPPORTUNITY_CATEGORY_LIMIT_DEFAULT,pluginConfigDraft=null;
const productWindowSize=24;
const mobileProducts=matchMedia('(max-width: 600px)');
const compactNavigation=matchMedia('(max-width: 680px)');
const productRowHeight=80,productTouchRowHeight=168;
let productTableWindow=null,productScrollFrame=0;
let toastTimer,scopeGeneration=0,loadSerial=0,lastRenderedView=null,navCollapsed=false;
let workbenchController=null;
const scrollPositions=new Map();
const embeddedPanelId=new URLSearchParams(location.search).get('panel')||'';
const trialVersion=platform.isExtension?chrome.runtime.getManifest().version:'0.2.118.41';
const erpDrawers={
  duohong:{label:'多鸿 ERP',view:'workbench-orders'},
  miaoshou:{label:'妙手 ERP',view:'miaoshou-native',additionalViews:['workbench-publish']}
};
function currentErpDrawer(){return embeddedPanelId && Object.hasOwn(erpDrawers,ctx.platform) ? erpDrawers[ctx.platform] : null;}
let miaoshouBusy=false;
function notifyPanel(){
  const scope=state.view==='opportunities'?opportunities.context:promotionView()?flashSale.context:state.view==='collections'?collectionScope:state.context;
  if(platform.isExtension&&embeddedPanelId)chrome.runtime.sendMessage({type:'PANEL_STATE',panelId:embeddedPanelId,busy:ownCheckBusy||active.size>0||titleWorkspaceBusy||collectionBusy||healthBusy||miaoshouBusy||opportunities.actions.submissionRunning||opportunities.actions.collectionRunning||productWriteBusy||productMediaBusy||flashTask?.running===true,sellerId:scope?.sellerId||'',apiOrigin:scope?.origin||'',region:scope?.region||''}).catch(()=>{});
}
function toast(text){const node=document.getElementById('toast');node.textContent=text;node.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove('visible'),5000);}
// The authorized workspace owns the preference. Never call render() on a theme event:
// it would dispose the workbench, close menus and reconstruct live forms.
const appearance=createUiAppearance({
  root:document.documentElement,
  onChange:()=>syncAppearanceControls(root,appearance),
  onError:(_,phase)=>toast(phase==='save'?'外观设置未保存，已恢复原设置。':'无法读取外观设置，暂时使用默认外观。')
});
bindAppearanceControls(root,appearance,toast);
function rows(){
  const ordered=derivedProductRows(state.products,state.filters,state.sort);
  if(!checkFiltered())return ordered;
  const lookup=checkLookup();
  return ordered.filter(product=>matchesTkCheck(lookup.get(product)?.result,checkStatus,checkMinimum));
}
function productPage(data=rows()){if(sourcePageView()){const lookup=productById();return productDataset.window(state.page,state.pageSize).items.map(product=>lookup.get(product.id)||productWithMetrics(product));}const start=(state.page-1)*state.pageSize;return data.slice(start,start+state.pageSize);}
function preferences(){return {view:state.view,selectedMetrics:state.selectedMetrics,pageSize:state.pageSize,navCollapsed};}
async function persistPreferences(){
  if(currentErpDrawer())await platform.saveLocal({[ctx.platform+'NavCollapsed']:navCollapsed});
  else if(!['operations','account'].includes(state.view))await platform.saveLocal({preferences:preferences()});
}
async function persistTask(task){
  try{await putAiTask(task);unsavedTasks.delete(task.id);}
  catch(error){unsavedTasks.add(task.id);throw error;}
}
function headings(){return ui.pages[state.view]||{};}
function metricLabel(key){return metrics.options.find(item=>item.key===key)?.label||key;}
let dateRange=recentProductDates();
function render(){
  unmountRanking?.();unmountRanking=null;
  closeProductFilterPopup();
  workbenchController?.destroy();workbenchController=null;miaoshouBusy=false;
  const studioForm=root.querySelector('#image-form');
  if(state.view==='studio'&&lastRenderedView==='studio'&&studioForm?.dataset.studioFormMode===state.studioType)captureStudioForm(studioForm);
  const focused=document.activeElement;
  const titleFocus=titleWorkspaceHost?.contains(focused)?{node:focused,start:focused.selectionStart,end:focused.selectionEnd}:null;
  const formSelector=['flash-activity','flash-search','product-filters','exposure-filters','opportunity-search','product-fetch-settings','image-form'].includes(focused?.form?.id)?'#'+focused.form.id:focused?.form?.matches('[data-image-studio-form]')?'[data-image-studio-form]':null;
  const configFocus=formSelector&&lastRenderedView===state.view?{form:formSelector,name:focused.name,value:focused.value,type:focused.type,selection:focused.selectionStart,end:focused.selectionEnd}:null;
  const oldMain=root.querySelector('.main'),oldSidebar=root.querySelector('.nav-items'),oldTable=root.querySelector('.table-wrap');
  if(oldMain&&lastRenderedView)scrollPositions.set(lastRenderedView,{top:oldMain.scrollTop,tableTop:oldTable?.scrollTop||0,tableLeft:oldTable?.scrollLeft||0});
  const sidebarTop=oldSidebar?.scrollTop||0,sidebarLeft=oldSidebar?.scrollLeft||0;
  const menuWasOpen=compactNavigation.matches&&lastRenderedView===state.view&&oldSidebar?.matches(':popover-open');
  const menuFocus=menuWasOpen&&oldSidebar.contains(focused)?focused.dataset.nav:null;
  let previous='';
  const erpDrawer=currentErpDrawer();
  const drawerViews=erpDrawer&&[erpDrawer.view,...(erpDrawer.additionalViews||[]),'workbench-tasks','settings',state.view];
  const menu=drawerViews?ui.menu.filter(item=>drawerViews.includes(item.id)):ui.menu;
  const nav=menu.map(item=>{
    const group=item.group===previous?'':'<div class="caption">'+esc(item.group)+'</div>';
    previous=item.group;
    const label=esc(item.label),content=navIcon(item.id)+'<span class="nav-label">'+label+'</span>';
    return group+`<button type="button" class="nav" data-nav="${esc(item.id)}" ${state.view===item.id?'aria-current="page"':''} title="${label}" aria-label="${label}">${content}</button>`;
  }).join('');
  const item=ui.menu.find(item=>item.id===state.view)||ui.menu[0];
  const title=state.titleProduct&&state.view==='products'?'AI 标题优化工作台':item.label;
  const connection=state.view==='miaoshou-native'?'妙手 ERP · 当前页面商品':state.view==='workbench-orders'?'多鸿 ERP · 自动录单与型号核对':isWorkbenchView(state.view)?(platform.isExtension?'希音墨西哥站 / 妙手 · 连接状态见下方工作台':'本地试用 · 真实任务请加载扩展'):
    ctx.connected?(state.context?'店铺 '+state.context.sellerId:'商家页面已连接'):'本地试运行 · 店铺未连接';
  const actions=state.view==='products'&&!state.titleProduct?productExportAction():
    state.view==='opportunities'?btn('导出商机','export-opportunities',!ctx.canReadOpportunities||opportunities.loading?'disabled':''):
    promotionView()&&ctx.canReadProducts?
      '<span data-promotion-progress-host></span>'+flashActionButton('注意事项','flash-help')+
      (state.view==='flashsales'?flashActionButton('秒杀排期','flash-schedule',flashSale.kind==='flashsales'&&flashSale.context?'':'disabled'):'')+
      flashActionButton('查看店铺活动','open-flash-activities','class="primary"'):
    ['flashsales','discounts'].includes(state.view)?flashActionButton('查看店铺活动','open-flash-activities',`class="primary" ${ctx.canReadProducts?'':'disabled'}`):'';
  flashTableWindow=null;productTableWindow=null;
  root.innerHTML=`<div class="shell${navCollapsed?' nav-collapsed':''}${embeddedPanelId?' embedded':''}${erpDrawer?' erp-drawer':''}${['flashsales','discounts'].includes(state.view)?' flash-page':''}">
    <a class="skip-link" href="#workspace">跳到当前页面内容</a>
    ${erpDrawer?'<header class="erp-drawer-bar"><span class="logo" aria-hidden="true">✦</span><strong>星轨</strong><span>'+esc(erpDrawer.label)+'</span></header>':''}
    <div class="layout">
      <aside class="sidebar">
        <header class="chrome">
          <div class="brand" title="星轨 ${esc(trialVersion)}">
            <span class="logo" aria-hidden="true">✦</span>
            <div class="brand-copy"><strong>星轨</strong><span class="version">个人试用版 ${esc(trialVersion)}</span></div>
          </div>
          <button type="button" class="nav-toggle" popovertarget="workspace-nav" aria-label="主菜单">菜单</button>
        </header>
        <nav id="workspace-nav" class="nav-items" aria-label="主菜单"${compactNavigation.matches?' popover="auto"':''}>${nav}</nav>
        ${appearanceToggle()}
        <button type="button" class="nav-collapse" data-action="nav-collapse" aria-label="折叠菜单" title="${navCollapsed?'展开菜单':'收起菜单'}" aria-expanded="${!navCollapsed}">${navIcon(navCollapsed?'expand':'collapse')}<span class="nav-label">收起菜单</span></button>
      </aside>
      <main class="main" id="workspace" tabindex="-1">
        <header class="heading${state.view==='miaoshou-native'?' collection-heading':''}${['flashsales','discounts'].includes(state.view)?' flash-page-heading':''}">
          <div class="heading-title"><h1>${esc(title)}</h1>${['operations','account'].includes(state.view)?'':`<div class="connection" data-connected="${ctx.connected}">${esc(connection)}</div>`}</div>
          ${actions?'<div class="heading-actions">'+actions+'</div>':''}
        </header>
        ${renderBody()}
      </main>
    </div>
  </div>`;
  syncAppearanceControls(root,appearance);
  const productGrid=root.querySelector('.product-table');
  if(productGrid)applyProductGeometry(productGrid);
  refreshProductCategoryPicker();
  refreshProductFilterActions();
  const flashMaster=root.querySelector('[data-flash-all]');
  if(flashMaster)flashMaster.indeterminate=!flashMaster.checked&&!!flashTableWindow?.rows.some(product=>flashSale.selected.has(product.id));
  mountCurrencyWorkspace(root.querySelector('[data-currency-workspace]'),currencyRegion||'');
  unmountRanking=mountRankingPanel(root.querySelector('[data-ranking-panel]'),ctx.canReadProducts?currencyRegion:'');
  mountCurrentTitleWorkspace();
  mountPromotionControls();
  syncFlashHeader();
  refreshFlashHints();
  if(titleFocus?.node.isConnected&&!titleFocus.node.disabled){titleFocus.node.focus({preventScroll:true});if(typeof titleFocus.start==='number')try{titleFocus.node.setSelectionRange(titleFocus.start,titleFocus.end);}catch{}}
  const generation=scopeGeneration,healthEpoch=ctx.epoch;
  mountCollectionWorkspace(root.querySelector('[data-collection-workspace]'),{scope:collectionScope,trial:!platform.isExtension,
    loading:collectionLoading,error:collectionError,modal,epoch:ctx.epoch,onBusy:busy=>{if(generation===scopeGeneration){collectionBusy=busy;notifyPanel();}},
    onScopeChanged:()=>{if(generation===scopeGeneration)invalidateContext(ctx.epoch);}});
  const operationsHost=root.querySelector('[data-operations-workspace]');
  const sharedHealth=operationsHost?.hasAttribute('data-operations-health')===true;
  mountOperationsSettings(root.querySelector('[data-ops-settings]'),{epoch:ctx.epoch});
  const healthController=mountShopHealthWorkspace(root.querySelector('[data-shop-health-workspace]'),{mode:state.view==='reviews'?'negativeReviews':'violations',canRead:ctx.canReadProducts,sharedHealth,
    epoch:healthEpoch,download:platform.download,read:async options=>{
      try{return await platform.readShopHealth(options,healthEpoch);}catch(error){if(error.scopeChanged&&generation===scopeGeneration)invalidateContext(ctx.epoch);throw error;}
    },onBusy:busy=>{if(generation===scopeGeneration){healthBusy=busy;notifyPanel();}}});
  mountOperationsWorkspace(operationsHost,{
    canRead:ctx.canReadProducts,extension:platform.isExtension,epoch:ctx.epoch,health:sharedHealth,accountCenter:state.view==='account',
    onShared:(data,actions)=>{if(generation===scopeGeneration)healthController?.setShared(data,actions);},
    onAccount:()=>{if(generation===scopeGeneration&&(state.view==='violations'||state.view==='reviews')){state.view='account';render();}}
  });
  if(state.view==='studio'&&studioSourceModes.has(state.studioType)){
    const mode=state.studioType,form=root.querySelector('[data-image-studio-form]');
    mountImageStudioForm(root,{page:ui.pages.studio,draft:studioSourceDrafts.get(mode),canSubmit:!studioSubmitting,onSubmit:submitSourceStudioDraft,
      isCurrent:()=>scopeGeneration===generation&&state.view==='studio'&&state.studioType!=='free',
      hasPendingUploads:()=>structuredUploads.size>0,onUploadStatus:structuredUploadStatus,getPendingImageCount:()=>pendingStructuredCount('images'),getPendingStyleCount:()=>pendingStructuredCount('style'),
      onChange:()=>{if(root.querySelector('[data-image-studio-form]')!==form)render();},onPickImages:pickStudioImages,
      onPreview:(images,index)=>showImagePreview(images[index]?.url),onError:error=>toast(error.message||String(error))});
  }
  bindCurrentOpportunityActions();
  mountVersionUpdates(root.querySelector('[data-version-updates]'),{version:trialVersion});
  const workbenchOptions={
    modal,notify:toast,
    request:requestWorkbench,
    onNavigate:view=>{
      if(!isWorkbenchView(view))return;
      state.view=view==='workbench'&&ctx.platform==='miaoshou'&&erpDrawer?erpDrawer.view:view;
      void persistPreferences();render();
    },
    onOpenAiSettings:()=>openAiSettings(true)
  };
  if(state.view==='miaoshou-native'&&erpDrawer&&ctx.connected){
    const host=root.querySelector('[data-miaoshou-native]'), epoch=ctx.epoch;
    const isCurrent=()=>host.isConnected&&scopeGeneration===generation&&ctx.epoch===epoch&&ctx.connected;
    const send=async message=>{
      if(!isCurrent())throw new Error('妙手页面已切换，请重新打开星轨。');
      const result=await sendBackgroundMessage({...message,contextEpoch:epoch,panelId:embeddedPanelId});
      if(!result?.ok){
        const {error,...details}=result||{};
        throw Object.assign(new Error(error||'妙手请求未确认，请回到当前商品核对。'),details);
      }
      if(!isCurrent())throw new Error('妙手页面已切换，请重新打开星轨。');
      return result.data;
    };
    const source=detectMiaoshouPageSource(ctx.url)==='store'?'store':'tiktok';
    workbenchController=mountProductWorkbench(host,{...workbenchOptions,collection:{
      source,
      sources:{tiktok:MIAOSHOU_PAGE_SOURCES.tiktok,store:MIAOSHOU_PAGE_SOURCES.store},
      mount:(collectionHost,onSelectionChange,onEditSelection,targetMarket,onSourceCount)=>mountMiaoshouPageTools(collectionHost,{targetMarket,onSourceCount,pageUrl:ctx.url,isCurrent,externalTabs:true,initialSource:source,onSelectionChange,onEditSelection,
        request:options=>send({type:'MIAOSHOU_PAGE_REQUEST',options}),
        onBusy:value=>{if(isCurrent()){miaoshouBusy=value;notifyPanel();}}})
    }});
  }
  else if(state.view==='workbench-orders')workbenchController=mountDuohongWorkspace(root.querySelector('[data-duohong-workbench]'),{modal,isolated:!platform.isExtension});
  else if(isWorkbenchView(state.view))workbenchController=mountProductWorkbench(root.querySelector('[data-product-workbench]'),{...workbenchOptions,view:state.view});
  const position=scrollPositions.get(state.view);const main=root.querySelector('.main');if(position&&main)main.scrollTop=position.top;const side=root.querySelector('.nav-items');if(side){side.scrollTop=sidebarTop;side.scrollLeft=sidebarLeft;}const table=root.querySelector('.table-wrap');if(position&&table){table.scrollTop=position.tableTop;table.scrollLeft=position.tableLeft;}lastRenderedView=state.view;notifyPanel();
  if(state.view==='settings')mountSettingsNavigation(main);
  if(!oldSidebar&&side&&!compactNavigation.matches){
    side.querySelector('[aria-current="page"]')?.scrollIntoView({block:'nearest'});
  }
  if(menuWasOpen&&side){
    side.showPopover();
    if(menuFocus)Array.from(side.querySelectorAll('[data-nav]')).find(button=>button.dataset.nav===menuFocus)?.focus({preventScroll:true});
    side.scrollTop=sidebarTop;
  }
  for(const control of root.querySelectorAll('[data-config-number]'))refreshFlashNumberControls(control);
  if(configFocus){
    const target=[...root.querySelectorAll(`${configFocus.form} [name]`)].find(input=>input.name===configFocus.name&&(configFocus.type!=='radio'||input.value===configFocus.value));
    if(target&&!target.disabled&&!target.closest('[hidden]')){target.focus({preventScroll:true});if(typeof configFocus.selection==='number')try{target.setSelectionRange(configFocus.selection,configFocus.end);}catch{}}
  }
}
compactNavigation.addEventListener('change',event=>{
  const menu=root.querySelector('#workspace-nav');
  if(!menu)return;
  if(event.matches)menu.setAttribute('popover','auto');
  else menu.removeAttribute('popover');
});
function renderBody(){
  if(state.view==='miaoshou-native')return ctx.connected?'<div data-miaoshou-native></div>':notice('妙手页面已切换，请从当前采集箱重新打开星轨。');
  if(state.view==='workbench-orders')return '<div data-duohong-workbench></div>';
  if(isWorkbenchView(state.view))return `<div data-product-workbench ${platform.isExtension?'data-wb-extension':''}></div>`;
  if(state.view==='products')return state.titleProduct?titleWorkspace():products();
  if(state.view==='opportunities')return opportunityWorkspace();
  if(state.view==='collections')return '<div data-collection-workspace></div>'+(collectionError?btn('重试读取店铺','load-collection-scope'):'');
  if(state.view==='violations'||state.view==='reviews')return (platform.isExtension?'<div class="surface operations-workspace" data-operations-workspace data-operations-health></div>':'')+'<div data-shop-health-workspace></div>';
  if(state.view==='operations'||state.view==='account')return '<div class="operations-workspace" data-operations-workspace></div>';
  if(promotionView()){
    if(flashSale.kind!==state.view)flashSale=newFlashSaleState(state.view);
    return flashSaleWorkspace();
  }
  if(state.view==='exchange')return currencyRegion===null&&ctx.canReadProducts?
    '<p role="status">正在读取店铺地区…</p>':'<div data-currency-workspace></div>';
  if(state.view==='rankings'&&platform.isExtension&&scopeGeneration===0)return rankingPanel();
  if(state.view==='hotsale')return '<iframe class="hotsale-frame" src="https://aibuy.1688.com/landingpage/home/inventory/products.html?bizType=cbu&amp;customerId=cbu" title="货盘中心 - 跨境热卖" loading="lazy" allow="clipboard-read; clipboard-write; fullscreen" referrerpolicy="no-referrer-when-downgrade"></iframe>';
  if(state.view==='settings')return settings();
  if(state.view==='studio')return studio();
  if(state.view==='updates')return updates();
  return originalPage();
}
function opportunityWorkspace(){
  const o=opportunities,canRead=ctx.canReadOpportunities;
  const columns=opportunityColumns(o.typeConfig,o.items);
  const type2=columns.includes('搜索次数');
  const selected=o.selectedProductIds.length;
  // 提报是否更新标题由提交配置决定，列表是否显示搜索次数不能作为依据。
  const updatesTitle=o.typeConfig?.extraPost?.opportunity_type===2;
  const disabled=!canRead||o.loading;
  const queryDisabled=!canRead||o.actions.submissionRunning;
  const empty=o.loading?'正在读取商机…':o.loaded?'暂无商机数据':'尚未读取商机';
  const status=canRead?'':notice('请在已登录的商家后台打开商品机会。');
  const actions=document.createElement('template');actions.innerHTML=renderOpportunityActions({...o.actions,selectedProductCount:selected});
  actions.content.querySelector('[data-op-action="submit"]')?.setAttribute('aria-describedby','opportunity-scope');
  actions.content.querySelector('[data-op-action="clear-products"]')?.setAttribute('aria-describedby','opportunity-clear-hint');
  const submitOptions=document.createElement('div'),listActions=document.createElement('div');
  for(const node of [...actions.content.children]){
    if(node.matches('label,[data-op-action="submit"],[data-op-action="choose-products"],[data-op-action="clear-products"],[data-op-action="stop-submit"],[data-op-action="acknowledge"]'))submitOptions.append(node);
    else if(node.matches('[data-op-action="records"]'))listActions.prepend(node);
    else listActions.append(node);
  }
  const actionDisabled=disabled||!o.context?'disabled':'';
  return `${status}
    <div data-opportunity-error>${o.error?`<div class="retry-notice" role="alert">${notice(o.error,'error')}${canRead?btn('重试','retry-opportunities'):''}</div>`:''}</div>
    <section class="opportunity-panel" data-opportunity-actions aria-label="商品机会数据">
    <div class="opportunity-topline">
      ${o.types.length?`<div class="opportunity-types" role="group" aria-label="商机类型">${o.types.map((type,index)=>{
        const selected=type.val===o.opportunityType;
        return btn(type.name,'switch-opportunity-type',`data-type-index="${index}" aria-pressed="${selected}" ${disabled||queryDisabled?'disabled':''}`);
      }).join('')}</div>`:''}
      <div class="actions" aria-label="商机操作">
        ${btn('提报功能说明','opportunity-help')}<fieldset class="opportunity-global-actions" ${actionDisabled}>${listActions.innerHTML}</fieldset>
      </div>
    </div>
    <form id="opportunity-search" class="toolbar opportunity-search" aria-label="筛选商机列表">
      <div class="opportunity-query-fields">
      <input name="keyword" aria-label="商机名称" aria-describedby="opportunity-search-hint" placeholder="按名称查找商机" value="${esc(o.keyword)}" ${queryDisabled?'disabled':''}>
      ${btn(o.categoryDraft.length?'商机类目（'+o.categoryDraft.length+'）':'选择商机类目','choose-opportunity-categories',queryDisabled?'disabled':'')}
      <button type="submit" ${disabled||queryDisabled?'disabled':''}>搜索</button>
      ${btn('清空','clear-opportunities',disabled||queryDisabled?'disabled':'')}
      </div>
      <span id="opportunity-search-hint">更改或清空条件后，先搜索再导出或批量采集。</span>
    </form>
    <fieldset class="opportunity-global-actions opportunity-submit-options" aria-label="提报范围" ${actionDisabled}>
      <div class="opportunity-scope" id="opportunity-scope">
        <div class="opportunity-scope-title">提报范围 <strong>${selected?'已选 '+selected+' 个商品':'全店商品'}</strong>
          ${updatesTitle?'<span class="opportunity-title-warning">提报时会同时更新商品标题</span>':''}</div>
        <span>按商品类目匹配${esc(o.typeConfig?.name||'当前类型的商机')}，每类最多 ${opportunityCategoryLimit} 条。列表筛选不影响提报。</span>
        ${selected?'<span id="opportunity-clear-hint">已选商品跨页保留。清空已选商品后恢复全店提报。</span>':''}
      </div>
      ${o.actions.pending?'<span class="opportunity-pending" role="status">上次提报结果待核对，请先在商家后台确认。</span>':''}
      ${submitOptions.innerHTML}
    </fieldset>
    <div data-opportunity-action-progress>${opportunityActionProgress(o)}</div>
    <div class="table-wrap opportunity-table-wrap" tabindex="0" role="region" aria-label="商品机会列表" aria-busy="${o.loading}">
      <table class="opportunity-table${type2?' opportunity-table--search-metrics':''}">
        <colgroup><col class="opportunity-product-col">
          ${type2?'<col class="opportunity-search-col"><col class="opportunity-online-col">':''}
          <col class="opportunity-metrics-col"><col class="opportunity-source-col"><col>
        </colgroup>
        <thead><tr>${columns.map(label=>opportunityHead(label,o.sort)).join('')}</tr></thead>
        <tbody>${o.items.length?sortOpportunityRows(o.items,o.sort.key,o.sort.direction).map(row=>opportunityRow(row,type2,o.collected.get(String(row.lead_id)),!o.context||disabled)).join(''):`<tr><td class="empty" colspan="${columns.length}"><span class="empty-message">${esc(empty)}</span></td></tr>`}</tbody>
      </table>
    </div>
    <footer class="pagination opportunity-page-bar">
      <span class="select-count">${o.total===null?'':'共 '+esc(o.total)+' 条商机'}</span>
      <select data-opportunity-size aria-label="每页商机数量" ${disabled?'disabled':''}>${OPPORTUNITY_PAGE_SIZE_OPTIONS.map(size=>option(size,size+' / 页',o.pageSize)).join('')}</select>
      <div class="page-steps">
        ${btn('上一页','previous-opportunities',disabled||o.page<=1?'disabled':'')}
        ${opportunityPages(o,disabled)}
        ${btn('下一页','next-opportunities',disabled||!o.hasMore?'disabled':'')}
      </div>
    </footer></section>`;
}

function updateWorkspaceContent(current,next,selector){
  const target=current.querySelector(selector),source=next.querySelector(selector);
  if(target&&source&&target.innerHTML!==source.innerHTML)target.innerHTML=source.innerHTML;
}
function refreshOpportunityList(){
  const main=root.querySelector('.main'),panel=main?.querySelector('.opportunity-panel');
  if(!panel){render();return;}
  const template=document.createElement('template');template.innerHTML=opportunityWorkspace();
  const next=template.content;
  for(const selector of ['[data-opportunity-error]','.opportunity-topline>.opportunity-types',
    '.opportunity-topline fieldset','.opportunity-submit-options','[data-opportunity-action-progress]',
    '.opportunity-table-wrap','.opportunity-page-bar'])updateWorkspaceContent(main,next,selector);
  const top=panel.querySelector('.opportunity-topline');
  if(!top.querySelector('.opportunity-types')){
    const types=next.querySelector('.opportunity-types');if(types)top.prepend(types);
  }
  const table=panel.querySelector('.opportunity-table-wrap');
  table.setAttribute('aria-busy',next.querySelector('.opportunity-table-wrap').getAttribute('aria-busy'));
  const fields=['#opportunity-search [type="submit"]','[data-action="clear-opportunities"]','.opportunity-topline fieldset','.opportunity-submit-options'];
  for(const selector of fields)panel.querySelector(selector).disabled=next.querySelector(selector).disabled;
  const exportButton=root.querySelector('[data-action="export-opportunities"]');
  if(exportButton)exportButton.disabled=!ctx.canReadOpportunities||opportunities.loading;
  notifyPanel();
}

function opportunityHead(label,sort){
  const key={'搜索次数':'search_volume','在售商品':'online_products'}[label];
  if(!key)return `<th scope="col">${esc(label)}</th>`;
  const direction=sort.key===key?sort.direction:null;
  return `<th scope="col" class="numeric" aria-sort="${direction==='asc'?'ascending':direction==='desc'?'descending':'none'}">
    ${btn(label+(direction==='asc'?' ↑':direction==='desc'?' ↓':' ↕'),'sort-opportunities',`data-key="${key}" aria-label="按${label}排序"`)}
  </th>`;
}

const opportunityStorage={get:keys=>platform.readLocal(keys),set:data=>platform.saveLocal(data)};
function appendOpportunityLog(actions,message){actions.logs.push(message);actions.logs=actions.logs.slice(-50);}
function opportunityActionProgress(o=opportunities){
  const a=o.actions,p=a.progress;
  if(!p&&!a.logs.length)return '';
  const summary=p?.processedOpportunities!==undefined?`已处理商机 ${p.processedOpportunities} / ${p.totalOpportunities} · 提报成功 ${p.successCount} · 失败 ${p.failedCount} · 已确认商品 ${p.totalSubmittedProducts}`:
    p?`已处理 ${p.current} / ${p.total} · 采集成功 ${p.success} · 失败 ${p.failed} · 商品 ${p.totalProducts}`:'';
  return `<section class="surface" aria-live="polite"><p role="status">${esc(summary)}</p>${p?.currentCategoryName?`<p>${esc(p.currentCategoryName)}</p>`:''}
    <div class="result">${a.logs.map(log=>`<p>${esc(log)}</p>`).join('')}</div></section>`;
}
function refreshOpportunityActionProgress(o){
  if(o!==opportunities||state.view!=='opportunities')return;
  const host=root.querySelector('[data-opportunity-action-progress]');if(host)host.innerHTML=opportunityActionProgress(o);
  notifyPanel();
}
function assertOpportunityActionCurrent(o,epoch){
  if(o!==opportunities||epoch!==ctx.epoch||!ctx.canReadOpportunities)throw Object.assign(new Error('页面或店铺已切换，任务已停止。'),{scopeChanged:true});
}
async function refreshOpportunitySubmission(o){
  if(!o.context||!platform.readLocal)return;
  const local=await readOpportunitySubmissionState(o.context,opportunityStorage);
  const key=`opportunity-pending:${o.context.region}:${o.context.sellerId}`,pending=(await platform.readLocal([key]))[key];
  if(o!==opportunities)return;
  o.actions.skipRepeat=local.skipRepeat;o.actions.pending=!!pending;o.actions.pendingRecord=pending??null;o.submittedIds=local.submittedIds;o.submissionRecords=local.records;
  o.items=applyOpportunitySubmissionRecords(o.items,local.records);
}
function bindCurrentOpportunityActions(){
  const host=root.querySelector('[data-opportunity-actions]');if(!host)return;
  const o=opportunities;
  bindOpportunityActions(host,{onSubmit:()=>startOpportunitySubmission(o),onStopSubmission:()=>{o.actions.stop=true;},
    onChooseProducts:()=>{
      const epoch=ctx.epoch;
      openOpportunityProductPicker(modal,{layout:dialogLayout,escape:esc,safeUrl,initialIds:o.selectedProductIds,
        loadCategories:()=>requestOpportunity(o,{categories:true}),exposureFields:exposureOptions(),
        readCached:async()=>{
          if(o.selectionInventory)return o.selectionInventory;
          const [cache,metrics]=await Promise.all([getCachedProducts(o.context),getMetricCache(o.context,dateRange)]);
          assertOpportunityActionCurrent(o,epoch);
          const stats=new Map(metrics??[]);
          return {complete:cache?.complete??false,products:(cache?.products??[]).map(product=>({
            product_id:product.id,product_name:product.title,category_id:product.categoryId,total_stock:product.stock,
            create_time:product.create_time,update_time:product.update_time,min_price:product.minPrice,image:product.image,
            stats:stats.get(product.id)??product.gmvInfos?.stats
          }))};
        },
        load:async()=>{
          const data=await platform.readOpportunitySubmissionProducts({context:o.context,contextEpoch:epoch,selectionMetrics:true});
          assertOpportunityActionCurrent(o,epoch);return o.selectionInventory={...data,complete:true};
        },
        onScopeChanged:()=>invalidateContext(epoch),
        onApply:ids=>{assertOpportunityActionCurrent(o,epoch);o.selectedProductIds=ids;render();}});
    },
    onClearProducts:()=>{o.selectedProductIds=[];render();},
    onCollect:source=>startOpportunityCollection(o,source),onStopCollection:()=>{o.actions.stop=true;},
    onSkipRepeat:async value=>{await platform.saveLocal({[OPPORTUNITY_SKIP_REPEAT_KEY]:value});o.actions.skipRepeat=value;},
    onAcknowledge:async()=>{await platform.acknowledgeOpportunityResult(o.context,ctx.epoch,o.actions.pendingRecord);if(o===opportunities){o.actions.pending=false;o.actions.pendingRecord=null;render();}},
    onError:error=>toast(error.message)});
}
async function startOpportunitySubmission(o){
  if(o!==opportunities||!o.context||o.actions.submissionRunning||o.actions.collectionRunning)return;
  const epoch=ctx.epoch,a=o.actions,expected=o.context;
  Object.assign(a,{submissionRunning:true,stop:false,logs:[],results:[],progress:null});render();
  const check=()=>assertOpportunityActionCurrent(o,epoch);
  try{
    await refreshOpportunitySubmission(o);check();
    if(a.pending)throw new Error('上次提报结果待确认，请先在商家后台核对。');
    const categories=await requestOpportunity(o,{categories:true});check();
    const result=await runOpportunitySubmission({opportunityType:o.opportunityType,nativeCategories:categories.nativeCategories,
      skipRepeat:a.skipRepeat,submittedIds:o.submittedIds??{},selectedProductIds:o.selectedProductIds,categoryLimit:opportunityCategoryLimit},{
      loadProducts:async()=>{const data=await platform.readOpportunitySubmissionProducts({context:expected,contextEpoch:epoch});check();return data.products;},
      listOpportunities:async options=>{const data=await requestOpportunity(o,options);check();if(data.readError)throw new Error(data.readError);return {...data,items:data.opportunities};},
      submit:options=>platform.submitOpportunityRelation({...options,expected},epoch),assertCurrent:check,shouldStop:()=>a.stop||state.view!=='opportunities',
      saveRecord:record=>platform.saveOpportunitySubmissionRecord(expected,record,epoch),
      // Confirmed product IDs are persisted by the background before acknowledging success to any panel.
      saveSubmittedIds:()=>{},onProgress:progress=>{a.progress=progress;refreshOpportunityActionProgress(o);},
      onLog:(_type,message)=>{appendOpportunityLog(a,message);refreshOpportunityActionProgress(o);}});
    check();a.results=result.results;a.pending=!!result.pending;
    if(result.stopReason)appendOpportunityLog(a,result.stopReason);
    if(result.stopped)appendOpportunityLog(a,'提报已停止');
    await refreshOpportunitySubmission(o);
  }catch(error){if(o===opportunities){appendOpportunityLog(a,error.message);if(error.scopeChanged)invalidateContext(ctx.epoch);}}
  finally{a.submissionRunning=false;if(o===opportunities){if(state.view==='opportunities')render();notifyPanel();}}
}
function confirmOpportunityUpload(opportunity){
  if(modal.open)return false;
  return new Promise(resolve=>{
    const target=opportunity?'当前商机':'本次批量采集涉及的各条商机';
    modal.innerHTML=dialogLayout('确认将商品主图上传到第三方',`<p>星轨将把${target}的商品主图上传至第三方 <strong>www.temaishuju.com</strong>，用于在 1688 搜索同款。匹配结果保存在当前浏览器配置的采集管理中。</p>`,
      {size:'compact',footer:btn('取消','close-modal','autofocus')+'<button type="button" class="primary" data-confirm-upload>确认上传并采集</button>'});
    let confirmed=false;
    modal.querySelector('[data-confirm-upload]').onclick=()=>{confirmed=true;modal.close();};
    modal.addEventListener('close',()=>resolve(confirmed),{once:true});
    modal.showModal();
  });
}
async function allowOpportunityCollection(o,source){
  if(!platform.isExtension)return;
  const origins=new Set([source==='amazon'?'https://www.amazon.com/*':'https://www.temaishuju.com/*']);
  for(const row of o.items){try{const url=new URL(row.pic_url?.[0]);if(url.protocol==='https:'&&!url.username&&!url.password)origins.add(url.origin+'/*');}catch{}}
  if(!await chrome.permissions.request({origins:[...origins]}))throw new Error('未授予搜图服务和商机图片的访问权限。');
}
async function startOpportunityCollection(o,source,opportunity){
  if(o!==opportunities||!o.context||o.actions.submissionRunning||o.actions.collectionRunning)return;
  const epoch=ctx.epoch,a=o.actions,scope=o.context;
  const uploadConfirmed=source==='1688'&&await confirmOpportunityUpload(opportunity);
  if(source==='1688'&&!uploadConfirmed)return;
  if(o!==opportunities||scope!==o.context||ctx.epoch!==epoch||state.view!=='opportunities'||a.submissionRunning||a.collectionRunning)return;
  await allowOpportunityCollection(o,source);
  const check=()=>assertOpportunityActionCurrent(o,epoch);check();
  if(state.view!=='opportunities'||a.submissionRunning||a.collectionRunning)return;
  Object.assign(a,{collectionRunning:true,stop:false,logs:[],results:[],progress:null});render();
  const search=options=>platform.searchOpportunityCollection({...options,uploadConfirmed},scope,epoch);
  try{
    if(opportunity){
      const result=await collectOpportunityProducts({scope,platform:source,opportunity,maxResults:hotSales},{search,saveRecords:addCollectionRecords,assertCurrent:check,shouldStop:()=>a.stop});
      appendOpportunityLog(a,result.success?`已采集 ${result.productCount} 件商品`:result.message||'采集已停止');
    }else{
      if(!Number.isSafeInteger(o.total))throw new Error('商机总数尚未读取，请重新搜索。');
      const records=await readCollectionRecords(scope);check();
      const collected=new Set(records.filter(record=>record.platform===source).map(record=>String(record.source_opportunity_id)));
      const result=await runOpportunityCollection({scope,platform:source,total:o.total,keyword:o.keyword,categoryInfos:o.categoryDraft,opportunityType:o.opportunityType,
        maxResults:hotSales,collectedIds:collected},{search,saveRecords:addCollectionRecords,assertCurrent:check,shouldStop:()=>a.stop||state.view!=='opportunities',
        listOpportunities:async options=>{const data=await requestOpportunity(o,options);check();if(data.readError)throw new Error(data.readError);return data.opportunities;},
        onProgress:progress=>{a.progress=progress;refreshOpportunityActionProgress(o);},
        onCollected:async()=>{await refreshOpportunityCollections(o);}});
      a.results=result.results;
      appendOpportunityLog(a,result.stopped?'采集已停止':`采集完成：成功 ${result.progress.success}，失败 ${result.progress.failed}`);
    }
    check();await refreshOpportunityCollections(o);
  }catch(error){if(o===opportunities){appendOpportunityLog(a,error.message);if(error.scopeChanged)invalidateContext(ctx.epoch);}}
  finally{a.collectionRunning=false;if(o===opportunities){if(state.view==='opportunities')render();notifyPanel();}}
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

const opportunityCollectionLabels={'1688':'1688',amazon:'亚马逊'};
function opportunityCollectionTags(platforms){
  return Object.entries(opportunityCollectionLabels).filter(([key])=>platforms?.has(key))
    .map(([key,label])=>`<span class="pill" data-opportunity-source="${key}">${label}</span>`).join(' ');
}
function opportunityCollectionAction(key,platforms){
  return platforms?.has(key)?`已采集（${opportunityCollectionLabels[key]}）`:`以图搜款(${opportunityCollectionLabels[key]})`;
}
function opportunityRow(row,type2,platforms,matchDisabled){
  const image=safeUrl(Array.isArray(row.pic_url)?row.pic_url[0]:'');
  const title=esc(row.lead_name);
  const metrics=[];
  if(!type2&&row.search_volume&&row.search_volume!=='0')metrics.push(['搜索',`${opportunityCount(row.search_volume)} 次`]);
  if(row.l30d_sales_volume&&row.l30d_sales_volume!=='0')metrics.push(['30天销量',opportunityCount(row.l30d_sales_volume)]);
  return `<tr data-lead-id="${esc(row.lead_id)}">
    <td><div class="product-info">
      ${image?domesticThumbnail(row.pic_url[0],row.lead_name,productImagePreview(image),esc):''}
      <div class="product-details"><p class="product-title" title="${title}">${title}</p>
        ${row.category_path?`<small>${esc(row.category_path)}</small>`:''}
        <div class="opportunity-tags">${row.clue_tag_info_list.map(tag=>tag.tag_name?`<span class="pill">${esc(tag.tag_name)}</span>`:'').join('')}</div>
      </div></div></td>
    ${type2?`<td class="numeric opportunity-value">${opportunityTrend(row.search_volume,row.search_volume_ring_ratio)}</td><td class="numeric opportunity-value">${opportunityTrend(row.online_products,row.online_products_ring_ratio)}</td>`:''}
    <td class="opportunity-metrics">${metrics.map(([label,value])=>`<div><span>${esc(label)}：</span><strong>${esc(value)}</strong></div>`).join('')}</td>
    <td data-opportunity-collections>${opportunityCollectionTags(platforms)||'-'}</td>
    <td><div class="opportunity-actions"><div class="opportunity-match-action">${btn('店内匹配预览','opportunity-match',`data-lead="${esc(row.lead_id)}" ${matchDisabled?'disabled':''}`)}</div>
      ${Object.keys(opportunityCollectionLabels).map(key=>
      `<button type="button" data-action="collect-opportunity" data-lead="${esc(row.lead_id)}" data-opportunity-collection-action="${key}" ${matchDisabled?'disabled':''}>${opportunityCollectionAction(key,platforms)}</button>`).join('')}</div></td>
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
  const request={...options,contextEpoch:ctx.epoch,expectedSellerId:o.context?.sellerId,expectedRegion:o.context?.region,expectedOrigin:o.context?.origin};
  return coreReads.run(['opportunities',request],()=>platform.readOpportunities(request),{scope:readScope(),priority:options.exportPage?0:100});
}
function readPromotionPage(page,expected,epoch,categoryId,options={}){
  const args=[page,expected,epoch,categoryId,options];
  return coreReads.run(['promotion',args],()=>platform.readFlashSaleProducts(...args),{scope:readScope(),priority:promotionView()?75:0});
}

async function loadOpportunities({page=1,pageSize=opportunities.pageSize,
  keyword=opportunities.keyword,categoryInfos=opportunities.categoryDraft,opportunityType=opportunities.opportunityType}={}){
  const o=opportunities;
  if(!ctx.canReadOpportunities||o.loading||o.actions.submissionRunning)return;
  o.loading=true;
  o.error='';
  render();
  try{
    const data=await requestOpportunity(o,{page,pageSize,keyword,categoryInfos,opportunityType});
    if(o!==opportunities)return;
    Object.assign(o,{types:data.types,typeConfig:data.typeConfig,opportunityType:data.opportunityType});
    if(data.readError)throw new Error(data.readError);
    Object.assign(o,{items:data.opportunities,page:data.page,pageSize:data.pageSize,total:data.total,
      hasMore:data.hasMore,context:data.context,loaded:true,failedRequest:null});
    await refreshOpportunitySubmission(o);if(o!==opportunities)return;
    notifyPanel();
    void refreshOpportunityCollections(o);
  }catch(error){
    if(o===opportunities){
      if(error.scopeChanged){invalidateContext(ctx.epoch);return;}
      Object.assign(o,{error:error.message,failedRequest:{page,pageSize,keyword,categoryInfos,opportunityType}});
    }
  }finally{
    if(o===opportunities){
      o.loading=false;
      if(state.view==='opportunities')refreshOpportunityList();
    }
  }
}
async function refreshOpportunityCollections(o=opportunities){
  if(!o.context||!o.items.length)return;
  const revision=++o.collectionRead;
  const collected=await readCollectedOpportunityPlatforms(o.context,o.items.map(row=>String(row.lead_id))).catch(()=>null);
  if(o!==opportunities||o.collectionRead!==revision||!collected)return;
  o.collected=collected;
  if(state.view!=='opportunities')return;
  for(const row of root.querySelectorAll('[data-lead-id]')){
    const platforms=o.collected.get(row.dataset.leadId);
    row.querySelector('[data-opportunity-collections]').innerHTML=opportunityCollectionTags(platforms)||'-';
    for(const action of row.querySelectorAll('[data-opportunity-collection-action]')){
      action.textContent=opportunityCollectionAction(action.dataset.opportunityCollectionAction,platforms);
    }
  }
}
const opportunityMatchPageSize=20;
function renderOpportunityMatch(view){
  const {lead,loading,error,products,page,matchByCategory}=view;
  const pages=Math.max(1,Math.ceil(products.length/opportunityMatchPageSize));
  const visible=products.slice((page-1)*opportunityMatchPageSize,page*opportunityMatchPageSize);
  const status=loading?'正在读取当前店铺商品…':products.length?
    (matchByCategory?`同类目有库存商品 ${products.length} 件`:`店铺有库存候选 ${products.length} 件，当前商机暂无同类目结果`):'暂无可预览的有库存商品';
  const body=`<div class="dialog-summary">
    <p><strong>${esc(lead.lead_name)}</strong> <small class="muted">ID ${esc(lead.lead_id)}</small></p>
    ${error?`<div role="alert">${notice(error,'error')}${btn('重试','opportunity-match',`data-lead="${esc(lead.lead_id)}"`)}</div>`:`<p role="status">${status}</p>`}</div>
    ${visible.length?`<div class="table-wrap" role="region" aria-label="匹配商品列表" tabindex="0"><table>
      <thead><tr><th scope="col">商品信息</th><th scope="col" class="numeric">库存</th></tr></thead><tbody>
        ${visible.map(product=>{
          const thumbnail=safeUrl(product.image);
          return `<tr><td><div class="product-info">${thumbnail?`<img src="${esc(thumbnail)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}
            <div class="product-details"><p class="product-title" title="${esc(product.title)}">${esc(product.title)}</p>
              <small class="product-id">ID: ${esc(product.id)}</small></div></div></td><td class="numeric">${esc(product.stock)}</td></tr>`;
        }).join('')}</tbody></table></div>`:''}`;
  const footer=pages>1?`<div class="pagination">${btn('上一页','opportunity-match-page',`data-page="${page-1}" ${page<=1?'disabled':''}`)}
    <span>${page} / ${pages}</span>${btn('下一页','opportunity-match-page',`data-page="${page+1}" ${page>=pages?'disabled':''}`)}</div>`:'';
  modal.innerHTML=dialogLayout('店内匹配预览',body,{size:'match',attributes:'data-opportunity-match-view',footer});
  if(!modal.open)modal.showModal();
}
async function openOpportunityMatch(leadId){
  const o=opportunities,lead=o.items.find(item=>String(item.lead_id)===leadId);
  if(!ctx.canReadOpportunities||!o.context||!lead||o.loading)return;
  const view={lead,loading:true,error:'',products:[],page:1,matchByCategory:false};
  opportunityMatch=view;
  renderOpportunityMatch(view);
  try{
    const result=await platform.readOpportunityProductCandidates({opportunities:[lead],context:o.context,contextEpoch:ctx.epoch});
    if(view!==opportunityMatch||o!==opportunities)return;
    const match=result.matches.find(item=>String(item.opportunityId)===leadId);
    if(!match)throw new Error('店内匹配结果未包含当前商机，请重试。');
    view.products=match.products;view.matchByCategory=match.matchByCategory;
  }catch(error){
    if(view!==opportunityMatch||o!==opportunities)return;
    if(error.scopeChanged){invalidateContext(ctx.epoch);return;}
    view.error=error.message;
  }finally{
    if(view===opportunityMatch&&o===opportunities){view.loading=false;finishOpportunityMatch(view);}
  }
}

function finishOpportunityMatch(view){
  updateMatchAfterClick(()=>{
    if(view===opportunityMatch&&modal.open&&modal.querySelector('[data-opportunity-match-view]'))renderOpportunityMatch(view);
  });
}

async function openOpportunityCategories(){
  const o=opportunities;
  modal.innerHTML=dialogLayout('选择商机类目',`<label class="field">筛选类目<input id="opportunity-category-search" placeholder="输入类目名称"></label>
    <p id="opportunity-category-status" class="muted" role="status"></p>
    <div id="opportunity-category-options" class="dialog-checklist"></div>`,{
    footer:btn('清空类目','clear-opportunity-categories')+btn('完成','close-modal','class="primary"')
  });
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
  let rejectedPages=0;
  modal.innerHTML=dialogLayout('导出商机数据',`<p id="opportunity-export-progress" role="status"></p>
    <progress class="dialog-export-progress" max="${Math.max(1,pages)}" value="0" aria-label="已读取页数"></progress>`,
    {header:'',footer:btn('取消导出','cancel-opportunity-export'),size:'compact'});
  modal.showModal();
  try{
    for(let page=1;page<=pages&&!task.cancelled&&o===opportunities;page++){
      modal.querySelector('#opportunity-export-progress').textContent=`正在读取第 ${page} / ${pages} 页`;
      const data=await requestOpportunity(o,{page,pageSize:OPPORTUNITIES_PAGE_SIZE,keyword,categoryInfos,opportunityType,exportPage:true});
      if(task.cancelled||o!==opportunities)return;
      const progress=modal.querySelector('.dialog-export-progress');
      if(progress)progress.value=page;
      if(data.businessRejected){rejectedPages++;continue;}
      if(data.readError)throw new Error(data.readError);
      items.push(...data.opportunities);
    }
    if(task.cancelled||o!==opportunities)return;
    if(!items.length){toast('没有获取到商机数据');return;}
    platform.download(opportunityCsv(items,o.typeConfig),`商机数据${rejectedPages?'_部分':''}_${Date.now()}.csv`,'text/csv;charset=utf-8');
    toast(`已导出 ${items.length} 条商机${rejectedPages?`，有 ${rejectedPages} 页被平台拒绝。`:''}`);
  }catch(error){
    if(!task.cancelled&&o===opportunities){
      if(error.scopeChanged)invalidateContext(ctx.epoch);else toast(error.message);
    }
  }
  finally{
    if(opportunityExport===task){opportunityExport=null;if(modal.querySelector('#opportunity-export-progress')&&modal.open)modal.close();}
  }
}
function productFilterCounts(){
  const f=state.filters;
  const basic=[String(f.keyword||'').trim(),f.categoryId||f.categoryIds?.length,Number(f.days),Number(f.updateDays),f.duplicateTitleOnly];
  return {basic:basic.filter(Boolean).length,exposure:f.exposure.length};
}
function productSelectionScope(){
  if(!state.selected.size)return {count:0,hidden:0};
  const byId=productById();
  const count=[...state.selected].filter(id=>byId.has(id)).length;
  const filtered=rows();
  const hidden=filtered.length===state.products.length?0:count-filtered.reduce((sum,item)=>sum+Number(state.selected.has(item.id)),0);
  return {count,hidden};
}
function productExportScope({count,hidden}=productSelectionScope()){
  if(!state.selected.size){
    const {basic,exposure}=productFilterCounts();
    return basic||exposure||checkFiltered()?`未勾选，将导出全部已读取商品（${state.products.length} 件）`:'导出全部已读取商品';
  }
  if(!count)return '已选商品暂未读取';
  return `仅导出已选 ${count} 件`+(hidden>0?`，含筛选隐藏的 ${hidden} 件`:'');
}
function productSelectionWarning({count,hidden}){
  if(count<state.selected.size)return '部分勾选商品尚未读取，请先核对勾选范围。';
  if(!hidden)return '';
  if(count===hidden)return '勾选的商品全部被筛选隐藏。请重置筛选，核对勾选后再下架或删除。';
  return `${hidden} 件被筛选隐藏，批量下架只处理 ${count-hidden} 件。批量删除前请重置筛选并核对勾选。`;
}
function productExportAction(){
  return `<span id="tk-product-export-scope">${productExportScope()}</span>`+
    btn('数据导出','export',`class="primary" aria-describedby="tk-product-export-scope" ${state.products.length?'':'disabled'}`);
}
function products(){
  const page=ui.pages.products||{},data=rows(),counts=productFilterCounts(),selected=productSelectionScope();
  const filterButton=(label,action,expanded,controls,group,title)=>`<button type="button" data-action="${action}"
    aria-label="${label}" aria-expanded="${expanded}" aria-controls="${controls}" aria-describedby="${controls}-count"
    class="product-filter-toggle" title="${title}">${label}<span id="${controls}-count" data-filter-count="${group}">${counts[group]?`已用 ${counts[group]} 项`:''}</span></button>`;
  const toolbar=`<div class="product-command-bar">
    <div class="actions" role="group" aria-label="筛选">
      ${filterButton('筛选商品','toggle-filter',state.showFilters,'product-basic-filters','basic','按商品名称、ID、类目、时间或重复标题筛选')}
      ${filterButton('曝光筛选','toggle-exposure',state.showExposure,'product-exposure-filters','exposure','按基础指标、商品卡或视频指标筛选')}
      ${btn('列','columns','class="product-columns-button" title="设置表格显示的指标列"')}
    </div>
    <div class="actions product-command-actions" role="group" aria-label="商品操作">
      ${btn('批量优化激活','optimize-selected',`class="product-command" title="优先处理筛选结果中的勾选商品，未勾选时自动匹配符合条件的商品" ${state.products.length?'':'disabled'}`)}
      ${btn('AI图片优化','open-image',`class="product-command" ${!state.context||productListLoading?'disabled':''}`)}
      ${btn('下载图片','download-product-batch',!state.context||productListLoading?'disabled':'')}
      ${btn('秒杀引流','flash-lead','class="product-command" title="进入秒杀管理，带入已勾选的商品"')}
      ${btn('清理无流量','open-traffic-filter','class="product-command" title="从全部已读取商品中按曝光和时间筛选"')}
    </div>
  </div>`;
  const pendingTools=`<details class="tk-product-pending-tools" ${checkFiltered()?'open':''}>
    <summary>${ownChecksEnabled?'侵权检测与更多工具':'待接入工具'}<span>${ownChecksEnabled?'自用 AI':'侵权检测'}、AI带货视频、素材库</span><b data-tk-filter-note>${checkFiltered()?'已筛选检测结果':''}</b></summary>
    <div class="actions">
      ${btn('侵权检测','infringement-info')}
      <button type="button" disabled title="视频生成服务待接入">AI带货视频</button>
      <button type="button" disabled title="星轨暂不支持从商品页导入素材">存入素材库</button>
    </div>
    ${infringementFilters(page)}
  </details>`;
  const batch=state.selected.size?`<div class="actions tk-product-selection" role="group" aria-label="批量操作">
    <div><strong>已选 ${state.selected.size} 件</strong><span>筛选保留勾选，翻页会清空选择</span>
      <span id="tk-product-write-scope" role="status">${productSelectionWarning(selected)}</span></div>
    ${btn('批量下架','write-selected',`data-kind="deactivate" aria-describedby="tk-product-write-scope" ${productWriteDisabled()}`)}
    ${btn('批量删除','write-selected',`data-kind="delete" aria-describedby="tk-product-write-scope" ${productWriteDisabled()}`)}
  </div>`:'';
  return (!ctx.connected?notice('本地试运行可检查界面和配置 AI。读取真实商品时，请在已登录的商家后台打开网页内的 星轨。'):'')+
    `<div data-product-pending ${nativeEditorPending?'data-pending':''}>${productPendingNotice()}</div>`+
    `<div data-product-error data-message="${esc(state.error||'')}">${productErrorNotice()}</div>`+
    '<div data-product-warnings>'+state.warnings.map(w=>notice(w)).join('')+'</div>'+
    (ctx.canReadProducts?'<div class="product-status-grid" data-product-summary>'+productSummary()+'</div>':'')+
    `<section class="product-panel" aria-label="商品数据表">${toolbar}
      <div id="product-basic-filters" ${state.showFilters?'':'hidden'}>${productFilters()}</div>
      <div id="product-exposure-filters" ${state.showExposure?'':'hidden'}>${exposureFilters()}</div>
      <div class="product-command-bar product-command-secondary">${batch}
        <span class="tk-product-select-hint">点「筛选商品」搜索名称或 ID，勾选商品后可批量下架或删除</span>${pendingTools}
      </div>
      ${productTable(productPage(data))}
      <footer class="pagination product-page-bar" data-product-pagination>${productPagination(data.length,selected)}</footer>
    </section>`;
}
function flashSaleRows(f=flashSale){
  const key=JSON.stringify([f.items.length,f.query,f.promotionTypes,f.sort,f.showExcluded,[...f.excluded.keys()]]);
  if(!f.showExcluded&&f.rowMemo?.items===f.items&&f.rowMemo.key===key)return f.rowMemo.rows;
  const options={excluded:f.excluded,promotionTypes:f.promotionTypes,sort:f.sort,showExcluded:f.showExcluded};
  if(!f.showExcluded){const rows=filterFlashSaleProducts(f.items,{...options,...f.query});f.rowMemo={items:f.items,key,rows};return rows;}
  const products=[...f.excluded.values(),...f.items.filter(product=>!f.excluded.has(product.id))];
  return filterFlashSaleProducts(products,options);
}
function flashCreationRows(f){
  if(!f.selected.size)return filterFlashSaleProducts(f.items,{...f.query,excluded:f.excluded,promotionTypes:f.promotionTypes});
  return filterFlashSaleProducts(f.items.filter(product=>f.selected.has(product.id)),{excluded:f.excluded,promotionTypes:f.promotionTypes});
}
function flashHasFilters(f){
  return !!(String(f.query.keyword??'').trim()||String(f.query.productIds??'').split(',').some(value=>value.trim())||f.query.categoryId||f.promotionTypes.length);
}
function flashCreationLabel(f){
  const scope=f.selected.size?`(${f.selected.size})个`:flashHasFilters(f)?'筛选后全部':'全店';
  return `${scope}创建${f.kind==='discounts'?'商品折扣':'秒杀'}活动`;
}
function flashCreationScope(f,products=flashCreationRows(f)){
  const scope=f.selected.size?`${f.selected.size}个商品`:flashHasFilters(f)?`当前筛选 ${products.length} 个商品`:`当前 ${products.length} 个商品`;
  return `${scope}参与${f.kind==='discounts'?'商品折扣':'秒杀'}活动`;
}
function promotionMoreLabel(f){
  if(f.draft.categoryId!=null&&f.draft.categoryId!==f.query.categoryId)return '更多筛选 · 待查询';
  return f.query.categoryId||f.promotionTypes.length?'更多筛选 · 已选':'更多筛选';
}
function hiddenPromotionSelections(f){
  return f.selected.size&&flashHasFilters(f)&&!f.showExcluded?
    f.selected.size-flashSaleRows(f).reduce((n,row)=>n+Number(f.selected.has(row.id)),0):0;
}
function promotionTargetSummary(f,creatable,busy){
  const caution=text=>`<span class="tk-promotion-caution">${text}</span>`;
  if(f.pending)return caution('上次创建结果待核对，请先查看商家活动记录');
  if(busy)return '活动处理中，请查看创建进度';
  if(f.categoryError)return caution('类目查询未完成，请重试或重置筛选');
  if(f.loading||f.cached)return f.categoryLoading?'正在查询类目商品…':f.cached?'正在核对缓存商品…':'正在读取候选商品…';
  if(f.refreshBeforeCreate||f.snapshotError&&!f.query.categoryId&&!f.snapshotReady)return caution('请同步商品后再创建活动');
  if(f.total===null)return '暂未读取候选商品';
  if(!f.query.categoryId&&!f.snapshotReady)return caution('商品快照尚未保存完成');
  if(f.selected.size&&f.selected.size!==creatable.length)return caution('部分勾选商品不可参与，请重新核对');
  if(!creatable.length)return '当前没有可参与的商品';
  const partial=f.items.length<f.total;
  const hidden=hiddenPromotionSelections(f);
  const scope=f.selected.size?'仅勾选商品':flashHasFilters(f)?'筛选后可参与商品':partial?'已读可参与商品':'全店可参与商品';
  return `<strong>${creatable.length} 件</strong><span>${scope}</span>`+
    (hidden?caution(`含筛选隐藏的 ${hidden} 件`):'')+
    (f.showExcluded?caution('已排除商品不参与'):partial?caution('仅部分商品已读取'):'');
}
function syncFlashHeader(){
  if(!promotionView()||!ctx.canReadProducts)return;
  const schedule=root.querySelector('[data-action="flash-schedule"]');
  if(schedule)schedule.disabled=!flashSale.context;
  const shop=flashSale.context;
  for(const unit of root.querySelectorAll('.flash-v2 [data-flash-currency]')){
    unit.textContent=currencyInfoForRegion(shop?.region)?.symbol||'';
    unit.hidden=!unit.textContent;
  }
  if(shop?.sellerId)root.querySelector('.heading .connection').innerHTML=`店铺 ${esc(shop.sellerId)} ${shop.region?`<span class="pill">${esc(shop.region)}</span>`:''}`;
}
function flashActivityUrl(){return new URL('/promotion/marketing-tools/management'+(flashSale.kind==='discounts'?'':'?tab=3'),ctx.url).href;}
const scheduleNow=()=>Math.floor(Date.now()/1000);
const scheduleTime=value=>new Date(value*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
function flashScheduleBanner(f){
  if(f!==flashSchedule?.scope)return '';
  const reminder=flashScheduleReminder(flashSchedule.state,scheduleNow());
  const renew=flashTask?.scope===f&&flashTask.autoRenew;
  const progress=renew?btn('查看自动续进度','flash-renew-progress'):'';
  if(!reminder)return progress;
  const {kind,end,remaining,nextStart,autoRenewFailure}=reminder;
  const ending=kind==='ending';
  return `<span>${ending?`本店秒杀还有 ${Math.ceil(remaining/60)} 分钟结束`:'本店秒杀已结束'} · ${esc(scheduleTime(end))}（北京时间）</span>
    ${nextStart?`<span>下一场 ${esc(scheduleTime(nextStart))} 开始${ending?`，中间间隔 ${Math.ceil((nextStart-end)/60)} 分钟`:''}</span>`:
      ending?'<span>后面没有排上新的秒杀</span>':''}
    ${autoRenewFailure?`<span>自动续没有成功：${esc(autoRenewFailure)}</span>`:''}
    ${btn('关闭提醒','dismiss-flash-reminder')}${progress}`;
}
function flashCapacityWarning(config){
  const hours=Number(config.hours)||1;
  const coverage=flashContinueStart(flashSchedule?.state.snapshot,scheduleNow(),300).coverageEnd;
  const current=coverage?Math.ceil((coverage-scheduleNow())/(3600*hours)-1e-9):0;
  return current+1+Number(config.extensionCount)>48?
    '<p class="notice warning">加上已排场次，每个商品预计超过 48 场，请留意 TikTok 的活动上限。</p>':'';
}
async function refreshLocalFlashSchedule(view,createdPeriods=[]){
  const epoch=ctx.epoch;
  const snapshot=await readFlashSchedule(
    (index,status)=>platform.readFlashSaleSchedulePage(index,status,view.scope.context,epoch),
    view.state.snapshot);
  if(view!==flashSchedule||epoch!==ctx.epoch)return false;
  await saveLocalFlashSchedule(view,{snapshot:mergeCreatedFlashPeriods(snapshot,createdPeriods,scheduleNow())});
  return true;
}
function flashDrawerLayout(title,body,attributes,footer){
  const icon=flashActionIcon(attributes==='data-flash-schedule'?'flash-schedule':'flash-clock');
  const header=icon+btn('×','close-modal','class="modal-close" aria-label="关闭" title="关闭"');
  return dialogLayout(title,body,{size:'flash-drawer',attributes,header,footer});
}
function flashScheduleSummary(view){
  const current=view.state.snapshot;
  const coverage=flashContinueStart(current,scheduleNow(),300).coverageEnd;
  return `<div class="flash-drawer-metrics">
    <div><span>进行中</span> <strong>${esc(current?.ongoingCount??'—')}</strong> 场</div>
    <div><span>待开始</span> <strong>${esc(current?.upcomingCount??'—')}</strong> 场</div>
    <div><span>连续排至 · 北京时间</span><strong>${coverage?esc(scheduleTime(coverage)):'—'}</strong></div>
    </div>${!current?`<p class="muted">${flashScheduleReading?'正在读取店铺活动…':'尚未读取店铺活动'}</p>`:''}
    ${current?.truncated?notice('活动列表已达 20 页读取上限。','warning'):''}
    ${view.error?notice(view.error,'error'):''}`;
}
function renderFlashScheduleDialog(view,refreshOnly=false){
  const {state:s,scope}=view,auto=s.autoRenew,config=auto?.config??scope.config;
  const drawer=modal.querySelector('[data-flash-schedule]');
  // A late schedule response must not replace a field while the user edits the renewal plan.
  if(refreshOnly&&modal.open&&drawer){
    drawer.querySelector('[data-flash-coverage]').innerHTML=flashScheduleSummary(view);
    drawer.querySelector('[data-action=refresh-flash-schedule]').disabled=flashScheduleReading;
    drawer.querySelector('[data-flash-renew-save]').textContent=flashRenewSaveLabel(view,Number(drawer.querySelector('[name=beforeHours]').value));
    return;
  }
  const priceCut=config.mode==='price_cut';
  const unit=currencyInfoForRegion(scope.context?.region)?.code||'店铺币种';
  const priceFields=(reduction)=>[false,true].map(other=>{
    const name=(other?'other':'lowest')+(reduction?'SkuReduction':'SkuDiscount');
    return `<label class="field">${other?'其他':'最低价'} SKU ${reduction?'立减':'折扣'}（${reduction?esc(unit):'% OFF'}）
      <input name="${name}" type="number" min="${reduction?0:1}" ${reduction?'':'max="89"'} step="any" value="${esc(config[name]??'')}" ${priceCut===reduction?'required':'disabled'}></label>`;
  }).join('');
  const body=`<div data-flash-coverage aria-live="polite">${flashScheduleSummary(view)}</div>
    <div class="flash-drawer-row">
      <label><input type="checkbox" data-flash-remind ${s.remindEnabled?'checked':''}> 秒杀快结束提醒</label>
      <button type="button" data-action="refresh-flash-schedule" ${flashScheduleReading?'disabled':''}>${flashActionIcon('sync-flash')}同步秒杀排期</button></div>
    <fieldset class="flash-start-mode"><legend>创建时间</legend>
      <label><input type="radio" name="flashStartMode" value="soon" ${view.startAfter?'':'checked'}>约 10 分钟后开始</label>
      <label><input type="radio" name="flashStartMode" value="after" ${view.startAfter?'checked':''}>接在现有排期后</label>
    </fieldset>
    <form id="flash-auto-renew-form">
      <div class="flash-renew-title"><h3>自动续秒杀</h3><span class="pill ${auto?.enabled?'success':''}">${auto?.enabled?'已开启自动续':'自动续未开启'}</span></div>
      ${auto?.lastMessage?notice(auto.lastMessage,auto.lastResult==='failed'?'warning':''):''}
      <div class="flash-renew-fields">
      <label class="field">活动标题前缀<input name="prefix" maxlength="30" value="${esc(auto?.config.titlePrefix??config.titlePrefix??'星轨秒杀')}"></label>
      <label class="field">商品范围<select name="scope"><option value="all">全店（含新上架）</option>
        ${auto?.ids?.length?`<option value="keep" ${auto.scope==='fixed'?'selected':''}>原来固定的 ${auto.ids.length} 个商品</option>`:''}
        ${scope.selected.size?`<option value="selected" ${!auto?'selected':''}>当前勾选的 ${scope.selected.size} 个商品</option>`:''}</select></label>
      </div>
      <div class="flash-renew-fields flash-renew-time">
      <label class="field">每场时长（小时）<input name="hours" type="number" min="0.2" max="72" step="any" required value="${esc(config.hours??4)}"></label>
      <label class="field">每次续（天）<input name="renewDays" type="number" min="0.5" max="7" step="any" required value="${esc((auto?.renewHours??48)/24)}"></label>
      <label class="field">剩余时间少于此值就续<select name="beforeHours">${[[6,'6 小时'],[12,'12 小时'],[24,'1 天'],[48,'2 天']].map(([hours,label])=>option(hours,label,auto?.beforeHours??24)).join('')}</select></label>
      </div>
      <fieldset><legend>活动模式</legend><div class="flash-segments">
        <label><input name="mode" type="radio" value="discount" ${priceCut?'':'checked'}><span>折扣 (% OFF)</span></label>
        <label><input name="mode" type="radio" value="price_cut" ${priceCut?'checked':''}><span>立减 (金额)</span></label>
      </div></fieldset>
      <div class="flash-renew-fields" data-flash-renew-prices="discount" ${priceCut?'hidden':''}>${priceFields(false)}</div>
      <div class="flash-renew-fields" data-flash-renew-prices="price_cut" ${priceCut?'':'hidden'}>${priceFields(true)}</div>
      <div class="flash-renew-fields">
      <label class="field">每个 SKU 总限购<input name="limitTotal" type="number" min="0" max="999" value="${esc(config.limitTotal??0)}"></label>
      <label class="field">每位买家每个 SKU 限购<input name="limitUser" type="number" min="0" max="999" value="${esc(config.limitUser??0)}"></label>
      </div>
      <p class="notice">执行时商家后台页需保持打开。${Object.keys(config.skuOverrides??{}).length?'已有 SKU 单独设置会继续使用。':''}</p>
    </form>`;
  const footer=`${auto?.enabled?btn('关闭自动续','disable-flash-renew')+btn('立即续','run-flash-renew'):''}
    <button type="submit" class="primary" form="flash-auto-renew-form" data-flash-renew-save>${flashRenewSaveLabel(view,auto?.beforeHours??24)}</button>`;
  modal.innerHTML=flashDrawerLayout('秒杀排期',body,'data-flash-schedule',footer);
  if(!modal.open)modal.showModal();
}
function flashRenewSaveLabel(view,beforeHours){
  const coverage=flashContinueStart(view.state.snapshot,scheduleNow(),beforeHours*3600).coverageEnd;
  const immediate=!flashTask?.running&&view.state.snapshot&&(coverage===null||coverage-scheduleNow()<=beforeHours*3600);
  return view.state.autoRenew?.enabled?(immediate?'保存并马上开始续':'保存自动续设置'):(immediate?'开启并马上开始续':'开启自动续');
}
function flashTaskStatus(task,counts){
  if(task.running)return [task.stop?'正在停止':'创建中',''];
  if(counts.unknown)return [task.scope.pending?'待核对':'有未确认结果','warning'];
  if(counts.failed||task.error)return counts.created?['部分完成','warning']:['创建失败','error'];
  if(task.stop||counts.stopped)return ['已停止','neutral'];
  if(counts.skipped&&!counts.created)return ['已跳过','neutral'];
  return ['创建完成','success'];
}
function renderFlashTaskShortcut(host,task){
  if(!host)return;
  if(!task){host.hidden=true;host.replaceChildren();return;}
  const counts=summarizePromotionTask(task),[label,tone]=flashTaskStatus(task,counts);
  const stop=task.running;
  // Keep the clickable controls mounted across in-flight progress events.
  if(!host.querySelector(`[data-promotion-progress-action="${stop?'stop':'reset'}"]`)){
    host.innerHTML=`<span class="flash-task-shortcut" data-promotion-progress>
      <button type="button" data-action="flash-task-progress" aria-haspopup="dialog">
        ${flashActionIcon('flash-clock')}<span data-task-label></span><span><span class="sr-only">进度：</span><strong data-promotion-progress-current></strong>/<span data-task-total></span></span>
        <span>查看进度</span><span class="sr-only">成功 <span data-promotion-progress-success></span>，失败 <span data-promotion-progress-failed></span><span data-task-other></span></span>
      </button>
      ${stop?btn('停止','stop-flash','data-promotion-progress-action="stop"'):btn('重置','reset-flash-task','data-promotion-progress-action="reset"')}
    </span>`;
  }
  host.hidden=false;
  host.querySelector('[data-task-label]').textContent=label;
  host.querySelector('[data-promotion-progress]').dataset.tone=tone;
  host.querySelector('[data-promotion-progress-current]').textContent=counts.current;
  host.querySelector('[data-task-total]').textContent=counts.total;
  host.querySelector('[data-promotion-progress-success]').textContent=counts.created;
  host.querySelector('[data-promotion-progress-failed]').textContent=counts.failed;
  host.querySelector('[data-task-other]').textContent=`，跳过 ${counts.skipped??0}，待核对 ${counts.unknown}`;
  host.querySelector('[data-action="flash-task-progress"]').title=`成功 ${counts.created} · 失败 ${counts.failed} · 跳过 ${counts.skipped??0} · 待核对 ${counts.unknown}`;
  if(stop)host.querySelector('[data-action="stop-flash"]').disabled=task.stop;
}
function renderFlashProgressDrawer(task,result=''){
  const counts=summarizePromotionTask(task),[label,tone]=flashTaskStatus(task,counts);
  const {autoRenew,running,period,scope}=task;
  const context=scope.context,activity=counts.currentActivityName||task.results.at(-1)?.name;
  const pending=!running&&scope.pending&&task.results.some(row=>row.pending?.name===scope.pending.name);
  const shop=context?.sellerId?`店铺 ${esc(context.sellerId)}`:'当前店铺';
  const recent=task.results.slice(-50).reverse().map(row=>{
    const status={created:'已创建',failed:'失败',skipped:'已跳过',unknown:'待核对',stopped:'已停止'}[row.status]??row.status;
    return `<li data-state="${esc(row.status)}"><b>${esc(status)}</b> ${esc(row.name)}
      ${row.message||row.id?`<div class="muted">${esc(row.message||`活动 ID ${row.id}`)}</div>`:''}</li>`;
  }).join('');
  const summary=`<div class="flash-drawer-row"><strong>${shop} ${esc(context?.region)}</strong><span class="pill ${tone}">${label}</span></div>
    <div class="flash-task-meter">
      <div class="flash-drawer-row"><span>批次进度　<strong>${counts.current} / ${counts.total}</strong></span><b>${counts.percent}%</b></div>
      <progress max="100" value="${counts.percent}" aria-label="活动批次进度"></progress>
      <div class="flash-drawer-row"><span>已创建 ${counts.created}</span><span>失败 ${counts.failed} · 跳过 ${counts.skipped??0}${counts.unknown?` · 未确认 ${counts.unknown}`:''}</span></div>
    </div>
    <dl class="flash-task-facts">
      <dt>参与商品</dt><dd>${task.products} 件${period?` · 共 ${period.count} 场`:''}</dd>
      ${period?`<dt>计划时间</dt><dd>${esc(scheduleTime(period.start))} 至 ${esc(scheduleTime(period.end))}（北京时间）</dd>`:''}
      ${activity?`<dt>${pending?'待核对':running?'当前':'最近'}活动</dt><dd>${esc(pending?scope.pending.name:activity)}</dd>`:''}
    </dl>
    ${running?notice(task.stop?'正在停止（等当前批次提交完）':'请保持商家后台打开。停止创建后，已经创建的活动仍然保留。'):''}
    ${!result&&task.error?notice(task.error,'error'):''}${!result&&task.occupancyWarning?notice(task.occupancyWarning,'warning'):''}
    ${task.log?.map(message=>`<p>${esc(message)}</p>`).join('')??''}
    ${pending&&!result?notice('请先到店铺活动记录核对活动名称，避免重复创建。','warning'):''}
    ${result}
    ${recent&&!(task.discount&&result)?`<section><h3>执行记录${task.results.length>50?'（最近 50 条）':''}</h3><ol class="flash-task-events">${recent}</ol></section>`:''}`;
  const action=pending?btn('我已核对活动记录','ack-flash',`class="primary" data-pending-name="${esc(scope.pending.name)}"`):running?
    btn(autoRenew?'停止':'停止创建',autoRenew?'stop-flash-renew':'stop-flash',task.stop?'disabled':''):
    autoRenew?btn('关闭','close-modal'):btn('重置创建任务','reset-flash-task');
  const footer=`<a href="${esc(flashActivityUrl())}" target="_blank" rel="noopener">${flashActionIcon('open-flash-activities')}查看店铺活动</a>${action}`;
  const attr=autoRenew?'data-flash-renew-progress':'data-flash-task-progress';
  const drawer=modal.open&&modal.querySelector(`[${attr}]`);
  if(drawer){
    const body=drawer.querySelector('.modal-body'),scroll=body.scrollTop;
    body.innerHTML=summary;body.scrollTop=scroll;
    const foot=drawer.querySelector('.modal-foot');
    if(!running)foot.innerHTML=footer;
    else foot.querySelector('button').disabled=task.stop;
    return;
  }
  modal.innerHTML=flashDrawerLayout(autoRenew?'自动续进度':task.discount?'商品折扣创建进度':'秒杀创建进度',summary,attr,footer);
  if(!modal.open)modal.showModal();
}
function renderFlashRenewProgress(task){
  renderFlashProgressDrawer(task);
}
async function loadLocalFlashSchedule(scope){
  if(scope!==flashSale||scope.kind!=='flashsales'||!scope.context)return null;
  // Keep a saved renewal on its original lock and storage key. Never copy a live schedule.
  const keys=flashScheduleKeys(scope.context);
  if(flashSchedule?.scope===scope&&keys.includes(flashSchedule.key))return flashSchedule;
  const {key,stored}=await storedFlashSchedule(keys,platform.readLocal);
  if(scope!==flashSale)return null;
  if(flashSchedule?.scope===scope&&keys.includes(flashSchedule.key))return flashSchedule;
  flashSchedule={scope,key,keys,state:{...defaultFlashSchedule,...stored},startAfter:false,error:''};
  return flashSchedule;
}
async function openLocalFlashSchedule(force=false){
  const view=await loadLocalFlashSchedule(flashSale);
  if(!view)return;
  renderFlashScheduleDialog(view,force);
  if(flashScheduleReading||view.state.snapshot&&!force)return;
  flashScheduleReading=true;view.error='';renderFlashScheduleDialog(view,true);
  try{await refreshLocalFlashSchedule(view);}
  catch(error){view.error=error.message;}
  finally{
    flashScheduleReading=false;
    if(view===flashSchedule&&modal.open&&modal.querySelector('[data-flash-schedule]'))renderFlashScheduleDialog(view,true);
  }
}
async function saveLocalFlashSchedule(view,change){
  await navigator.locks.request(`flash-schedule-state:${view.key}`,async()=>{
    const {stored}=await storedFlashSchedule(view.keys,platform.readLocal,view.key);
    const current={...defaultFlashSchedule,...stored};
    view.state={...current,...(typeof change==='function'?change(current):change)};
    await platform.saveLocal({[view.key]:view.state});
  });
}
async function runLocalFlashRenew(view,force=false,showProgress=force){
  const scope=view.scope;
  const confirming=()=>flashPlan&&modal.open&&!!modal.querySelector('#flash-title-prefix');
  if(scope!==flashSale||flashTask?.running||confirming()||!view.state.autoRenew?.enabled||scope.pending)return;
  const lock=`flash-renew:${view.key}`;
  await navigator.locks.request(lock,{ifAvailable:true},async acquired=>{
    if(!acquired||scope!==flashSale||flashTask?.running||confirming())return;
    const {stored}=await storedFlashSchedule(view.keys,platform.readLocal,view.key);
    if(!stored?.autoRenew?.enabled)return;
    view.state=stored;
    const planSettings=view.state.autoRenew;
    if(view.state.snapshot&&!flashRenewWindow(planSettings,view.state.snapshot,scheduleNow(),{force}))return;
    let lastResult='failed',lastMessage='';
    try{
      if(!await refreshLocalFlashSchedule(view)||scope!==flashSale)return;
      const window=flashRenewWindow(planSettings,view.state.snapshot,scheduleNow(),{force});
      if(!window)return;
      if(!window.count){lastResult='ok';lastMessage='每个商品已排约 48 场，等前面的场次结束后再续';return;}
      const epoch=ctx.epoch,byId=new Map(),ids=new Set(planSettings.ids),excluded=new Set(planSettings.excludedIds);
      let productReadError='';
      for(let page=1;scope===flashSale&&epoch===ctx.epoch;page++){
        let result;
        try{result=await platform.readFlashSaleProducts(page,scope.context,epoch,undefined);}
        catch(error){if(error.scopeChanged||!byId.size)throw error;productReadError=error.message;break;}
        if(result.pending){scope.pending=result.pending;return;}
        for(const product of result.products)byId.set(product.id,product);
        if(page*FLASH_PAGE_SIZE>=result.total)break;
      }
      if(scope!==flashSale||epoch!==ctx.epoch||flashTask?.running||confirming()||!view.state.autoRenew?.enabled)return;
      const candidates=[...byId.values()].filter(product=>planSettings.scope==='fixed'?ids.has(product.id):
        !excluded.has(product.id)&&!product.activityTypes?.some(type=>planSettings.excludedTypes?.includes(type)));
      if(!candidates.length)throw new Error('本店没有可以参加秒杀的商品，这次没有续');
      const config={...planSettings.config,timeType:'hours',extensionCount:window.count-1,startAt:window.start};
      const payload=buildFlashSaleProducts(candidates,config,scope.context.region);
      const taskPlan={scope,expected:scope.context,config,batches:[payload],discount:false,local:scope.local,autoRenew:true,
        log:[productReadError?`商品只读到一部分（${byId.size} 个），按已读到的继续：${productReadError}`:'',
          planSettings.scope==='fixed'&&ids.size>candidates.length?`${ids.size-candidates.length} 个固定商品已不能参加，已跳过`:''].filter(Boolean)};
      const next=executeFlashPlan(taskPlan,`${config.titlePrefix}-续`,config.groupSize);
      if(showProgress&&flashTask?.autoRenew)renderFlashRenewProgress(flashTask);
      await next;
      if(scope!==flashSale||!flashTask?.autoRenew)return;
      const counts=summarizePromotionTask(flashTask);
      if(counts.created||counts.skipped&&!counts.failed&&!counts.unknown)lastResult='ok';
      lastMessage=flashTask.error??(flashTask.stop?'这一轮自动续被手动停止':`已创建 ${counts.created} 个活动，跳过 ${counts.skipped??0}，失败 ${counts.failed}`);
    }catch(error){lastMessage=error.message;}
    finally{
      if(view===flashSchedule&&view.state.autoRenew&&lastMessage)await saveLocalFlashSchedule(view,current=>({
        autoRenew:current.autoRenew?{...current.autoRenew,lastAttemptAt:scheduleNow(),lastResult,lastMessage}:null
      }));
    }
  });
}
function watchLocalFlashSchedule(){
  if(flashScheduleTimer!==undefined)return;
  flashScheduleTimer=setInterval(async()=>{
    if(flashSale.kind!=='flashsales'||flashSale.loading||!flashSale.context||flashScheduleReading)return;
    flashScheduleReading=true;
    try{
      const view=await loadLocalFlashSchedule(flashSale);if(!view)return;
      if(shouldRefreshFlashSchedule(view.state.snapshot,scheduleNow()))await refreshLocalFlashSchedule(view);
      if(view.state.autoRenew?.enabled)await runLocalFlashRenew(view);
      const host=root.querySelector('[data-flash-schedule-banner]');
      if(host)host.innerHTML=flashScheduleBanner(view.scope);
    }catch(error){if(flashSchedule)flashSchedule.error=error.message;}
    finally{flashScheduleReading=false;}
  },30000);
}
function flashWindowStart(rows,scrollTop,f=flashSale){
  return Math.min(Math.max(0,rows.length-flashWindowSize),Math.max(0,Math.floor(scrollTop/flashRowHeight(f))-5));
}
function mountPromotionControls(){
  for(const controller of promotionFilterControllers)controller?.destroy();promotionFilterControllers=[];
  if(!promotionView())return;
  const f=flashSale,isCurrent=()=>flashSale===f&&state.view===f.kind;
  if(f.kind==='flashsales'&&platform.isExtension)watchLocalFlashSchedule();
  const host=root.querySelector('[data-promotion-progress-host]');
  renderFlashTaskShortcut(host,flashTask?.scope===f?flashTask:null);
  promotionFilterControllers.push(mountPromotionCategory(root.querySelector('[data-promotion-category]'),{
    categories:productCategories,value:f.draft.categoryId??f.query.categoryId,disabled:!!flashTask?.running||f.categoryLoading,isCurrent,
    loadCategories:readProductCategories,
    onChange:value=>{
      if(!isCurrent()||flashTask?.running||f.categoryLoading)return;
      f.draft.categoryId=value;
      const button=root.querySelector('[data-action=flash-more]'),label=promotionMoreLabel(f);
      if(button){button.querySelector('span').textContent=label;button.setAttribute('aria-label',label);}
    }}));
  promotionFilterControllers.push(mountPromotionExclusions(root.querySelector('[data-promotion-exclusions]'),{
    value:f.promotionTypes,disabled:!!flashTask?.running||f.loading,isCurrent,onChange:value=>{
      if(!isCurrent()||flashTask?.running||f.loading)return;f.promotionTypes=value;
      const open=root.querySelector('[data-promotion-exclusions-dropdown]')?.open;
      const focused=document.activeElement?.getAttribute('data-promotion-exclusion-remove')||document.activeElement?.matches('[data-promotion-exclusion-type]')&&document.activeElement.value;
      f.selected=new Set(flashCreationRows(f).map(product=>product.id).filter(id=>f.selected.has(id)));f.page=1;render();
      const dropdown=root.querySelector('[data-promotion-exclusions-dropdown]');if(dropdown)dropdown.open=!!open;
      if(focused)root.querySelector(`[data-promotion-exclusion-type][value="${focused}"]`)?.focus({preventScroll:true});}}));
}
function renderFlashTableWindow({state:f,rows,start}){
  const end=Math.min(rows.length,start+flashWindowSize);
  const spacer=count=>count?`<tr class="flash-virtual-spacer" aria-hidden="true"><td colspan="6" style="height:${count*flashRowHeight(f)}px"></td></tr>`:'';
  const visible=rows.slice(start,end).map((product,index)=>{
    const {lowest_price:low,highest_price:high}=product.priceRange??{};
    const image=safeUrl(product.image),title=esc(product.name||'未知商品');
    const activities=product.activities??[];
    const disabled=f.loading||flashTask?.running?'disabled':'';
    const configured=Object.keys(f.config.skuOverrides?.[product.id]??{}).length>0;
    const skuAction=`data-id="${product.id}" class="flash-sku-action" ${disabled}`;
    const skuButton=configured?
      `<button type="button" data-action="preview-flash-skus" aria-label="SKU 设置 · 已设置" ${skuAction}>SKU 设置<small>已设置</small></button>`:
      btn(configured?'SKU 设置 · 已设置':'SKU 设置','preview-flash-skus',skuAction);
    return `<tr class="flash-candidate-row" aria-rowindex="${start+index+2}"><td>${f.showExcluded?'':`<input type="checkbox" data-flash-select="${product.id}" aria-label="勾选商品 ${product.id}" ${f.selected.has(product.id)?'checked':''} ${disabled}>`}</td>
      <td><div class="product-info">${image?`<img src="${esc(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}
        <div class="product-details"><p class="product-title" title="${title}">${title}</p>
        <small class="product-id">ID: <span>${product.id}</span></small></div></div></td>
      <td>${esc(product.stock??'—')}</td><td>${esc(low?high&&low!==high?`${low} ~ ${high}`:low:'—')}</td>
      <td>${activities.length?`<span class="pill flash-promotion-name" title="${esc(activities.join('、'))}">${esc(activities[0])}</span>${flashActivityLink(product)}`:
        product.overlapping?'<span class="pill">存在重叠活动</span>':'—'}</td>
      <td><div class="flash-row-actions">${f.showExcluded?(f.excluded.has(product.id)?btn('恢复','flash-restore',`data-id="${product.id}" class="flash-restore" ${disabled||!f.context?'disabled':''}`):'<span class="pill warning">存在活动已排除</span>'):
        skuButton+btn('排除','flash-exclude',`data-id="${product.id}" class="flash-exclude" ${disabled||!f.context?'disabled':''}`)}</div></td></tr>`;
  }).join('');
  return spacer(start)+visible+spacer(rows.length-end);
}
root.addEventListener('scroll',event=>{
  const table=event.target,view=flashTableWindow;
  if(!view||!table.classList?.contains('flash-table-wrap')||flashScrollFrame)return;
  flashScrollFrame=requestAnimationFrame(()=>{
    flashScrollFrame=0;
    if(view!==flashTableWindow||!table.isConnected)return;
    const start=flashWindowStart(view.rows,table.scrollTop,view.state);
    if(start===view.start)return;
    view.start=start;
    table.querySelector('tbody').innerHTML=renderFlashTableWindow(view);
  });
},true);
function flashActivityLink(product){
  const total=product.activityDetails?.length;
  if(!total||total<=1)return '';
  const label=`（+${total}个活动）`;
  const attributes=`data-id="${product.id}" class="flash-activity-more"`;
  return btn(`共 ${total} 项`,'flash-activity-details',`${attributes} aria-label="${label}" title="查看 ${total} 个关联活动"`);
}
function flashNumberControls(name,label,disabled=false){
  return `<span class="flash-number-controls">${[[1,'增加','M4 8l4-4 4 4'],[-1,'减少','M4 4l4 4 4-4']].map(([direction,action,d])=>`<button type="button" data-action="step-flash-number" data-number-field="${name}" data-direction="${direction}" tabindex="-1" aria-label="${action}${esc(label)}" ${disabled?'disabled':''}><svg viewBox="0 0 16 12" width="12" height="10" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>`).join('')}</span>`;
}
function flashNumberOptions(input){
  return {step:input.dataset.numberStep??1,...(input.min!==''?{min:input.min}:{}),...(input.max!==''?{max:input.max}:{}),
    ...(input.hasAttribute('data-number-precision')?{precision:Number(input.dataset.numberPrecision)}:{})};
}
function captureFlashConfigInput(input){
  if(input.form?.id==='product-fetch-settings'){
    pluginConfigDraft??={hotSales,fetchSize:productFetchPageSize,categoryLimit:opportunityCategoryLimit};pluginConfigDraft[input.name]=input.value;
    refreshFlashNumberControls(input);return;
  }
  if(input.form?.id!=='flash-activity'||!input.name||input.type==='radio'&&!input.checked)return;
  if(input.name==='groupSize'){
    flashSale.groupSizeDraft=input.value;
    const save=root.querySelector('[data-action="save-flash-group"]');
    if(save)save.disabled=flashGroupUnchanged()||flashSale.groupSizeSaving===true||flashTask?.running===true;
  }else flashSale.config={...flashSale.config,[input.name]:input.value};
  refreshFlashNumberControls(input);
  refreshFlashHints();
}
function refreshFlashHints(){
  const form=root.querySelector('.flash-v2 #flash-activity');
  if(form)updateFlashHints(form,flashSale,flashSchedule?.scope===flashSale&&flashSchedule.startAfter);
}
function refreshFlashNumberControls(input){
  if(!input.hasAttribute?.('data-config-number'))return;
  const current=normalizePromotionNumber(input.value,flashNumberOptions(input));
  const value=current===''?NaN:Number(current);
  for(const button of input.closest('.flash-number').querySelectorAll('[data-action="step-flash-number"]')){
    const boundary=Number(button.dataset.direction)>0?input.max:input.min;
    button.disabled=input.disabled||boundary!==''&&Number.isFinite(value)&&(Number(button.dataset.direction)>0?value>=Number(boundary):value<=Number(boundary));
  }
}
function stopFlashNumberHold(){if(flashNumberHold)clearTimeout(flashNumberHold.timer);flashNumberHold=null;}
function normalizeFlashNumber(input){
  if(!input.matches?.('[data-config-number]'))return;
  input.value=normalizePromotionNumber(input.value,flashNumberOptions(input));
  captureFlashConfigInput(input);
}
function stepFlashNumber(input,direction){
  if(!input||input.disabled)return;
  const options=flashNumberOptions(input);
  input.value=stepPromotionNumber(normalizePromotionNumber(input.value,options),options,direction);
  captureFlashConfigInput(input);input.focus({preventScroll:true});
}
function flashSaleWorkspace(scrollTop=scrollPositions.get(state.view)?.tableTop??0){
  const f=flashSale;
  const discount=f.kind==='discounts',label=discount?'商品折扣':'秒杀';
  if(!ctx.canReadProducts)return notice(`请在已登录的商家后台打开${discount?'商品折扣':'秒杀管理'}。`);
  const busy=!!flashTask?.running;
  const rows=flashSaleRows(),pageSize=flashListPageSize(f),pageCount=f.showExcluded?1:Math.max(1,Math.ceil(rows.length/pageSize));
  const page=Math.min(f.page,pageCount);
  const current=f.showExcluded?rows:rows.slice((page-1)*pageSize,page*pageSize);
  flashTableWindow=current.length?{state:f,rows:current,start:flashWindowStart(current,scrollTop)}:null;
  const complete=f.total!==null&&f.items.length===f.total&&!f.error;
  const creatable=busy||f.loading||f.cached||f.refreshBeforeCreate||f.categoryError||(!f.query.categoryId&&!f.snapshotReady)||f.query.categoryId&&!complete?[]:flashCreationRows(f);
  const excludedCount=flashSaleRows({...f,showExcluded:true}).length;
  const activeCount=f.showExcluded?filterFlashSaleProducts(f.items,{...f.query,excluded:f.excluded,promotionTypes:f.promotionTypes}).length:rows.length;
  const filters={...f.query,...f.draft};
  const status=f.categoryLoading?`正在查询类目商品${f.categoryProgress?` · ${f.categoryProgress.loaded}/${f.categoryProgress.total}`:''}`:
    f.cached?`已显示 ${f.items.length} 件缓存商品${f.loading?' · 正在核对数量':''}`:
    f.loading?`正在读取${label}商品${f.total===null?'':` · ${f.items.length}/${f.total}`}`:
    f.total===null?`尚未读取${label}商品`:`已读取 ${f.items.length}/${f.total} 件候选商品`;
  const fields=Object.fromEntries(headings().fields.map(field=>[field.key,renderField(field)]));
  function renderField(field){
    const value=f.config[field.key]??field.default??'';
    const dependency=Object.entries(field.visibleWhen||{})[0];
    const hidden=dependency&&dependency[1]!==f.config[dependency[0]];
    const attributes=dependency?`data-flash-dependency="${esc(dependency[0])}" data-flash-value="${esc(dependency[1])}" ${hidden?'hidden':''}`:'';
    if(field.options)return `<fieldset class="flash-mode"><legend><span class="required-mark" aria-hidden="true">*</span>${esc(field.label)}</legend><div class="flash-segments">${field.options.map(item=>`<label><input type="radio" name="${field.key}" value="${esc(item.value)}" ${item.value===value?'checked':''} required><span>${esc(item.label)}</span></label>`).join('')}</div></fieldset>`;
    if(field.type==='datetime-range')return `<fieldset class="flash-date-range" ${attributes}><legend><span class="required-mark" aria-hidden="true">*</span>${esc(field.label)}</legend>
      <label class="field">${discount?'开始时间':'开始'}<input type="datetime-local" name="start" ${discount?'step="1"':''} value="${esc(f.config.start)}" required ${hidden?'disabled':''}></label>
      <label class="field">${discount?'结束时间':'结束'}<input type="datetime-local" name="end" ${discount?'step="1"':''} value="${esc(f.config.end)}" required ${hidden?'disabled':''}></label></fieldset>`;
    const unit={hours:'小时',extensionCount:'次',lowestSkuDiscount:'% OFF',otherSkuDiscount:'% OFF',limitTotal:'件',limitUser:'件'}[field.key];
    const prefix=field.key.endsWith('Reduction');
    const hint=field.key==='lowestSkuDiscount'?'例: 输入 20 代表减免 20% (即8折)':field.key==='otherSkuDiscount'?'例: 输入 10 代表减免 10% (即9折)':
      discount&&field.key==='limitTotal'?'每个 SKU 的总限购量，0 或不填则不限制':discount&&field.key==='limitUser'?'每位客户对每个商品的限购量，0 或不填则不限制':'';
    const required=field.default!=null,low=field.key==='lowestSkuDiscount'||field.key==='lowestSkuReduction';
    const discountLimit=discount&&['limitTotal','limitUser'].includes(field.key);
    const precision=discountLimit?'data-number-precision="0"':'';
    const labelText=discountLimit?(field.key==='limitTotal'?'每个 SKU 总限购':'每人每个商品限购'):
      field.key==='hours'?'每场时长':field.label.replace(/ (折扣|立减)$/,'');
    const help=!discountLimit&&hint?`<small class="flash-equivalent" data-equivalent="${field.key}" title="${esc(hint)}"></small>`:'';
    return `<label class="field" ${attributes}><span class="flash-field-label" ${discountLimit?`title="${esc(hint)}"`:''}><span>${required?'<span class="required-mark" aria-hidden="true">*</span>':''}${esc(labelText)}</span>${low?' <span class="pill flash-low-price" aria-hidden="true">低价引流</span>':''}</span>
      <span class="flash-number">${prefix?`<span class="number-unit" aria-hidden="true" data-flash-currency>${discount?'$':''}</span>`:''}<input name="${field.key}" aria-label="${esc(field.label)}" type="number" value="${esc(value)}"
      ${field.min!=null?`min="${field.min}"`:''} ${field.max!=null?`max="${field.max}"`:''} step="any" data-config-number data-number-step="${field.step??1}" ${precision}
      ${required?'required':''} ${hidden?'disabled':''} ${discountLimit?`placeholder="${esc(field.label)}"`:''}>
      ${flashNumberControls(field.key,field.label,hidden)}${unit?`<span class="number-unit" aria-hidden="true">${unit}</span>`:''}</span>${help}</label>`;
  }
  const all=current.length>0&&current.every(row=>f.selected.has(row.id));
  const listBusy=busy||!discount&&f.loading&&!f.categoryLoading;
  const groupSizeControls=`<div class="actions"><label class="flash-group-size">每个活动最多<span class="flash-group-help" tabindex="0" role="img" aria-label="分组数量说明" title="默认每个活动 ${discount?DISCOUNT_GROUP_SIZE:FLASH_GROUP_SIZE} 件，可设置 10–${FLASH_MAX_GROUP_SIZE} 件。每组创建一个活动，超出自动拆分；因为如果1个活动里面太多商品，TK平台会创建失败">?</span><span class="flash-number"><input name="groupSize" aria-label="${label}每组商品数" type="number" min="10" max="${FLASH_MAX_GROUP_SIZE}" step="any" data-config-number data-number-step="1" data-number-precision="0" value="${esc(f.groupSizeDraft??f.config.groupSize)}" ${flashTask?.running||f.groupSizeSaving?'disabled':''}>${flashNumberControls('groupSize',label+'每组商品数',flashTask?.running||f.groupSizeSaving)}<span class="number-unit" aria-hidden="true">个品</span></span></label>
    ${btn('保存','save-flash-group',`aria-label="保存${label}分组配置" ${flashGroupUnchanged(f)||f.groupSizeSaving||flashTask?.running?'disabled':''}`)}</div>`;
  const candidateTabs=[['available','商品',activeCount,!f.showExcluded],['excluded','已排除',excludedCount,f.showExcluded]].map(([view,name,count,pressed])=>
      `<button type="button" data-action="flash-list" data-view="${view}" aria-label="${name}（${count}）" aria-pressed="${pressed}" ${listBusy?'disabled':''}><span class="flash-tab-label">${name}</span><span class="flash-tab-count">${count}</span></button>`).join('');
  const bulkSkuButton=f.showExcluded?'':flashActionButton('批量设置 SKU','open-flash-sku-batch',!busy&&!f.loading&&f.context&&flashCreationRows(f).length?'':'disabled');
  const syncButton=flashActionButton('同步商品','sync-flash',`title="${f.query.categoryId?'重新查询当前类目的商品':'从第一页重新加载店铺全量商品'}" ${f.loading||f.showExcluded||flashTask?.running?'disabled':''}`);
  const listStatus=`${f.loading&&!f.categoryLoading&&f.total!==null?`<span class="pill">正在加载全店商品（${Math.ceil(f.items.length/FLASH_PAGE_SIZE)}/${Math.ceil(f.total/FLASH_PAGE_SIZE)} 页）</span>`:''}
    ${f.categoryProgress?`<span class="pill">正在查询类目商品（${Math.ceil(f.categoryProgress.loaded/FLASH_PAGE_SIZE)}/${Math.ceil(f.categoryProgress.total/FLASH_PAGE_SIZE)} 页）</span>`:''}
    ${f.query.categoryId?`<span class="pill">类目查询结果：${f.items.length} 个商品</span>`:''}
    ${!f.loading&&f.total!==null&&f.items.length<f.total?`<span class="pill warning">当前为部分商品：已加载 ${f.items.length}/${f.total} 个商品</span>`:''}
    ${f.showExcluded&&f.excluded.size?btn('全部恢复','flash-restore-all',busy?'disabled':''):''}
    ${f.selected.size?`<span>已选 ${f.selected.size} 个商品</span>`:''}`;
  const previous=root.querySelector(discount?'.flash-workspace--discount':'.flash-workspace--flash');
  const more=previous?.querySelector('[data-action="flash-more"]')?.getAttribute('aria-expanded')==='true';
  const folds=Object.fromEntries(Array.from(previous?.querySelectorAll('[data-flash-fold]')??[],node=>[node.dataset.flashFold,node.open]));
  const extraFilters=`<div data-promotion-category></div>${f.showExcluded?'':'<div data-promotion-exclusions></div>'}`;
  return `<div class="flash-workspace ${discount?'flash-workspace--discount':'flash-workspace--flash'} flash-v2" style="--flash-row-height:${flashRowHeight(f)}px"><div data-flash-notices>${f.error?`<div role="alert">${notice(f.error,'error')}</div>`:''}
    ${f.snapshotError?`<div role="alert">${notice(f.snapshotError,'error')}</div>`:''}
    ${f.categoryError?`<div role="alert">${notice(`类目筛选未完成：${f.categoryError}。当前保留上次查询结果，请重新查询或重置筛选。`,'error')}${btn('重试类目查询','retry-flash-category',f.loading?'disabled':'')}</div>`:''}
    ${f.pending?`<div class="surface" role="alert"><p>「${esc(f.pending.name)}」活动操作结果待确认。</p><div class="actions">
      <a href="${esc(flashActivityUrl())}" target="_blank" rel="noopener">查看商家活动记录</a>${btn('我已核对活动记录','ack-flash')}</div></div>`:''}</div>
    ${discount?'':`<div class="actions" data-flash-schedule-banner>${flashScheduleBanner(f)}</div>`}
    <div class="flash-panes">
    ${renderFlashSettings({f,fields,groupSizeControls,scope:promotionTargetSummary(f,creatable,busy),creatable,busy,excluded:excludedCount,
      filtered:flashHasFilters(f),creationLabel:flashCreationLabel(f),icon:flashActionIcon,esc,folds,maxGroup:FLASH_MAX_GROUP_SIZE})}
    <section class="surface flash-results" aria-label="${label}商品">
    <div class="flash-list-toolbar"><div class="actions flash-candidate-tabs">${candidateTabs}</div><div class="actions flash-list-actions">${syncButton}${bulkSkuButton}</div></div>
    <form id="flash-search" class="toolbar flash-search flash-list-filters">
      <input type="search" name="productIds" aria-label="商品 ID 或 SKU ID（逗号分隔）" title="多个 ID 用逗号分隔" placeholder="商品 ID / SKU ID，逗号分隔" value="${esc(filters.productIds)}" ${busy?'disabled':''}>
      <input type="search" name="keyword" aria-label="商品标题或 SKU 名称" placeholder="商品标题 / SKU 名称" value="${esc(filters.keyword)}" ${busy?'disabled':''}>
      ${flashActionButton(promotionMoreLabel(f),'flash-more',`aria-expanded="${more}" aria-controls="flash-extra-filters"`)}
      ${btn('重置','reset-flash-filters',busy?'disabled':'')}<button type="submit" class="primary" ${busy||f.categoryLoading?'disabled':''}>查询</button>
      <div id="flash-extra-filters" ${more?'':'hidden'}>${extraFilters}</div>
      <span role="status" class="sr-only">${esc(status)}</span></form>
      ${listStatus.trim()?`<div class="actions flash-list-status">${listStatus}</div>`:''}
    <div class="table-wrap flash-table-wrap" tabindex="0" role="region" aria-label="${label}候选商品"><table class="flash-table${f.showExcluded?' flash-excluded-table':''}" aria-rowcount="${current.length+1}">
      <colgroup><col class="flash-select-col"><col class="flash-product-col"><col class="flash-stock-col"><col class="flash-price-col"><col class="flash-activity-col"><col class="flash-action-col"></colgroup>
      <thead><tr>
      <th>${f.showExcluded?'':`<input type="checkbox" data-flash-all aria-label="勾选本页商品" ${all?'checked':''} ${!current.length||f.loading||busy?'disabled':''}>`}</th>
      <th>商品信息</th><th>库存</th><th aria-sort="${f.sort==='asc'?'ascending':f.sort==='desc'?'descending':'none'}">${btn(`原价 ${f.sort==='asc'?'↑':f.sort==='desc'?'↓':'↕'}`,'flash-sort',busy?'disabled':'')}</th><th>关联活动</th><th>操作</th></tr></thead><tbody>
      ${flashTableWindow?renderFlashTableWindow(flashTableWindow):`<tr><td class="empty" colspan="6"><span class="empty-message">${f.error?'读取失败':f.loading?'正在读取…':f.showExcluded?'暂无已排除商品':complete?(Object.values(f.query).some(Boolean)?'没有符合搜索条件的商品':`暂无符合条件的${label}候选商品`):'尚未读取'}</span></td></tr>`}
    </tbody></table></div>${f.showExcluded?'':`<div class="pagination"><span class="flash-page-count">${complete?'共':'已加载'} ${rows.length} 件 · 全选仅勾选本页</span>${flashPageButton('上一页',page-1,page<=1||listBusy,'collapse')}
      <span>${page} / ${pageCount}</span>${flashPageButton('下一页',page+1,page>=pageCount||listBusy,'expand')}
      ${discount?'':`<label>每页 <select data-flash-page-size aria-label="秒杀商品每页条数" ${listBusy?'disabled':''}>${flashDisplaySizes.map(value=>option(value,value,pageSize)).join('')}</select> 条</label>`}</div>`}</section></div></div>`;
}

function refreshFlashList(){
  const current=root.querySelector('.flash-workspace'),table=current?.querySelector('.flash-table-wrap');
  if(!table){render();return;}
  const template=document.createElement('template');template.innerHTML=flashSaleWorkspace(table.scrollTop);
  const next=template.content;
  for(const selector of ['[data-flash-notices]',current.matches('.flash-v2')?'[data-flash-overview]':'#tk-promotion-target','[data-override-hint]','#flash-search [role="status"]','.flash-list-status','.flash-table-wrap','.flash-results>.pagination']){
    updateWorkspaceContent(current,next,selector);
  }
  const currentStatus=current.querySelector('.flash-list-status'),nextStatus=next.querySelector('.flash-list-status');
  if(currentStatus&&!nextStatus)currentStatus.remove();
  if(!currentStatus&&nextStatus)table.before(nextStatus);
  const master=table.querySelector('[data-flash-all]');
  if(master)master.indeterminate=!master.checked&&!!flashTableWindow?.rows.some(product=>flashSale.selected.has(product.id));
  syncFlashHeader();
  refreshFlashHints();
  const selectors=['.flash-list-toolbar button','[data-action="flash-more"]','#flash-search [type="submit"]',
    '.flash-config-footer button','.flash-config-group-save [data-action="save-flash-group"]'];
  for(const selector of selectors){
    const buttons=current.querySelectorAll(selector),updated=next.querySelectorAll(selector);
    for(const [index,button] of buttons.entries()){
      const fresh=updated[index];if(!fresh)continue;
      button.disabled=fresh.disabled;
      if(button.innerHTML!==fresh.innerHTML)button.innerHTML=fresh.innerHTML;
      for(const attribute of ['aria-label','aria-pressed','title']){
        if(fresh.hasAttribute(attribute))button.setAttribute(attribute,fresh.getAttribute(attribute));
      }
    }
  }
  for(const name of ['start','end']){
    const input=current.querySelector(`#flash-activity [name="${name}"]`);
    if(input!==document.activeElement)input.value=next.querySelector(`#flash-activity [name="${name}"]`).value;
  }
  for(const name of ['productIds','keyword']){
    const selector=`#flash-search [name="${name}"]`,input=current.querySelector(selector),value=next.querySelector(selector).value;
    if(input.value!==value)input.value=value;
  }
  const f=flashSale,busy=!!flashTask?.running;
  promotionFilterControllers[0]?.update({value:f.draft.categoryId??f.query.categoryId,disabled:busy||f.categoryLoading});
  promotionFilterControllers[1]?.update({value:f.promotionTypes,disabled:busy||f.loading});
  notifyPanel();
}
function flashDataset(f){
  return {items:[...f.items],ids:new Set(f.ids),total:f.total,nextPage:f.nextPage,context:f.context,
    pending:f.pending,local:f.local,cached:f.cached,error:f.error,startedAt:f.startedAt,refreshBeforeCreate:f.refreshBeforeCreate,
    snapshotReady:f.snapshotReady,snapshotError:f.snapshotError};
}
function flashGroupUnchanged(f=flashSale){return normalizePromotionNumber(f.groupSizeDraft??f.config.groupSize,{min:10,max:FLASH_MAX_GROUP_SIZE,precision:0,step:1})===Number(f.config.groupSize);}
function watchFlashExclusions(context){
  const key=JSON.stringify([context.region,context.sellerId]);
  if(key===flashExclusionWatchContext)return;
  stopFlashExclusionWatch?.();flashExclusionWatchContext=key;
  stopFlashExclusionWatch=platform.watchFlashExclusions(context,changes=>{
    const f=flashSale;
    if(!f.context||JSON.stringify([f.context.region,f.context.sellerId])!==key||!changes.length)return;
    for(const read of flashExclusionReads)if(read.key===key)for(const change of changes)read.changes.set(...change);
    for(const [id,value] of changes){if(value?.id===id)f.excluded.set(id,value);else f.excluded.delete(id);}
    pruneFlashSelection(f);
    if(flashPlan){flashPlan=null;if(modal.querySelector('#flash-title-prefix'))modal.close();}
    if(promotionView())refreshFlashList();
  });
}
async function readCurrentFlashExclusions(f,context=f.context){
  if(f!==flashSale)return;
  watchFlashExclusions(context);
  const read={key:JSON.stringify([context.region,context.sellerId]),changes:new Map()};
  flashExclusionReads.add(read);
  try{
    const excluded=await platform.readFlashExclusions(context);
    for(const [id,value] of read.changes){if(value?.id===id)excluded.set(id,value);else excluded.delete(id);}
    if(f===flashSale)f.excluded=excluded;
  }finally{flashExclusionReads.delete(read);}
}
async function refreshFlashExclusions(f,products){
  if(!f.context)return;
  watchFlashExclusions(f.context);
  await platform.refreshFlashExclusions(f.context,products,ctx.epoch);
  if(f!==flashSale)return;
  await readCurrentFlashExclusions(f);
}
function configureDiscountDefaults(f){
  if(f.kind!=='discounts'||!f.context?.timeZone)return;
  try{f.config=applyDiscountTimeDefaults(f.config,f.context.timeZone);}catch{/* Wait for a valid shop timezone. */}
}
function pruneFlashSelection(f){
  const available=new Set(filterFlashSaleProducts(f.items,{excluded:f.excluded,promotionTypes:f.promotionTypes}).map(product=>product.id));
  f.selected=new Set([...f.selected].filter(id=>available.has(id)));
  f.page=Math.min(Math.max(1,f.page),Math.max(1,Math.ceil(flashSaleRows(f).length/flashListPageSize(f))));
}
async function loadFlashCategory(query,{preservePage=false,preserveDraft=false}={}){
  let f=flashSale;
  if(!ctx.canReadProducts||f.categoryLoading||!query.categoryId)return;
  if(f.loading&&f===flashFullRead){
    // The original keeps its full-shop hook alive while independently querying a category.
    const previous=f;
    flashSale={...f,...flashDataset(f),fullShop:f,loading:false};f=flashSale;
    if(flashTask?.scope===previous&&!flashTask.running)flashTask.scope=f;
  }
  const requested={...query},previousCategory=f.query.categoryId;
  const revision=(f.categoryRevision??0)+1;
  f.categoryRevision=revision;
  const isCurrent=()=>f===flashSale&&f.categoryRevision===revision;
  if(!previousCategory&&f.fullShop!==flashFullRead)f.fullShop=flashDataset(f);
  f.loading=true;f.categoryLoading=true;f.categoryProgress=null;f.categoryError='';
  flashPlan=null;
  const redraw=()=>{if(isCurrent()&&state.view===f.kind)refreshFlashList();};
  if(state.view===f.kind)render();
  try{
    const staged={items:[],ids:new Set(),total:null,nextPage:1,context:f.context,error:'',cached:false,refreshBeforeCreate:false};
    do{
      const data=await readPromotionPage(staged.nextPage,staged.context,ctx.epoch,requested.categoryId,{preferSnapshot:false});
      if(!isCurrent())return;
      if(staged.total!==null&&staged.total!==data.total)throw new Error('平台商品总数已变化，请重新查询类目。');
      if(data.products.some(product=>staged.ids.has(product.id)))throw new Error('平台返回跨页重复商品，请重新查询类目。');
      Object.assign(staged,{total:data.total,context:data.context,pending:data.pending,local:data.local});
      for(const product of data.products){staged.ids.add(product.id);staged.items.push(product);}
      staged.nextPage++;
      f.categoryProgress={loaded:staged.items.length,total:staged.total};
      if(staged.items.length<staged.total)redraw();
    }while(staged.total===null||staged.items.length<staged.total);
    if(!isCurrent())return;
    Object.assign(f,staged,{query:requested,categoryError:'',failedCategoryQuery:null});
    configureDiscountDefaults(f);
    try{await refreshFlashExclusions(f,staged.items);}catch(error){if(error.scopeChanged)throw error;toast('保存排除列表失败，请重试');}
    if(!isCurrent())return;
    if(!preserveDraft)f.draft=Object.fromEntries(Object.entries(f.draft).filter(([key,value])=>value!==requested[key]));
    if(previousCategory!==requested.categoryId)f.selected.clear();
    if(!preservePage)f.page=1;
    pruneFlashSelection(f);
  }catch(error){
    if(f!==flashSale)return;
    if(error.scopeChanged){invalidateContext(ctx.epoch);return;}
    if(!isCurrent())return;
    f.categoryError=error.message;
    f.failedCategoryQuery=requested;
  }finally{
    if(isCurrent()){
      f.categoryLoading=false;f.categoryProgress=null;
      f.loading=!f.query.categoryId&&f.fullShop===flashFullRead&&flashFullRead!==f?flashFullRead.loading:false;
    }
    redraw();
  }
}
async function loadFlashSale({reload=false,query=flashSale.query,handoff,preservePage=false,background=false}={}){
  if(!ctx.canReadProducts||!background&&flashSale.loading)return;
  if(background)query={keyword:'',productIds:'',categoryId:''};
  if(query.categoryId)return loadFlashCategory(query,{preservePage,preserveDraft:preservePage});
  const allowSnapshot=!background&&!reload&&!flashSale.cached&&flashSale.nextPage===1&&!query.categoryId;
  let restart=reload||flashSale.cached||(flashSale.nextPage===1&&flashSale.total!==null);
  if(restart&&!background){
    const previous=flashSale;
    flashSale={...newFlashSaleState(previous.kind),...flashDataset(previous),nextPage:1,config:previous.config,query,draft:previous.draft,
      groupSizeDraft:previous.groupSizeDraft,promotionTypes:previous.promotionTypes,sort:previous.sort,showExcluded:previous.showExcluded,
      selected:new Set(previous.selected),excluded:previous.excluded,page:preservePage?previous.page:1,fullShop:previous.fullShop,
      categoryError:previous.categoryError,failedCategoryQuery:previous.failedCategoryQuery};
    if(flashTask?.scope===previous&&!flashTask.running)flashTask.scope=flashSale;
  }
  let f=flashSale;
  if(background){
    const view=flashSale,previous=view.fullShop;
    f={...newFlashSaleState(view.kind),...(previous?flashDataset(previous):{}),config:view.config,context:view.context,
      excluded:view.excluded,query,nextPage:1,selected:new Set(),showExcluded:view.showExcluded};
    view.fullShop=f;restart=true;
  }
  flashFullRead=f;
  const isCurrent=()=>flashFullRead===f&&(f===flashSale||flashSale.fullShop===f);
  let preferSnapshot=allowSnapshot;
  let receivedPages=false,previousUsable=null;
  if(f.nextPage===1)f.startedAt=Date.now();
  f.loading=true;f.error='';f.snapshotError='';
  const redraw=()=>{
    if(!isCurrent())return;
    if(f!==flashSale&&flashSale.fullShop===f&&!flashSale.query.categoryId){
      Object.assign(flashSale,flashDataset(f));flashSale.loading=f.loading||flashSale.categoryLoading;
    }
    if(isCurrent()&&state.view===f.kind)refreshFlashList();
  };
  if(!background&&state.view===f.kind)render();else redraw();
  try{
    do{
      const data=await readPromotionPage(f.nextPage,f.context,ctx.epoch,f.query.categoryId,{preferSnapshot});
      if(!isCurrent())return;
      preferSnapshot=false;
      if(f.nextPage===1){f.context=data.context;await readCurrentFlashExclusions(f,data.context);}
      if(!isCurrent())return;
      if(handoff){
        const {source,ids}=handoff;
        if(source.sellerId===data.context.sellerId&&source.origin===data.context.origin&&
          (!source.region||source.region.toUpperCase()===data.context.region))f.query.productIds=ids.join(',');
        else toast('店铺已切换，未带入此前勾选的商品。');
        handoff=null;
      }
      if(data.cached){
        Object.assign(f,{items:data.products,ids:new Set(data.products.map(product=>product.id)),context:data.context,
          total:data.total,pending:data.pending,local:data.local,cached:true,snapshotReady:true});
        configureDiscountDefaults(f);
        watchFlashExclusions(f.context);
        if(f.items.length<f.total){
          Object.assign(f,{cached:false,nextPage:Math.ceil(f.items.length/FLASH_PAGE_SIZE)+1,error:data.readError||'部分商品尚未加载，可同步商品后继续。'});
          return;
        }
        previousUsable={...flashDataset(f),cached:false};
        redraw();
        const check=await readPromotionPage(1,f.context,ctx.epoch,'',{countOnly:true});
        if(!isCurrent())return;
        if(check.total===f.total){
          Object.assign(f,{cached:false,pending:check.pending,context:check.context,nextPage:Math.ceil(f.total/FLASH_PAGE_SIZE)+1});
          configureDiscountDefaults(f);
          return;
        }
        Object.assign(f,{items:[],ids:new Set(),total:null,cached:false,startedAt:Date.now()});
        continue;
      }
      // Keep the previous same-shop rows until the first replacement page has succeeded.
      if(restart&&f.nextPage===1){Object.assign(f,{items:[],ids:new Set(),total:null,cached:false,refreshBeforeCreate:false,snapshotReady:false});restart=false;}
      if(f.total!==null&&f.total!==data.total)throw new Error('平台商品总数已变化，请重新加载候选商品。');
      if(data.products.some(product=>f.ids.has(product.id)))throw new Error('平台返回跨页重复商品，请重新加载候选商品。');
      f.context=data.context;f.total=data.total;f.pending=data.pending;f.local=data.local;
      configureDiscountDefaults(f);
      for(const product of data.products){f.ids.add(product.id);f.items.push(product);}
      receivedPages=true;
      try{await refreshFlashExclusions(f,data.products);}catch(error){if(error.scopeChanged)throw error;toast('保存排除列表失败，请重试');}
      if(!isCurrent())return;
      f.nextPage++;
      if(f.items.length<f.total)redraw();
    }while(f.total===null||f.items.length<f.total);
  }catch(error){
    if(!isCurrent())return;
    if(error.scopeChanged){invalidateContext(ctx.epoch);return;}
    if(previousUsable&&!receivedPages){
      Object.assign(f,previousUsable);f.snapshotError='商品列表后台更新失败，继续使用上一份可创建商品快照：'+error.message;
      return;
    }
    if(/重新加载候选商品/.test(error.message))Object.assign(f,newFlashSaleState(f.kind),{config:{...f.config,skuOverrides:{}},query:f.query,draft:f.draft});
    f.error=error.message;
  }finally{
    if(isCurrent()&&receivedPages&&f.total!==null&&!f.query.categoryId){
      try{
        await platform.saveFlashSnapshot(f.context,f.items,f.total,f.startedAt,ctx.epoch,f.error);
        if(isCurrent()){f.snapshotReady=true;f.snapshotError='';}
      }catch(error){
        if(isCurrent()){
          if(error.scopeChanged)invalidateContext(ctx.epoch);
          else if(previousUsable){Object.assign(f,previousUsable);f.snapshotError='商品列表后台更新失败，继续使用上一份可创建商品快照：'+error.message;}
          else{f.snapshotReady=false;f.snapshotError='商品已加载，但本地缓存保存失败：'+error.message+'，请同步商品重试。';}
        }
      }
    }
    f.loading=false;
    if(isCurrent()){pruneFlashSelection(f);f.fullShop=flashDataset(f);}
    redraw();
  }
}
async function openProductFlashLead(){
  const source=state.context,ids=[...state.selected];
  const handoff=source&&ids.length?{source,ids}:undefined;
  if(handoff){
    const config=flashSale.kind==='flashsales'?flashSale.config:null;
    flashSale=newFlashSaleState();
    if(config)flashSale.config=config;
  }
  state.view='flashsales';
  await persistPreferences();
  render();
  if(flashSale.total===null&&!flashSale.error)await loadFlashSale({handoff});
}
function flashFormValues(form){
  const values=Object.fromEntries(new FormData(form));
  delete values.groupSize;
  return {...flashSale.config,...values};
}
async function applyFlashFilters(reset=false){
  let f=flashSale;
  if(flashTask?.running)return;
  if(f.categoryLoading&&!reset)return;
  const query=reset?{keyword:'',productIds:'',categoryId:''}:{...f.query,...f.draft};
  const changedCategory=query.categoryId!==f.query.categoryId;
  if(reset){
    f.categoryRevision=(f.categoryRevision??0)+1;
    if(f.fullShop===flashFullRead&&flashFullRead!==f){
      const previous=f;
      f=flashFullRead;flashSale=f;
      if(flashTask?.scope===previous&&!flashTask.running)flashTask.scope=f;
      Object.assign(f,{config:previous.config,groupSizeDraft:previous.groupSizeDraft,showExcluded:previous.showExcluded,
        excluded:previous.excluded,sort:previous.sort,pending:previous.pending});
    }
    const keepReading=f.loading&&!f.categoryLoading;
    if(!keepReading&&f.fullShop)Object.assign(f,flashDataset(f.fullShop),{pending:f.pending});
    Object.assign(f,{query,draft:{},page:1,categoryError:'',failedCategoryQuery:null,
      loading:keepReading,categoryLoading:false,categoryProgress:null});
    f.promotionTypes=[];f.selected.clear();flashPlan=null;render();return;
  }
  if(query.categoryId&&(changedCategory||f.categoryError||f.items.length!==f.total)){
    await loadFlashCategory(query);return;
  }
  if(changedCategory){
    if(f.fullShop===flashFullRead&&flashFullRead!==f){
      const previous=f;f=flashFullRead;flashSale=f;
      if(flashTask?.scope===previous&&!flashTask.running)flashTask.scope=f;
      Object.assign(f,{config:previous.config,groupSizeDraft:previous.groupSizeDraft,showExcluded:previous.showExcluded,
        excluded:previous.excluded,sort:previous.sort,promotionTypes:previous.promotionTypes,pending:previous.pending});
    }else if(f.fullShop)Object.assign(f,flashDataset(f.fullShop),{pending:f.pending});
    f.selected.clear();
  }
  Object.assign(f,{query,draft:{},page:1,categoryError:'',failedCategoryQuery:null});
  flashPlan=null;render();
}
async function changeFlashExclusion(button,id,remove=false){
  const f=flashSale;
  if(!f.context||flashTask?.running)return;
  const ids=id?[id]:[...f.excluded.keys()];
  const product=f.items.find(item=>item.id===id);
  if(!remove&&!product)return;
  button.disabled=true;
  try{
    if(remove){
      await platform.restoreFlashProducts(f.context,ids,ctx.epoch);
    }else{
      const {name,image,id,priceRange,stock,activities,activityDetails,activityTypes,overlapping}=product;
      const snapshot={id,name,image,priceRange,stock,activities,activityDetails,activityTypes,overlapping,excludedAt:Date.now()};
      await platform.excludeFlashProduct(f.context,snapshot,ctx.epoch);
      f.selected.delete(id);
    }
    await readCurrentFlashExclusions(f);
    if(remove&&!id)f.showExcluded=false;
    if(f===flashSale)render();
  }finally{button.disabled=false;}
}
function flashDialogHeader(icon){
  return icon+btn('×','close-flash-dialog','class="modal-close" aria-label="关闭" title="关闭"');
}
function showFlashHelp(){
  const discount=flashSale.kind==='discounts';
  const advantage=discount||(saved.xg_flash_sale_advantage_closed??saved.jg_flash_sale_advantage_closed)?'':`<aside class="notice flash-advantage-notice"><div class="flash-advantage-head"><h3>秒杀功能优势</h3>${btn('×','close-flash-advantage','aria-label="关闭秒杀功能优势提示"')}</div><div class="flash-advantage-items"><p>增加商品卡点击率、订单转化率</p><p>批量1小时秒杀，倒计时紧迫感促进买家下单！</p><p>低价SKU引流，商品卡显示最低价，下单其他是正常价</p><p>大卖商家都在做的运营操作，必备！</p></div></aside>`;
  const help=discount?`<h3>核心要求</h3><p>促销期必须长于 10 分钟，少于 90 天。</p>
    <p>输入 30 表示减免 30%，即按原价的 70% 销售。</p>
    <p>每组商品创建一个折扣活动，超过分组数量时自动拆分，可在当前活动配置中调整每组商品数。</p>
    <p>活动类型筛选依据当前候选商品的活动标记，所选时间段的最终冲突以平台创建校验结果为准。</p>`:
    `<ol class="flash-help-topics">
       <li><h3>先确认参与商品</h3><p>勾选后按已选商品创建，包含跨页和筛选隐藏的勾选项。未勾选时按当前筛选结果创建，无筛选时使用全店可参与商品。</p></li>
       <li><h3>检查秒杀价格</h3><p>1. 秒杀价必须低于该商品过去 14 天内的最低价。</p><p>2. 若该时间段内无成交记录，则秒杀价仅需低于原价。</p><p>单独设置的 SKU 优先使用各自的设置。</p></li>
       <li><h3>核对场次与分组</h3><p>顺延次数不含首场。每场按已保存的分组上限拆分商品，提交后还会核对已有活动的时间冲突。</p></li>
       <li><h3>核对排期和自动续期</h3><p>自定义时间按店铺当地时间填写，排期概览使用北京时间。自动续期需要保持商家后台打开。</p></li>
       <li><h3>创建结果待核对时</h3><p>先到店铺活动记录中核对活动名称，避免重复创建。</p></li>
     </ol>${advantage}`;
  modal.innerHTML=dialogLayout(discount?'商品折扣活动要求':'秒杀注意事项',help,
    {header:flashDialogHeader(flashActionIcon('flash-help')),attributes:'data-flash-dialog data-flash-help',
      footer:btn('知道了','close-modal','class="primary"'),size:'compact'});
  if(!modal.open)modal.showModal();
}
function showFlashActivityDetails(id){
  const product=flashSale.items.find(item=>item.id===id)||flashSale.excluded.get(id);
  if(!product?.activityDetails?.length)return;
  const summary=`<div class="flash-sku-product">${safeUrl(product.image)?`<img src="${esc(safeUrl(product.image))}" alt="">`:''}
    <div><strong title="${esc(product.name)}">${esc(product.name||'商品')}</strong><small class="muted">商品 ID　${esc(product.id)}</small></div></div>`;
  modal.innerHTML=dialogLayout('关联活动',summary+product.activityDetails.map(activity=>`<article class="dialog-summary">
    <p><strong>${esc(activity.name||activity.id||`活动类型 ${activity.promotionDetailType}`)}</strong></p>
    <p class="muted">ID: ${esc(activity.id||'-')} · type: ${esc(activity.promotionDetailType??'-')}</p></article>`).join(''),
    {header:flashDialogHeader(navIcon('workbench-orders')),attributes:'data-flash-dialog data-flash-activities',
      footer:btn('知道了','close-modal','class="primary"')});
  if(!modal.open)modal.showModal();
}
function flashConfirmationDetails(f,products,plan){
  const config=f.config,discount=f.kind==='discounts',fields=[['时间类型',discount||config.timeType==='custom'?'自定义时间':'按小时顺延']];
  if(discount||config.timeType==='custom')fields.push(['活动时间',`${String(config.start??'').replace('T',' ')} ~ ${String(config.end??'').replace('T',' ')}`]);
  if(!discount&&config.timeType==='hours'){
    fields.push(['开始时间',plan.config.startAt?'接在现有排期后':'约 10 分钟后开始'],
      ['每场时长',`${config.hours} 小时`],['顺延次数',`${config.extensionCount} 次`]);
  }
  const batches=plan.batches;
  const sizes=batches.length<=3?batches.map(batch=>batch.length+' 件').join('、'):`每组最多 ${config.groupSize} 件`;
  fields.push(['商品分组',`${discount?'共':'每场'} ${batches.length} 组（${sizes}）`]);
  fields.push(['活动模式',discount||config.mode==='discount'?'折扣模式':'立减模式']);
  if(discount||config.mode==='discount'){
    const rate=value=>{
      const equivalent=flashEquivalent(value);
      return `${value}% OFF${equivalent?`（${equivalent}）`:''}`;
    };
    fields.push(['最低价SKU折扣',rate(config.lowestSkuDiscount)],['其他SKU折扣',rate(config.otherSkuDiscount)]);
  }else{
    const unit=currencyInfoForRegion(f.context?.region)?.code||'店铺币种';
    fields.push(['最低价SKU立减',`${config.lowestSkuReduction} ${unit}`],['其他SKU立减',`${config.otherSkuReduction} ${unit}`]);
  }
  if(!Number(config.limitTotal)&&!Number(config.limitUser))fields.push(['限购设置','统一设置不限购']);
  if(Number(config.limitTotal))fields.push([discount?'每个 SKU 总限购':'活动总限购',`${config.limitTotal} 件`]);
  if(Number(config.limitUser))fields.push([discount?'每人每个商品限购':'单用户限购',`${config.limitUser} 件`]);
  const overrides=products.reduce((count,product)=>count+Object.keys(config.skuOverrides?.[product.id]??{}).length,0);
  if(overrides)fields.push(['SKU 单独设置',`${overrides} 个 SKU 优先使用单独设置，其余跟随统一配置`]);
  const queried=filterFlashSaleProducts(f.items,f.query);
  const excluded=queried.filter(product=>f.excluded.has(product.id)).length;
  const activityExcluded=queried.filter(product=>!f.excluded.has(product.id)&&product.activityTypes?.some(type=>f.promotionTypes.includes(type))).length;
  const exclusions=`${!f.selected.size&&excluded?`<p>排除 ${excluded} 个商品</p>`:''}${activityExcluded?`<p>按活动类型排除 ${activityExcluded} 个商品</p>`:''}`;
  const details=`<dl class="flash-confirm-details">${fields.map(([label,value])=>`<div data-summary-label="${esc(label)}"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
  return {exclusions,details};
}
function flashConfirmationDialog(f,products,plan,period){
  const {config,expected,discount}=plan;
  const estimate=flashPlanEstimate(f,products.length);
  const {exclusions,details}=flashConfirmationDetails(f,products,plan);
  const count=(key,title,value,unit)=>`<div><dt>${title}</dt><dd><strong data-flash-count="${key}">${value??'—'}</strong> ${unit}</dd></div>`;
  const example=discount?'星轨折扣':'星轨秒杀',prefix=config.titlePrefix??example;
  const hidden=hiddenPromotionSelections(f);
  const scope=f.selected.size?'已勾选':flashHasFilters(f)?'筛选后全部':f.items.length<f.total?'仅已读取':'全店可参与';
  const draftChanged=Object.entries(f.draft).some(([key,value])=>value!==f.query[key]);
  return dialogLayout(discount?'创建商品折扣活动':'创建秒杀活动',`
    <div class="flash-confirm-target"><strong>店铺 ${esc(expected.sellerId)} · ${esc(expected.region)}</strong><span>${scope}</span></div>
    <div class="flash-confirm-scope"><p data-flash-scope>${esc(flashCreationScope(f,products))}</p>${exclusions}
      ${hidden>0?`<p class="pill warning">含筛选隐藏的 ${hidden} 件</p>`:''}</div>
    ${draftChanged?notice('有筛选条件尚未查询，本次仍按上方范围创建。要使用新条件，请取消后点击「查询」。','warning'):''}
    <dl class="flash-confirm-counts" id="flash-confirm-counts">
      ${count('products','参与商品',products.length,'件')}${discount?count('duration','活动时长',discountDuration(period),''):count('rounds','秒杀场次',estimate?.rounds,'场')}${count('activities','预计创建',estimate?.activities,'个活动')}
    </dl>
    <div class="field flash-prefix-field">
      <label for="flash-title-prefix"><span class="required-mark" aria-hidden="true">*</span>活动标题前缀</label>
      <div><input id="flash-title-prefix" aria-label="活动标题前缀" maxlength="30" required value="${esc(prefix)}" placeholder="例如：${example}"><small aria-hidden="true"><span data-flash-prefix-length>${esc(prefix.length)}</span> / 30</small></div>
      <small>活动名格式　{前缀}-MM-DD HH:mm ${discount?'(批次x/y) - 随机码':'(活动x/y-批次x/y)-随机码，最多 50 字'}</small>
    </div>
    ${details}
    ${!discount&&config.timeType==='hours'?`${flashCapacityWarning(config)}
      <div class="flash-confirm-renew"><label class="check"><input type="checkbox" data-flash-renew-after-create> 建完后按这次的设置自动续</label>
        <small>开启后需保持商家后台打开，可在「秒杀排期」中调整。</small></div>`:''}
    <p class="notice">${discount?'时间按店铺当地时间计算，每组一个活动。':'提交后会核对活动占用情况，实际数量以平台结果为准。'}分组以提交时保存的设置为准。</p>`,{
    header:flashDialogHeader(navIcon(f.kind)),attributes:`data-flash-dialog data-flash-confirm data-promotion-confirm="${f.kind}"`,
    footer:btn('取消','close-modal')+btn('确定创建','confirm-flash','class="primary" aria-label="确定" aria-describedby="flash-confirm-counts"')
  });
}
function showFlashSalePreview(product){
  if(product){openFlashSkuEditor([product],false);return;}
  const f=flashSale,config=f.config;
  const discount=f.kind==='discounts';
  const products=product?[product]:flashCreationRows(f);
  flashPlan=null;
  let schedule=[],issue='';
  if(!product){
    try{
      if(f.categoryError)throw new Error('请先完成类目查询后再创建活动。');
      if(!f.query.categoryId&&!f.snapshotReady)throw new Error('当前商品快照尚未保存完成，请同步商品后再创建活动。');
      if(!products.length||f.loading||f.cached||f.refreshBeforeCreate||f.query.categoryId&&(f.error||f.items.length!==f.total))throw new Error('请先读取可参与活动的商品。');
      if(f.selected.size){
        const present=new Set(f.items.map(item=>item.id)),available=new Set(products.map(item=>item.id));
        const missing=[...f.selected].filter(id=>!present.has(id));
        if(missing.length)throw new Error('所选商品已不在当前商品结果中：'+missing.join(', '));
        const excluded=[...f.selected].filter(id=>!available.has(id));
        if(excluded.length)throw new Error('所选商品当前不可参与活动：'+excluded.join(', '));
      }
      if(discount){
        const prepared=prepareDiscountConfirmation(config,f.context?.timeZone);
        Object.assign(config,prepared.config);schedule=prepared.schedule;
        for(const name of ['start','end']){const input=root.querySelector(`#flash-activity [name="${name}"]`);if(input)input.value=config[name];}
      }
      const payload=discount?buildDiscountProducts(products,config):buildFlashSaleProducts(products,config,f.context.region);
      const size=Number(config.groupSize),batches=[];
      for(let index=0;index<payload.length;index+=size)batches.push(payload.slice(index,index+size));
      if(f.pending)throw new Error('请先到商家后台核对上一笔创建结果。');
      const startAt=!discount&&config.timeType==='hours'&&flashSchedule?.startAfter?
        flashContinueStart(flashSchedule.state.snapshot,Math.floor(Date.now()/1000),2592000).start:0;
      flashPlan={scope:f,expected:f.context,config:{...structuredClone(config),startAt},batches,discount,local:f.local,
        renewProductScope:!f.selected.size&&!flashHasFilters(f)?'all':'fixed',
        ...(discount?{discountPeriod:{start:schedule[0].label.replace(' ','T'),end:schedule[0].endLabel.replace(' ','T')}}:{}),
        recovery:{timeType:config.timeType,hours:Number(config.hours)}};
    }catch(error){issue=error.message;}
  }
  if(!product&&issue){toast(issue);return;}
  if(discount)refreshFlashHints();
  modal.innerHTML=flashConfirmationDialog(f,products,flashPlan,schedule[0]);
  if(!modal.open)modal.showModal();
}
function updateFlashSkuSettings(row,control){
  const batch=flashSkuBatch;
  if(!batch||batch.scope!==flashSale||!row||flashSkuEditorDisabled())return;
  const entry=batch.entries.find(entry=>entry.key===row.dataset.skuEntryKey);
  const field=control.hasAttribute('data-flash-sku-mode')?'mode':control.hasAttribute('data-flash-sku-price')?'price':control.hasAttribute('data-flash-sku-limit')?'limit':'';
  if(!entry||!field)return;
  const value=field==='mode'?control.value:normalizePromotionNumber(control.value,{min:control.min,max:control.max,step:control.step,precision:field==='limit'?0:2});
  flashSale.config=editFlashSkuEntry(flashSale.config,entry,field,value,flashSale.kind==='discounts');
  refreshFlashSkuRow(row,entry,field==='mode');
}
function openFlashSkuBatch(){
  if(flashSale.loading||flashTask?.running||!flashSale.context||flashSale.showExcluded)return;
  openFlashSkuEditor(flashCreationRows(flashSale),true);
}
function openFlashSkuEditor(products,batchView){
  flashSkuBatch={scope:flashSale,entries:flashSkuEntries(products),batchView,product:products[0],selected:new Set(),page:1,mode:'discount',price:'',limit:''};
  flashSkuBatch.productCount=products.length;
  renderFlashSkuBatch();
  if(!modal.open)modal.showModal();
}
function flashSkuEditorDisabled(){return flashSkuBatch?.scope.loading||!!flashTask?.running;}
const flashSkuModeLabel=mode=>FLASH_SKU_MODES.find(([value])=>value===mode)?.[1]||FLASH_SKU_MODES[0][1];
function flashSkuModeButton(mode,label,attribute,disabled){
  return `<button type="button" role="combobox" class="flash-sku-mode-trigger" data-sku-mode-trigger ${attribute} value="${esc(mode)}" aria-label="${esc(label)}" aria-controls="flash-sku-mode-options" aria-haspopup="listbox" aria-expanded="false" ${disabled}><span>${esc(flashSkuModeLabel(mode))}</span><span aria-hidden="true">⌄</span></button>`;
}
function closeFlashSkuModes(restoreFocus=false){
  const popup=modal.querySelector('#flash-sku-mode-options:popover-open');
  const trigger=modal.querySelector('[data-sku-mode-trigger][aria-expanded="true"]');
  popup?.hidePopover();
  trigger?.setAttribute('aria-expanded','false');
  if(restoreFocus)trigger?.focus({preventScroll:true});
}
function openFlashSkuModes(trigger,keyboard=false){
  if(!flashSkuBatch||trigger.disabled||flashSkuEditorDisabled())return;
  const popup=modal.querySelector('#flash-sku-mode-options');
  const alreadyOpen=popup.matches(':popover-open')&&trigger.getAttribute('aria-expanded')==='true';
  if(!alreadyOpen||!keyboard)closeFlashSkuModes();
  if(alreadyOpen&&!keyboard)return;
  if(!alreadyOpen){
    for(const option of popup.children)option.setAttribute('aria-selected',String(option.value===trigger.value));
    popup.showPopover();
    placeControlPopup(trigger,popup,132);
    trigger.setAttribute('aria-expanded','true');
  }
  popup.querySelector('[aria-selected="true"]')?.focus({preventScroll:true});
}
function selectFlashSkuMode(mode){
  const trigger=modal.querySelector('[data-sku-mode-trigger][aria-expanded="true"]');
  if(!trigger||!flashSkuBatch||flashSkuEditorDisabled())return;
  closeFlashSkuModes(true);
  if(mode===trigger.value)return;
  if(trigger.hasAttribute('data-batch-mode')){
    flashSkuBatch.mode=mode;flashSkuBatch.price='';
    renderFlashSkuBatch();
    modal.querySelector('[data-batch-mode]').focus({preventScroll:true});
  }else{
    trigger.value=mode;
    trigger.firstElementChild.textContent=flashSkuModeLabel(mode);
    updateFlashSkuSettings(trigger.closest('[data-flash-sku]'),trigger);
  }
}
function flashSkuRowStatus(entry){
  const f=flashSkuBatch.scope,discount=f.kind==='discounts';
  const setting=resolveFlashSkuSetting(entry.product,entry.sku,f.config,discount);
  const mode=discount?'discount':setting.mode;
  const valid=validFlashSkuValue(mode,setting.value);
  const error=valid?'':mode==='discount'?'请填写 1–89% OFF':mode==='fixed_price'?'请填写大于 0 的秒杀价':'请填写非负立减金额';
  let preview='待填写';
  if(valid){
    try{
      const price=flashSkuPrice(entry.product,entry.sku,f.config,discount,f.context?.region);
      const original=Number(entry.sku.sale_price_range?.lowest_price_value);
      preview=!Number.isFinite(Number(price))||!discount&&(Number(price)<=0||Number(price)>=original)?'须大于 0 且低于原价':price;
    }catch{preview='参数无效';}
  }
  return {...setting,mode,error,preview};
}
function refreshFlashSkuRow(row,entry,replaceValue=false){
  const setting=flashSkuRowStatus(entry),input=row.querySelector('[data-flash-sku-price]');
  if(replaceValue){
    input.value=setting.value??'';
    input.min=setting.mode==='discount'?'1':'0';
    input.step=setting.mode==='discount'?'1':'0.01';
    if(setting.mode==='discount')input.max='89';else input.removeAttribute('max');
    const currency=currencyInfoForRegion(flashSkuBatch.scope.context?.region);
    const unit=row.querySelector('[data-flash-sku-unit]');
    unit.textContent=setting.mode==='discount'?'% OFF':currency?.symbol||'';
    if(setting.mode==='discount')input.after(unit);else input.before(unit);
  }
  row.querySelector('[data-flash-sku-preview]').textContent=setting.preview;
  row.querySelector('[data-flash-sku-preview-unit]').hidden=!Number.isFinite(Number(setting.preview));
  row.querySelector('[data-flash-sku-error]').textContent=setting.error;
  row.querySelector('[data-flash-sku-meta]').textContent=`ID: ${entry.skuId}${setting.customized?' · 已修改':''}`;
  row.querySelector('[data-action="reset-flash-sku"]').disabled=flashSkuEditorDisabled()||!flashSkuBatch.scope.config.skuOverrides?.[entry.productId]?.[entry.skuId];
}
function refreshFlashSkuApply(){
  const batch=flashSkuBatch,button=modal.querySelector('[data-action="apply-flash-sku-batch"]');
  if(button)button.disabled=flashSkuEditorDisabled()||!batch.selected.size||batch.price===''&&batch.limit==='';
  const limit=modal.querySelector('[data-batch-limit]');
  if(limit){
    if(batch.limit===''||!Number.isFinite(Number(batch.limit)))limit.removeAttribute('aria-valuenow');else limit.setAttribute('aria-valuenow',batch.limit);
    modal.querySelector('[data-batch-limit-unit]').hidden=Number(batch.limit)===0&&batch.limit!=='';
  }
}
function flashSkuPageButtons(page,pageCount,disabled){
  const button=(target,label=String(target),extra='')=>btn(label,'flash-sku-batch-page',`data-page="${target}" ${extra} ${disabled?'disabled':''}`);
  const buffer=Math.min(2,Math.floor(pageCount/2)-1),lower=3+buffer,upper=pageCount-2-buffer;
  let start=1,end=pageCount,previous=false,next=false;
  if(!(pageCount<=4+2*buffer||page===lower&&page===upper)){
    if(page>lower&&page<upper){start=page-buffer;end=page+buffer;previous=next=true;}
    else if(page<=lower){end=Math.max(lower,buffer+page);next=true;}
    else{start=Math.min(upper,page-buffer);previous=true;}
  }
  const jump=2*buffer+1;
  return `${previous?button(1)+button(Math.max(1,page-jump),'…',`aria-label="向前 ${jump} 页"`):''}`+
    Array.from({length:end-start+1},(_,index)=>{const target=start+index;return button(target,String(target),`aria-label="第 ${target} 页" ${target===page?'aria-current="page"':''}`);}).join('')+
    `${next?button(Math.min(pageCount,page+jump),'…',`aria-label="向后 ${jump} 页"`)+button(pageCount):''}`;
}
function renderFlashSkuBatch(){
  const batch=flashSkuBatch;
  if(!batch||batch.scope!==flashSale)return;
  const {entries,page,pageCount}=flashSkuPage(batch.entries,batch.page);batch.page=page;
  const disabled=flashSkuEditorDisabled()?'disabled':'',discount=batch.scope.kind==='discounts';
  const currency=currencyInfoForRegion(batch.scope.context?.region);
  const thumbnail=safeUrl(batch.product?.image);
  const previousTable=modal.querySelector('[data-flash-sku-batch] #flash-sku-settings');
  const scroll=previousTable?{top:previousTable.scrollTop,left:previousTable.scrollLeft}:null;
  if(!batch.entries.length){
    modal.innerHTML=dialogLayout(batch.batchView?'批量设置 SKU':'SKU 设置','<p class="empty">该范围暂无可设置的 SKU</p>',{
      size:'sku',attributes:'data-flash-sku-batch data-flash-dialog',footer:btn('完成设置','close-modal','class="primary"')});
    return;
  }
  const acrossPages=batch.entries.length>20?`<label class="check"><input type="checkbox" data-sku-all aria-label="选择所有页的全部 ${batch.entries.length} 个 SKU" ${batch.selected.size===batch.entries.length?'checked':''} ${disabled}>跨页全选</label>`:'';
  const selection=`<div class="sku-batch-heading">${acrossPages}<span class="muted">${batch.productCount} 件商品，共 ${batch.entries.length} 个 SKU</span>
       <span class="flash-sku-count">已选 ${batch.selected.size}</span><span class="muted">单独设置优先于统一设置</span></div>`;
  modal.innerHTML=`<section data-flash-sku-batch data-flash-dialog ${discount?'data-discount-sku':''} class="flash-sku-editor modal-layout modal-layout--sku" aria-labelledby="app-modal-title">
    <header class="modal-head">${navIcon('workbench')}<h2 id="app-modal-title">${batch.batchView?'批量设置 SKU':'SKU 设置'}</h2>${btn('×','close-modal','class="modal-close" aria-label="关闭" title="关闭"')}</header>
    ${batch.entries.length?`<aside class="flash-sku-sidebar">
      ${batch.batchView?'':`<div class="dialog-summary"><div class="flash-sku-product">${thumbnail?`<img src="${esc(thumbnail)}" alt="">`:''}<strong title="${esc(batch.product?.name||batch.product?.id)}">${esc(batch.product?.name||batch.product?.id)}</strong></div><small class="muted">ID: ${esc(batch.product?.id)}</small></div>`}
      ${selection}
      ${discount?'':`<div class="field">批量价格模式${flashSkuModeButton(batch.mode,'批量价格模式','data-batch-mode',disabled)}</div>`}
      <label class="field">批量优惠数值<span class="flash-number">${batch.mode!=='discount'?`<span class="number-unit">${esc(currency?.symbol||'')}</span>`:''}<input type="number" min="${batch.mode==='discount'?1:0}" ${batch.mode==='discount'?'max="89"':''} step="${batch.mode==='discount'?1:0.01}" data-batch-price placeholder="留空不改" value="${esc(batch.price)}" ${disabled}>${batch.mode==='discount'?'<span class="number-unit">% OFF</span>':''}</span></label>
      <label class="field">批量总限购量<span class="flash-number flash-sku-limit-control"><input type="text" inputmode="numeric" role="spinbutton" aria-valuemin="0" aria-valuemax="999" aria-label="批量总限购量，留空不修改，0 表示不限购" min="0" max="999" step="1" data-batch-limit placeholder="留空不改" value="${batch.limit==='0'?'不限购':esc(batch.limit)}" ${disabled}><span class="number-unit" data-batch-limit-unit>件</span></span></label>
      <div class="toolbar">${btn('应用到已选','apply-flash-sku-batch','aria-label="应用" title="应用到已选 SKU"')}
      ${btn('恢复默认','reset-flash-sku-batch',!batch.selected.size||disabled?'disabled':'')}</div></aside>`:''}
    <form id="flash-sku-settings" class="table-wrap" tabindex="0" aria-label="${batch.batchView?'批量 SKU 列表':'SKU 价格'}"><table><thead><tr>
      <th><label class="check"><input type="checkbox" data-sku-page-all aria-label="选择本页全部 SKU" ${entries.length&&entries.every(entry=>batch.selected.has(entry.key))?'checked':''} ${disabled}>${batch.entries.length>20?'本页':'全选'}</label></th>
      <th>${batch.batchView?'商品 / SKU':'SKU'}</th><th>原价 / 库存</th><th>优惠设置</th><th>${discount?'预估折扣价':'秒杀价'} (${esc(currency?.code||'店铺币种')})</th><th>总限购量</th><th>操作</th></tr></thead><tbody>
      ${entries.map(entry=>{const {product,sku,key,skuId}=entry,setting=flashSkuRowStatus(entry);
        return `<tr data-flash-sku="${esc(skuId)}" data-sku-entry-key="${esc(key)}"><td><input type="checkbox" data-sku-batch-key="${esc(key)}" aria-label="选择 SKU ${esc(sku.sku_name||skuId)}" ${batch.selected.has(key)?'checked':''} ${disabled}></td>
          <td><div class="flash-sku-product">${batch.batchView?(safeUrl(product.image)?`<img src="${esc(safeUrl(product.image))}" alt="">`:'<span class="flash-sku-image-placeholder" role="img" aria-label="暂无商品图片">暂无图</span>'):''}<div class="flash-sku-identity">${batch.batchView?`<div class="flash-sku-product-name" title="${esc(product.name||product.id)}">${esc(product.name||product.id)}</div>`:''}<div class="flash-sku-name">${esc(sku.sku_name||'未命名 SKU')}</div><small data-flash-sku-meta>ID: ${esc(skuId)}${setting.customized?' · 已修改':''}</small></div></div></td>
          <td><span class="flash-sku-original-price">${esc(sku.sale_price_range?.lowest_price||(currency?.symbol||'')+(sku.sale_price_range?.lowest_price_value??'—'))}</span><small class="flash-sku-stock">库存：${esc(sku.inventory_quantity??'—')}</small></td>
          <td><div class="flash-sku-price-controls">${discount?'':flashSkuModeButton(setting.mode,`SKU ${skuId} 价格模式`,'data-flash-sku-mode',disabled)}
            <span class="flash-number">${setting.mode!=='discount'?`<span class="number-unit" data-flash-sku-unit>${esc(currency?.symbol||'')}</span>`:''}<input type="number" min="${setting.mode==='discount'?1:0}" ${setting.mode==='discount'?'max="89"':''} step="${setting.mode==='discount'?1:0.01}" data-flash-sku-price aria-label="SKU ${esc(skuId)} 价格数值" value="${esc(setting.value??'')}" ${disabled}>${setting.mode==='discount'?'<span class="number-unit" data-flash-sku-unit>% OFF</span>':''}</span></div>
            <small class="warning" data-flash-sku-error>${esc(setting.error)}</small></td>
          <td class="flash-sku-preview-cell"><span data-flash-sku-preview-unit ${Number.isFinite(Number(setting.preview))?'':'hidden'}>${esc(currency?.symbol||'')}</span><strong data-flash-sku-preview>${esc(setting.preview)}</strong></td>
          <td><span class="flash-number flash-sku-limit-control"><input type="number" data-flash-sku-limit min="0" max="999" step="1" placeholder="不限购" aria-label="SKU ${esc(skuId)} 总限购量，0 表示不限购" value="${esc(setting.limitTotal||'')}" ${disabled}><span class="number-unit">件</span></span></td>
          <td class="flash-sku-reset-cell">${btn('恢复默认','reset-flash-sku',`data-sku-key="${esc(key)}" ${disabled||(!batch.scope.config.skuOverrides?.[entry.productId]?.[skuId]?'disabled':'')}`)}</td></tr>`;
      }).join('')||'<tr><td colspan="7" class="empty">暂无 SKU</td></tr>'}</tbody></table></form>
    <footer class="modal-foot ${batch.entries.length>20?'modal-foot-split':''}">
      ${batch.entries.length>20?`<div class="pagination flash-sku-pagination"><span class="flash-sku-total">共 ${batch.entries.length} 条</span><div class="page-steps">${btn('上一页','flash-sku-batch-page',`data-page="${batch.page-1}" ${batch.page===1||disabled?'disabled':''}`)}
      ${flashSkuPageButtons(batch.page,pageCount,disabled)}${btn('下一页','flash-sku-batch-page',`data-page="${batch.page+1}" ${batch.page===pageCount||disabled?'disabled':''}`)}</div></div>`:''}
      ${btn('完成设置','close-modal','class="primary"')}</footer>
    ${discount?'':`<div id="flash-sku-mode-options" class="flash-sku-mode-popup" role="listbox" aria-label="价格模式选项" popover="manual">${FLASH_SKU_MODES.map(([value,label])=>`<button type="button" role="option" tabindex="-1" value="${esc(value)}" aria-selected="false" data-sku-mode-option>${esc(label)}</button>`).join('')}</div>`}</section>`;
  const pageSelected=entries.filter(entry=>batch.selected.has(entry.key)).length;
  modal.querySelector('[data-sku-page-all]').indeterminate=pageSelected>0&&pageSelected<entries.length;
  const all=modal.querySelector('[data-sku-all]');if(all)all.indeterminate=batch.selected.size>0&&batch.selected.size<batch.entries.length;
  if(scroll){const table=modal.querySelector('#flash-sku-settings');table.scrollTop=scroll.top;table.scrollLeft=scroll.left;}
  refreshFlashSkuApply();
}
function applyFlashSkuBatch(reset=false){
  const batch=flashSkuBatch;
  if(!batch||batch.scope!==flashSale||!batch.selected.size||flashSkuEditorDisabled())return;
  flashSale.config=applyFlashSkuChanges(flashSale.config,batch.entries.filter(entry=>batch.selected.has(entry.key)),{
    mode:batch.mode,value:batch.price===''?undefined:normalizePromotionNumber(batch.price,{min:batch.mode==='discount'?1:0,max:batch.mode==='discount'?89:undefined,step:batch.mode==='discount'?1:0.01,precision:2}),limitTotal:batch.limit===''?undefined:normalizePromotionNumber(batch.limit,{min:0,max:999,precision:0}),
    reset,discount:flashSale.kind==='discounts',region:flashSale.context?.region});
  renderFlashSkuBatch();
  toast(reset?`已恢复 ${batch.selected.size} 个 SKU 的统一配置`:`已更新 ${batch.selected.size} 个 SKU`);
}
function renderFlashTask(task,open=false){
  if(task.scope===flashSale&&promotionView())renderFlashTaskShortcut(root.querySelector('[data-promotion-progress-host]'),task);
  if(task.autoRenew&&modal.open&&modal.querySelector('[data-flash-renew-progress]'))renderFlashRenewProgress(task);
  if(!task.autoRenew&&(task.running||!task.results.length)&&
    (open||modal.open&&modal.querySelector('[data-flash-task-progress]')))renderFlashProgressDrawer(task);
  if(task.running)return;
  const counts=summarizePromotionTask(task),records=promotionResultRecords(task);
  if(!task.results.length&&!task.discount)return;
  if(task.autoRenew)return;
  const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:decodeURIComponent(task.timeZone),year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const time=value=>clock.format(new Date(value*1000));
  const blocked=task.results.find(result=>result.status==='failed'&&(Number(result.code)===17003134||String(result.message).includes('无创建新活动的权限')));
  const interrupted=!!blocked;
  const title=task.discount?`商品折扣${flashTaskStatus(task,counts)[0]}：成功 ${counts.created}，失败 ${counts.failed}，待确认 ${counts.unknown}`:
    `${interrupted?'秒杀创建已全部中断':counts.unknown?(task.scope.pending?'创建结果待核对':'平台回执未确认'):'批量创建完成'}：成功 ${counts.created}${counts.skipped?`，跳过 ${counts.skipped}`:''}${counts.failed?`，失败 ${counts.failed}`:''}`;
  const resultRow=result=>`<tr><td>${esc(result.name)}<div>${esc(time(result.start))} — ${esc(time(result.end))}（${esc(task.timeZone)}）</div></td>
    <td>${esc(result.status==='created'?`已创建${result.id?` · ${result.id}`:''}`:result.message||'已停止后续请求')}
    ${result.recoveryMessage?`<div>${esc(result.recoveryMessage)}</div>`:''}${(result.details??[]).map(item=>`<div>${esc(item.id)} ${esc(item.message)}</div>`).join('')}</td></tr>`;
  const section=(group,title,row)=>group?.count?`<section class="dialog-section"><h3>${esc(title)}（${group.count}）</h3>${group.truncated?'<p class="muted">仅显示最近 50 条记录。</p>':''}
    <div class="table-wrap" tabindex="0" role="region" aria-label="${esc(title)}"><table><thead><tr><th>活动</th><th>结果</th></tr></thead><tbody>${group.records.map(row).join('')}</tbody></table></div></section>`:'';
  const excludedRow=item=>`<tr><td>${esc(item.name)}</td><td>已排除 ${esc(item.id)} · ${esc(item.type==='price'?'价格异常':'活动冲突')}：${esc(item.message)}</td></tr>`;
  const body=`${!task.discount&&counts.created?`<p role="status" class="dialog-summary">创建成功 ${counts.created} 个秒杀活动，请在 <a href="${esc(flashActivityUrl())}" target="_blank" rel="noopener">秒杀活动管理</a> 中查看</p>`:''}
    ${task.error?notice(task.error,'error'):''}${task.occupancyWarning?notice(task.occupancyWarning,'warning'):''}
    ${!task.discount&&blocked?`<div role="alert" class="notice error"><p>TikTok 返回：${esc(blocked.message)}（17003134）</p><p>店铺评分可能过低，官方要求店铺评分达标后才能创建新活动，可到秒杀活动列表页查看 TikTok 的具体说明</p><p>后续批次已全部停止，未再提交。前往 <a href="${esc(flashActivityUrl())}" target="_blank" rel="noopener">秒杀活动列表页</a> 了解更多</p></div>`:''}
    ${counts.unknown?notice('部分请求结果待确认，请先查看店铺活动，再决定是否重新创建，避免重复提交。','warning'):''}
    ${task.discount?section(records.created,'已创建活动',resultRow):''}${section(records.failed,'创建失败活动',resultRow)}${section(records.uncertain,'结果待确认活动',resultRow)}
    ${section(records.skipped,'整组商品已占用时段',resultRow)}
    ${section(records.priceExcluded,'价格异常商品已被自动排除',excludedRow)}${section(records.conflictExcluded,'商品因已参加其他促销活动被排除',excludedRow)}
    ${section(records.delayed,'批次因时段冲突已自动顺延',item=>`<tr><td>${esc(item.name)}</td><td><div>冲突后顺延 ${item.delayCount} 次</div>
      ${item.originalStart!==undefined?`<div>原时间：${esc(time(item.originalStart))} — ${esc(time(item.originalEnd))}</div>`:''}
      <div>实际时间：${esc(time(item.start))} — ${esc(time(item.end))}（${esc(task.timeZone)}）</div></td></tr>`)}`;
  renderFlashProgressDrawer(task,`<h3>${esc(title)}</h3>${body}`);
}
async function submitFlashPlan(){
  const plan=flashPlan;
  if(!plan||plan.scope!==flashSale||flashTask?.running)return;
  const prefix=modal.querySelector('#flash-title-prefix').value.trim();
  if(!prefix)throw new Error('请输入活动标题前缀');
  const key=groupSizeKey(plan.scope.kind),stored=await platform.readLocal([key]);
  if(flashPlan!==plan||plan.scope!==flashSale||flashTask?.running||!modal.open||!modal.querySelector('#flash-title-prefix'))return;
  const value=stored[key],size=Number.isInteger(value)&&value>=10&&value<=FLASH_MAX_GROUP_SIZE?value:plan.discount?DISCOUNT_GROUP_SIZE:FLASH_GROUP_SIZE;
  if(modal.querySelector('[data-flash-renew-after-create]')?.checked){
    const productScope=plan.renewProductScope,ids=productScope==='fixed'?plan.batches.flat().map(product=>product.product_id):[];
    const previous=flashSchedule?.scope===plan.scope?flashSchedule.state.autoRenew:null;
    const renewHours=previous?.renewHours??48,beforeHours=previous?.beforeHours??24;
    const error=validateFlashAutoRenew({hours:Number(plan.config.hours),renewHours,beforeHours,scope:productScope,ids,prefix});
    if(error)throw new Error(error);
    const skuOverrides=Object.fromEntries(ids.filter(id=>plan.config.skuOverrides?.[id]).map(id=>[id,plan.config.skuOverrides[id]]));
    plan.renewAfter={enabled:true,scope:productScope,ids,renewHours,beforeHours,
      excludedIds:productScope==='all'?[...plan.scope.excluded.keys()].slice(0,2000):[],
      excludedTypes:productScope==='all'?plan.scope.promotionTypes.filter(type=>type===11):[],
      config:{...plan.config,groupSize:value,hours:Number(plan.config.hours),titlePrefix:prefix,skuOverrides}};
  }
  await executeFlashPlan(plan,prefix,size);
}

async function executeFlashPlan(plan,prefix,size){
  const products=plan.batches.flat();plan.batches=[];
  for(let index=0;index<products.length;index+=size)plan.batches.push(products.slice(index,index+size));
  if(!plan.autoRenew){plan.scope.config.groupSize=size;plan.scope.config.titlePrefix=prefix;}
  const nameClock=new Intl.DateTimeFormat('sv-SE',{timeZone:decodeURIComponent(plan.expected.timeZone),year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const task={total:plan.batches.length,results:[],current:0,currentActivityName:'',running:true,stop:false,timeZone:plan.expected.timeZone,discount:plan.discount,
    scope:plan.scope,submitted:false,refresh:false,autoRenew:plan.autoRenew,products:products.length,log:plan.log};
  if(!plan.autoRenew){flashPlan=null;modal.close();}
  flashTask=task;notifyPanel();render();renderFlashTask(task);
  try{
    if(!plan.autoRenew)try{
      const preferences=await platform.savePromotionPreferences(plan.scope.kind,{...plan.config,titlePrefix:prefix,timezoneName:plan.expected.timeZone});
      saved[promotionPreferenceKey(plan.scope.kind)]=preferences;
    }catch(error){toast('活动配置保存失败：'+error.message);}
    if(task.stop||plan.scope!==flashSale)return;
    let timeline=plan.discount?null:createFlashSaleTimeline(plan.config,plan.expected.timeZone);
    let windows=[{slot:null,batches:plan.batches,excluded:[]}];
    if(timeline){
      const epoch=ctx.epoch;
      const slots=()=>{
        const now=Date.now()/1000;
        return Array.from({length:timeline.count},(_,index)=>flashSaleTimelineWindow(timeline,index,now));
      };
      let periods=slots(),occupancy=new Map(),warning='';
      task.currentActivityName='正在读取商品已有的秒杀时段…';renderFlashTask(task);
      try{
        ({occupancy,error:warning}=await loadFlashSaleOccupancy(periods[0].start,periods.at(-1).end,{
          pageSize:FLASH_PAGE_SIZE,shouldStop:()=>task.stop||plan.scope!==flashSale,
          readPage:(page,abnormalCheckPeriod)=>platform.readFlashSaleProducts(page,plan.expected,epoch,undefined,{abnormalCheckPeriod})
        }));
      }catch(error){if(error.scopeChanged)throw error;warning=error.message;}
      if(warning)task.occupancyWarning=`商品已有的秒杀时段未完整读取（${warning}），平台返回冲突时仍会去掉相应商品。`;
      if(plan.config.timeType==='hours'&&periods[0].start<Math.floor(Date.now()/1000)+120){
        timeline=createFlashSaleTimeline(plan.config,plan.expected.timeZone);periods=slots();
      }
      windows=planFlashSaleWindows(periods,products,size,occupancy);
      task.period=periods.length?{start:periods[0].start,end:periods.at(-1).end,count:periods.length}:null;
    }
    task.total=windows.reduce((total,item)=>total+Math.max(1,item.batches.length),0);
    let hasPreviousBatch=false;
    for(const [windowIndex,{slot:window,batches,excluded}] of windows.entries()){
      if(task.stop||plan.scope!==flashSale)return;
      if(!batches.length){
        task.current=task.results.length+1;
        task.results.push({...window,name:`活动 ${windowIndex+1}/${windows.length}`,status:'skipped',excluded,
          message:'这组商品这个时段都已参加其他活动，已跳过'});
        renderFlashTask(task);continue;
      }
      const queue=batches.map((products,index)=>({products,label:(plan.discount?'':`活动${windowIndex+1}/${windows.length}-`)+
        `批次${index+1}/${batches.length}`,depth:0,afterTransientFailure:false}));
      let pendingExclusions=excluded;
      while(queue.length){
        if(task.stop||plan.scope!==flashSale)return;
        if(hasPreviousBatch&&!await waitForNextPromotionBatch({local:plan.local,shouldStop:()=>task.stop||plan.scope!==flashSale}))return;
        hasPreviousBatch=true;
        const batch=queue.shift(),batchLabel=batch.label;
        if(batch.afterTransientFailure)await new Promise(resolve=>setTimeout(resolve,3000));
        if(task.stop||plan.scope!==flashSale)return;
        const slot=plan.discount?discountSchedule(plan.discountPeriod,plan.expected.timeZone)[0]:window;
        const name=`${prefix}-${nameClock.format(new Date(slot.start*1000)).slice(5)} (${batchLabel})${plan.discount?` - ${crypto.randomUUID().slice(0,5)}`:''}`;
        let result,lastRequest={name,start:slot.start,end:slot.end,products:batch.products,expected:plan.expected,kind:plan.scope.kind};
        task.currentAttempt=0;
        const create=options=>{
          lastRequest=plan.discount?options:{...options,name:appendFlashSaleNameSuffix(options.name,crypto.randomUUID().slice(0,5))};
          task.currentAttempt++;task.submitted=true;task.current=task.results.length+1;task.currentActivityName=lastRequest.name;
          if(plan.scope===flashSale)renderFlashTask(task);
          return platform.createFlashSaleBatch(lastRequest,ctx.epoch);
        };
        try{result=plan.discount?{name,start:slot.start,end:slot.end,...await create(lastRequest)}:await runFlashSaleBatch(lastRequest,plan.recovery,{
          create,
          shouldStop:()=>task.stop||plan.scope!==flashSale,
          afterTransientFailure:batch.afterTransientFailure,
          wait:()=>waitForNextPromotionBatch({local:plan.local,shouldStop:()=>task.stop||plan.scope!==flashSale})
        });}
        catch(error){result={...error.flashSaleRecovery,name:lastRequest.name,start:lastRequest.start,end:lastRequest.end,
          status:error.outcomeUnknown?'unknown':'failed',message:error.message,stop:true,
          ...(error.outcomeUnknown?{pending:{name:lastRequest.name,start:lastRequest.start,end:lastRequest.end}}:{})};}
        if(plan.scope!==flashSale)return;
        result.name=lastRequest.name;
        if(result.pending)plan.scope.pending=result.pending;
        const split=plan.discount?null:flashSaleSplitRetry(result,lastRequest.products,batch.depth);
        if(split){
          task.total+=split.groups.length-1;
          pendingExclusions=[...pendingExclusions,...(result.excluded??[])];
          queue.unshift(...split.groups.map((group,index)=>({products:group,depth:batch.depth+1,
            label:batchLabel+(split.groups.length>1?`-拆分${index+1}/${split.groups.length}`:''),afterTransientFailure:split.afterTransientFailure})));
          renderFlashTask(task);continue;
        }
        if(pendingExclusions.length){result.excluded=[...pendingExclusions,...(result.excluded??[])];pendingExclusions=[];}
        task.results.push(result);renderFlashTask(task);
        if(result.stop||result.status==='stopped')return;
      }
    }
  }catch(error){task.error=error.message;toast(error.message);}
  finally{
    task.running=false;
    task.refresh=plan.discount?task.submitted:task.results.some(result=>result.status==='created');
    if(flashTask===task&&plan.scope===flashSale){
      if(!plan.discount&&task.refresh){
        const periods=task.results.filter(result=>result.status==='created').map(({start,end})=>[start,end]);
        try{
          const view=await loadLocalFlashSchedule(plan.scope);
          if(view){
            const now=scheduleNow();
            await saveLocalFlashSchedule(view,previous=>({
              snapshot:mergeCreatedFlashPeriods(previous.snapshot,periods,now),
              ...(plan.renewAfter?{autoRenew:{...plan.renewAfter,lastAttemptAt:now,lastResult:'ok',lastMessage:'已开启，这次手动创建了第一轮'}}:{})
            }));
            try{await refreshLocalFlashSchedule(view,periods);}catch{/* The confirmed periods are already stored. */}
          }
        }catch(error){toast(error.message);}
      }else if(plan.renewAfter){
        toast('这次一个秒杀都没建成，自动续没有开启');
      }
      if(task.refresh){
        plan.scope.refreshBeforeCreate=true;
        if(plan.scope.fullShop)plan.scope.fullShop={...plan.scope.fullShop,refreshBeforeCreate:true};
      }
      render();renderFlashTask(task);
      if(task.refresh){
        task.refresh=false;
        if(!plan.autoRenew&&plan.scope.query?.categoryId)void loadFlashSale({reload:true,background:true});
        if(!plan.autoRenew){
          void loadFlashSale({reload:true});
        }
      }
    }
  }
  return task;
}
function canFilterChecks(){
  const lookup=checkLookup();
  return checkFiltered()||lookup.enabled&&state.products.some(product=>lookup.get(product));
}
function infringementFilters(page){
  const [statusLabel,proportionLabel]=page.infringementLabel;
  const enabled=canFilterChecks();
  return `<div class="actions" role="group" aria-label="${esc(statusLabel)}" aria-describedby="infringement-status">
    ${page.infringementOptions.map(item=>btn(item.label,'check-filter',`value="${esc(item.value)}" aria-pressed="${item.value===checkStatus}" ${enabled?'':'disabled'}`)).join('')}
    <label>${esc(proportionLabel)} <select data-tk-minimum aria-label="${esc(proportionLabel)}" ${enabled?'':'disabled'}>${page.infringementProportions.map(item=>option(item.value,item.label,checkMinimum)).join('')}</select></label>
    <span class="muted" id="infringement-status"><span ${enabled?'':'hidden'}>只筛选已有结果，未检测的商品不计为安全。</span>${ownChecksEnabled?'初筛结果保留 15 天。':'侵权检测待接入'}</span></div>`;
}
function updateCheckFilter(status,minimum){
  checkStatus=status;checkMinimum=minimum;
  for(const control of root.querySelectorAll('[data-action="check-filter"]'))control.setAttribute('aria-pressed',control.value===status);
  root.querySelector('[data-tk-filter-note]').textContent=checkFiltered()?'已筛选检测结果':'';
  applyProductFilters();
}
function checkRange(scope=tkCheckScope(rows(),state.selected,checkLookup())){
  return tkCheckScopeMarkup(scope,{loaded:state.products.length,total:state.total,loading:productListLoading});
}
async function readExistingChecks(targets){
  const snapshot=platform.infringementSnapshot?.();
  if(!snapshot?.pending?.size||typeof snapshot.queryReceipt!=='function')return;
  const outlet=modal.querySelector('[data-tk-check-progress]');
  const generation=scopeGeneration,serial=loadSerial,context=state.context,account=snapshot.account;
  const live=()=>outlet.isConnected&&modal.open&&state.view==='products'&&generation===scopeGeneration&&
    serial===loadSerial&&state.context===context&&platform.infringementSnapshot?.()===snapshot&&snapshot.account===account;
  const controller=new AbortController();
  const cancel=()=>controller.abort();
  const statuses={auth_expired:'登录已失效',auth_forbidden:'授权不可用',detection_disabled:'检测未开放',
    quota_exceeded:'检测额度不足',aborted:'已停止核对'};
  function paint(result,done=false){
    if(!live())return;
    if(!outlet.childElementCount){
      outlet.innerHTML=`<strong></strong>
        <progress class="dialog-export-progress" aria-label="核对已有检测任务"></progress>
        <p role="status"><span></span><span></span><span></span><span></span><span></span></p>
        <button type="button" data-tk-stop-read>停止</button>`;
      outlet.querySelector('button').addEventListener('click',cancel);
      outlet.hidden=false;
    }
    const {total,current,safe,hit,failed,pending,stopReason}=result;
    outlet.querySelector('strong').textContent=done?(statuses[stopReason]||(pending?'检测结果待确认':'已有任务核对完成')):'正在核对已有检测任务';
    const bar=outlet.querySelector('progress');
    bar.max=total;bar.value=current;
    const labels=[`已核对 ${current} / ${total} 件`,'安全 '+safe,'疑似违规 '+hit,'失败 '+failed,'待确认 '+pending];
    outlet.querySelectorAll('p span').forEach((el,i)=>el.textContent=labels[i]);
    if(done)outlet.querySelector('button').remove();
  }
  modal.addEventListener('close',cancel,{once:true});
  try{
    const result=await recoverTkChecks({snapshot,targets,context,live,signal:controller.signal,
      getProduct:id=>productById().get(id),onProgress:paint});
    if(result)paint(result,true);
    if(!live()||!result)outlet.hidden=true;
  }finally{
    modal.removeEventListener('close',cancel);
    if(outlet.isConnected&&modal.open&&state.view==='products')refreshProductMetricsView(true);
  }
}
function productCheckedTitle(product,title){
  const name=`<p class="product-title" title="${title}">${title}</p>`;
  const check=checkLookup().get(product);
  if(!check)return name;
  const {label,level,details,stamp}=tkCheckDisplay(check.result,Date.now(),check.own);
  const summary=[label,...details].join(' · ');
  const part=check.own&&!check.result.imageChecked?'仅标题 · ':check.result.titleVoided?'主图':
    level==='safe'&&check.result.titleChecked!==check.result.imageChecked?(check.result.titleChecked?'标题':'主图'):'';
  return `<div class="tk-checked-title">${name}
    <button type="button" class="tk-check-result" data-level="${level}" data-action="check-detail" data-id="${esc(product.id)}"
      aria-label="${esc(summary)}" title="${esc(summary)}">${part}${esc(label)}${stamp?`<small>${esc(stamp)} <span>检测</span></small>`:''}</button></div>`;
}
function showCheckDetail(id){
  const product=productById().get(id);
  const check=checkLookup().get(product);
  if(!check){toast('当前检测结果已失效，请重新核对。');refreshProductMetricsView(true);return;}
  const {label,details}=tkCheckDisplay(check.result,Date.now(),check.own);
  modal.innerHTML=dialogLayout('侵权检测结果',`<div class="tk-check-scope"><strong>${esc(label)}</strong>
    <p>${esc(product.title)}<br>ID ${esc(id)}</p>${details.map(line=>`<p>${esc(line)}</p>`).join('')}
    <p class="muted">${check.current?'本轮检测结果':'历史检测结果'}${check.own?' · 自用 AI 初筛，'+(!check.result.imageChecked?'仅检查了标题，':'')+'仅供人工复核':''}</p></div>`,{size:'compact'});
  modal.showModal();
}
function productSummary(){
  const loaded=state.products.length,total=state.total;
  const completion=total==null?'-':`${total>0?Math.min(100,Math.round(loaded/total*100)):100}%`;
  const withExposure=state.products.filter(product=>(metricNumber(product.gmvInfos?.stats?.impression_cnt)??0)>0).length;
  const partial=!productListLoading&&loaded>0&&loaded<total;
  const coverage=state.metricsLoaded?(loaded>0?Math.round(withExposure/loaded*100):0)+'%':'-';
  return `<section class="product-status"><div role="status"><h2>${checkingProductCount?'已显示缓存 · 正在核对数量':productListLoading?'商品加载中':partial?'部分商品数据':'商品数据'}</h2>
    <div class="product-status-values"><span>已读 / 总数 <b>${loaded}/${total??'-'}</b></span><span>读取进度 <b>${completion}</b></span></div>
    ${state.revalidationProgress?`<small>本轮内容核对 ${state.revalidationProgress.loaded}/${state.revalidationProgress.total} 条</small>`:''}
    ${total!==null&&loaded<total?'<small>筛选、统计和导出仅基于当前已读取商品</small>':''}
    ${productSnapshotAt||productCacheRevalidating?`<small>${productCacheRevalidating?(productListLoading?'缓存快照 · 正在读取或补齐商品内容':'缓存快照 · 部分内容尚未重新核对'):'最近读取'} ${productSnapshotAt?esc(new Date(productSnapshotAt).toLocaleTimeString()):'时间未记录'}</small>`:''}
    </div>${btn('重新加载','load-products',`data-force="${!partial}" aria-label="重新加载商品数据" ${productListLoading?'disabled':''}`)}</section>
    <section class="product-status"><div role="status"><h2>${productMetricsLoading?'GMV加载中':'GMV数据'}</h2>
    <div class="product-status-values"><span>已读商品 <b>${loaded}</b></span><span>有曝光的商品 <b>${state.metricsLoaded?withExposure:'-'}</b></span><span>曝光覆盖率 <b>${coverage}</b></span></div>${state.metricsProgress?`<small>全店指标 ${state.metricsProgress.loaded}/${state.metricsProgress.total} 页${state.metricsLoaded?'':' · 未读取的指标暂留空'}</small>`:''}</div>
    ${btn('重新加载','reload-product-metrics',`aria-label="重新加载 GMV 数据" ${productMetricsLoading||!state.context?'disabled':''}`)}</section>`;
}
function productErrorNotice(){
  return state.error?'<div class="retry-notice" role="alert">'+notice(state.error,'error')+(ctx.canReadProducts?btn('重试','load-products'):'')+'</div>':'';
}
function productPendingNotice(){
  return nativeEditorPending?notice('商品更新结果待确认，请先在商家后台核对。')+btn('已在商家后台核对','ack-native-editor'):'';
}
function refreshProductFilterActions(){
  const counts=productFilterCounts();
  for(const badge of root.querySelectorAll('.product-filter-toggle [data-filter-count]')){
    const count=counts[badge.dataset.filterCount];
    badge.textContent=count?`已用 ${count} 项`:'';
  }
  const search=root.querySelector('#product-filters [type="submit"]');
  if(search)search.disabled=state.loading;
  const reset=root.querySelector('#product-filters [data-action="reset-filter"]');
  if(reset)reset.disabled=false;
  const apply=root.querySelector('#exposure-filters [type="submit"]');
  if(apply)apply.disabled=state.loading;
}
function productPagination(count,selected){
  const loaded=count;count=productDisplayCount(count);
  const totalPages=Math.max(1,Math.ceil(count/state.pageSize));
  const selectionLabel=selected.hidden?`筛选结果 ${count} 条 · 已选 ${state.selected.size} 项（含隐藏 ${selected.hidden} 项）`:`已选 ${state.selected.size} 项 · 共 ${count} 条`;
  return `<span class="select-count">${selectionLabel}</span>${loaded<count?`<small>当前已读取 ${state.products.length} 条${sourcePageView()?'，可优先跳转目标页':'，筛选仅作用于已读商品'}</small>`:''}
    <div class="page-steps">${btn('上一页','previous',state.page<=1?'disabled':'')}
    ${numberedPages(state.page,totalPages,'jump-product-page',false)}${btn('下一页','next',state.page>=totalPages?'disabled':'')}</div>
    <select data-page-size aria-label="每页商品数量">${productPageSizes.map(size=>option(size,size+' 条/页',state.pageSize)).join('')}</select>`;
}
function setProductPage(page,{clearSelection=true}={}){
  state.page=Math.max(1,Math.min(page,Math.max(1,Math.ceil(productDisplayCount()/state.pageSize))));
  if(clearSelection)state.selected.clear();
  const table=root.querySelector('.product-table-wrap');
  if(table)table.scrollTop=0;
  render();
  if(sourcePageView())productPageLoader?.prioritize(state.page,state.pageSize);
  if(productMetricsLoading)prioritizeVisibleProductMetrics();
}
function productTableFocus(table){
  const focused=document.activeElement;
  return table.contains(focused)&&focused.closest('tbody')?
    {select:focused.dataset.select,id:focused.dataset.id,action:focused.dataset.action}:null;
}
function restoreProductTableFocus(table,key){
  if(!key)return;
  const control=[...table.querySelectorAll('tbody button,tbody input')].find(node=>key.select!==undefined?
    node.dataset.select===key.select:key.id!==undefined&&node.dataset.id===key.id&&node.dataset.action===key.action);
  (control||table).focus({preventScroll:true});
}
function refreshProductMetricsView(listChanged=false){
  if(productPointerDown){scheduleProductPaint(listChanged);return;}
  if(state.view!=='products'||state.titleProduct)return;
  const error=root.querySelector('[data-product-error]');
  if(error&&error.dataset.message!==(state.error||'')){error.dataset.message=state.error||'';error.innerHTML=productErrorNotice();}
  const pending=root.querySelector('[data-product-pending]');
  if(pending&&pending.hasAttribute('data-pending')!==!!nativeEditorPending){pending.toggleAttribute('data-pending',!!nativeEditorPending);pending.innerHTML=productPendingNotice();}
  const status=root.querySelector('[data-product-summary]');
  if(status)status.innerHTML=productSummary();
  const warnings=root.querySelector('[data-product-warnings]');
  if(warnings)warnings.innerHTML=state.warnings.map(value=>notice(value)).join('');
  const duplicateCount=root.querySelector('[data-product-duplicate-count]');
  if(duplicateCount)duplicateCount.textContent=`重复商品 ${productDuplicateCount()} 件`;
  const scope=root.querySelector('#tk-product-export-scope'),selected=productSelectionScope();
  if(scope)scope.textContent=productExportScope(selected);
  const selection=root.querySelector('.tk-product-selection');
  if(selection){
    if(state.selected.size){
      selection.querySelector('strong').textContent=`已选 ${state.selected.size} 件`;
      const message=selection.querySelector('#tk-product-write-scope'),warning=productSelectionWarning(selected);
      if(message.textContent!==warning)message.textContent=warning;
    }else selection.remove();
  }
  refreshProductFilterActions();
  const checkNote=root.querySelector('#infringement-status span');
  if(checkNote&&listChanged){
    const enabled=canFilterChecks();
    checkNote.hidden=!enabled;
    for(const control of root.querySelectorAll('[data-action="check-filter"],[data-tk-minimum]'))control.disabled=!enabled;
  }
  if(modal.open&&trafficFilter)refreshTrafficPreview();
  const range=modal.open&&modal.querySelector('[data-tk-check-range]');
  if(range)range.innerHTML=checkRange();
  for(const control of root.querySelectorAll('[data-action="download-product-batch"],[data-action="open-image"]')){
    control.disabled=!state.context||productListLoading;
  }
  for(const control of root.querySelectorAll('[data-action="export"],[data-action="optimize-selected"]')){
    control.disabled=!state.products.length;
  }
  for(const control of root.querySelectorAll('[data-action="write-selected"]'))control.disabled=!!productWriteDisabled();
  const table=root.querySelector('.product-table-wrap');
  if(!table)return;
  if(!listChanged&&!state.filters.exposure.length&&!state.selectedMetrics.includes(state.sort.key)){
    const byId=productById();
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
  const focusKey=productTableFocus(table);
  // Refresh rows and metric-based sort/filter without resetting any open search fields.
  const template=document.createElement('template');
  const filtered=rows();
  state.page=Math.max(1,Math.min(state.page,Math.max(1,Math.ceil(productDisplayCount(filtered.length)/state.pageSize))));
  const pageProducts=productPage(filtered);
  template.innerHTML=productTable(pageProducts,table.scrollTop);
  root.querySelector('[data-product-pagination]').innerHTML=productPagination(filtered.length,selected);
  table.querySelector('tbody').replaceWith(template.content.querySelector('tbody'));
  const grid=table.querySelector('.product-table'),nextGrid=template.content.querySelector('.product-table');
  grid.classList.toggle('virtual-products',nextGrid.classList.contains('virtual-products'));
  grid.setAttribute('aria-rowcount',nextGrid.getAttribute('aria-rowcount'));
  applyProductGeometry(grid);
  const master=table.querySelector('[data-select-all]'),nextMaster=template.content.querySelector('[data-select-all]');
  master.checked=nextMaster.checked;master.disabled=nextMaster.disabled;
  master.indeterminate=!master.checked&&pageProducts.some(product=>state.selected.has(product.id));
  restoreProductTableFocus(table,focusKey);
}
function sortButton(label,key){return '<button data-sort="'+esc(key)+'">'+esc(label)+(state.sort.key===key?(state.sort.direction==='asc'?' ↑':' ↓'):'')+'</button>';}
function productWindowStart(count,scrollTop){
  const rowHeight=mobileProducts.matches?productTouchRowHeight:productRowHeight;
  return Math.min(Math.max(0,count-productWindowSize),Math.max(0,Math.floor(scrollTop/rowHeight)-5));
}
function productMetricColumnUnits(key){
  // Keep the source label and sort arrow on one line, including the longer optional metrics.
  return Math.max(84,Array.from(metricLabel(key)).length*12+36);
}
function applyProductGeometry(table){
  table.style.setProperty('--metric-total-units',state.selectedMetrics.reduce((sum,key)=>sum+productMetricColumnUnits(key),0));
  table.style.setProperty('--row-height',productRowHeight+'px');
  table.style.setProperty('--touch-row-height',productTouchRowHeight+'px');
  const master=table.querySelector('[data-select-all]'),page=productPage();
  if(master){const selected=page.filter(product=>state.selected.has(product.id)).length;master.indeterminate=selected>0&&selected<page.length;}
  for(const cell of table.querySelectorAll('[data-product-spacer-rows]')){
    cell.style.height=`calc(${cell.dataset.productSpacerRows} * var(--product-row-height))`;
  }
}
function renderProductWindow({products,start}){
  const end=Math.min(products.length,start+productWindowSize);
  const spacer=count=>count?`<tr class="product-virtual-spacer" aria-hidden="true"><td colspan="${5+state.selectedMetrics.length}" data-product-spacer-rows="${count}"></td></tr>`:'';
  return spacer(start)+products.slice(start,end).map((product,index)=>productRow(product,start+index+2)).join('')+spacer(products.length-end);
}
function refreshProductWindow(view,table){
  if(view!==productTableWindow||!table.isConnected)return;
  const start=productWindowStart(view.products.length,table.scrollTop);
  if(start===view.start)return;
  const focusKey=productTableFocus(table);
  view.start=start;
  table.querySelector('tbody').innerHTML=renderProductWindow(view);
  applyProductGeometry(table.querySelector('.product-table'));
  restoreProductTableFocus(table,focusKey);
}
root.addEventListener('scroll',event=>{
  const table=event.target,view=productTableWindow;
  if(!view||!table.classList?.contains('product-table-wrap')||productScrollFrame)return;
  productScrollFrame=requestAnimationFrame(()=>{
    productScrollFrame=0;
    refreshProductWindow(view,table);
  });
},true);
root.addEventListener('pointerdown',()=>{productPointerDown=true;productPaint.setBlocked(true);},true);
const releaseProductPointer=()=>{if(!productPointerDown)return;productPointerDown=false;setTimeout(()=>productPaint.setBlocked(false),0);};
window.addEventListener('pointerup',releaseProductPointer,true);window.addEventListener('pointercancel',releaseProductPointer,true);
mobileProducts.addEventListener('change',()=>{
  const table=root.querySelector('.product-table-wrap');
  if(productTableWindow&&table)refreshProductWindow(productTableWindow,table);
});
function productTable(products,scrollTop=scrollPositions.get('products')?.tableTop??0) {
  const metricColumns=state.selectedMetrics;
  const allSelected=products.length>0&&products.every(product=>state.selected.has(product.id));
  const {basic,exposure}=productFilterCounts();
  const empty=sourcePageView()&&productDataset.window(state.page,state.pageSize).missing.length?'正在优先读取第 '+state.page+' 页…':
    state.loading?'加载中…':!state.loadedAt?'尚未读取店铺商品':basic||exposure||checkFiltered()?'没有符合条件的商品，请调整或重置筛选。':'暂无数据';
  productTableWindow=products.length>productWindowSize?{products,start:productWindowStart(products.length,scrollTop)}:null;
  const visible=productTableWindow?renderProductWindow(productTableWindow):products.map((product,index)=>productRow(product,index+2)).join('');
  return `<div class="table-wrap product-table-wrap" tabindex="0" role="region" aria-label="商品列表">
    <table class="product-table${productTableWindow?' virtual-products':''}" aria-rowcount="${products.length+1}">
      <colgroup>
        <col class="col-select"><col><col class="col-price"><col class="col-stock">
        ${metricColumns.map(key=>`<col class="col-metric" style="--metric-column-units:${productMetricColumnUnits(key)}">`).join('')}
        <col class="col-actions">
      </colgroup>
      <thead><tr>
        <th scope="col" class="cell-select"><input type="checkbox" data-select-all aria-label="选择本页商品" title="全选或取消选择本页商品" ${allSelected?'checked':''} ${products.length?'':'disabled'}></th>
        <th scope="col" class="cell-product">${sortButton('商品信息','product')}</th>
        <th scope="col">价格/促销价</th>
        <th scope="col" class="numeric">${sortButton('库存','stock')}</th>
        ${metricColumns.map(key=>`<th scope="col" class="numeric metric-data">${sortButton(metricLabel(key),key)}</th>`).join('')}
        <th scope="col">操作</th>
      </tr></thead>
      <tbody>${products.length?visible:`<tr><td colspan="${5+metricColumns.length}" class="empty"><span class="empty-message">${esc(empty)}</span></td></tr>`}</tbody>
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
function productImagePreview(image){
  return `<button type="button" class="product-image-preview" data-action="preview-product-image" data-image="${esc(image)}" aria-label="预览商品图片"><img src="${esc(image)}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`;
}
function showImagePreview(value){
  const image=/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/.test(value??'')?value:safeUrl(value);
  if(!image)return;
  modal.innerHTML=dialogLayout('图片预览',`<img class="studio-result-preview" src="${esc(clearProductImage(image))}" alt="商品图片" referrerpolicy="no-referrer">`);
  if(!modal.open)modal.showModal();
}
function productDateCell(field,label,value){
  if(!value)return '';
  const [stamp,age]=value.split('｜');
  const [day,time]=stamp.split(' ');
  return `<span data-product-date="${field}" title="${esc(value)}">${label}：${esc(day)}<span class="tk-time"> ${esc(time)}</span><span class="tk-age">｜${esc(age)}</span></span>`;
}
function productRow(product,rowIndex) {
  const image=safeUrl(product.image);
  const title=esc(product.title);
  const productId=esc(product.id);
  const published=dateLabel(product.create_time);
  const modified=dateLabel(product.update_time);
  return `<tr class="product-data-row" aria-rowindex="${rowIndex}">
    <td class="cell-select"><input type="checkbox" data-select="${productId}" aria-label="选择商品 ${productId}" ${state.selected.has(product.id)?'checked':''}></td>
    <td class="cell-product">
      <div class="product-info">
        ${image?domesticThumbnail(product.image,product.title,productImagePreview(image),esc):''}
        <div class="product-details">
          ${productCheckedTitle(product,title)}
          <div class="product-meta">${product.categoryName?`<small class="product-category" title="${esc(product.categoryName)}">${esc(product.categoryName)}</small>`:''}
          <small class="product-id">ID: ${productId}</small>
          ${optimizedTitleIds.has(product.id)?'<span class="pill">已优化</span>':''}</div>
      <div class="product-dates">
        ${productDateCell('published','上架',published)}
        ${productDateCell('modified','修改',modified)}
        ${published||modified?'':'<span>-</span>'}
      </div>
        </div>
      </div>
    </td>
    <td><div class="product-price">
      <span class="price-regular">${esc(product.price||'-')}</span>
      ${product.promotionPrice?`<span class="pill">促销价：${esc(product.promotionPrice)}</span>`:''}
      ${product.discount_ratio?`<small>${esc(product.discount_ratio)}</small>`:''}
      ${product.display_promotion?`<small>${esc(product.display_promotion)}</small>`:''}
    </div></td>
    <td class="numeric"><span class="stock-value ${product.stock==null?'':Number(product.stock)>0?'stock-positive':'stock-low'}">${esc(product.stock??'—')}</span></td>
    ${state.selectedMetrics.map(key=>`<td class="numeric cell-metric"><span class="metric-value" data-metric-tone="${esc(metricTone(key))}">${esc(formatMetric(product.gmvInfos?.stats?.[key],metricLabel(key)))}</span></td>`).join('')}
    <td><div class="row-actions">${btn('优化激活','optimize','data-id="'+productId+'"')}
      ${btn('下载图片','download-image','data-id="'+productId+'"')}
      ${btn('AI换图','row-image','data-id="'+productId+'"')}
      ${btn('下架商品','write-product',`data-kind="deactivate" data-id="${productId}" ${productWriteDisabled()}`)}
      ${btn('删除商品','write-product',`data-kind="delete" data-id="${productId}" ${productWriteDisabled()}`)}
      <button type="button" disabled title="视频生成服务待接入">AI视频</button>
    </div></td>
  </tr>`;
}
function metricTone(key){
  if(/cnt|order/.test(key))return 'count';
  if(/gmv|sale/.test(key))return 'money';
  if(/ctr|cvr/.test(key))return 'rate';
  return 'traffic';
}
function productDateField(name,label,value,pickerLabel){
  return `<div class="product-date-control">
    <input type="date" name="${name}" aria-label="${label}" value="${esc(value)}">
    <button type="button" data-action="open-product-date" data-date-field="${name}" aria-label="${pickerLabel}" aria-haspopup="dialog" aria-controls="product-date-picker" aria-expanded="false"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" aria-hidden="true"><rect x="2.5" y="4" width="11" height="10" rx="1.5"/><path d="M5 2v4m6-4v4M3 7h10"/></svg></button>
  </div>`;
}
function productFilters(){
  const shortcuts=[7,15,30].map(days=>btn('近'+days+'天','product-date-shortcut',`data-days="${days}"`)).join('');
  const duplicateCount=productDuplicateCount();
  const draft={...state.filters,dateStart:dateRange[0],dateEnd:dateRange[1],...productSearchDraft};
  return `<form id="product-filters" class="filter">
    <div class="product-filter-layout">
      <div class="product-filter-fields">
        <label class="field"><span>商品名称 / 商品 ID</span><input type="search" name="keyword" placeholder="请输入商品名称 / 商品 ID" value="${esc(draft.keyword)}"></label>
        <div class="field"><span>商品类目</span><div data-product-category-picker>${productCategoryPicker()}</div></div>
        <label class="field"><span>上架超过</span><span class="product-filter-number"><input name="days" type="number" min="0" step="any" value="${esc(draft.days)}"><span>天</span></span></label>
        <label class="field"><span>修改超过</span><span class="product-filter-number"><input name="updateDays" type="number" min="0" step="any" value="${esc(draft.updateDays)}"><span>天</span></span></label>
      </div>
      <div class="product-filter-controls">
        <div class="product-filter-dates">
          <fieldset class="product-date-range"><legend>曝光数据时间</legend><div class="product-date-pair">
            ${productDateField('dateStart','曝光开始日期',draft.dateStart,'选择曝光开始日期')}
            <span aria-hidden="true">至</span>
            ${productDateField('dateEnd','曝光结束日期',draft.dateEnd,'选择曝光结束日期')}
          </div></fieldset>
          <div class="product-filter-shortcuts">${shortcuts}</div>
        </div>
        <div class="filter-actions product-filter-actions">
          <div class="actions"><label class="check"><input name="duplicateTitleOnly" type="checkbox" ${state.filters.duplicateTitleOnly?'checked':''}>筛选重复商品</label>
            <span class="muted" data-product-duplicate-count>重复商品 ${duplicateCount} 件</span></div>
          <div class="actions"><button type="submit" class="primary">搜索</button>${btn('重置','reset-filter')}</div>
        </div>
      </div>
    </div>
    <div id="product-date-picker" popover="manual" class="product-control-popup product-date-popup" role="dialog" aria-label="曝光数据日期"></div>
    </form>`;
}
function captureProductFilterDraft(input){
  const form=input.form;
  if(form?.id==='product-filters')productSearchDraft=Object.fromEntries(['keyword','days','updateDays','dateStart','dateEnd'].map(name=>[name,form.elements.namedItem(name).value]));
  if(form?.id==='exposure-filters')productExposureDraft=Object.fromEntries(exposureOptions().map(field=>{const key=field.key||field.field;return [key,{key,operator:form.elements.namedItem('op:'+key).value,value:form.elements.namedItem('val:'+key).value}];}));
}
function productDuplicateCount(){
  return countDuplicateProducts(filterProducts(state.products,{...state.filters,duplicateTitleOnly:false}));
}
function productCategoryPicker(){
  return `<button type="button" data-action="choose-product-categories" class="product-filter-trigger" aria-controls="product-category-options" aria-expanded="false" ${ctx.canReadProducts?'':'disabled'}><span data-product-category-label>选择类目</span><span data-product-category-count hidden></span></button>
    <button type="button" data-action="remove-product-category" aria-label="移除当前类目" hidden>×</button>
    <button type="button" data-action="clear-product-categories" aria-label="清空商品类目" hidden>×</button>
    <div id="product-category-options" popover="manual" class="product-control-popup product-category-popup" role="group" aria-label="商品类目选项"></div>`;
}
function placeControlPopup(trigger,popup,minWidth,maxWidth=Infinity){
  const rect=trigger.getBoundingClientRect();
  const width=Math.min(Math.max(rect.width,minWidth),maxWidth,innerWidth-16);
  popup.style.width=`${width}px`;
  popup.style.left=`${Math.max(8,Math.min(rect.left,innerWidth-width-8))}px`;
  const height=popup.offsetHeight;
  popup.style.top=`${Math.max(8,rect.bottom+4+height<=innerHeight-8?rect.bottom+4:rect.top-height-4)}px`;
}
function positionProductFilterPopup(){
  const {trigger,popup,minWidth,maxWidth}=productFilterPopup;
  placeControlPopup(trigger,popup,minWidth,maxWidth);
}
function openProductFilterPopup(trigger,popup,minWidth,maxWidth){
  closeProductFilterPopup();
  productFilterPopup={trigger,popup,minWidth,maxWidth};
  popup.showPopover();
  positionProductFilterPopup();
  trigger.setAttribute('aria-expanded','true');
}
function closeProductFilterPopup(restoreFocus=false){
  if(!productFilterPopup)return;
  const {trigger,popup}=productFilterPopup;
  productFilterPopup=null;
  if(popup.matches(':popover-open'))popup.hidePopover();
  trigger.setAttribute('aria-expanded','false');
  if(restoreFocus)trigger.focus({preventScroll:true});
}

function productDateKey(date){
  return [date.getFullYear(),date.getMonth()+1,date.getDate()].map(part=>String(part).padStart(2,'0')).join('-');
}
function paintProductCalendar(){
  const {trigger,popup,month}=productFilterPopup;
  const year=month.getFullYear(),index=month.getMonth();
  const selected=trigger.form.elements.namedItem(trigger.dataset.dateField).value,today=productDateKey(new Date());
  const leading=(month.getDay()+6)%7,total=new Date(year,index+1,0).getDate();
  const days=Array.from({length:total},(_,offset)=>{
    const day=offset+1,value=productDateKey(new Date(year,index,day));
    return `<button type="button" data-action="pick-product-date" value="${value}" aria-label="${value}" aria-pressed="${value===selected}" ${value===today?'aria-current="date"':''}>${day}</button>`;
  }).join('');
  popup.innerHTML=`<div class="product-calendar-heading">${btn('‹','product-calendar-month','data-offset="-1" aria-label="上个月"')}<strong aria-live="polite">${year}年${index+1}月</strong>${btn('›','product-calendar-month','data-offset="1" aria-label="下个月"')}</div>
    <div class="product-calendar-grid">${[...'一二三四五六日'].map(label=>`<span>${label}</span>`).join('')}${'<span></span>'.repeat(leading)}${days}</div>`;
  positionProductFilterPopup();
}
function openProductCalendar(trigger,popup){
  const value=trigger.form.elements.namedItem(trigger.dataset.dateField).value;
  const date=value?new Date(`${value}T12:00:00`):new Date();
  openProductFilterPopup(trigger,popup,252);
  productFilterPopup.month=new Date(date.getFullYear(),date.getMonth(),1);
  paintProductCalendar();
  (popup.querySelector('[aria-pressed="true"],[aria-current="date"]')||popup.querySelector('[data-action="pick-product-date"]')).focus({preventScroll:true});
}
function refreshProductCategoryPicker(){
  const picker=root.querySelector('[data-product-category-picker]');
  if(!picker)return;
  const byId=new Map(productCategories.map(item=>[item.id,item.label]));
  const names=productCategorySelection.map(selection=>byId.get(String(selection.cate_id))).filter(Boolean);
  const label=picker.querySelector('[data-product-category-label]'),count=picker.querySelector('[data-product-category-count]');
  label.textContent=names[0]||'选择类目';
  label.title=names.join('、');
  label.parentElement.setAttribute('aria-label',label.textContent);
  count.hidden=names.length<2;
  count.textContent=names.length>1?`+${names.length-1}`:'';
  picker.querySelector('[data-action="remove-product-category"]').hidden=names.length<2;
  picker.querySelector('[data-action="clear-product-categories"]').hidden=!names.length;
  const checkboxes=picker.querySelectorAll('[data-product-category]');
  if(!checkboxes.length)return;
  const marks=opportunityCategorySelection(productCategories,productCategorySelection);
  for(const input of checkboxes){
    input.checked=marks.get(input.dataset.productCategory)==='checked';
    input.indeterminate=marks.get(input.dataset.productCategory)==='partial';
  }
}
function productCategoryBranch(parent){
  return (productCategoryChildren.get(parent)||[]).map(item=>{
    const name=esc(item.name?.trim()||item.label);
    const input=`<input type="checkbox" data-product-category="${esc(item.id)}" aria-label="${name}">`;
    const row=`${input}<span class="product-category-name">${name}</span>`;
    return productCategoryChildren.has(item.id)?`<details data-category-parent="${esc(item.id)}"><summary class="product-category-row">${row}</summary><div></div></details>`:`<label class="product-category-row">${row}</label>`;
  }).join('');
}
async function readProductCategories(){
  if(productCategories.length)return productCategories;
  const generation=scopeGeneration;
  const request=productCategoryRequest??=platform.readOpportunities({...productReadOptions(),categories:true}).then(response=>{
    if(generation!==scopeGeneration)return [];
    if(!Array.isArray(response.categories))throw new Error('商品类目返回格式错误');
    const categories=normalizeProductCategories(response.categories),children=new Map();
    for(const item of categories){
      const parent=item.path.at(-2);
      if(!children.has(parent))children.set(parent,[]);
      children.get(parent).push(item);
    }
    productCategoryChildren=children;
    productCategories=categories;
    return productCategories;
  });
  try{return await request;}finally{if(productCategoryRequest===request)productCategoryRequest=null;}
}
async function chooseProductCategories(trigger,popup){
  const generation=scopeGeneration;
  if(!productCategories.length)popup.textContent='正在读取类目…';
  openProductFilterPopup(trigger,popup,280,360);
  try{
    await readProductCategories();
    if(generation!==scopeGeneration||popup!==productFilterPopup?.popup||!popup.matches(':popover-open'))return;
    if(!popup.querySelector('[data-product-category]'))popup.innerHTML=productCategoryBranch()||'<p>暂无类目</p>';
    refreshProductCategoryPicker();
  }catch(error){
    if(generation!==scopeGeneration)return;
    if(error.scopeChanged){invalidateContext(ctx.epoch);return;}
    if(popup===productFilterPopup?.popup)popup.textContent=error.message;
  }
  if(popup===productFilterPopup?.popup)positionProductFilterPopup();
}
function exposureOptions(){
  const page=ui.pages.products||{};return page.exposureFields||page.exposure?.fields||[];
}
const exposureOperators=[['gt','大于'],['lt','小于'],['eq','等于']];
const exposureOperatorLabel=operator=>exposureOperators.find(([value])=>value===operator)?.[1]||'小于';
function updateExposureOperator(trigger,value){
  trigger.form.elements.namedItem('op:'+trigger.dataset.exposureKey).value=value;
  trigger.firstElementChild.textContent=exposureOperatorLabel(value);
}
function exposureFilters(){
  const rows={basic:[],card:[],video:[]};
  for(const field of exposureOptions()){
    const fieldKey=field.key||field.field,key=esc(fieldKey),label=esc(field.label);
    const current=productExposureDraft?.[fieldKey]||state.filters.exposure.find(item=>item.key===fieldKey)||{operator:'lt',value:''};
    const group=fieldKey.startsWith('card')?'card':fieldKey.startsWith('video')?'video':'basic';
    const unit=field.unit?`<span id="exposure-unit-${key}">${esc(field.unit)}</span>`:'';
    rows[group].push(`<div class="exposure-row"><label for="exposure-value-${key}">${label}</label>
      <input type="hidden" name="op:${key}" value="${esc(current.operator)}">
      <button type="button" class="product-filter-trigger" role="combobox" aria-label="${label}运算符" aria-expanded="false" aria-controls="product-exposure-operators" data-action="open-exposure-operators" data-exposure-key="${key}"><span>${exposureOperatorLabel(current.operator)}</span></button>
      <div class="exposure-value"><input id="exposure-value-${key}" ${unit?`aria-describedby="exposure-unit-${key}"`:''} name="val:${key}" type="number" step="any" placeholder="不限" value="${esc(current.value)}">${unit}</div></div>`);
  }
  const groups=[['basic','基础指标'],['card','商品卡'],['video','视频指标']].map(([key,title])=>`
    <section class="exposure-group" aria-labelledby="exposure-group-${key}">
      <h3 id="exposure-group-${key}">${title}</h3>${rows[key].join('')}
    </section>`).join('');
  return `<form id="exposure-filters" class="filter">
    <div class="exposure-heading"><h2>曝光筛选</h2><span class="muted">只填需要的指标，再点「应用筛选」</span>
      <div class="actions"><button type="submit" class="primary">应用筛选</button>${btn('重置','reset-exposure')}</div>
    </div><div class="exposure-groups">${groups}</div>
    <div id="product-exposure-operators" popover="manual" class="product-control-popup" role="listbox" aria-label="曝光筛选运算符">${exposureOperators.map(([value,label])=>`<button type="button" role="option" data-action="pick-exposure-operator" value="${value}">${label}</button>`).join('')}</div></form>`;
}
function applyProductFilters(){
  state.page=1;
  const table=root.querySelector('.product-table-wrap');
  if(table)table.scrollTop=0;
  refreshProductMetricsView(true);
}
function originalPage(){
  const page=headings();
  const pending=renderPendingPage(page,{esc,btn,fields:renderOriginalFields,onOpenImageStudio:true});
  if(pending!==null)return pending;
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
  const page=headings();
  return `<div class="settings-block settings-workspace">
    <nav class="settings-index" aria-label="插件配置分区">
      <a href="#xg-appearance-title">外观设置</a>
      <a href="#settings-base">基础设置</a>
      <a href="#settings-models">AI 模型</a>
      <a href="#settings-tools">页面工具</a>
      <a href="#settings-cache">清除缓存</a>
    </nav>
    ${appearanceSettings()}
    ${productFetchSettings()}
    ${aiSettings()}
    <section class="surface settings-card settings-page-tools" aria-labelledby="settings-tools">
      <header class="settings-card-head"><h2 id="settings-tools">页面按钮控制</h2><span>立即生效</span></header>
      <div class="settings-card-body">
        <p class="hint">选择要在对应页面显示的浮窗和工具条。</p>
        <div class="settings-switch-grid">${(page.controls||[]).map(control=>`<label class="settings-row"><span>${esc(control.label)}</span>
          <input type="checkbox" data-page-tool="${esc(control.key)}" ${state.pageTools?.[control.key]!==false?'checked':''}></label>`).join('')}</div>
        ${platform.isExtension&&!currentErpDrawer()?'<div data-ops-settings></div>':''}
      </div>
    </section>
    ${cacheSettings(page)}
  </div>`;
}
function openAiSettings(remember=false){
  state.view='settings';
  if(remember)void persistPreferences();
  render();
  jumpToSettingsSection(root.querySelector('.settings-ai'));
}
function jumpToSettingsSection(section){
  section.focus({preventScroll:true});
  section.scrollIntoView({block:'start'});
}
// Navigate within the same mounted forms. Neither a jump nor a scroll commits a draft.
function mountSettingsNavigation(main){
  const index=main.querySelector('.settings-index'),heading=main.querySelector('.heading');
  const links=[...index.querySelectorAll('a')];
  const sections=links.map(link=>main.querySelector(link.hash).closest('.settings-card'));
  let current;
  function mark(link){
    if(link===current)return;
    current?.removeAttribute('aria-current');
    current=link;
    link.setAttribute('aria-current','location');
  }
  function track(){
    const top=index.getBoundingClientRect().bottom+16;
    const last=main.scrollTop>0&&main.scrollTop+main.clientHeight>=main.scrollHeight-1;
    if(last&&current&&sections[links.indexOf(current)].contains(document.activeElement))return;
    const active=last?links.length-1:sections.findLastIndex(section=>section.getBoundingClientRect().top<=top);
    mark(links[Math.max(0,active)]);
  }
  function measure(){
    if(!main.isConnected)return;
    const fixed=getComputedStyle(heading).position==='sticky'?heading.offsetHeight:0;
    main.style.setProperty('--settings-heading',fixed+'px');
    main.style.setProperty('--settings-index',index.offsetHeight+'px');
    track();
  }
  const resize=new ResizeObserver(measure);
  resize.observe(heading);
  resize.observe(index);
  measure();
  main.addEventListener('scroll',track,{passive:true});
  links.forEach((link,i)=>{
    const section=sections[i];
    section.tabIndex=-1;
    link.addEventListener('click',event=>{
      event.preventDefault();
      jumpToSettingsSection(section);
    });
    section.addEventListener('focusin',()=>mark(link));
  });
}
function aiSettings(){
  const s=settingsDraft?.settings??state.settings,key=settingsDraft?.key??state.apiKey;
  return `<section class="surface settings-card settings-ai" aria-labelledby="settings-models">
    <header class="settings-card-head"><h2 id="settings-models">AI 服务配置</h2><span>保存后生效</span></header>
    <div class="settings-card-body">
      <p class="hint">使用你自己的服务地址和 Key。Key 仅保留在本次浏览器会话，保存配置不会发送生成请求。</p>
      <form id="ai-settings">
        <div class="fields">
          <label class="field">服务商<select name="preset" id="provider-preset">${presets.map(p=>option(p.id,p.name,s.preset)).join('')}</select></label>
          <label class="field">接口地址（必填）<input name="baseUrl" type="url" required value="${esc(s.baseUrl)}" placeholder="https://api.openai.com/v1"></label>
          <label class="field settings-field-wide">API Key<input type="password" name="apiKey" autocomplete="off" spellcheck="false" value="${esc(key)}">
            <small>切换服务商或更改接口地址后，需重新填写对应的 Key。</small></label>
          <label class="field">文字模型 ID<input name="textModel" value="${esc(s.textModel)}" list="model-options" placeholder="填写服务商提供的模型 ID"></label>
          <label class="field">图片模型 ID<input name="imageModel" value="${esc(s.imageModel)}" list="model-options" placeholder="填写图片生成模型 ID"></label>
          ${s.type==='compatible'?`<label class="field settings-field-wide">图片接口协议<select name="imageProtocol">
            ${option('','不启用（仅文字）',s.imageProtocol)}${option('openai-images','服务商明确支持 OpenAI Images',s.imageProtocol)}</select></label>`:''}
        </div>
        <datalist id="model-options">${state.models.map(m=>`<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</datalist>
        <div class="actions settings-card-actions">
          ${btn('清除 Key','clear-key')}${btn('获取模型列表','models')}<button type="submit" class="primary">保存</button>
        </div>
      </form>
    </div>
  </section>`;
}
function productFetchSettings(){
  const draft=pluginConfigDraft??{hotSales,fetchSize:productFetchPageSize,categoryLimit:opportunityCategoryLimit};
  return `<section class="surface settings-card" aria-labelledby="settings-base">
    <header class="settings-card-head"><h2 id="settings-base">基础配置</h2><span>保存后生效</span></header>
    <div class="settings-card-body">
      <form id="product-fetch-settings" class="fields settings-foundation">
    <label class="field">热销同款数量<span class="flash-number"><input name="hotSales" aria-label="热销同款数量" type="number" min="1" max="50" step="any" data-config-number data-number-step="1" value="${esc(draft.hotSales)}" placeholder="1-50">${flashNumberControls('hotSales','热销同款数量')}</span><small>1688 / 亚马逊采集热销同款数量</small></label>
    <label class="field">商品管理每页数量<span class="flash-number"><input name="fetchSize" aria-label="商品管理每页数量" type="number" min="50" max="100" step="any" data-config-number data-number-step="50" value="${esc(draft.fetchSize)}" placeholder="50或100">${flashNumberControls('fetchSize','商品管理每页数量')}</span><small>商品管理页每页加载数量（50 或 100）</small></label>
    <label class="field">每个类目最多商机数<span class="flash-number"><input name="categoryLimit" aria-label="每个类目最多商机数" type="number" min="1" max="500" step="1" data-config-number data-number-step="1" value="${esc(draft.categoryLimit)}">${flashNumberControls('categoryLimit','每个类目最多商机数')}</span><small>一键自动匹配提报用（1–500，越多一轮越久）</small></label>
      </form>
      <div class="actions settings-card-actions settings-save-actions">
        <small>重置会立即恢复页面工具的默认开关，基础参数需保存后生效。</small>
        ${btn('重置','reset-plugin-config')}<button type="submit" form="product-fetch-settings" class="primary">保存基础设置</button>
      </div>
    </div>
  </section>`;
}
const titleResultCachePrefixes=['xg_title_optimize_result_cache:','jg_title_optimize_result_cache:'];
// Both names share a lock, including when a confirmed cache clear removes the last legacy row.
const titleCacheLock=scope=>'personal-tk-title-cache:'+titleResultCachePrefixes[1]+scope;
async function readTitleCache(cacheScope){
  const keys=titleResultCachePrefixes.map(prefix=>prefix+cacheScope);
  const stored=await platform.readLocal(keys),found=keys.filter(key=>stored[key]!==undefined);
  if(!found.length)return {key:keys[0],items:{}};
  const [key]=found,data=stored[key];
  if(found.length!==1||data?.version!==1||data.cacheScope!==cacheScope||!data.items||typeof data.items!=='object'||Array.isArray(data.items))
    throw new Error('标题任务记录不一致，请先核对历史任务。');
  return {key,items:data.items};
}
const cacheKinds={productList:'products',metrics:'metrics',currency:'currency',flashSaleProducts:'promotion',product:'title',submit:'submission'};
const selectedCaches=new Set();
let clearingCaches=false;
const canClearCache=key=>platform.isExtension&&Object.hasOwn(cacheKinds,key);
function cacheSettings(page){
  const supported=page.cacheOptions.filter(item=>canClearCache(item.key));
  const allSelected=supported.length&&supported.every(item=>selectedCaches.has(item.key));
  return `<div class="settings-cache-workspace"><section class="surface settings-card settings-cache" aria-labelledby="settings-cache">
    <header class="settings-card-head"><h2 id="settings-cache">清除缓存</h2><span>当前浏览器</span></header>
    <div class="settings-card-body">
    <p class="hint">${platform.isExtension?'仅清除勾选的本机缓存，保留待核对的 AI 标题任务。全局配置缓存暂不支持清除。':'清除缓存仅在已加载的扩展中可用。'}</p>
    <form id="cache-settings"><div class="fields settings-cache-grid">${(page.cacheOptions||[]).map(item=>
    `<label class="check"><input type="checkbox" name="cache" value="${esc(item.key)}" ${selectedCaches.has(item.key)?'checked':''} ${!canClearCache(item.key)||clearingCaches?'disabled':''}> ${esc(item.label)}</label>`).join('')}</div>
    <div class="footer"><button type="button" data-action="select-all-caches" ${!supported.length||clearingCaches?'disabled':''}>${allSelected?'取消全选':'全选'}</button><button type="submit" ${!selectedCaches.size||clearingCaches?'disabled':''}>清除选中缓存</button></div></form></div></section>
  </div>`;
}
function updateCacheControls(form=root.querySelector('#cache-settings')){
  if(!form)return;
  const inputs=[...form.querySelectorAll('input[name="cache"]')];
  const supported=inputs.filter(input=>canClearCache(input.value));
  for(const input of inputs){input.checked=selectedCaches.has(input.value);input.disabled=clearingCaches||!canClearCache(input.value);}
  const all=form.querySelector('[data-action="select-all-caches"]');
  all.disabled=clearingCaches||!supported.length;
  all.textContent=supported.length&&supported.every(input=>input.checked)?'取消全选':'全选';
  form.querySelector('[type="submit"]').disabled=clearingCaches||!selectedCaches.size;
}
async function removeSavedResultCaches(kind){
  const storage=chrome.storage.local;
  const keys=typeof storage.getKeys==='function'?await storage.getKeys():Object.keys(await storage.get(null));
  if(kind==='submission'){
    const records=keys.filter(key=>key.startsWith('product_opportunity_submit_records:')||OPPORTUNITY_ID_PREFIXES.some(prefix=>key.startsWith(prefix)));
    if(records.length)await storage.remove(records);
    return;
  }
  let retained=0;
  for(const key of keys){
    const prefix=titleResultCachePrefixes.find(prefix=>key.startsWith(prefix));
    if(!prefix)continue;
    await navigator.locks.request(titleCacheLock(key.slice(prefix.length)),async()=>{
      const data=(await storage.get(key))[key];
      if(data===undefined)return;
      if(data?.version!==1||key!==prefix+data.cacheScope||!data.items||typeof data.items!=='object'||Array.isArray(data.items))
        throw new Error('存在无法识别的标题结果，请到 AI 标题工作台检查后再清除');
      const items=Object.fromEntries(Object.entries(data.items).filter(([,row])=>row?.previewRequestId||row?.applyRequestId||row?.uncertainAcknowledgements?.length||['pending','applying'].includes(row?.applyStatus)));
      const pending=Object.keys(items).length;
      retained+=pending;
      if(pending===0)await storage.remove(key);
      else if(pending!==Object.keys(data.items).length)await storage.set({[key]:{...data,items}});
    });
  }
  return retained;
}
async function clearCacheKind(kind){
  if(kind==='currency'){clearCurrencyRateCache();return;}
  if(kind==='title'||kind==='submission')return removeSavedResultCaches(kind);
  if(kind==='promotion'){
    await platform.clearFlashSnapshots();
    const {kind,config,query,draft,groupSizeDraft,promotionTypes,sort,showExcluded}=flashSale;
    flashSale={...newFlashSaleState(kind),config,query,draft,groupSizeDraft,promotionTypes,sort,showExcluded};
    return;
  }
  if(kind==='products'&&productListLoading)throw new Error('商品列表仍在加载，请加载完成后再清除');
  if(kind==='metrics')productMetricsSerial++;
  try{
    await clearProductSnapshots(new Set([kind]));
    if(kind==='products'){
      Object.assign(state,{products:[],loadedAt:null,total:null,page:1,loading:false,error:''});
      state.selected.clear();
    }else{
      productStats=new Map();reloadClearedMetrics=true;
      state.metricsLoaded=false;state.products=state.products.map(productWithMetrics);
    }
  }finally{
    if(kind==='metrics')productMetricsLoading=false;
  }
}
async function clearSelectedCaches(){
  if(clearingCaches||!selectedCaches.size)return;
  clearingCaches=true;updateCacheControls();
  const cleared=[],failed=[];
  let retained=0;
  try{
    for(const {key,label} of ui.pages.settings.cacheOptions){
      if(!selectedCaches.has(key)||!canClearCache(key))continue;
      try{retained+=await clearCacheKind(cacheKinds[key])||0;selectedCaches.delete(key);cleared.push(label);}
      catch(error){failed.push(`${label}：${error.message}`);}
    }
    toast([cleared.length?'已清除：'+cleared.join('、'):'',retained?`已保留 ${retained} 条待核对或已核对的标题任务`:'',...failed].filter(Boolean).join('　'));
  }finally{
    clearingCaches=false;updateCacheControls();
  }
}
function studioTypes(){return ui.pages.studio?.fields?.find(field=>field.key==='feature')?.options||[];}
function changeStudioMode(nextMode){
  const page=ui.pages.studio,previousMode=state.studioType;
  if(studioSourceModes.has(previousMode))sharedStudioDraft=studioSourceDrafts.get(previousMode)??sharedStudioDraft;
  if(page.studioFeatures?.[nextMode]){
    if(sharedStudioDraft)Object.assign(sharedStudioDraft,transitionImageStudioMode(page,sharedStudioDraft,nextMode));
    else sharedStudioDraft=createImageStudioDraft(page,nextMode,{region:state.context?.region,modelCode:state.settings.imageModel});
    studioSourceDrafts.set(nextMode,sharedStudioDraft);
  }
  state.studioType=nextMode;
}
function studio(){
  const page=ui.pages.studio||{},types=studioTypes();
  if(!state.studioType&&types.length)state.studioType=typeof types[0]==='string'?types[0]:types[0].value||types[0].key;
  if(studioSourceModes.has(state.studioType)&&!studioSourceDrafts.has(state.studioType)){sharedStudioDraft??=createImageStudioDraft(page,state.studioType,{region:state.context?.region,modelCode:state.settings.imageModel});studioSourceDrafts.set(state.studioType,sharedStudioDraft);}
  return '<section class="ai-studio-page"><div class="studio-mode-panel"><div class="toolbar studio-media-tabs">'+btn('图片创作','studio-image','class="primary" aria-pressed="true"')+btn('视频创作')+'<small>视频创作暂未接入</small></div><div class="type-list studio-workflow-tabs" role="group" aria-label="图片工作流">'+
    types.map(item=>{const value=typeof item==='string'?item:item.value||item.key;const label=typeof item==='string'?item:item.label;
      return '<button data-studio-type="'+esc(value)+'" aria-pressed="'+(state.studioType===value)+'">'+esc(label)+'</button>';}).join('')+'</div></div>'+
    `<div class="studio-workspace studio-main-panes"><div class="studio-compose-pane">${studioSourceModes.has(state.studioType)?renderImageStudioForm(page,studioSourceDrafts.get(state.studioType),{canSubmit:!studioSubmitting,canPickImages:true,pendingImages:pendingStructuredCount('images'),pendingStyle:pendingStructuredCount('style'),hasPendingUploads:structuredUploads.size>0}):`<form id="image-form" data-studio-form-mode="free" class="studio-fields surface studio-compose studio-free-compose">${freeStudioFields(page)}</form>`}</div>${studioHistory()}</div></section>`;
}
function studioModelInput(value){
  return `<label class="field">模型<input name="model" value="${esc(value||state.settings.imageModel)}" placeholder="填写图片模型 ID"></label>`;
}
const acceptedStudioImages='image/png,image/jpeg,image/webp,image/gif';
function studioSizes(value){
  return `<label>尺寸 <input name="size" list="image-size-options" value="${esc(value)}" placeholder="auto 或服务商支持的尺寸"></label>
    <datalist id="image-size-options">${['auto','1024x1024','1024x1536','1536x1024'].map(size=>option(size,size,'')).join('')}</datalist>`;
}
function freeStudioFields(page){
  const single=state.settings.type==='gemini';
  return `<header class="studio-compose-head"><h2>自由创作</h2></header><div class="studio-compose-body"><div class="fields studio-compose-top">${studioModelInput(freeStudioModel)}<label class="field studio-free-upload">参考图<span class="studio-upload-control">${state.studioImage?`<img class="preview-image" src="${esc(state.studioImage)}" alt="已选参考图">`:''}<input name="image" type="file" accept="${acceptedStudioImages}"></span></label></div>
    <label class="field"><span>提示词</span><textarea name="prompt" placeholder="${esc(page.fields?.find(field=>field.key==='prompt')?.placeholder||'')}">${esc(state.studioPrompt)}</textarea></label>
    <div class="parameters studio-compose-pair">${studioSizes(state.studioSize)}<label>生成数量 <input name="count" type="number" value="${single?1:state.studioCount}" min="1" step="1" ${single?'disabled':''} class="quantity"></label></div></div>
    <footer class="studio-compose-foot"><small>提交会使用已配置的图片服务额度，费用以服务商账单为准。</small><button type="submit" class="primary" ${studioSubmitting?'disabled':''}>提交任务</button></footer>`;
}
function studioHistory(){
  return `<section class="studio-history surface studio-task-panel"><header class="group-head studio-task-head"><h2>任务记录</h2>${btn('刷新','refresh-ai-history')}</header>
    <div class="actions studio-history-filters"><input type="search" data-studio-history-query aria-label="按商品 ID 或提示词筛选" placeholder="商品 ID 或提示词" value="${esc(studioHistoryFilter.query)}">
    <select data-studio-history-status aria-label="按生成状态筛选">${[['','全部状态'],['生成中','生成中'],['已完成','已完成'],['生成失败','生成失败'],['待核对','待核对']].map(([value,label])=>option(value,label,studioHistoryFilter.status)).join('')}</select>
    <select data-studio-history-shop aria-label="按店铺筛选任务">${studioHistoryShopOptions()}</select></div>
    ${replacementState.pending?`<div class="studio-history-pending">${notice('商品图片替换结果待核对，请先检查商家商品。')}${btn('已在商家后台核对','ack-image-replacement')}</div>`:''}
    <div class="task-list" data-studio-history-list>${studioHistoryContents()}</div></section>`;
}
function studioHistoryShopOptions(){
  const current=aiHistoryShopKey(studioHistoryShop),selected=studioHistoryFilter.shop;
  const label=key=>{
    const split=key.lastIndexOf('|'),sellerId=key.slice(0,split),region=key.slice(split+1);
    if(/^miaoshou:/i.test(sellerId)||/^miaoshou-/i.test(region)){
      const box=/tiktok/i.test(region)?'TikTok 采集箱':/public/i.test(region)?'公用采集箱':'';
      return ['妙手',box,'记录标识 '+sellerId.slice(-4)].filter(Boolean).join(' · ');
    }
    return region+' · '+(key===current&&studioHistoryShop.shopName||'尾号'+sellerId.slice(-4));
  };
  const keys=new Set([current,...(studioHistoryPage.shops??[]),...state.tasks.flatMap(aiHistoryTaskShops)]);
  keys.delete('');
  const choices=[...(current?[['current','当前店铺：'+label(current)]]:[]),['all','全部店铺'],
    ...[...keys].map(key=>[key,label(key)]),['untagged','未标记店铺']];
  return choices.map(([value,name])=>option(value,name,selected==='current'&&!current?'all':selected)).join('');
}
function studioHistoryContents(){
  const {query,status,limit}=studioHistoryFilter,keyword=query.trim().toLowerCase();
  const images=state.tasks.filter(task=>task.kind==='image');
  const shop=studioHistoryFilter.shop==='current'?aiHistoryShopKey(studioHistoryShop):studioHistoryFilter.shop;
  const matching=images.filter(task=>matchesAiHistoryShop(aiHistoryTaskShops(task),shop)&&(!status||task.status===status)&&
    (!keyword||[task.productId,task.prompt,task.workflow].some(value=>String(value??'').toLowerCase().includes(keyword))));
  if(!matching.length)return `<p class="empty">${images.length||studioHistoryPage.imageCount?'没有符合筛选条件的任务':'还没有任务记录，提交任务后会显示在这里'}</p>`;
  const visible=matching.slice(0,limit);
  const needsSeller=!(platform.isExtension&&ctx.canReadProducts)&&visible.some(task=>task.status!=='生成中'&&availableAiResults(task).length);
  const hint=needsSeller?'<p class="studio-task-meta" id="studio-replacement-help">要替换商品图片，请在已登录的商家后台打开星轨。</p>':'';
  return hint+visible.map(taskCard).join('')+(matching.length>limit||studioHistoryPage.hasMore?btn('加载更多任务','more-ai-history'):'');
}
function refreshStudioHistoryView(){
  const list=root.querySelector('[data-studio-history-list]');
  if(list)paintStudioHistory(()=>{
    if(list.isConnected)list.innerHTML=studioHistoryContents();
    const shop=root.querySelector('[data-studio-history-shop]');
    if(shop)shop.innerHTML=studioHistoryShopOptions();
  });
}
async function refreshAiHistory(){
  const serial=++studioHistorySerial,query={...studioHistoryFilter};
  const generation=scopeGeneration,epoch=ctx.epoch;
  let expected=state.context||studioHistoryShop||replacementExpected;
  if(!expected&&platform.isExtension&&ctx.canReadProducts&&state.view==='studio'){
    expected=(await platform.readProducts({contextEpoch:epoch,scopeOnly:true,includeMetrics:false}).catch(()=>null))?.context;
  }
  if(serial!==studioHistorySerial||generation!==scopeGeneration)return;
  if(expected)studioHistoryShop=expected;
  const shop=query.shop==='current'?aiHistoryShopKey(studioHistoryShop)||'all':query.shop;
  const page=typeof aiHistory.loadAiHistoryPage==='function'?await aiHistory.loadAiHistoryPage(saved.tasks??[],{kind:'image',...query,shop,includeShops:state.view==='studio',offset:0}):null;
  const stored=page?.tasks??await loadAiHistory(saved.tasks??[]);
  if(serial!==studioHistorySerial||generation!==scopeGeneration||JSON.stringify(query)!==JSON.stringify(studioHistoryFilter))return;
  studioHistoryPage=page||{hasMore:false,imageCount:stored.filter(task=>task.kind==='image').length};
  const local=state.tasks.filter(task=>active.has(task.id)||unsavedTasks.has(task.id));
  state.tasks=[...new Map([...stored,...local].map(task=>[task.id,task])).values()].sort((a,b)=>b.createdAt-a.createdAt);
  if(platform.isExtension&&ctx.canReadProducts&&expected&&generation===scopeGeneration){try{const snapshot=await imageReplacementRequest('state',{},expected);if(generation===scopeGeneration&&epoch===ctx.epoch)replacementState=snapshot;}catch{/* Scope checks remain authoritative when opening or submitting a replacement. */}}
  refreshStudioHistoryView();
}
const clearedAiResult=url=>typeof url==='string'&&/[?&]media-cleared=1(?:&|#|$)/.test(url);
const availableAiResults=task=>(task?.images??[]).flatMap((image,index)=>
  image?.url&&!clearedAiResult(image.url)?[{image,index}]:[]);
function taskCard(task){
  const attrs=`data-task="${esc(task.id)}"`;
  const title=task.workflow||String(task.prompt??'').slice(0,100);
  const available=availableAiResults(task),thumbnail=available[0]?.image.url;
  const status=!available.length&&(task.mediaCleared===true||task.images?.some(image=>clearedAiResult(image?.url)))?'文件已清理':task.status;
  const gallery=available.length>1;
  const tone=({'已完成':'good','生成中':'progress','生成失败':'danger','待核对':'warning'})[status]||'neutral';
  const needsCheck=status==='待核对'&&!/(?:检查|查看|核对|查询)[^。！\n]{0,16}(?:记录|账单|生成结果)|已保存实际结果，请核对后再操作/.test(task.error||'');
  const message=[task.error,needsCheck?'请先到图片服务商查看生成记录，避免重复生成。':''].filter(Boolean).join(' ');
  const images=available.map(({image,index})=>`<div class="image-result">${gallery?`<img src="${esc(image.url)}" alt="生成结果 ${index+1}" loading="lazy">`:''}<small class="studio-result-label">结果 ${index+1}</small>
    <div class="actions">${btn('预览','preview-ai-result',`${attrs} data-index="${index}"`)}${btn('下载','download-result',`${attrs} data-index="${index}"`)}</div>${replacementState.records.filter(record=>(record.taskId||record.sourceId)===task.id&&record.resultIndex===index).map(record=>`<small>${esc(({updated:'已替换',pending_review:'已提交审核',verification_required:'需要平台验证',failed:'替换失败',unknown:'替换待核对',submitting:'替换中'})[record.status]||record.status)}${record.message?' · '+esc(record.message):''}</small>`).join('')}</div>`).join('');
  return `<article class="task studio-task-row${gallery?' studio-gallery':''}"><div class="studio-task-overview">${gallery?'':thumbnail?`<img class="studio-task-thumbnail" src="${esc(thumbnail)}" alt="生成结果" loading="lazy">`:'<span class="studio-task-placeholder" aria-hidden="true">AI</span>'}<div class="studio-task-info"><div class="task-title"><span title="${esc(title)}">${esc(title)}</span><span class="pill" data-studio-tone="${esc(tone)}">${esc(status)}</span></div>
    <small class="studio-task-meta">${esc(task.model)} · ${esc(new Date(task.createdAt).toLocaleString())}${task.productId?` · 商品 ${esc(task.productId)}`:''}${aiHistoryTaskShops(task).length?'':' · 未标记店铺'}</small></div></div>
    ${message?notice(message,status==='待核对'?'':'error'):''}${task.text?`<div class="result">${esc(task.text)}</div>`:''}${images?`<div class="studio-task-results">${images}</div>`:''}
    <div class="actions studio-task-actions">${active.has(task.id)?btn('停止','stop-task',attrs):task.status==='生成中'?'':btn('删除本机记录','delete-ai-history',attrs)}${available.length&&task.status!=='生成中'?btn('替换商品图片','replace-ai-images',attrs+(platform.isExtension&&ctx.canReadProducts?'':' disabled aria-describedby="studio-replacement-help" title="请在已登录的商家后台打开面板"')):''}</div></article>`;
}
async function imageReplacementRequest(action,options={},expected=replacementExpected||state.context){
  const response=await sendBackgroundMessage({type:'PRODUCT_IMAGE_REPLACEMENT',action,options:{...options,expected},contextEpoch:ctx.epoch});
  if(!response?.ok)throw Object.assign(new Error(response?.error||'商品图片替换请求未完成。'),{code:response?.code,origins:response?.origins,requestNotSent:response?.requestNotSent,scopeChanged:response?.scopeChanged});
  return response.data;
}
async function showAiImageReplacement(taskId){
  if(!platform.isExtension||!ctx.canReadProducts)throw new Error('请在已登录的商家后台打开面板。');
  const task=state.tasks.find(task=>task.id===taskId),results=availableAiResults(task);
  if(!results.length||task.status==='生成中')return;
  const generation=scopeGeneration,epoch=ctx.epoch;
  const expected=(await platform.readProducts({contextEpoch:epoch,scopeOnly:true,includeMetrics:false})).context;
  const isCurrent=()=>generation===scopeGeneration&&ctx.epoch===epoch;
  if(!isCurrent())return;
  replacementExpected=expected;
  const initialReplacement=await imageReplacementRequest('state',{},expected);if(!isCurrent())return;replacementState=initialReplacement;
  if(replacementState.pending){render();toast('上次商品图片替换结果待核对，请先检查商家商品。');return;}
  const sources=task.sourceImages??[],ids=[...new Set(sources.map(source=>source.productId).filter(Boolean))];
  const source=ids.length===1?sources.find(source=>source.productId===ids[0]):
    sources.find(source=>source.productId&&source.source==='main'&&source.sellerId===expected.sellerId&&source.region===expected.region);
  const binding=task.productId&&task.sellerId&&task.region?{productId:task.productId,sellerId:task.sellerId,region:task.region}:source;
  const same=binding?.sellerId===expected.sellerId&&binding?.region===expected.region;
  const candidates=results.map(({image,index})=>({key:task.id+':'+index,groupId:task.groupId||task.id,sourceId:task.id,resultIndex:index,resultUrl:image.url,
    ...(sources.length>1?{sourceImages:sources}:{}),
    ...(same?{productId:binding.productId,productName:task.productName||source?.productName,sellerId:expected.sellerId,region:expected.region,...(sources.length===1&&source?.productId===binding.productId?{sourceImage:sources[0]}:{})}:{})}));
  const assertScope=async scope=>{
    if(!isCurrent())throw new Error('页面或店铺已切换，图片替换已停止。');
    if(scope.sellerId!==expected.sellerId||scope.region!==expected.region)throw new Error('目标商品所属店铺与当前店铺不符。');
    await assertMerchantProductMediaScope(expected,epoch);if(!isCurrent())throw new Error('页面或店铺已切换。');
  };
  const pickProduct=()=>new Promise(resolve=>{
    const dialog=document.createElement('dialog');dialog.className='modal';document.body.append(dialog);let chosen=null;
    const picker=mountImageStudioPicker(dialog,{mode:'product',maxCount:1,expected,products:state.products,categories:productCategories,isCurrent,
      readProducts:async()=>{await assertScope(expected);if(state.products.length&&state.context?.sellerId===expected.sellerId&&state.context?.region===expected.region)return state.products;
        const data=await platform.readProducts({contextEpoch:epoch,expectedSellerId:expected.sellerId,expectedRegion:expected.region,expectedOrigin:expected.origin,storeList:true,page:1,pageSize:productFetchPageSize,includeMetrics:false});
        const products=[...data.products];for(let page=2;products.length<data.total;page++){const next=await platform.readProducts({contextEpoch:epoch,expectedSellerId:expected.sellerId,expectedRegion:expected.region,expectedOrigin:expected.origin,storeList:true,page,pageSize:data.pageSize,includeMetrics:false});await assertScope(expected);if(next.total!==data.total||!next.products.length)throw new Error('读取期间商品列表发生变化，请重试。');products.push(...next.products);}return products;},
      assertScope,onConfirm:product=>{chosen=product;},onClose:()=>dialog.close()});
    dialog.addEventListener('close',()=>{picker.dispose();dialog.remove();resolve(chosen);},{once:true});dialog.showModal();
  });
  const container=document.createElement('div');document.body.append(container);let controller;
  controller=mountProductImageReplacementDialog(container,{candidates,isCurrent,assertScope,
    readSnapshot:productId=>imageReplacementRequest('snapshot',{productId},expected),readDetail:productId=>imageReplacementRequest('detail',{productId},expected),onPickProduct:pickProduct,
    onProductChosen:(_sources,product)=>{Object.assign(task,{productId:product.productId,productName:product.productName,sellerId:product.sellerId,region:product.region,origin:expected.origin});void persistTask(task).catch(()=>toast('商品关联未能保存到本机，确认前请核对目标商品。'));},
    onClose:()=>setTimeout(()=>{controller?.dispose();container.remove();},0),onError:error=>toast(error.message),
    onSubmit:async jobs=>{
      productMediaBusy=true;notifyPanel();
      const payload=jobs.map(job=>({productId:job.productId,items:job.items.map(item=>({taskId:item.sourceId,resultIndex:item.resultIndex,target:item.target}))}));
      try{
        let data;const granted=new Set();
        for(;;){try{await assertScope(expected);data=await imageReplacementRequest('submit',{jobs:payload},expected);break;}catch(error){
          if(error.code!=='PERMISSION_REQUIRED'||error.requestNotSent!==true||!Array.isArray(error.origins)||!error.origins.length||error.origins.every(origin=>granted.has(origin)))throw error;
          const allowed=await chrome.permissions.request({origins:error.origins});if(!allowed)throw new Error('图片上传所需地址未获授权，本次尚未修改商品。');
          for(const origin of error.origins)granted.add(origin);
        }}
        if(isCurrent()){const snapshot=data?.records?data:await imageReplacementRequest('state',{},expected);if(!isCurrent())return;replacementState=snapshot;if(state.view==='studio')render();toast(replacementState.pending?'图片替换结果待核对，请检查商家商品。':'图片替换已处理，结果已记录。');}
      }finally{if(isCurrent()){productMediaBusy=false;notifyPanel();}}
    }});
}
function captureStudioForm(form){
  const values=new FormData(form);
  const model=String(values.get('model')??'').trim(),override=model===state.settings.imageModel?'':model;
  freeStudioModel=override;
  state.studioPrompt=String(values.get('prompt')??'');
  state.studioSize=String(values.get('size')??'1024x1024');
  state.studioCount=Number(values.get('count')??1);
}
function readStudioImage(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(new Error('图片读取失败。'));
    reader.readAsDataURL(file);
  });
}
async function pickStudioImages({kind='images',selectedUrls=[],maxCount=6}={}){
  const expected=state.context,generation=scopeGeneration,epoch=ctx.epoch,mode=state.studioType;
  const current=()=>scopeGeneration===generation&&ctx.epoch===epoch&&state.view==='studio'&&state.studioType===mode;
  if(!current())return null;
  return new Promise(resolve=>{
    let chosen=null,controller;
    const finish=()=>{controller?.dispose();resolve(chosen);};
    modal.addEventListener('close',finish,{once:true});
    if(!modal.open)modal.showModal();
    controller=mountImageStudioPicker(modal,{products:state.products,categories:productCategories,expected,maxCount,existingUrls:selectedUrls,
      isCurrent:()=>current()&&modal.open,readProducts:async()=>state.products,
      readMedia:productId=>readMerchantProductMedia(productId,expected,epoch),
      assertScope:()=>assertMerchantProductMediaScope(expected,epoch),onConfirm:images=>{chosen=images;},onClose:()=>modal.close()});
  });
}
function titleWorkspace(){return '<div data-title-workspace></div>';}
function currentTitleWorkspaceIdentity(){
  const context=state.context;
  return state.view==='products'&&state.titleProduct&&context?JSON.stringify([scopeGeneration,context.origin,context.region,context.sellerId,
    state.settings.type,normalizeBaseUrl(state.settings.baseUrl),state.settings.textModel,state.apiKey,titleQueue]):'';
}
function disposeTitleWorkspace(){
  titleWorkspaceIdentity='';titleWorkspaceController?.destroy();titleWorkspaceController=null;titleWorkspaceHost=null;titleWorkspaceBusy=false;
}
async function enterOwnTitleWorkspace(ids){
  if(titleWorkspaceBusy)throw new Error('请先停止标题预览，再离开工作台');
  if(!ctx.canReadProducts||!state.context)throw new Error('请先读取当前商家店铺商品。');
  if(!state.apiKey)throw new Error('请先在插件配置中填写 API Key。');
  if(!state.settings.textModel)throw new Error('请先在插件配置中填写本次使用的模型 ID。');
  normalizeBaseUrl(state.settings.baseUrl);
  const selected=ids.map(id=>state.products.find(product=>product.id===id)).filter(Boolean);
  if(!selected.length)throw new Error('请先选择要优化的商品。');
  disposeTitleWorkspace();titleQueue=selected.map(product=>product.id);state.titleProduct=selected[0];state.view='products';
  if(modal.open)modal.close();render();
}
function mountCurrentTitleWorkspace(){
  const placeholder=root.querySelector('[data-title-workspace]'),identity=currentTitleWorkspaceIdentity();
  if(!placeholder||!identity){disposeTitleWorkspace();return;}
  if(titleWorkspaceController&&titleWorkspaceIdentity===identity&&titleWorkspaceHost){placeholder.replaceWith(titleWorkspaceHost);return;}
  disposeTitleWorkspace();titleWorkspaceIdentity=identity;titleWorkspaceHost=placeholder;
  const expected={...state.context},epoch=ctx.epoch,generation=scopeGeneration,provider={...state.settings,apiKey:state.apiKey};
  const selected=titleQueue.map(id=>state.products.find(product=>product.id===id)).filter(Boolean);
  const isCurrent=()=>titleWorkspaceIdentity===identity&&currentTitleWorkspaceIdentity()===identity;
  const readPrefs=()=>readNativeProductConfig({get:key=>platform.readLocal([key])});
  const cache=(async()=>{
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(provider.apiKey));
    const credentialScope=[...new Uint8Array(hash)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
    return JSON.stringify([expected.origin,expected.region,expected.sellerId,provider.type,normalizeBaseUrl(provider.baseUrl),provider.textModel,credentialScope]);
  })();
  let savedRows={};
  const assertScope=async()=>{
    if(!isCurrent())throw Object.assign(new Error('店铺或地区已变化，请返回商品管理后重新进入。'),{scopeChanged:true,requestNotSent:true});
    try{
      const result=await platform.readProducts({scopeOnly:true,includeMetrics:false,expectedSellerId:expected.sellerId,expectedRegion:expected.region,expectedOrigin:expected.origin,contextEpoch:epoch});
      const scope=result?.context;
      if(!isCurrent()||!scope||scope.sellerId!==expected.sellerId||scope.region!==expected.region||scope.origin!==expected.origin)
        throw Object.assign(new Error('店铺或地区已变化，请返回商品管理后重新进入。'),{scopeChanged:true});
      return scope;
    }catch(error){throw Object.assign(error,{requestNotSent:true});}
  };
  titleWorkspaceController=mountTitleWorkspace(placeholder,{products:selected,scope:expected,region:expected.region,
    exposureDays:Math.max(1,Math.round((new Date(dateRange[1])-new Date(dateRange[0]))/86400000)+1),autoGenerate:true,
    defaultPrompt:defaultTitlePrompt(),modal,isCurrent,
    loadRows:async()=>{
      savedRows=(await readTitleCache(await cache)).items;
      return structuredClone(savedRows);
    },
    saveRows:async rows=>{
      const cacheScope=await cache;
      return navigator.locks.request(titleCacheLock(cacheScope),async()=>{
      const {key,items:previous}=await readTitleCache(cacheScope);
      const changes=Object.fromEntries(Object.entries(rows).filter(([id,row])=>JSON.stringify(savedRows[id])!==JSON.stringify(row)));
      for(const [id,row]of Object.entries(changes))for(const field of ['previewRequestId','applyRequestId']){
        const actual=previous[id]?.[field],old=savedRows[id]?.[field];if(actual!==old&&row[field]!==actual)throw new Error('另一面板已更新这条标题任务，请重新读取，未覆盖实际任务。');
      }
      for(const [id,row]of Object.entries(changes)){const acknowledgement=row.uncertainAcknowledgements?.at(-1),old=savedRows[id]?.uncertainAcknowledgements?.at(-1);
        if(acknowledgement&&JSON.stringify(acknowledgement)!==JSON.stringify(old)&&previous[id]?.[acknowledgement.kind==='preview'?'previewRequestId':'applyRequestId']!==acknowledgement.requestId)throw new Error('核对前任务已变化，未清除新的标题任务。');}
      await platform.saveLocal({[key]:{version:1,cacheScope,items:{...previous,...changes}}});savedRows=structuredClone(rows);
      });
    },
    loadPreferences:async()=>{
      const {raw:data}=await readPrefs();
      return {enableCustomPrompt:data.enableCustomPrompt??false,customPrompt:data.customPrompt||defaultTitlePrompt(),removeBrand:data.removeBrand??true};
    },
    savePreferences:async preferences=>{
      const {key:prefsKey,raw:previous}=await readPrefs();
      await platform.saveLocal({[prefsKey]:{...previous,enableCustomPrompt:preferences.enableCustomPrompt,
        customPrompt:preferences.customPrompt.trim()||defaultTitlePrompt(),removeBrand:preferences.removeBrand}});
    },
    generate:async request=>{
      await assertScope();
      const controller=new AbortController(),task={id:request.requestId,requestId:request.requestId,kind:'title',productId:request.product.id,
        sellerId:expected.sellerId,region:expected.region,origin:expected.origin,prompt:request.originalTitle,model:provider.textModel,status:'生成中',createdAt:Date.now()};
      try{await persistTask(task);await assertScope();}catch(error){
        task.status='生成失败';task.error=error.message;await persistTask(task).catch(()=>{});throw Object.assign(error,{requestNotSent:true});
      }
      state.tasks.unshift(task);active.set(task.id,controller);notifyPanel();
      try{
        const instructions=request.promptConfig.enableCustomPrompt?request.promptConfig.customPrompt:defaultTitlePrompt();
        const system=instructions+(request.promptConfig.removeBrand?ui.titleWorkspace.brandRemovalPrompt||'':'')+
          '\n\n本次按工作台格式仅返回一个 JSON 对象，不要 Markdown 或其他说明：{"t":"优化后的商品标题，保持原标题语言","zh":"该优化标题的中文意思"}。JSON 的 t 字段遵守前述标题规则；zh 单独提供中文释义，不把中文混入 t。只依据用户真实原标题，不虚构商品属性。';
        const result=await platform.callAI('generateText',provider,{system,prompt:request.originalTitle},controller.signal);
        let value;
        try{value=JSON.parse(String(result.text??'').trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1'));}
        catch{throw Object.assign(new Error('AI 返回的工作台数据格式错误，请检查本人服务返回的 t / zh JSON。'),{knownResult:true});}
        const output=normalizeTitleWorkspaceResult(value);task.status='已完成';task.text=output.t;task.titleZh=output.zh;task.remoteId=result.id||'';return output;
      }catch(error){
        task.status=!error.knownResult&&!error.requestNotSent&&(controller.signal.aborted||['TIMEOUT','NETWORK_ERROR','INVALID_RESPONSE'].includes(error.code)||!Number.isFinite(Number(error.status))||Number(error.status)>=500)?'待核对':'生成失败';
        task.error=error.message;throw error;
      }finally{
        try{await persistTask(task);}catch{task.error=(task.error?task.error+'；':'')+'任务未能保存到本机。';toast(task.error);}
        active.delete(task.id);notifyPanel();
      }
    },
    apply:async({productId,title,previousTitle,requestId})=>{
      await assertScope();productWriteBusy=true;notifyPanel();
      try{
        const result=await platform.applyTitlePreview({productId,title,previousTitle,requestId,promptConfig:{...titleWorkspaceController.state.preferences},expected},epoch);
        if(isCurrent())nativeEditorPending=result.pending??null;
        if(result.succeeded?.length||result.unknown?.length)await discardProductCache(expected).catch(()=>{});
        return result;
      }finally{if(generation===scopeGeneration){productWriteBusy=false;notifyPanel();}}
    },
    acknowledgeUncertain:async({productId,kind,requestId,workerPendingToken})=>{
      if(typeof productId!=='string'||typeof requestId!=='string'||!requestId)throw new Error('缺少实际标题任务标识，不能核对其他记录。');
      await assertScope();const cacheScope=await cache;let preview;
      const check=async()=>{await assertScope();const row=(await readTitleCache(cacheScope)).items[productId];
        if(!row||!['preview','apply'].includes(kind)||row[kind==='preview'?'previewRequestId':'applyRequestId']!==requestId)throw Object.assign(new Error('这条标题任务已变化，请重新读取后核对。'),{requestNotSent:true});return row;};
      await check();
      if(kind==='apply'){
        const pendingKey=merchantEditorPendingStorageKey(expected),pending=(await platform.readLocal([pendingKey]))[pendingKey];
        if(pending){if(pending.productId!==productId||pending.callerRequestId!==requestId||workerPendingToken?.operationId&&pending.operationId!==workerPendingToken.operationId)throw new Error('当前回执属于另一条商品修改任务，不能用此记录核对。');
          await platform.acknowledgeNativeEditor(expected,epoch,pending,{productId,requestId});}
        if(isCurrent())nativeEditorPending=null;
      }else{
        const task=await readAiHistoryTask(requestId);
        if(task){if(task.id!==requestId||task.productId!==productId||task.sellerId!==expected.sellerId||task.region!==expected.region||task.origin!==expected.origin||task.model!==provider.textModel)throw new Error('这条本人AI记录与当前商品范围不符。');
          if(task.status==='已完成'){try{preview=normalizeTitleWorkspaceResult({t:task.text,zh:task.titleZh});}catch{/* Keep malformed actual output for audit; never substitute a generated title. */}}
          await putAiTask({...task,uncertaintyAcknowledgedAt:Date.now(),acknowledgedUnknownRequestId:requestId});}
      }
      await check();return preview?{preview}:undefined;
    },
    openEditor:async productId=>{
      const scope=await assertScope();const origin=new URL(scope.pageUrl||expected.pageUrl||expected.origin).origin;
      window.open(origin+'/product/edit/'+encodeURIComponent(productId),'_blank','noopener');
    },
    onProductSettled:({productId,result})=>{
      if(!isCurrent()||!result?.succeeded?.includes(productId))return;
      const confirmed=result.status==='applied'||result.status==='updated'&&result.verification!=='unconfirmed';
      if(confirmed){const title=titleWorkspaceController.state.rows[productId].optimizedTitle;
        state.products=state.products.map(product=>product.id===productId?{...product,title}:product);
        if(state.titleProduct?.id===productId)state.titleProduct=state.products.find(product=>product.id===productId);
      }
      if(confirmed||result.status==='pending_review'){optimizedTitleIds.add(productId);void saveOptimizedTitleIds(expected,new Set([productId])).catch(()=>{});}
      state.selected.delete(productId);
    },
    onBack:()=>{if(titleWorkspaceBusy)return;disposeTitleWorkspace();state.titleProduct=null;titleQueue=[];render();},
    onBusy:busy=>{if(titleWorkspaceIdentity===identity){titleWorkspaceBusy=busy;notifyPanel();}},
    onScopeChanged:()=>{if(generation===scopeGeneration)invalidateContext(epoch);},onError:error=>toast(error.message)
  });
}
function updates(){return '<div data-version-updates></div>';}
function productReadOptions(){
  return {dateRange,expectedSellerId:state.context?.sellerId,expectedRegion:state.context?.region,expectedOrigin:state.context?.origin,contextEpoch:ctx.epoch};
}
function productWithMetrics(product){
  return {...product,gmvInfos:{stats:productStats.get(product.id)??{}}};
}
function prioritizeVisibleProductMetrics(){if(visibleMetricsSession?.current())void visibleMetricsSession.prioritize().catch(()=>{});}
async function progressiveProductMetrics({token,range,revision,context,allowedProductIds}){
  const scope=readScope(),current=()=>revision===productMetricsSerial&&context===state.context;
  const collected=new Map(),priorities=new Set(),applies=()=>range.join()===dateRange.join();
  const append=data=>{if(!current())return;for(const [id,stats] of data.stats||[]){collected.set(id,stats);if(applies())productStats.set(id,stats);}if(applies())pendingMetricsPaint=true;scheduleProductPaint();};
  const readPage=(page,ids)=>coreReads.run(['metrics',range,page,ids||null],()=>token?platform.readProductMetricsPage(token,{page,...(ids?.length?{productIds:ids}:{})}):platform.readProducts({...productReadOptions(),dateRange:range,metricsOnly:true,metricsPage:page,...(ids?.length?{metricsProductIds:ids}:{})}),{scope,priority:ids?.length?150:0});
  const session={current,prioritize:async()=>{const ids=productPage().slice(0,100).map(product=>product.id).filter(id=>!allowedProductIds||allowedProductIds.has(id)),key=ids.join(',');if(ids.length&&current()&&!priorities.has(key)){priorities.add(key);append(await readPage(0,ids));}}};
  visibleMetricsSession=session;
  try{
    await session.prioritize();if(!current())return null;
    const first=await readPage(0);if(!current())return null;append(first);
    const total=Number.isSafeInteger(first.totalPages)&&first.totalPages>0?first.totalPages:1;
    state.metricsProgress={loaded:1,total};scheduleProductPaint();
    const pending=[];let error;
    for(let page=1;page<total;page++)pending.push(readPage(page).then(data=>{if(!current())return;append(data);state.metricsProgress.loaded++;scheduleProductPaint();},cause=>{error??=cause;coreReads.cancelScope(scope,cause,cause.scopeChanged||cause.readBlocked?undefined:key=>key[0]==='metrics');}));
    await Promise.all(pending);if(error)throw error;
    return current()?{stats:[...collected],warnings:[]}:null;
  }finally{if(visibleMetricsSession===session)visibleMetricsSession=null;}
}
async function loadStoreMetrics(read,{force=false,range=[...dateRange],token,allowedProductIds}={}){
  const revision=++productMetricsSerial;
  const context=state.context;
  productMetricsLoading=true;
  state.metricsLoaded=false;state.metricsProgress=null;
  refreshProductMetricsView();
  try{
    const cached=force?null:await getMetricCache(context,range).catch(()=>null);
    if(revision!==productMetricsSerial)return;
    const data=cached?{stats:cached,warnings:[]}:typeof platform.readProductMetricsPage==='function'?
      await progressiveProductMetrics({token,range,revision,context,allowedProductIds}):await read();
    if(revision!==productMetricsSerial)return;
    if(!data)return false;
    productStats=new Map(data.stats);
    state.products=state.products.map(productWithMetrics);
    state.metricsLoaded=true;
    state.warnings=state.warnings.filter(warning=>!warning.startsWith('加载曝光数据失败：'));
    state.warnings.push(...data.warnings);
    if(!cached)void saveMetricCache(context,range,data.stats).catch(()=>{});
    return true;
  }catch(error){
    if(revision!==productMetricsSerial)return;
    if(error.scopeChanged){invalidateContext(ctx.epoch);return;}
    state.warnings.push('加载曝光数据失败：'+error.message);
  }finally{
    if(revision===productMetricsSerial){productMetricsLoading=false;pendingMetricsPaint=false;productPaint.flush();refreshProductMetricsView();}
  }
}
async function reloadProductMetrics(range=[...dateRange]){
  if(!ctx.canReadProducts||!state.context)return false;
  if(productMetricsLoading)coreReads.cancelScope(readScope(),new Error('曝光日期或读取已更新，旧结果已丢弃。'),key=>key[0]==='metrics');
  return loadStoreMetrics(()=>platform.readProducts({...productReadOptions(),dateRange:range,metricsOnly:true}),{force:true,range});
}
async function restoreProductTitleMarkers(context){
  if(!context?.region)return;
  const ids=await getOptimizedTitleIds(context).catch(()=>null);
  if(ids?.size&&context===state.context){
    for(const id of ids)optimizedTitleIds.add(id);
    refreshProductMetricsView(true);
  }
}
async function restoreNativeEditorPending(context){
  if(!context?.sellerId||!platform.isExtension)return;
  const generation=scopeGeneration,key=merchantEditorPendingStorageKey(context);
  const value=await platform.readLocal([key]).catch(()=>null);if(!value||generation!==scopeGeneration||context!==state.context)return;
  const marker=value[key]??null;if(JSON.stringify(marker)!==JSON.stringify(nativeEditorPending)){nativeEditorPending=marker;refreshProductMetricsView(true);}
}
async function loadProducts({force=false,keepSelection=false}={}){
  if(productListLoading||productWriteBusy||!ctx.canReadProducts)return;
  const serial=++loadSerial,generation=scopeGeneration;
  const stillCurrent=()=>serial===loadSerial&&generation===scopeGeneration;
  const initialLoad=state.loadedAt===null;
  let metricsStarted=false,cached=null,cacheContext=null,cachedView=null,cachedSnapshot=null,cacheHydration=Promise.resolve(),freshDataset=null,dirty=false,loadScope=readScope(),firstError,metricsAllowedProductIds;
  const cachePages=new Map();let cacheWrites=Promise.resolve();
  const flushCache=()=>{if(!cached||!cachePages.size)return cacheWrites;const pages=[...cachePages];cachePages.clear();cacheWrites=cacheWrites.then(()=>saveProductPages(cacheContext,cached.generation,pages)).catch(()=>{});return cacheWrites;};
  const commit=()=>{if(dirty&&stillCurrent()){dirty=false;const preserve=cachedView&&(!freshDataset||!freshDataset.complete&&cachedView.total===freshDataset.total&&cachedView.count>=freshDataset.count);productDataset=preserve?cachedView:freshDataset;state.products=productDataset.all().map(productWithMetrics);state.total=productDataset.total;if(preserve){productCacheRevalidating=true;if(freshDataset)state.revalidationProgress={loaded:freshDataset.count,total:freshDataset.total};}else{state.revalidationProgress=null;productCacheRevalidating=false;productSnapshotAt=Date.now();}}};
  productListLoading=true;
  productPageLoader=null;
  productCacheRevalidating=false;
  state.revalidationProgress=null;
  Object.assign(state,{loading:true,error:'',page:1});
  if(!keepSelection)state.selected.clear();
  refreshProductMetricsView(true);
  try{
    if(initialLoad&&!force&&await hasProductCache().catch(()=>false)){
      if(!stillCurrent())return;
      const verified=await scheduledProductRead({...productReadOptions(),scopeOnly:true,includeMetrics:false},200).catch(error=>{
        if(error.scopeChanged)throw error;
        return null;
      });
      const context=verified?.context;
      const snapshot=await getCachedProducts(context,{pages:[1]}).catch(()=>null);
      if(!stillCurrent())return;
      if(snapshot){
        cachedSnapshot=snapshot;cachedView=createPagedProductDataset({total:snapshot.total,pageSize:snapshot.pageSize,pages:snapshot.pages});productDataset=cachedView;
        productSnapshotAt=snapshot.snapshotAt;productCacheRevalidating=true;
        Object.assign(state,{products:snapshot.products.map(productWithMetrics),total:snapshot.total,context,loadedAt:Date.now(),loading:false});
        void restoreProductTitleMarkers(context);
        void restoreNativeEditorPending(context);
        checkingProductCount=snapshot.recordedComplete;
        notifyPanel();
        refreshProductMetricsView(true);
        const loadingCache=new Map();
        const readCachePages=pages=>{const wanted=pages.filter(page=>!cachedView.pages.has(page)&&snapshot.knownPages.includes(page));if(!wanted.length)return Promise.resolve();const key=wanted.join(',');if(loadingCache.has(key))return loadingCache.get(key);const read=getCachedProducts(context,{pages:wanted,generation:snapshot.generation}).then(chunk=>{if(!chunk||!stillCurrent())return;for(const [page,products] of chunk.pages)cachedView.set(page,products);dirty=true;scheduleProductPaint(true);});loadingCache.set(key,read);return read;};
        productPageLoader={commit,prioritize:(page,size)=>void readCachePages(cachedView.window(page,size).missing)};
        cacheHydration=(async()=>{const missing=snapshot.knownPages.filter(page=>!cachedView.pages.has(page));for(let start=0;start<missing.length&&stillCurrent();start+=8){await readCachePages(missing.slice(start,start+8));await new Promise(resolve=>setTimeout(resolve,0));}if(stillCurrent()){dirty=true;commit();refreshProductMetricsView(true);}})().catch(()=>{});
        if(snapshot.recordedComplete){
          if(snapshot.total){
            metricsStarted=true;
            void loadStoreMetrics(()=>platform.readProducts({...productReadOptions(),metricsOnly:true}));
          }
          const {total}=await scheduledProductRead({...productReadOptions(),page:1,pageSize:1,countOnly:true,includeMetrics:false},200);
          if(!stillCurrent())return;
          checkingProductCount=false;
          // Equal counts do not prove unchanged stock/title/price. Keep the snapshot
          // usable while fresh source pages are read in the background.
          if(!total)state.metricsLoaded=true;
          force=true;
          refreshProductMetricsView();
        }
      }
    }
    const data=await scheduledProductRead({...productReadOptions(),page:1,pageSize:productFetchPageSize,
      storeList:true,storeMetrics:true,reportShopCount:true,includeMetrics:initialLoad&&!metricsStarted},200);
    if(!stillCurrent())return;
    if(!Array.isArray(data.products))throw new Error('商品返回格式无效');
    const currentContext=state.context&&['origin','region','sellerId'].every(key=>state.context[key]===data.context[key])?state.context:data.context;
    freshDataset=createPagedProductDataset({total:data.total,pageSize:data.pageSize,pages:new Map([[1,data.products]])});
    Object.assign(state,{context:currentContext,warnings:data.warnings||[],loadedAt:Date.now(),loading:false});dirty=true;commit();
    if(ownChecksEnabled){
      ownChecks=undefined;
      void restoreOwnChecks(currentContext).catch(()=>{});
    }
    void restoreProductTitleMarkers(data.context);
    void restoreNativeEditorPending(data.context);
    if(data.metricsToken){metricsAllowedProductIds=new Set(data.products.map(product=>product.id));void loadStoreMetrics(()=>platform.readProductMetrics(data.metricsToken),{token:data.metricsToken,allowedProductIds:metricsAllowedProductIds});}
    else if(data.total===0)state.metricsLoaded=true;
    notifyPanel();
    refreshProductMetricsView(true);
    await cacheHydration;if(!stillCurrent())return;
    cacheContext=data.context;cached=await prepareProductCache(data,force,cachedSnapshot&&cachedView?{...cachedSnapshot,pages:cachedView.pages}:undefined).catch(()=>null);
    if(!stillCurrent())return;
    if(cached?.inheritedPages?.length){productCacheRevalidating=true;productSnapshotAt=cached.snapshotAt;if(!cachedView)cachedView=createPagedProductDataset({total:data.total,pageSize:data.pageSize,pages:cached.pages});}
    const loadedPages=cached?.pages??new Map([[1,data.products]]);
    const pageCount=Math.ceil(data.total/data.pageSize);
    if(loadedPages.size>1){dirty=true;commit();refreshProductMetricsView(true);}
    // Cached pages remain a usable snapshot, but only responses from this read
    // belong to the fresh dataset. A matching fingerprint does not verify stock.
    const missingPages=Array.from({length:Math.max(0,pageCount-1)},(_,index)=>index+2).filter(page=>!freshDataset.pages.has(page));
    loadScope=readScope();
    const optionsFor=page=>({...productReadOptions(),page,pageSize:data.pageSize,storeList:true,includeMetrics:false,
      ...(data.productReportToken?{productReportToken:data.productReportToken}:{})});
    const jobs=new Map();
    const readPage=(page,priority=0)=>{
      const options=optionsFor(page),existing=jobs.get(page);
      if(existing){coreReads.promote(['products',options],loadScope,priority);return existing;}
      const job=scheduledProductRead(options,priority,loadScope).then(value=>{
        if(!stillCurrent())return;
        if(value.total!==data.total||value.pageSize!==data.pageSize)throw new Error('加载期间商品总量或接口分页发生变化，请重新加载。');
        freshDataset.set(page,value.products);loadedPages.set(page,value.products);cachePages.set(page,value.products);
        for(const product of value.products)metricsAllowedProductIds?.add(product.id);
        prioritizeVisibleProductMetrics();
        dirty=true;scheduleProductPaint(true);if(cachePages.size>=10)void flushCache();
      }).catch(error=>{if(!firstError){firstError=Object.assign(new Error(`第 ${page} 页加载失败：${error.message}`),{scopeChanged:error.scopeChanged===true,readBlocked:error.readBlocked===true});coreReads.cancelScope(loadScope,firstError,error.scopeChanged||error.readBlocked?undefined:key=>key[0]==='products');}});
      jobs.set(page,job);return job;
    };
    productPageLoader={commit,prioritize:(page,size)=>{for(const source of freshDataset.window(page,size).missing)void readPage(source,100);}};
    const pending=missingPages.map(page=>readPage(page));
    productPageLoader.prioritize(state.page,state.pageSize);
    await Promise.all(pending);if(!stillCurrent())return;
    await flushCache();commit();productPaint.flush();
    if(firstError)throw firstError;
    if(stillCurrent()&&state.products.length!==data.total){
      if(cached)await discardProductCache(data.context,cached.generation).catch(()=>{});
      throw new Error('商品列表没有加载完整，请重新加载。');
    }
  }catch(error){
    if(stillCurrent()){
      if(error.scopeChanged)invalidateContext(ctx.epoch);
      else{state.error=checkingProductCount?'商品数量核对失败：'+error.message:error.message;}
    }
  }finally{
    await flushCache();
    if(stillCurrent()){commit();productPaint.flush();state.loading=false;productListLoading=false;checkingProductCount=false;refreshProductMetricsView(true);}
  }
}
function invalidateContext(epoch){
  ownChecks=undefined;ownCheckEpoch++;
  checkStatus='all';checkMinimum=0;
  document.querySelector('dialog.domestic-drawer[open]')?.close();
  coreReads.cancelScope(readScope());productPaint.cancel();productDataset=null;productPageLoader=null;visibleMetricsSession=null;productSnapshotAt=0;productCacheRevalidating=false;
  replacementState={records:[],pending:null};
  replacementExpected=null;
  disposeTitleWorkspace();
  stopFlashExclusionWatch?.();stopFlashExclusionWatch=null;flashExclusionWatchContext='';
  scopeGeneration++;loadSerial++;ctx={...ctx,epoch,connected:false,canReadProducts:false,canReadOpportunities:false};
  studioHistoryShop=null;studioHistoryFilter.shop='current';studioHistoryFilter.limit=8;studioHistorySerial++;
  currencyRegion=null;
  collectionScope=null;collectionLoading=false;collectionError='';collectionBusy=false;
  structuredUploads.clear();
  healthBusy=false;
  opportunities=newOpportunityState();
  opportunityMatch=null;
  flashSale=newFlashSaleState();
  flashPlan=null;flashTask=null;flashFullRead=null;
  productCategories=[];productCategoryChildren=new Map();productCategorySelection=[];productCategoryRequest=null;
  productSearchDraft=null;productExposureDraft=null;
  productWrite=null;productWriteBusy=false;productMediaBusy=false;titleQueue=[];trafficFilter=null;
  trafficInputs={days:7,updated:7,limit:0};
  optimizedTitleIds=new Set();
  nativeEditorPending=null;
  productMetricsSerial++;
  productMetricsLoading=false;productListLoading=false;checkingProductCount=false;productStats=new Map();reloadClearedMetrics=false;
  for(const controller of active.values())controller.abort();
  Object.assign(state,{products:[],selected:new Set(),total:null,loading:false,context:null,metricsLoaded:false,loadedAt:null,titleProduct:null,titleResult:'',error:'页面或店铺已切换，旧页面数据已清除。请从网页内入口重新打开。',warnings:[]});
  if(modal.open)modal.close();render();
  if(state.view==='studio')void refreshAiHistory().catch(error=>toast(error.message));
}
function highlightOpportunityCollection(){
  if(state.view!=='opportunities')return;
  const menu=document.querySelector('.opportunity-collect-menu');
  if(menu){menu.open=true;menu.scrollIntoView({block:'center',behavior:'instant'});menu.querySelector('summary')?.focus();}
}
if(platform.isExtension)chrome.runtime.onMessage.addListener((message,sender)=>{
  if(sender.id!==chrome.runtime.id||!ui)return;
  if(message?.type==='SUSPENDED_CAPTCHA')toast('采集已暂停，请在原页面完成登录或安全验证。完成后会自动核对并继续。');
  if(message?.type==='PAGE_CONTEXT_INVALIDATED'&&message.epoch>ctx.epoch)invalidateContext(message.epoch);
  if(message?.type==='PRODUCT_DEACTIVATE_PROGRESS'&&productWriteBusy&&productWrite?.requestId===message.requestId){
    const status=modal.querySelector('[data-product-deactivate-progress]');
    if(status)status.textContent=`正在下架 ${productWrite.productIds.length} 件商品（第 ${message.batch}/${message.totalBatches} 组）…`;
  }
  if(message?.type==='PANEL_OPEN_VIEW'&&embeddedPanelId&&message.panelId===embeddedPanelId&&message.view==='opportunities'&&
    ctx.canReadOpportunities&&!titleWorkspaceBusy&&!productWriteBusy&&!productMediaBusy&&!flashTask?.running&&!active.size){
    state.view='opportunities';state.titleProduct=null;
    render();
    if(message.highlightCollect)highlightOpportunityCollection();
    void persistPreferences().catch(()=>{});
    const loaded=!opportunities.loaded&&!opportunities.error?loadOpportunities():refreshOpportunityCollections();
    if(message.highlightCollect)void loaded.then(()=>highlightOpportunityCollection());
  }
  if(message?.type==='PANEL_NATIVE_INTENT'&&embeddedPanelId&&message.panelId===embeddedPanelId)void consumeNativeWorkspaceIntent(message.intentToken).catch(error=>toast(error.message));
});
let nativeWorkspaceBusy=false;
async function consumeNativeWorkspaceIntent(intentToken){
  if(!intentToken||nativeWorkspaceBusy)return;
  if(active.size||titleWorkspaceBusy||productWriteBusy||productMediaBusy||flashTask?.running)throw new Error('当前任务尚未结束，请完成后重新打开商品工具。');
  nativeWorkspaceBusy=true;const generation=scopeGeneration;
  try{
    const reply=await chrome.runtime.sendMessage({type:'CLAIM_NATIVE_WORKSPACE',intentToken,contextEpoch:ctx.epoch});
    if(!reply?.ok)throw Object.assign(new Error(reply?.error||'商品工具入口未完成。'),{scopeChanged:!!reply?.scopeChanged});
    const intent=reply.data;state.view='products';state.titleProduct=null;render();
    while(productListLoading&&generation===scopeGeneration)await new Promise(resolve=>setTimeout(resolve,50));
    if(!state.loadedAt)await loadProducts();
    if(generation!==scopeGeneration)return;
    const current=(await platform.readProducts({...productReadOptions(),scopeOnly:true,includeMetrics:false})).context;
    if(current.sellerId!==intent.expected.sellerId||current.region!==intent.expected.region||current.origin!==intent.expected.origin)throw new Error('当前店铺与商品工具的来源不符，请重新打开。');
    const targets=intent.targetIds.map(id=>state.products.find(product=>product.id===id));
    if(!targets.length||targets.some(product=>!product))throw new Error('部分商品未能从当前店铺读取，请同步商品后重试。');
    if(intent.action==='download')await showProductOriginalDownload(null,intent.targetIds);
    else if(intent.action==='image')await showProductImageBatch(null,intent.targetIds);
  }finally{nativeWorkspaceBusy=false;}
}

function showColumns(){
  const groups=[['basic','基础数据'],['video','视频数据'],['card','商品卡数据']];
  const body=groups.map(([key,label])=>`<section class="column-group">
    <div class="group-head"><h3>${label}</h3><div class="actions">
      ${btn('全选','metric-all',`data-group="${key}"`)}${btn('取消全选','metric-none',`data-group="${key}"`)}
    </div></div>
    <div class="columns">${metrics.options.filter(item=>item.category===key).map(item=>
      `<label class="metric-label"><input type="checkbox" data-metric="${esc(item.key)}" ${state.selectedMetrics.includes(item.key)?'checked':''}>${esc(item.label)}</label>`
    ).join('')}</div></section>`).join('');
  const count=`<div class="column-summary"><span id="metric-count">已选 ${state.selectedMetrics.length} 项</span></div>`;
  modal.innerHTML=dialogLayout('商品数据列显示设置',count+body,{
    header:btn('取消','close-modal'),
    footer:`<p class="warning" id="metric-warning" role="status"></p>`
  });
  if(!modal.open)modal.showModal();
}
async function changeMetrics(next){
  if(next.length<4){document.getElementById('metric-warning').textContent='至少需要选择 4 个字段';modal.querySelectorAll('[data-metric]').forEach(input=>input.checked=state.selectedMetrics.includes(input.dataset.metric));return;}
  const open=modal.open&&!!modal.querySelector('#metric-count'),focused=document.activeElement;
  const focus=focused?.hasAttribute('data-metric')?`[data-metric="${CSS.escape(focused.dataset.metric)}"]`:
    focused?.matches('[data-action="metric-all"],[data-action="metric-none"]')?`[data-action="${focused.dataset.action}"][data-group="${CSS.escape(focused.dataset.group)}"]`:null;
  const body=modal.querySelector('.modal-body'),scroll=body?{top:body.scrollTop,left:body.scrollLeft}:null;
  state.selectedMetrics=next;render();
  if(open){
    showColumns();
    if(scroll){const body=modal.querySelector('.modal-body');body.scrollTop=scroll.top;body.scrollLeft=scroll.left;}
    if(focus)modal.querySelector(focus)?.focus({preventScroll:true});
  }
  await persistPreferences();
}
function optimize(ids){
  const selected=ids.map(id=>state.products.find(item=>item.id===id)).filter(Boolean);
  if(!selected.length)throw new Error('请先选择要优化的商品。');
  titleQueue=selected.map(item=>item.id);
  const selection=selected.length===1?selected[0].title:`已选择 ${selected.length} 件商品`;
  modal.innerHTML=dialogLayout('选择标题优化方式',`<p class="dialog-summary">${esc(selection)}</p>
    <div class="dialog-choice">
      <label class="check"><input type="radio" name="mode" value="native" checked>官方AI建议（免费）</label>
      <label class="check"><input type="radio" name="mode" value="ai">AI优化标题（消耗AI额度）</label>
    </div>${notice('官方建议在商家编辑页按原流程应用并更新。AI 优化标题进入预览工作台。')}`,{
    size:'compact',header:'',footer:btn('取消','close-modal')+btn('确认并继续','enter-title',`data-id="${esc(titleQueue[0])}" class="primary"`)
  });
  if(!modal.open)modal.showModal();
}
async function optimizeProductBatch(){
  const products=rows(),context=state.context,generation=scopeGeneration;
  if(state.selected.size){optimize(products.filter(product=>state.selected.has(product.id)).map(product=>product.id));return;}
  if(productMetricsLoading)throw new Error('请等待曝光数据加载完成后再批量优化。');
  const ids=context?.region?await getOptimizedTitleIds(context).catch(()=>optimizedTitleIds):optimizedTitleIds;
  if(generation!==scopeGeneration||state.view!=='products')return;
  const eligible=selectTitleOptimizeDefaultCandidates(products).filter(product=>!ids.has(product.id));
  if(!eligible.length)throw new Error('没有符合批量优化条件的商品。');
  optimize(eligible.map(product=>product.id));
}
async function runOfficialTitleBatch(ids){
  if(!ids.length||!state.context)return;
  const generation=scopeGeneration,expected=state.context;productWriteBusy=true;notifyPanel();modal.close();render();
  try{
    const result=await platform.openOfficialEditorBatch(ids,expected,ctx.epoch);if(generation!==scopeGeneration)return;
    nativeEditorPending=result.pending??null;
    const succeeded=new Set(result.succeededIds??[]);for(const id of succeeded){optimizedTitleIds.add(id);state.selected.delete(id);}
    if(succeeded.size)await saveOptimizedTitleIds(expected,succeeded).catch(()=>toast('商品已更新，优化记录未能保存到本机。'));
    if(generation!==scopeGeneration)return;
    const reason=result.message||result.failed?.at(-1)?.reason;
    toast(`商品优化已处理：成功 ${result.successCount}，失败 ${result.failCount}，待确认 ${result.pendingCount}。`+(reason?reason+'。':'')+'请刷新商品数据。');
  }finally{if(generation===scopeGeneration){productWriteBusy=false;notifyPanel();render();}}
}
function trafficItems(){
  if(!trafficFilter||!state.metricsLoaded||trafficFilter.loading||productMetricsLoading)return [];
  const form=modal.querySelector('#traffic-filters');
  if(!form?.checkValidity())return [];
  const values=new FormData(form);
  const now=Date.now(),days=Number(values.get('days')),updated=Number(values.get('updated')),limit=Number(values.get('limit'));
  const age=value=>Math.ceil(Math.abs(now-Number(value)*1000)/86400000);
  return state.products.filter(product=>!(age(product.create_time)<days||product.update_time&&age(product.update_time)<updated)&&
    (metricNumber(productStats.get(product.id)?.impression_cnt)??0)<=limit);
}
function refreshTrafficPreview(){
  const form=modal.querySelector('#traffic-filters');
  if(!form||!trafficFilter)return;
  const items=trafficItems(),list=form.querySelector('output');
  list.textContent=trafficFilter.loading||productMetricsLoading?'正在读取曝光数据…':
    trafficFilter.error||(state.metricsLoaded?`符合条件 ${items.length} 件`:'暂无已读取的曝光数据');
  for(const button of form.querySelectorAll('[data-traffic-action]'))button.disabled=!items.length;
  for(const button of form.querySelectorAll('[data-action="traffic-range"]'))button.setAttribute('aria-pressed',String(Number(button.dataset.days)===trafficFilter.days));
}
async function readTrafficRange(days){
  const view=trafficFilter;
  if(!view||view.loading||productMetricsLoading)return;
  const range=recentProductDates(days);
  Object.assign(view,{loading:true,error:''});
  refreshTrafficPreview();
  try{
    const success=await loadStoreMetrics(()=>platform.readProducts({...productReadOptions(),dateRange:range,metricsOnly:true}),{range});
    if(view!==trafficFilter)return;
    if(success){
      dateRange=range;view.days=days;
      const form=root.querySelector('#product-filters');
      if(form){form.elements.dateStart.value=range[0];form.elements.dateEnd.value=range[1];captureProductFilterDraft(form.elements.dateStart);}
    }else view.error='曝光数据读取失败，已保留此前日期。';
  }catch(error){if(view===trafficFilter)view.error=error.message;}
  finally{if(view===trafficFilter){view.loading=false;refreshTrafficPreview();}}
}
function openTrafficFilter(){
  if(productWriteDisabled())throw new Error('请等当前商品数据加载或操作完成。');
  trafficFilter={days:[7,15,30].find(days=>recentProductDates(days).join()===dateRange.join()),error:'',loading:false};
  const choices=[7,15,30].map(days=>btn(days+'天','traffic-range',`data-days="${days}"`)).join('');
  modal.innerHTML=`<form id="traffic-filters" class="modal-layout" aria-labelledby="app-modal-title">
    <header class="modal-head"><h2 id="app-modal-title">清理无流量商品</h2>${btn('关闭','close-modal')}</header>
    <div class="modal-body"><p class="tk-traffic-scope" id="tk-traffic-scope">从全部已读取商品中匹配，列表筛选和勾选不影响范围。缺少曝光数据的商品按 0 次曝光计算。</p>
    <div class="fields">
      <label class="field">上架超过（天）<input name="days" type="number" min="1" step="any" value="${esc(trafficInputs.days)}" required></label>
      <label class="field">修改超过（天）<input name="updated" type="number" min="1" step="any" value="${esc(trafficInputs.updated)}" required></label>
      <label class="field">总曝光（小于等于）<input name="limit" type="number" min="0" step="any" value="${esc(trafficInputs.limit)}" required></label>
    </div><div class="toolbar" role="group" aria-label="统计天数">${choices}</div></div>
    <footer class="modal-foot"><output role="status" class="modal-foot-status"></output>
      ${btn('一键下架','traffic-deactivate','data-traffic-action aria-describedby="tk-traffic-scope" disabled')}${btn('一键激活','traffic-optimize','data-traffic-action aria-describedby="tk-traffic-scope" class="primary" disabled')}</footer></form>`;
  modal.showModal();
  refreshTrafficPreview();
}
function productWriteDisabled(){return !ctx.canReadProducts||!state.context||productListLoading||productWriteBusy?'disabled':'';}
function confirmProductAction(action,ids,title){
  if(productWriteDisabled())throw new Error('请等当前商品数据加载或操作完成。');
  const items=state.products.filter(p=>ids.includes(p.id));
  if(!items.length)throw new Error('请先选择商品。');
  const label={delete:'删除',deactivate:'下架',title:'修改标题'}[action];
  productWrite={action,productIds:items.map(p=>p.id),expected:state.context,title,previousTitle:action==='title'?items[0].title:undefined};
  modal.innerHTML=dialogLayout(`确认${label}`,`<p class="dialog-summary">将在当前店铺${label} ${items.length} 件商品。</p>
    ${action==='deactivate'?'<p role="status" data-product-deactivate-progress hidden></p>':''}
    ${action==='delete'?'<p class="warning">删除后无法恢复。</p>':''}
    ${title?`<p>新标题：${esc(title)}</p>`:''}
    <ul class="product-action-list">${items.map(p=>`<li>${esc(p.title)} <small>ID ${esc(p.id)}</small></li>`).join('')}</ul>`,{
    header:'',footer:btn('取消','close-modal')+btn('确认'+label,'confirm-product-write',`class="${action==='delete'?'danger-primary':'primary'}"`)
  });
  if(!modal.open)modal.showModal();
}
async function commitProductAction(button){
  const operation=productWrite;
  if(!operation||productWriteDisabled())return;
  productWriteBusy=true;button.disabled=true;notifyPanel();
  const generation=scopeGeneration;
  if(operation.action==='deactivate'){
    operation.requestId=crypto.randomUUID();
    const status=modal.querySelector('[data-product-deactivate-progress]');
    status.textContent=`正在下架 ${operation.productIds.length} 件商品…`;
    status.hidden=false;
  }
  try{
    const outcome=await platform.writeProducts(operation,ctx.epoch);
    if(scopeGeneration!==generation)return;
    if(outcome.succeeded.length||outcome.unknown.length)await discardProductCache(operation.expected).catch(()=>{});
    if(scopeGeneration!==generation)return;
    const succeeded=new Set(outcome.succeeded);
    const titleUpdated=outcome.status==='updated'&&outcome.verification!=='unconfirmed';
    if(operation.action==='title'&&(titleUpdated||outcome.status==='pending_review')){
      for(const id of succeeded)optimizedTitleIds.add(id);
      if(succeeded.size&&operation.expected.region)void saveOptimizedTitleIds(operation.expected,succeeded).catch(()=>{});
    }
    state.products=operation.action==='title'?
      state.products.map(p=>succeeded.has(p.id)&&titleUpdated?{...p,title:operation.title}:p):
      state.products.filter(p=>!succeeded.has(p.id));
    if(operation.action!=='title'){productDataset=null;productPageLoader=null;}
    if(operation.action!=='title')state.total-=succeeded.size;
    else if(succeeded.has(state.titleProduct?.id)&&titleUpdated)state.titleProduct=state.products.find(p=>p.id===state.titleProduct.id);
    for(const id of succeeded)state.selected.delete(id);
    productWrite=null;
    state.page=Math.max(1,Math.min(state.page,Math.ceil(rows().length/state.pageSize)));
    render();
    const pending=outcome.unknown.length>0;
    const failed=outcome.failed.length>0;
    const refresh=operation.action!=='title'&&succeeded.size>0&&!pending;
    const summary=outcome.status==='pending_review'?'已提交审核':outcome.verification==='unconfirmed'?'已提交修改':`成功 ${succeeded.size} 件`;
    modal.innerHTML=dialogLayout('商品操作结果',`<p class="dialog-summary" ${refresh?'data-product-write-refresh':''}>${summary}${failed?`，失败 ${outcome.failed.length} 件`:''}${pending?`，待核验 ${outcome.unknown.length} 件`:''}</p>
      ${outcome.reason?`<p role="status">${esc(outcome.reason)}</p>`:''}
      ${operation.action==='deactivate'&&pending?'<p class="muted">本轮下架已停止，未确认下架的商品仍保留在列表中。</p>':''}
      ${failed?`<ul>${outcome.failed.map(item=>`<li>${esc(item.id)} · ${esc(item.reason)}</li>`).join('')}</ul>`:''}`,{size:'compact'});
    if(!modal.open)modal.showModal();
  }catch(error){
    if(scopeGeneration!==generation)return;
    void discardProductCache(operation.expected).catch(()=>{});
    productWrite=null;
    modal.innerHTML=dialogLayout('商品操作未完成',`<p role="alert">${esc(error.message)}</p>`,{size:'compact'});
    if(!modal.open)modal.showModal();
  }finally{if(scopeGeneration===generation){productWriteBusy=false;render();}}
}
function defaultTitlePrompt(){return ui.titleWorkspace?.defaultPrompt||ui.pages.products?.titleWorkspace?.defaultPrompt||'';}
function readSettingsForm(){
  const values=new FormData(document.getElementById('ai-settings'));
  const preset=presets.find(item=>item.id===values.get('preset'))??presets[0];
  return {settings:{preset:preset.id,type:preset.type,baseUrl:String(values.get('baseUrl')??'').trim(),
    textModel:String(values.get('textModel')??'').trim(),imageModel:String(values.get('imageModel')??'').trim(),imageProtocol:values.get('imageProtocol')||''},
    key:String(values.get('apiKey')??'').trim()};
}
async function saveSettings(){
  const {settings,key}=readSettingsForm();
  settings.baseUrl=normalizeBaseUrl(settings.baseUrl);
  await platform.saveLocal({settings});
  await platform.saveKey(key,settings);
  freeStudioModel='';
  for(const draft of studioSourceDrafts.values())draft.modelCode=settings.imageModel;
  state.settings=settings;state.apiKey=key;settingsDraft=null;
  if(state.view==='settings')render();
  toast('配置已保存，Key 仅保留在本次浏览器会话。');
}
function editProviderAddress(input){
  const draft=readSettingsForm(),previous=settingsDraft?.settings??state.settings;
  let changed;
  try{changed=platform.providerScope(draft.settings)!==platform.providerScope(previous);}
  catch{changed=draft.settings.baseUrl!==previous.baseUrl;}
  if(changed){
    draft.key='';input.form.elements.apiKey.value='';state.models=[];
    root.querySelector('#model-options').replaceChildren();
  }
  settingsDraft=draft;
}
async function loadProviderModels(button){
  const draft=readSettingsForm(),scope=platform.providerScope(draft.settings);
  button.disabled=true;
  try{
    const result=await platform.callAI('listModels',{...draft.settings,apiKey:draft.key},{});
    if(!button.isConnected)return;
    const current=readSettingsForm();
    if(platform.providerScope(current.settings)!==scope)return;
    settingsDraft=current;state.models=result.models;render();
    toast(`已获取 ${result.models.length} 个模型。${result.hasMore?'服务还有后续结果，可手动填写模型 ID。':''}`);
  }finally{button.disabled=false;}
}
function config(){return {...state.settings,apiKey:state.apiKey};}
async function prepareOwnImageInput(provider,input,signal){
  if(provider.type!=='gemini')return input;
  const references=input.images??(input.image?[input.image]:[]);
  const images=await Promise.all(references.map(async reference=>{
    if(typeof reference!=='string'||!reference.startsWith('https:'))return reference instanceof Blob?readStudioImage(reference):reference;
    const response=await fetch(reference,{credentials:'omit',redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(25000)]):AbortSignal.timeout(25000)});
    if(!response.ok)throw new Error('参考图下载失败（HTTP '+response.status+'）');
    const blob=await response.blob();if(!acceptedStudioImages.split(',').includes(blob.type))throw new Error('参考图没有返回支持的图片，请检查图片地址或平台验证。');
    return readStudioImage(blob);
  }));
  return {...input,images,image:undefined};
}
async function productMediaDialogOptions(id,nativeIds){
  const epoch=ctx.epoch,generation=scopeGeneration;
  if(!ctx.canReadProducts||!state.context)throw new Error('请在已登录的商家后台读取商品后再次打开。');
  let expected=state.context;
  if(!expected.region){
    try{expected=(await platform.readProducts({...productReadOptions(),scopeOnly:true,includeMetrics:false})).context;}
    catch(error){if(error.scopeChanged&&generation===scopeGeneration)invalidateContext(ctx.epoch);throw error;}
  }
  if(generation!==scopeGeneration||state.view!=='products')return null;
  const filtered=rows();
  const selection=nativeIds?resolveProductMediaTargets(state.products,new Set(nativeIds),[]):id?resolveProductMediaTargets(state.products,new Set([id]),[]):resolveProductMediaTargets(filtered,state.selected,productPage(filtered));
  return {...selection,expected,contextEpoch:epoch,
    readDetail:async productId=>{
      try{return await readMerchantProductMedia(productId,expected,epoch);}
      catch(error){if(error.scopeChanged&&generation===scopeGeneration)invalidateContext(ctx.epoch);throw error;}
    },
    isCurrent:()=>generation===scopeGeneration&&ctx.epoch===epoch&&state.view==='products',
    onBusy:busy=>{productMediaBusy=busy&&generation===scopeGeneration;notifyPanel();}
  };
}
async function showProductImageBatch(id,nativeIds){
  const options=await productMediaDialogOptions(id,nativeIds);
  if(!options)return;
  const provider=config(),model=provider.imageModel;
  openProductImageBatch(modal,{...options,model,providerType:provider.type,
    prepare:async items=>{
      if(!provider.apiKey)throw new Error('请先在插件配置中填写 API Key。');
      if(!model)throw new Error('请先在插件配置中填写图片模型 ID。');
    },
    generate:async(input,signal)=>platform.callAI('generateImage',provider,await prepareOwnImageInput(provider,input,signal),signal),
    onSave:async task=>{
      const index=state.tasks.findIndex(savedTask=>savedTask.id===task.id);
      if(index===-1)state.tasks.unshift(task);else state.tasks[index]=task;
      await persistTask(task);
    }
  });
}
async function showProductOriginalDownload(id,nativeIds){
  const options=await productMediaDialogOptions(id,nativeIds);
  if(options)openProductOriginalDownload(modal,{...options,download:platform.download});
}
async function submitSourceStudioDraft(draft){
  if(studioSubmitting||structuredUploads.size)return;
  const snapshot=structuredClone(draft),provider=config(),generation=scopeGeneration;
  const current=()=>generation===scopeGeneration&&state.view==='studio'&&platform.providerScope(config())===platform.providerScope(provider)&&state.apiKey===provider.apiKey;
  let requests;
  if(SOURCE_STUDIO_SET_MODES.includes(snapshot.mode))requests=buildSourceStudioSetRequests(ui.pages.studio,snapshot,{supportsCount:provider.type!=='gemini'});
  else{
    requests=buildStudioRequests(ui.pages.studio,{mode:snapshot.mode,model:snapshot.modelCode,size:sourceStudioAspectSize(snapshot.aspectRatio),count:snapshot.count,
      country:snapshot.country,language:snapshot.language,description:snapshot.description,productCategory:snapshot.productCategory,options:snapshot.creativeOptions,
      images:snapshot.images.map(image=>image.url),styleReference:snapshot.styleReference?.url});
    if(provider.type==='gemini')requests=requests.flatMap(request=>Array.from({length:request.input.count},(_,index)=>({...request,
      label:request.label+` · ${index+1}/${request.input.count}`,input:{...request.input,count:1,prompt:request.input.prompt+`\n本次生成第 ${index+1} / ${request.input.count} 张，只输出 1 张独立图片。`}})));
  }
  const groupId=crypto.randomUUID();studioSubmitting=true;render();
  try{
    for(const request of requests){
      if(!current())throw new Error('页面或 AI 服务配置已变化，尚未发送的任务已停止。');
      const sourceImages=request.product?[snapshot.images[request.product.index]]:snapshot.images;
      await runTask('image',request.input,snapshot.modelCode,request.label,{groupId,studioMode:snapshot.mode,sourceImages:structuredClone(sourceImages),
        ...(request.product?{batchProduct:request.product}:{}),isCurrent:current});
    }
  }finally{studioSubmitting=false;render();}
}
async function runTask(kind,input,model,workflow,metadata={}){
  const provider={...config(),model,...(kind==='image'?{imageModel:model}:{textModel:model})};
  if(!provider.apiKey)throw new Error('请先在插件配置中填写 API Key。');if(!model)throw new Error('请先在插件配置中填写本次使用的模型 ID。');
  if(metadata.isCurrent&&!metadata.isCurrent())throw new Error('页面或 AI 服务配置已变化，任务尚未发送。');
  const id=crypto.randomUUID(),controller=new AbortController();
  const {isCurrent,...savedMetadata}=metadata;
  const task={id,kind,prompt:input.prompt,model,status:'生成中',createdAt:Date.now(),...savedMetadata,...(workflow?{workflow}:{}),
    ...(kind==='title'?{productId:state.titleProduct?.id,sellerId:state.context?.sellerId}:{})};
  state.tasks.unshift(task);active.set(id,controller);render();
  let submitted=false;
  try{
    try{await persistTask(task);}catch{toast('本地任务记录暂时无法保存，生成完成后可立即下载。');}
      const requestInput=kind==='image'?await prepareOwnImageInput(provider,input,controller.signal):input;
      if(controller.signal.aborted)throw new DOMException('任务已停止','AbortError');
      if(isCurrent&&!isCurrent())throw new Error('页面或 AI 服务配置已变化，任务尚未发送。');
      submitted=true;
      const result=await platform.callAI(kind==='image'?'generateImage':'generateText',provider,requestInput,controller.signal);
    task.status='已完成';task.text=result.text||'';task.images=result.images||[];task.remoteId=result.id||'';
    if(kind==='image'&&Number.isInteger(input.count)&&task.images.length!==input.count){
      task.status='待核对';throw Object.assign(new Error(`服务返回 ${task.images.length} 张图片，请求为 ${input.count} 张；已保存实际结果，请核对后再操作。`),{outcomeUnknown:true});
    }
    if(kind==='title'){
      task.text=String(result.text||'').trim().slice(0,ui.titleWorkspace?.titleMaxLength||255);
      if(task.text.length<(ui.titleWorkspace?.titleMinLength||30))throw new Error('生成的新标题少于30个字符，请核对生成结果后再决定是否重试。');
      if(state.titleProduct?.id===task.productId&&state.context?.sellerId===task.sellerId)state.titleResult=task.text;
    }
    return result;
  }catch(error){
    const status=Number(error.status),unconfirmed=submitted&&(error.outcomeUnknown===true||controller.signal.aborted||
      ['TIMEOUT','NETWORK_ERROR','EMPTY_IMAGE'].includes(error.code)||status>=500||
      (error.code==='INVALID_RESPONSE'&&(!status||status<400)));
    task.status=unconfirmed?'待核对':'生成失败';task.error=error.message;throw error;
  }
  finally{try{await persistTask(task);}catch{task.error=(task.error?task.error+'；':'')+'任务未能保存到本机，请及时下载。';}active.delete(id);render();}
}
async function generateTitle(){
  await titleWorkspaceController?.generate();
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
  const response=await fetch(parsed,{credentials:'omit'});if(!response.ok)throw new Error('图片下载失败：'+response.status);platform.download(await response.blob(),name);
}
root.addEventListener('submit',async event=>{
  event.preventDefault();
  try{
    if(event.target.id==='ai-settings'){await saveSettings();return;}
    if(event.target.id==='product-fetch-settings'){
      const values=new FormData(event.target),size=Number(values.get('fetchSize')),count=Number(values.get('hotSales'));
      const categoryLimit=Number(values.get('categoryLimit'));
      if(!Number.isFinite(count)||count<1||count>50)throw new Error('热销同款数量范围：1-50');
      if(!productFetchSizes.includes(size))throw new Error('商品管理每页数量只能选择 50 或 100。');
      if(!Number.isInteger(categoryLimit)||categoryLimit<1||categoryLimit>500)throw new Error('每个类目最多商机数范围：1-500');
      await platform.saveLocal({productFetchSize:size,hotSales:count,[OPPORTUNITY_CATEGORY_LIMIT_KEY]:categoryLimit});
      productFetchPageSize=size;hotSales=count;opportunityCategoryLimit=categoryLimit;pluginConfigDraft=null;
      toast('配置保存成功');
      return;
    }
    if(event.target.id==='cache-settings'){await clearSelectedCaches();return;}
    if(event.target.id==='flash-search'){
      await applyFlashFilters();return;
    }
    if(event.target.id==='flash-activity'){
      if(flashTask?.running)return;
      flashSale.config=flashFormValues(event.target);
      if(flashSale.config.timeType==='custom'&&flashSale.config.start>=flashSale.config.end)throw new Error('结束时间应晚于开始时间。');
      showFlashSalePreview();return;
    }
    if(event.target.id==='opportunity-search'){
      await loadOpportunities({page:1,keyword:String(new FormData(event.target).get('keyword')??''),categoryInfos:opportunities.categoryDraft});
      return;
    }
    if(event.target.id==='product-filters'){
      if(state.loading)return;
      const f=new FormData(event.target),range=[f.get('dateStart'),f.get('dateEnd')];
      if(!range[0]||!range[1]||range[0]>range[1])throw new Error('请选择有效的曝光数据时间。');
      const categoryIds=new Set(productCategorySelection.map(item=>String(item.cate_id)));
      const categories=productCategories.filter(item=>item.path.some(id=>categoryIds.has(id))).map(item=>item.id);
      const changed=range.join()!==dateRange.join();
      if(changed&&ctx.connected&&!await reloadProductMetrics(range))return;
      dateRange=range;
      state.filters={...state.filters,keyword:f.get('keyword'),categoryIds:categories,days:f.get('days'),updateDays:f.get('updateDays')};
      applyProductFilters();
      return;
    }
    if(event.target.id==='exposure-filters'){
      if(state.loading)return;
      const values=new FormData(event.target);
      state.filters.exposure=exposureOptions().map(field=>{
        const key=field.key||field.field;
        return {key,operator:values.get('op:'+key),value:values.get('val:'+key)};
      }).filter(item=>item.value!=='');
      applyProductFilters();return;
    }
    if(event.target.id==='image-form'){
      if(studioSubmitting)return;
      studioSubmitting=true;
      const submit=event.target.querySelector('[type="submit"]');
      submit.disabled=true;
      captureStudioForm(event.target);
      const model=String(event.target.elements.model?.value??'').trim();
      try{
        if(state.studioType==='free'){
          await runTask('image',{prompt:state.studioPrompt,image:state.studioImage||undefined,size:state.studioSize,count:state.studioCount},model);
        }
      }finally{
        studioSubmitting=false;
        const current=root.querySelector('#image-form [type="submit"]');
        if(current&&state.studioType==='free')current.disabled=false;
      }
    }
  }catch(error){toast(error.message);}
});
async function handleClick(event){
  const button=event.target.closest('button');if(!button||button.disabled)return;
  if(button.hasAttribute('data-xg-toggle'))return;
  try{
    const action=button.dataset.action;
    if(flashTask?.running&&['sync-flash','retry-flash-category','reset-flash-filters','flash-list','flash-sort','flash-exclude','flash-restore','flash-restore-all','save-flash-group','flash-page','preview-flash-skus','open-flash-sku-batch'].includes(action))return;
    if(state.view==='flashsales'&&flashSale.loading&&!flashSale.categoryLoading&&['flash-list','flash-page'].includes(action))return;
    if(button.dataset.nav){
      if(button.dataset.nav==='operations'){
        button.closest(':popover-open')?.hidePopover();
        if(platform.isExtension)await openOperationsWebsite();
        else window.open(new URL('app.html?view=operations',location.href).href,'_blank','noopener');
        return;
      }
      if(miaoshouBusy){toast('妙手正在处理当前商品，请稍候。');return;}
      if(titleWorkspaceBusy){toast(titleWorkspaceController?.state.phase==='apply'?'标题正在修改，完成后才能离开工作台':'请先停止标题预览，再离开工作台');return;}
      const popover=button.closest(':popover-open');
      if(popover)popover.hidePopover();
      if(state.view==='settings')settingsDraft=readSettingsForm();
      state.view=button.dataset.nav;state.titleProduct=null;
      if(state.view==='collections')collectionScope=null;
      await persistPreferences();render();
      if(popover)root.querySelector('#workspace')?.focus({preventScroll:true});
      if(state.view==='products'&&ctx.canReadProducts){
        const reloadMetrics=reloadClearedMetrics;reloadClearedMetrics=false;
        if(!state.loadedAt)await loadProducts();
        else if(reloadMetrics)await reloadProductMetrics();
      }
      if(state.view==='opportunities'){
        if(!opportunities.loaded&&!opportunities.error)await loadOpportunities();
        else await refreshOpportunityCollections();
      }
      if(state.view==='collections')await loadCollectionScope();
      if(state.view==='studio')await refreshAiHistory();
      if(promotionView()&&flashSale.total===null&&!flashSale.error)await loadFlashSale();
      if(state.view==='exchange'||state.view==='rankings'&&platform.isExtension)await loadCurrencyRegion();
      return;
    }
    if(button.dataset.sort){
      const key=button.dataset.sort,direction=state.sort.key!==key?'asc':state.sort.direction==='asc'?'desc':state.sort.direction==='desc'?'':'asc';
      state.sort=direction?{key,direction}:{};render();root.querySelector(`[data-sort="${CSS.escape(key)}"]`)?.focus({preventScroll:true});return;
    }
    if(button.dataset.studioType){
      const form=root.querySelector('#image-form');
      if(form?.elements.model)captureStudioForm(form);
      changeStudioMode(button.dataset.studioType);render();return;
    }
    switch(button.dataset.action){
      case 'collect-opportunity':{
        const row=opportunities.items.find(item=>String(item.lead_id)===button.dataset.lead);
        if(row)await startOpportunityCollection(opportunities,button.dataset.opportunityCollectionAction,row);break;
      }
      case 'open-resource-studio':openImageStudioResource(button.dataset.mode,mode=>{changeStudioMode(mode);state.view='studio';render();});break;
      case 'reset-plugin-config':{
        pluginConfigDraft={hotSales:1,fetchSize:50,categoryLimit:OPPORTUNITY_CATEGORY_LIMIT_DEFAULT};
        const pageTools=Object.fromEntries(ui.pages.settings.controls.map(control=>[control.key,control.default]));
        await platform.saveLocal({pageTools});state.pageTools=pageTools;
        settingsDraft=readSettingsForm();render();toast('已重置为默认值');break;
      }
      case 'select-all-caches':{
        if(clearingCaches)break;
        const form=root.querySelector('#cache-settings'),inputs=[...form.querySelectorAll('input[name="cache"]:enabled')];
        if(inputs.every(input=>input.checked))selectedCaches.clear();
        else for(const input of inputs)selectedCaches.add(input.value);
        updateCacheControls(form);break;
      }
      case 'nav-collapse':navCollapsed=!navCollapsed;await persistPreferences();render();break;
      case 'load-products':await loadProducts({force:button.dataset.force==='true'});break;
      case 'load-collection-scope':await loadCollectionScope();break;
      case 'flash-lead':await openProductFlashLead();break;
      case 'sync-flash':await loadFlashSale({reload:true,preservePage:true});break;
      case 'open-flash-activities':window.open(flashActivityUrl(),'_blank','noopener');break;
      case 'retry-flash-category':
        if(flashSale.failedCategoryQuery)await loadFlashCategory(flashSale.failedCategoryQuery,{preservePage:flashSale.failedCategoryQuery.categoryId===flashSale.query.categoryId});
        break;
      case 'flash-help':showFlashHelp();break;
      case 'flash-more':{
        const extra=root.querySelector('#flash-extra-filters');
        extra.hidden=!extra.hidden;
        button.setAttribute('aria-expanded',String(!extra.hidden));
        break;
      }
      case 'flash-schedule':await openLocalFlashSchedule();break;
      case 'refresh-flash-schedule':await openLocalFlashSchedule(true);break;
      case 'dismiss-flash-reminder':{
        const view=flashSchedule,now=scheduleNow(),reminder=view&&flashScheduleReminder(view.state,now);
        if(reminder){await saveLocalFlashSchedule(view,{dismissedEndAt:reminder.end,dismissedAt:now});render();}
        break;
      }
      case 'disable-flash-renew':{
        const view=flashSchedule;
        if(view?.state.autoRenew){await saveLocalFlashSchedule(view,{autoRenew:{...view.state.autoRenew,enabled:false}});renderFlashScheduleDialog(view);}
        break;
      }
      case 'run-flash-renew':if(flashSchedule)await runLocalFlashRenew(flashSchedule,true);break;
      case 'flash-renew-progress':if(flashTask?.autoRenew)renderFlashRenewProgress(flashTask);break;
      case 'stop-flash-renew':if(flashTask?.autoRenew&&flashTask.running){flashTask.stop=true;renderFlashTask(flashTask);}break;
      case 'close-flash-advantage':{
        await platform.saveLocal({xg_flash_sale_advantage_closed:true});saved.xg_flash_sale_advantage_closed=true;
        const advantage=button.closest('.flash-advantage-notice');
        if(advantage){advantage.remove();modal.querySelector('[data-action="close-modal"]')?.focus({preventScroll:true});}else render();
        break;
      }
      case 'flash-activity-details':showFlashActivityDetails(button.dataset.id);break;
      case 'reset-flash-filters':await applyFlashFilters(true);break;
      case 'flash-list':flashSale.showExcluded=button.dataset.view==='excluded';if(flashSale.showExcluded)flashSale.selected.clear();flashSale.page=1;render();break;
      case 'flash-sort':flashSale.sort=flashSale.sort==='asc'?'desc':flashSale.sort==='desc'?'':'asc';flashSale.page=1;render();break;
      case 'flash-exclude':await changeFlashExclusion(button,button.dataset.id);break;
      case 'flash-restore':await changeFlashExclusion(button,button.dataset.id,true);break;
      case 'flash-restore-all':await changeFlashExclusion(button,null,true);break;
      case 'save-flash-group':{
        const f=flashSale,field=root.querySelector('#flash-activity [name="groupSize"]');
        const groupSize=Number(field.value);
        if(!Number.isInteger(groupSize)||groupSize<10||groupSize>FLASH_MAX_GROUP_SIZE)throw new Error(`每组商品数须为 10–${FLASH_MAX_GROUP_SIZE} 的整数。`);
        if(flashGroupUnchanged(f)||f.groupSizeSaving)break;
        const key=groupSizeKey(f.kind);
        f.groupSizeSaving=true;button.disabled=true;
        try{await platform.saveLocal({[key]:groupSize});saved[key]=groupSize;f.config.groupSize=groupSize;}
        finally{f.groupSizeSaving=false;if(f===flashSale)render();}
        toast(`${f.kind==='discounts'?'商品折扣':'秒杀'}分组配置已保存。`);break;
      }
      case 'step-flash-number':
        if(button.flashPointerStepped)button.flashPointerStepped=false;
        else stepFlashNumber(button.closest('form')?.elements.namedItem(button.dataset.numberField),Number(button.dataset.direction));
        break;
      case 'flash-page':flashSale.page=Number(button.dataset.page);render();break;
      case 'preview-flash-skus':{
        const product=flashSale.items.find(item=>item.id===button.dataset.id);
        if(product)showFlashSalePreview(product);break;
      }
      case 'open-flash-sku-batch':openFlashSkuBatch();break;
      case 'apply-flash-sku-batch':applyFlashSkuBatch();break;
      case 'reset-flash-sku-batch':applyFlashSkuBatch(true);break;
      case 'reset-flash-sku':{
        const batch=flashSkuBatch,entry=batch?.entries.find(entry=>entry.key===button.dataset.skuKey);
        if(entry&&batch.scope===flashSale&&!flashSkuEditorDisabled()){
          flashSale.config=editFlashSkuEntry(flashSale.config,entry,'reset');renderFlashSkuBatch();
        }
        break;
      }
      case 'flash-sku-batch-page':flashSkuBatch.page=Number(button.dataset.page);renderFlashSkuBatch();break;
      case 'flash-sku-batch-all':
      case 'flash-sku-batch-page-all':{
        const batch=flashSkuBatch;
        const entries=button.dataset.action==='flash-sku-batch-all'?batch.entries:batch.entries.slice((batch.page-1)*20,batch.page*20);
        const remove=entries.every(entry=>batch.selected.has(entry.key));
        for(const {key} of entries)remove?batch.selected.delete(key):batch.selected.add(key);
        renderFlashSkuBatch();break;
      }
      case 'confirm-flash':await submitFlashPlan();break;
      case 'flash-task-progress':
        if(flashTask?.scope===flashSale&&promotionView()){
          if(flashTask.autoRenew)renderFlashRenewProgress(flashTask);else renderFlashTask(flashTask,true);
        }
        break;
      case 'reset-flash-task':
        if(flashTask?.scope===flashSale&&!flashTask.running&&promotionView()){
          if(modal.open&&modal.querySelector('[data-flash-task-progress]'))modal.close();
          flashTask=null;render();
        }
        break;
      case 'stop-flash':
        if(flashTask?.running){
          flashTask.stop=true;button.disabled=true;
          renderFlashTask(flashTask);toast('正在停止创建...');
        }
        break;
      case 'ack-flash':{
        const f=flashSale;
        if(button.hasAttribute('data-pending-name')&&button.dataset.pendingName!==f.pending?.name){modal.close();break;}
        button.disabled=true;
        try{await platform.acknowledgeFlashSale(f.context,ctx.epoch,f.pending);if(f===flashSale){
          f.pending=null;
          if(modal.open&&modal.contains(button)&&button.hasAttribute('data-pending-name'))modal.close();
          render();
        }}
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
        captureProductFilterDraft(form.elements.dateStart);
        break;
      }
      case 'retry-opportunities':await loadOpportunities(opportunities.failedRequest||{});break;
      case 'opportunity-match':await openOpportunityMatch(button.dataset.lead);break;
      case 'opportunity-match-page':{
        const view=opportunityMatch,page=Number(button.dataset.page);
        if(view&&page>=1&&page<=Math.ceil(view.products.length/opportunityMatchPageSize)){
          view.page=page;renderOpportunityMatch(view);
        }
        break;
      }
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
        const direction=sort.key!==key?'asc':sort.direction==='asc'?'desc':sort.direction==='desc'?'':'asc';
        opportunities.sort=direction?{key,direction}:{key:'',direction:''};
        render();root.querySelector(`[data-action="sort-opportunities"][data-key="${key}"]`)?.focus({preventScroll:true});break;
      }
      case 'clear-opportunities':opportunities.keyword='';opportunities.categoryDraft=[];render();root.querySelector('#opportunity-search input')?.focus();break;
      case 'choose-opportunity-categories':await openOpportunityCategories();break;
      case 'clear-opportunity-categories':opportunities.categoryDraft=[];renderOpportunityCategories();break;
      case 'export-opportunities':await exportOpportunities();break;
      case 'cancel-opportunity-export':if(opportunityExport)opportunityExport.cancelled=true;modal.close();break;
      case 'opportunity-help':{
        modal.innerHTML=dialogLayout('提报功能说明',`<h3>先选商品，再提报</h3>
          <p>默认按全店商品匹配。只想提报部分商品时，点「选择商品」跨页勾选，确定后返回列表。清空已选商品会恢复全店范围。</p>
          <p>按当前商机类型和商品类目匹配，每类最多 ${opportunityCategoryLimit} 条商机。列表中的搜索词和商机类目不限制提报范围。</p>
          <p>勾选「不重复提报」会跳过本机已记录的同一商机与商品组合。部分地区的提报会同时更新商品标题。</p>
          <h3>点击提报后直接提交</h3>
          <p>结束提报只能停止后续批次。结果待核对时，先到商家后台核实。提交成功后仍需以平台审核结果为准。</p>
          <p>星轨在本机记录近 7 天的提报结果。1688 搜款需要确认将主图上传至第三方 www.temaishuju.com，亚马逊搜款会向亚马逊发送图片。</p>`,
          {header:'',size:'compact',footer:btn('知道了','close-modal','class="primary"')});
        modal.showModal();break;
      }
      case 'columns':showColumns();break;
      case 'close-flash-dialog':
      case 'close-modal':modal.close();break;
      case 'metric-all':await changeMetrics([...new Set([...state.selectedMetrics,...metrics.options.filter(item=>item.category===button.dataset.group).map(item=>item.key)])]);break;
      case 'metric-none':await changeMetrics(state.selectedMetrics.filter(key=>!metrics.options.some(item=>item.category===button.dataset.group&&item.key===key)));break;
      case 'toggle-filter':case 'toggle-exposure':{
        closeProductFilterPopup();
        const key=action==='toggle-filter'?'showFilters':'showExposure';
        state[key]=!state[key];
        root.querySelector('#'+button.getAttribute('aria-controls')).hidden=!state[key];
        button.setAttribute('aria-expanded',String(state[key]));break;
      }
      case 'choose-product-categories':case 'open-product-date':case 'open-exposure-operators':{
        if(productFilterPopup?.trigger===button){closeProductFilterPopup(true);break;}
        const popup=root.querySelector('#'+button.getAttribute('aria-controls'));
        if(action==='choose-product-categories')await chooseProductCategories(button,popup);
        if(action==='open-product-date')openProductCalendar(button,popup);
        if(action==='open-exposure-operators'){
          openProductFilterPopup(button,popup,96);
          const value=button.form.elements.namedItem('op:'+button.dataset.exposureKey).value;
          for(const option of popup.children){option.setAttribute('aria-selected',String(option.value===value));option.tabIndex=-1;}
          popup.querySelector('[aria-selected="true"]')?.focus({preventScroll:true});
        }
        break;
      }
      case 'clear-product-categories':case 'remove-product-category':{
        productCategorySelection=action==='clear-product-categories'?[]:productCategorySelection.slice(1);
        refreshProductCategoryPicker();
        root.querySelector('[data-action="choose-product-categories"]').focus({preventScroll:true});break;
      }
      case 'pick-exposure-operator':{
        const trigger=productFilterPopup?.trigger;
        if(!trigger)break;
        updateExposureOperator(trigger,button.value);captureProductFilterDraft(trigger);
        closeProductFilterPopup(true);break;
      }
      case 'product-calendar-month':{
        const {month,popup}=productFilterPopup,offset=Number(button.dataset.offset);
        month.setMonth(month.getMonth()+offset);
        paintProductCalendar();popup.querySelector(`[data-offset="${offset}"]`).focus({preventScroll:true});break;
      }
      case 'pick-product-date':{
        const trigger=productFilterPopup?.trigger;
        if(!trigger)break;
        const input=trigger.form.elements.namedItem(trigger.dataset.dateField);
        input.value=button.value;captureProductFilterDraft(input);
        closeProductFilterPopup(true);break;
      }
      case 'reset-filter':{
        const fields=button.form.elements;
        for(const name of ['keyword','days','updateDays'])fields.namedItem(name).value='';
        fields.dateStart.value=dateRange[0];fields.dateEnd.value=dateRange[1];fields.duplicateTitleOnly.checked=false;
        productSearchDraft=null;productCategorySelection=[];refreshProductCategoryPicker();
        state.filters={...state.filters,keyword:'',categoryId:'',categoryIds:[],days:'',updateDays:'',duplicateTitleOnly:false};
        applyProductFilters();break;
      }
      case 'reset-exposure':{
        const form=button.form;
        for(const trigger of form.querySelectorAll('[data-exposure-key]')){
          updateExposureOperator(trigger,'lt');form.elements.namedItem('val:'+trigger.dataset.exposureKey).value='';
        }
        productExposureDraft=null;state.filters.exposure=[];applyProductFilters();break;
      }
      case 'export':exportProducts();break;
      case 'ai-settings':openAiSettings();break;
      case 'models':await loadProviderModels(button);break;
      case 'clear-key':{
        await platform.saveKey('');
        settingsDraft={...readSettingsForm(),key:''};state.apiKey='';render();toast('Key 已清除。');break;
      }
      case 'check-filter':updateCheckFilter(button.value,checkMinimum);break;
      case 'check-detail':showCheckDetail(button.dataset.id);break;
      case 'infringement-info':{
        if(ownChecksEnabled){await openOwnChecks();break;}
        const scope=tkCheckScope(rows(),state.selected,checkLookup());
        modal.innerHTML=dialogLayout('侵权检测',`<div class="tk-check-scope" data-tk-check-progress hidden></div>
          <div data-tk-check-range>${checkRange(scope)}</div>`+
          (platform.isExtension?btn('去运营中心查看','open-risk-products'):''),{size:'compact'});
        modal.showModal();
        await readExistingChecks(scope.targets);
        break;
      }
      case 'open-risk-products':if(platform.isExtension)await openOperationsWebsite('products');break;
      case 'open-traffic-filter':await openTrafficFilter();break;
      case 'traffic-range':await readTrafficRange(Number(button.dataset.days));break;
      case 'traffic-deactivate':confirmProductAction('deactivate',trafficItems().map(p=>p.id));break;
      case 'traffic-optimize':optimize(trafficItems().map(p=>p.id));break;
      case 'write-product':confirmProductAction(button.dataset.kind,[button.dataset.id]);break;
      case 'write-selected':{
        const ids=rows().filter(product=>state.selected.has(product.id)).map(product=>product.id);
        if(button.dataset.kind==='delete'&&ids.length!==state.selected.size)throw new Error('部分勾选商品已不在当前筛选结果中，请重新勾选。');
        confirmProductAction(button.dataset.kind,ids);break;
      }
      case 'confirm-product-write':await commitProductAction(button);break;
      case 'optimize':optimize([button.dataset.id]);break;
      case 'optimize-selected':await optimizeProductBatch();break;
      case 'enter-title':
        if(modal.querySelector('[name="mode"]:checked')?.value==='native'){
          await runOfficialTitleBatch(titleQueue.slice());
        }else await enterOwnTitleWorkspace(titleQueue.slice());
        break;
      case 'replace-ai-images':await showAiImageReplacement(button.dataset.task);break;
      case 'ack-image-replacement':{
        if(!replacementState.pending)break;
        const generation=scopeGeneration,epoch=ctx.epoch,expected=replacementExpected||state.context;
        await imageReplacementRequest('ack',{pendingToken:replacementState.pending},expected);
        if(generation!==scopeGeneration||epoch!==ctx.epoch)break;
        const snapshot=await imageReplacementRequest('state',{},expected);
        if(generation!==scopeGeneration||epoch!==ctx.epoch)break;
        replacementState=snapshot;render();break;
      }
      case 'ack-native-editor':{const generation=scopeGeneration;await platform.acknowledgeNativeEditor(state.context,ctx.epoch,nativeEditorPending);if(generation===scopeGeneration){nativeEditorPending=null;render();}break;}
      case 'back-products':if(!titleWorkspaceBusy){disposeTitleWorkspace();state.titleProduct=null;titleQueue=[];render();}break;
      case 'generate-title':await generateTitle();break;
      case 'row-image':await showProductImageBatch(button.dataset.id);break;
      case 'open-image':await showProductImageBatch();break;
      case 'studio-image':break;
      case 'preview-product-image':{
        showImagePreview(button.dataset.image);break;
      }
      case 'domestic-match':{
        event.stopPropagation();
        openDomesticMatch(button.dataset.image,button.dataset.title,button);
        break;
      }
      case 'refresh-ai-history':await refreshAiHistory();break;
      case 'more-ai-history':studioHistoryFilter.limit+=8;await refreshAiHistory();break;
      case 'preview-ai-result':{
        const task=state.tasks.find(item=>item.id===button.dataset.task),image=task?.images?.[Number(button.dataset.index)];
        if(!image)return;
        modal.innerHTML=dialogLayout('生成结果',`<img class="studio-result-preview" src="${esc(image.url)}" alt="生成结果">`);
        modal.showModal();break;
      }
      case 'delete-ai-history':{
        const task=state.tasks.find(item=>item.id===button.dataset.task);
        if(!task||active.has(task.id)||task.status==='生成中')return;
        modal.innerHTML=dialogLayout('删除本机任务记录','<p>删除本机保存的记录及结果图片。</p>',{
          size:'compact',header:'',footer:btn('取消','close-modal')+btn('确认删除','confirm-delete-ai-history',`class="danger-primary" data-task="${esc(task.id)}"`)
        });
        modal.showModal();break;
      }
      case 'confirm-delete-ai-history':{
        button.disabled=true;
        try{await deleteAiTask(button.dataset.task);state.tasks=state.tasks.filter(task=>task.id!==button.dataset.task);
          unsavedTasks.delete(button.dataset.task);modal.close();await refreshAiHistory();
        }finally{button.disabled=false;}
        break;
      }
      case 'clear-studio':state.studioImage='';state.studioPrompt='';render();break;
      case 'download-image':await showProductOriginalDownload(button.dataset.id);break;
      case 'download-product-batch':await showProductOriginalDownload();break;
      case 'download-result':{const task=state.tasks.find(t=>t.id===button.dataset.task),image=task?.images?.[Number(button.dataset.index)];await downloadImage(image?.url,'AI_'+task.id+'_'+button.dataset.index+'.png');}break;
      case 'stop-task':active.get(button.dataset.task)?.abort();break;
    }
  }catch(error){toast(error.message);}
}
root.addEventListener('mousedown',event=>{if(event.target.closest('.domestic-trigger'))event.stopPropagation();});
root.addEventListener('click',handleClick);modal.addEventListener('click',handleClick);
const updateMatchAfterClick=afterPointerClick(modal,{accept:target=>!!target.closest('[data-opportunity-match-view] [data-action="close-modal"]')});
document.addEventListener('pointerdown',event=>{
  const open=productFilterPopup;
  if(open&&!open.trigger.contains(event.target)&&!open.popup.contains(event.target))closeProductFilterPopup();
});
root.addEventListener('scroll',event=>{
  if(productFilterPopup&&event.target.classList?.contains('main'))positionProductFilterPopup();
},true);
root.addEventListener('toggle',event=>{
  const group=event.target;
  if(!group.matches('details[data-category-parent]')||!productFilterPopup?.popup.contains(group))return;
  if(group.open&&!group.lastElementChild.childElementCount){
    group.lastElementChild.innerHTML=productCategoryBranch(group.dataset.categoryParent);
    refreshProductCategoryPicker();
  }
  positionProductFilterPopup();
},true);
window.addEventListener('resize',()=>{if(productFilterPopup)positionProductFilterPopup();});
modal.addEventListener('click',event=>{
  const trigger=event.target.closest('[data-sku-mode-trigger]');
  if(trigger)openFlashSkuModes(trigger);
  const option=event.target.closest('[data-sku-mode-option]');
  if(option)selectFlashSkuMode(option.value);
});
modal.addEventListener('pointerdown',event=>{
  if(!event.target.closest('[data-sku-mode-trigger],#flash-sku-mode-options'))closeFlashSkuModes();
});
modal.addEventListener('scroll',event=>{
  if(event.target.matches('#flash-sku-settings,.flash-sku-editor'))closeFlashSkuModes(true);
},true);
window.addEventListener('resize',()=>closeFlashSkuModes());
for(const type of ['mousedown','click'])modal.addEventListener(type,event=>{
  if(event.button!==0||event.target.matches('input')||flashSkuEditorDisabled())return;
  const input=event.target.closest('.flash-sku-editor .flash-number')?.querySelector('input:enabled');
  if(!input)return;
  if(type==='mousedown')event.preventDefault();else input.focus();
});
modal.addEventListener('input',event=>{
  if(event.target.matches('[data-flash-confirm] #flash-title-prefix'))modal.querySelector('[data-flash-prefix-length]').textContent=event.target.value.length;
  if(event.target.closest('#flash-sku-settings'))updateFlashSkuSettings(event.target.closest('[data-flash-sku]'),event.target);
  if(event.target.form?.id==='traffic-filters'&&Object.hasOwn(trafficInputs,event.target.name)){
    trafficInputs[event.target.name]=event.target.value;
    refreshTrafficPreview();
  }
  if(!flashSkuBatch||!event.target.closest('[data-flash-sku-batch]'))return;
  const input=event.target;
  if(input.hasAttribute('data-batch-price'))flashSkuBatch.price=input.value;
  if(input.hasAttribute('data-batch-limit'))flashSkuBatch.limit=input.value==='不限购'?'0':input.value;
  refreshFlashSkuApply();
});
function normalizeFlashSkuInput(input,formatLimit=false){
  if(!input.matches?.('[data-flash-sku-price],[data-flash-sku-limit],[data-batch-price],[data-batch-limit]')||flashSkuEditorDisabled())return;
  const limit=input.matches('[data-flash-sku-limit],[data-batch-limit]');
  input.value=normalizePromotionNumber(input.value==='不限购'?'0':input.value,{min:input.min,max:input.max,step:input.step,precision:limit?0:2});
  if(input.hasAttribute('data-batch-price'))flashSkuBatch.price=input.value;
  else if(input.hasAttribute('data-batch-limit'))flashSkuBatch.limit=input.value;
  if(formatLimit&&limit&&input.value==='0')input.value=input.hasAttribute('data-batch-limit')?'不限购':'';
  refreshFlashSkuApply();
}
modal.addEventListener('focusout',event=>normalizeFlashSkuInput(event.target,true));
modal.addEventListener('keydown',event=>{
  const input=event.target;
  if(input.matches('[data-sku-mode-trigger]')&&['ArrowDown','ArrowUp'].includes(event.key)){
    event.preventDefault();openFlashSkuModes(input,true);return;
  }
  const popup=modal.querySelector('#flash-sku-mode-options:popover-open');
  if(popup){
    if(event.key==='Escape'||event.key==='Tab'){
      if(event.key==='Escape')event.preventDefault();
      closeFlashSkuModes(true);return;
    }
    const options=[...popup.children],index=options.indexOf(input);
    if(index>=0&&['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
      const next=event.key==='Home'?0:event.key==='End'?options.length-1:(index+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;
      event.preventDefault();options[next].focus({preventScroll:true});return;
    }
  }
  if(!input.matches?.('[data-flash-sku-price],[data-flash-sku-limit],[data-batch-price],[data-batch-limit]')||input.disabled||flashSkuEditorDisabled())return;
  if(['ArrowUp','ArrowDown'].includes(event.key)){
    event.preventDefault();
    input.value=stepPromotionNumber(input.value==='不限购'?'0':input.value,{min:input.min,max:input.max,step:input.step,precision:input.matches('[data-flash-sku-limit],[data-batch-limit]')?0:2},event.key==='ArrowUp'?1:-1);
    input.dispatchEvent(new Event('input',{bubbles:true}));
    normalizeFlashSkuInput(input);
  }else if(event.key==='Enter')normalizeFlashSkuInput(input);
});
modal.addEventListener('change',event=>{
  if(!flashSkuBatch||!event.target.closest('[data-flash-sku-batch]'))return;
  const input=event.target,key=input.dataset.skuBatchKey;
  if(flashSkuEditorDisabled())return;
  if(key)input.checked?flashSkuBatch.selected.add(key):flashSkuBatch.selected.delete(key);
  else if(input.hasAttribute('data-sku-all')||input.hasAttribute('data-sku-page-all')){
    const entries=input.hasAttribute('data-sku-all')?flashSkuBatch.entries:flashSkuPage(flashSkuBatch.entries,flashSkuBatch.page).entries;
    for(const entry of entries)input.checked?flashSkuBatch.selected.add(entry.key):flashSkuBatch.selected.delete(entry.key);
  }
  else return;
  renderFlashSkuBatch();
  if(key)[...modal.querySelectorAll('[data-sku-batch-key]')].find(row=>row.dataset.skuBatchKey===key)?.focus({preventScroll:true});
  else if(input.hasAttribute('data-sku-all'))modal.querySelector('[data-sku-all]')?.focus({preventScroll:true});
  else if(input.hasAttribute('data-sku-page-all'))modal.querySelector('[data-sku-page-all]')?.focus({preventScroll:true});
});
modal.addEventListener('close',()=>{flashSkuBatch=null;});
root.addEventListener('input',event=>{
  const input=event.target;
  if(input.matches('#opportunity-search input[name="keyword"]'))opportunities.keyword=input.value;
  if(input.matches('#ai-settings [name="baseUrl"]'))editProviderAddress(input);
  if(input.hasAttribute('data-studio-history-query')){
    studioHistoryFilter.query=input.value;studioHistoryFilter.limit=8;clearTimeout(studioHistoryTimer);studioHistoryTimer=setTimeout(()=>void refreshAiHistory().catch(error=>toast(error.message)),150);
  }
});
modal.addEventListener('input',event=>{
  if(event.target.id==='opportunity-category-search')renderOpportunityCategories();
});
modal.addEventListener('submit',event=>event.preventDefault());
modal.addEventListener('submit',async event=>{
  if(event.target.id!=='flash-auto-renew-form')return;
  const view=flashSchedule;
  if(view?.scope!==flashSale)return;
  const form=new FormData(event.target),selection=form.get('scope'),scope=selection==='all'?'all':'fixed',hours=Number(form.get('hours')),
    renewHours=24*Number(form.get('renewDays')),beforeHours=Number(form.get('beforeHours')),prefix=String(form.get('prefix')).trim();
  const ids=selection==='keep'?view.state.autoRenew.ids:selection==='selected'?[...flashSale.selected]:[];
  const error=validateFlashAutoRenew({hours,renewHours,beforeHours,scope,ids,prefix});
  if(error){toast(error);return;}
  try{
    const config={...structuredClone(view.state.autoRenew?.config??flashSale.config),mode:form.get('mode'),hours,titlePrefix:prefix};
    for(const key of ['lowestSkuDiscount','otherSkuDiscount','lowestSkuReduction','otherSkuReduction','limitTotal','limitUser'])
      if(form.has(key))config[key]=Number(form.get(key));
    const sourceOverrides=selection==='keep'?view.state.autoRenew.config.skuOverrides:flashSale.config.skuOverrides;
    config.skuOverrides=Object.fromEntries(ids.filter(id=>sourceOverrides?.[id]).map(id=>[id,sourceOverrides[id]]));
    await saveLocalFlashSchedule(view,{autoRenew:{enabled:true,scope,ids,renewHours,beforeHours,config,
      excludedIds:scope==='all'?[...flashSale.excluded.keys()].slice(0,2000):[],
      excludedTypes:scope==='all'?flashSale.promotionTypes.filter(type=>type===11):[]}});
    if(view!==flashSchedule||!modal.open||!modal.querySelector('[data-flash-schedule]'))return;
    const due=!!flashRenewWindow(view.state.autoRenew,view.state.snapshot,scheduleNow());
    if(due||!view.state.snapshot)await runLocalFlashRenew(view,false,true);
    if(modal.querySelector('[data-flash-schedule]'))renderFlashScheduleDialog(view);
  }catch(failure){toast(failure.message);}
});
modal.addEventListener('change',async event=>{
  const view=flashSchedule;
  if(!event.target.closest('[data-flash-schedule]')||view?.scope!==flashSale)return;
  if(event.target.name==='flashStartMode'){view.startAfter=event.target.value==='after';refreshFlashHints();return;}
  if(event.target.name==='beforeHours'){
    modal.querySelector('[data-flash-renew-save]').textContent=flashRenewSaveLabel(view,Number(event.target.value));
    return;
  }
  if(event.target.name==='mode'&&event.target.form?.id==='flash-auto-renew-form'){
    for(const group of event.target.form.querySelectorAll('[data-flash-renew-prices]')){
      group.hidden=group.dataset.flashRenewPrices!==event.target.value;
      for(const input of group.querySelectorAll('input')){input.disabled=group.hidden;input.required=!group.hidden;}
    }
    return;
  }
  if(!event.target.matches('[data-flash-remind]'))return;
  try{await saveLocalFlashSchedule(view,{remindEnabled:event.target.checked});render();}
  catch(error){toast(error.message);}
});
modal.addEventListener('change',event=>{
  const id=event.target.dataset.opportunityCategory;
  if(!id)return;
  const o=opportunities;
  if(!o.categories)return;
  o.categoryDraft=opportunityCategorySelection(o.categories,o.categoryDraft,{id,checked:event.target.checked});
  renderOpportunityCategories();
  [...modal.querySelectorAll('[data-opportunity-category]')].find(input=>input.dataset.opportunityCategory===id)?.focus();
});
modal.addEventListener('cancel',event=>{
  if(modal.querySelector('#opportunity-export-progress')&&opportunityExport)opportunityExport.cancelled=true;
});
modal.addEventListener('close',()=>{
  if(modal.querySelector('#flash-sku-settings')&&promotionView())render();
  if(!modal.open&&modal.querySelector('[data-opportunity-match-view]'))opportunityMatch=null;
  const refreshed=modal.querySelector('[data-product-write-refresh]');
  if(refreshed){
    refreshed.removeAttribute('data-product-write-refresh');
    if(state.view==='products')void loadProducts({force:true,keepSelection:true});
  }
  if(state.view==='opportunities'&&modal.querySelector('#opportunity-category-options'))render();
});
modal.addEventListener('change',async event=>{if(event.target.dataset.metric){try{await changeMetrics(selectMetric(state.selectedMetrics,event.target.dataset.metric,event.target.checked));}catch(error){const warning=document.getElementById('metric-warning');if(warning)warning.textContent=error.message;else toast(error.message);event.target.checked=state.selectedMetrics.includes(event.target.dataset.metric);}}});
root.addEventListener('change',async event=>{
  const input=event.target;
  if(input.hasAttribute('data-xg-pref'))return;
  if(input.hasAttribute('data-tk-minimum')){updateCheckFilter(checkStatus,Number(input.value));return;}
  if(input.dataset.productCategory){
    productCategorySelection=opportunityCategorySelection(productCategories,productCategorySelection,{id:input.dataset.productCategory,checked:input.checked},{strategy:'child'});
    refreshProductCategoryPicker();if(productFilterPopup)positionProductFilterPopup();return;
  }
  captureProductFilterDraft(input);
  if(input.form?.id==='flash-activity'){
    normalizeFlashNumber(input);
    flashSale.config=flashFormValues(input.form);
    for(const field of input.form.querySelectorAll('[data-flash-dependency]')){
      field.hidden=flashSale.config[field.dataset.flashDependency]!==field.dataset.flashValue;
      for(const control of field.querySelectorAll('input,button[data-action="step-flash-number"]'))control.disabled=field.hidden;
    }
    for(const control of input.form.querySelectorAll('[data-config-number]'))refreshFlashNumberControls(control);
    refreshFlashHints();
  }
  if(input.hasAttribute('data-flash-page-size')){
    const size=Number(input.value);
    if(!flashDisplaySizes.includes(size))return;
    saved.flashListPageSize=size;flashSale.page=1;render();
    try{await platform.saveLocal({flashListPageSize:size});}catch(error){toast(error.message);}
    return;
  }
  if(input.hasAttribute('data-flash-select')){
    if(flashTask?.running)return;
    if(input.checked)flashSale.selected.add(input.dataset.flashSelect);else flashSale.selected.delete(input.dataset.flashSelect);
    render();root.querySelector(`[data-flash-select="${CSS.escape(input.dataset.flashSelect)}"]`)?.focus({preventScroll:true});return;
  }
  if(input.hasAttribute('data-flash-all')){
    if(flashTask?.running)return;
    const products=flashSaleRows();
    const size=flashListPageSize(flashSale);
    const page=Math.min(flashSale.page,Math.max(1,Math.ceil(products.length/size)));
    const start=(page-1)*size;
    for(const row of products.slice(start,start+size)){
      if(input.checked)flashSale.selected.add(row.id);else flashSale.selected.delete(row.id);
    }
    render();root.querySelector('[data-flash-all]')?.focus({preventScroll:true});return;
  }
  if(input.name==='cache'&&input.form?.id==='cache-settings'){
    if(!clearingCaches&&canClearCache(input.value)){
      if(input.checked)selectedCaches.add(input.value);else selectedCaches.delete(input.value);
      updateCacheControls(input.form);
    }
  }
  if(input.form?.id==='product-filters'&&input.name==='duplicateTitleOnly'){
    state.filters.duplicateTitleOnly=input.checked;state.page=1;
    const table=root.querySelector('.product-table-wrap');
    if(table)table.scrollTop=0;
    refreshProductMetricsView(true);
  }
  if(input.hasAttribute('data-opportunity-size'))await loadOpportunities({page:1,pageSize:Number(input.value)});
  if(input.dataset.pageTool){state.pageTools={...state.pageTools,[input.dataset.pageTool]:input.checked};await platform.saveLocal({pageTools:state.pageTools});}
  if(input.hasAttribute('data-select')){input.checked?state.selected.add(input.dataset.select):state.selected.delete(input.dataset.select);render();root.querySelector(`[data-select="${CSS.escape(input.dataset.select)}"]`)?.focus({preventScroll:true});}
  if(input.hasAttribute('data-select-all')){for(const p of productPage())input.checked?state.selected.add(p.id):state.selected.delete(p.id);render();root.querySelector('[data-select-all]')?.focus({preventScroll:true});}
  if(input.hasAttribute('data-page-size')){state.pageSize=Number(input.value);setProductPage(1);await persistPreferences();}
  if(input.id==='provider-preset'){
    const preset=presets.find(item=>item.id===input.value)??presets[0];
    settingsDraft={settings:{preset:preset.id,type:preset.type,baseUrl:preset.baseUrl,imageProtocol:'',textModel:'',imageModel:''},key:''};
    state.models=[];render();
  }
  if(input.hasAttribute('data-studio-history-status')){
    studioHistoryFilter.status=input.value;studioHistoryFilter.limit=8;clearTimeout(studioHistoryTimer);void refreshAiHistory().catch(error=>toast(error.message));
  }
  if(input.hasAttribute('data-studio-history-shop')){
    studioHistoryFilter.shop=input.value;studioHistoryFilter.limit=8;void refreshAiHistory().catch(error=>toast(error.message));
  }
  if(input.form?.id==='image-form'){
    if(input.name!=='image')return;
    const files=[...input.files];
    if(files.length>1||files.some(file=>!acceptedStudioImages.split(',').includes(file.type))){
      toast(files.length>1?'此项最多添加 1 张参考图。':'请选择 PNG、JPEG、WebP 或 GIF 图片。');input.value='';return;
    }
    captureStudioForm(input.form);
    const generation=scopeGeneration;
    try{
      const refs=await Promise.all(files.map(readStudioImage));
      if(generation!==scopeGeneration)return;
      state.studioImage=refs[0]??'';
      if(state.view==='studio')render();
    }catch(error){toast(error.message);}
  }
});
root.addEventListener('input',event=>{
  const input=event.target;
  captureProductFilterDraft(input);
  if(input.form?.id==='flash-search'&&input.type==='search')flashSale.draft[input.name]=input.value;
  captureFlashConfigInput(input);
});
root.addEventListener('focusout',event=>normalizeFlashNumber(event.target));
root.addEventListener('keydown',event=>{
  const input=event.target;
  const open=productFilterPopup;
  if(open&&event.key==='Escape'){
    event.preventDefault();closeProductFilterPopup(true);return;
  }
  if(open&&open.popup.matches('[role="listbox"]')&&open.popup.contains(input)&&['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
    const choices=[...open.popup.children],index=choices.indexOf(input);
    const next=event.key==='Home'?0:event.key==='End'?choices.length-1:(index+(event.key==='ArrowDown'?1:-1)+choices.length)%choices.length;
    event.preventDefault();choices[next].focus();return;
  }
  if(input.matches('[data-exposure-key]')&&['ArrowDown','ArrowUp'].includes(event.key)){
    event.preventDefault();input.click();return;
  }
  if(!input.matches?.('[data-config-number]'))return;
  if(event.key==='ArrowUp'||event.key==='ArrowDown'){
    event.preventDefault();event.stopPropagation();stepFlashNumber(input,event.key==='ArrowUp'?1:-1);
  }else if(event.key==='Enter')normalizeFlashNumber(input);
});
root.addEventListener('mousedown',event=>{
  const button=event.target.closest?.('[data-action="step-flash-number"]');
  if(!button||button.disabled||event.button!==0)return;
  event.preventDefault();stopFlashNumberHold();button.flashPointerStepped=true;
  const step=()=>stepFlashNumber(button.closest('form')?.elements.namedItem(button.dataset.numberField),Number(button.dataset.direction));
  step();
  const hold={button,timer:null};flashNumberHold=hold;
  const repeat=()=>{if(flashNumberHold!==hold)return;if(!button.isConnected||button.disabled){stopFlashNumberHold();return;}step();hold.timer=setTimeout(repeat,200);};
  hold.timer=setTimeout(repeat,1000);
});
root.addEventListener('mouseout',event=>{const button=flashNumberHold?.button;if(button&&button.contains(event.target)&&!button.contains(event.relatedTarget))stopFlashNumberHold();});
window.addEventListener('mouseup',stopFlashNumberHold);
window.addEventListener('blur',stopFlashNumberHold);
window.addEventListener('beforeunload',event=>{if(active.size||titleWorkspaceBusy){event.preventDefault();event.returnValue='';}});
window.addEventListener('keydown',event=>{if(!event.defaultPrevented&&event.key==='Escape'&&!document.querySelector('dialog[open],:popover-open')&&!titleWorkspaceBusy&&platform.isExtension&&embeddedPanelId){event.preventDefault();chrome.runtime.sendMessage({type:'PANEL_CLOSE',panelId:embeddedPanelId}).catch(()=>{});}});

async function boot(){
  const [schema,fields,data,context]=await Promise.all([fetch('./original-ui.json').then(r=>r.json()),fetch('./product-metrics.json').then(r=>r.json()),platform.loadSaved(),platform.context()]);
  ui=schema;metrics=fields;saved=data;ctx=context;
  const workbenchIndex=ui.menu.findIndex(item=>item.group==='店铺管理');
  ui.menu.splice(workbenchIndex<0?ui.menu.length:workbenchIndex,0,...WORKBENCH_MENU);
  const shopManagementEnd=ui.menu.findLastIndex(item=>item.group==='店铺管理');
  ui.menu.splice(shopManagementEnd<0?ui.menu.length:shopManagementEnd+1,0,{id:'operations',label:'TK运营中心',group:'店铺管理'});
  if(platform.isExtension)ui.menu.push({id:'account',label:'个人中心',group:'星轨账户'});
  const erp=currentErpDrawer();
  if(erp&&ctx.platform==='miaoshou')ui.menu.unshift({id:erp.view,label:'商品管理',group:'商品工作台'});
  const discountKey=promotionPreferenceKey('discounts');
  if(saved[discountKey]?.timeRange!==undefined){
    try{saved[discountKey]=await platform.savePromotionPreferences('discounts',saved[discountKey]);}catch{/* Old dates are never restored, even when cleanup cannot persist. */}
  }
  flashSale=newFlashSaleState();
  state.selectedMetrics=Array.isArray(saved.preferences?.selectedMetrics)?[...new Set(saved.preferences.selectedMetrics)].filter(key=>metrics.options.some(item=>item.key===key)):[];
  if(state.selectedMetrics.length<4)state.selectedMetrics=[...metrics.defaultMetrics];
  if(!['operations','account'].includes(saved.preferences?.view)&&ui.menu.some(item=>item.id===saved.preferences?.view))state.view=saved.preferences.view;
  if(productPageSizes.includes(saved.preferences?.pageSize))state.pageSize=saved.preferences.pageSize;
  if(productFetchSizes.includes(saved.productFetchSize))productFetchPageSize=saved.productFetchSize;
  if(typeof saved.hotSales==='number'&&Number.isFinite(saved.hotSales)&&saved.hotSales>=1&&saved.hotSales<=50)hotSales=saved.hotSales;
  const categoryLimit=saved[OPPORTUNITY_CATEGORY_LIMIT_KEY];
  if(Number.isInteger(categoryLimit)&&categoryLimit>=1&&categoryLimit<=500)opportunityCategoryLimit=categoryLimit;
  if(saved.settings){const {apiKey,key,...settings}=saved.settings;state.settings={...state.settings,...settings};}
  state.apiKey=saved.apiKey||'';
  state.pageTools=Object.fromEntries((ui.pages.settings.controls||[]).map(control=>[control.key,typeof saved.pageTools?.[control.key]==='boolean'?saved.pageTools[control.key]:control.default]));
  navCollapsed=erp?saved[ctx.platform+'NavCollapsed']===true:saved.preferences?.navCollapsed===true;
  if(erp)state.view=erp.view;
  const requestedView=new URLSearchParams(location.search).get('view');if(!erp&&ui.menu.some(item=>item.id===requestedView))state.view=requestedView;
  try{await refreshAiHistory();}
  catch{
    state.tasks=(saved.tasks||[]).map(task=>task.status==='生成中'?
      {...task,status:'待核对',error:'页面已关闭或重载，请先检查服务商记录。'}:task);
  }
  render();
  if(ctx.canReadProducts&&state.view==='products')await loadProducts();
  if(state.view==='opportunities')await loadOpportunities();
  if(state.view==='collections')await loadCollectionScope();
  if(promotionView())await loadFlashSale();
  if(state.view==='exchange'||state.view==='rankings'&&platform.isExtension)await loadCurrencyRegion();
  if(new URLSearchParams(location.search).get('highlightCollect')==='1')highlightOpportunityCollection();
  const nativeIntent=new URLSearchParams(location.search).get('intent');if(nativeIntent)await consumeNativeWorkspaceIntent(nativeIntent);
}
async function loadCollectionScope(){
  if(!ctx.canReadProducts||collectionLoading)return;
  const generation=scopeGeneration;
  collectionScope=null;collectionError='';collectionLoading=true;
  render();
  try{
    const {context}=await platform.readProducts({contextEpoch:ctx.epoch,scopeOnly:true,includeMetrics:false});
    if(generation===scopeGeneration)collectionScope=context;
  }catch(error){
    if(generation!==scopeGeneration)return;
    if(error.scopeChanged){invalidateContext(ctx.epoch);return;}
    collectionError=error.message;
  }finally{
    if(generation===scopeGeneration){collectionLoading=false;if(state.view==='collections')render();}
  }
}
async function loadCurrencyRegion(){
  if(!ctx.canReadProducts||currencyRegion!==null)return;
  const generation=scopeGeneration;
  const region=state.context?.region||flashSale.context?.region||opportunities.context?.region||
    await platform.readCurrencyRegion(ctx.epoch).catch(()=>'');
  if(generation!==scopeGeneration)return;
  currencyRegion=region;
  if(state.view==='exchange'||state.view==='rankings'&&platform.isExtension)render();
}
boot().catch(error=>{root.innerHTML='<p class="boot error-text">加载失败：'+esc(error.message)+'。请使用启动试用脚本或加载完整扩展目录。</p>';});
