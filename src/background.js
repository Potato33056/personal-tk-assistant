import {readProducts,readSellerPageQuery,readMerchantIdentity,merchantApiOrigin} from './product-adapter.js';
import {readOpportunities,readOpportunityProductCandidates} from './opportunity-adapter.js';
import {parseOpportunityCategories,readOpportunityListPayload} from './opportunity-model.js';
import {performProductAction,parseSellerJson,fetchTitleRequestInPage} from './product-actions.js';
import {normalizeProductMedia,productMediaRequestUrl} from './product-media.js';
import {createFlashSaleBatch,fetchFlashSaleProductsInPage,readFlashSalePage,verifyFlashSaleSeller} from './flash-sale-adapter.js';
import {getPromotionSnapshot,savePromotionSnapshot,invalidatePromotionSnapshot,clearProductSnapshots,discardProductCache} from './product-cache.js';
import {createPromotionExclusionStore} from './promotion-exclusions.js';
import {readShopHealth,fetchShopHealthRequestInPage} from './shop-health-adapter.js';
import {createOperationsBridge,readOperationsSession} from './operations-bridge.js';
import {readCustomerUnread} from './operations-unread-read.js';
import {discoverSellerPages,sameBrowserContext,sellerDocument} from './operations-seller-pages.js';
import {createProductPages} from './operations-product-sync.js';
import {readUiAppearance,uiAppearanceKeys} from './ui-appearance.js';
import {searchOpportunityCollection,searchDomesticCollectionProductsRaw,saveOpportunitySubmittedIds,saveOpportunitySubmissionRecord} from './opportunity-actions.js';
import {submitOpportunityRelation,fetchOpportunityRelationInPage} from './opportunity-write-adapter.js';
import {listFlashSalesPage,destroyFlashSale} from './flash-sale-end-adapter.js';
import {readMiaoshouAccount,syncMiaoshouRecords} from './miaoshou-collection.js';
import {installProductRankingBridge} from './product-ranking-bridge.js';
import {installVideoDownloadBridge} from './video-download-bridge.js';
import {installCreatorBridge} from './creator-bridge.js';
import {installNativeProductBridge} from './native-product-bridge.js';
import {installProductImageReplacementBridge} from './product-image-replacement-bridge.js';
import {installMiaoshouPageToolsBridge} from './miaoshou-page-tools-bridge.js';
import {createOwnToolAi} from './own-tool-ai.js';
import {installQualificationToolsBridge} from './qualification-tools-bridge.js';
import {installMercadoToolsBridge} from './mercado-tools-bridge.js';
import {installNativeOpportunityToolsBridge} from './native-opportunity-tools-bridge.js';
import {collectNativeOpportunitySimilar} from './native-opportunity-collection.js';
import {resolveAffiliateWorkspaceIdentity} from './affiliate-workspace.js';
import {installWorkbenchBridge,trustedWorkbenchSender} from './workbench-bridge.js';
import {installDuohongBridge} from './duohong-bridge.js';
import {createWorkbenchExecutor} from './workbench-executor.js';
import {createErpPanelBinding} from './erp-panel-binding.js';
import './page-policy.js';
const epochs=new Map();
const erpPanels=createErpPanelBinding(chrome,currentScope);
installWorkbenchBridge({chromeApi:chrome,createExecutor:createWorkbenchExecutor,validatePanel:erpPanels.check});
installDuohongBridge({chromeApi:chrome,validatePanel:erpPanels.check});
chrome.tabs.onRemoved.addListener(tabId=>{void erpPanels.clear(tabId);});
const pendingMetrics=new Map();
const productReports=new Map();
const activeProductWrites=new Set();
const activeFlashWrites=new Set();
const activeMiaoshouWrites=new Set();
let videoToolsBridge,creatorToolsBridge;
const updatePromotionExclusions=createPromotionExclusionStore(chrome.storage.local);
let clearedFlashSnapshotsAt=0;
const flashWriteKey=({region,sellerId})=>`flash-sale-pending:${region}:${sellerId}`;
const officialEditorKey=id=>`official-editor:${id}`;
function pendingMatches(value,token){
  if(typeof token!=='string')return false;
  let supplied;try{supplied=JSON.parse(token);}catch{return !!value?.operationId&&value.operationId===token;}
  if(value?.operationId)return supplied?.operationId===value.operationId;
  const canonical=item=>Array.isArray(item)?item.map(canonical):item&&typeof item==='object'?Object.fromEntries(Object.keys(item).sort().map(key=>[key,canonical(item[key])])):item;
  return JSON.stringify(canonical(value))===JSON.stringify(canonical(supplied));
}
const scopeError=message=>Object.assign(new Error(message),{scopeChanged:true});
const samePageOrigin=(left,right)=>{try{return new URL(left).origin===new URL(right).origin;}catch{return false;}};
const metricKey=sender=>`${sender.tab?.id}:${sender.frameId}`;
function dropMetrics(tabId){
  for(const [key,entry] of pendingMetrics)if(entry.tabId===tabId)pendingMetrics.delete(key);
  for(const [key,entry] of productReports)if(entry.tabId===tabId){entry.discard();productReports.delete(key);}
}
const epochsReady=chrome.storage.session.get('pageEpochs').then(data=>{for(const [id,epoch] of Object.entries(data.pageEpochs||{}))epochs.set(Number(id),epoch);});
chrome.runtime.onInstalled.addListener(()=>{
  chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
  chrome.storage.session.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
});
chrome.tabs.onRemoved.addListener(tabId=>{void videoToolsBridge?.cancelTab?.(tabId);void creatorToolsBridge?.cancelTab?.(tabId);epochs.delete(tabId);dropMetrics(tabId);chrome.storage.session.set({pageEpochs:Object.fromEntries(epochs)});void chrome.storage.session.remove(officialEditorKey(tabId));});
function publicPageTools(value={}){return Object.fromEntries(Object.entries(TKPagePolicy.defaults).map(([key,fallback])=>[key,typeof value[key]==='boolean'?value[key]:fallback]));}
// This host is optional. Register the launcher only while the user's site grant exists.
const orderSite={origins:['https://fx.obrase.com/*']};
const orderEntry={id:'duohong-workbench-entry',matches:['https://fx.obrase.com/hpiApp/web-shell/home2.html*'],js:['page-policy.js','page-entry.js'],runAt:'document_idle'};
let registrationQueue=Promise.resolve();
function syncOrderEntry(){
  if(!chrome.scripting?.getRegisteredContentScripts)return;
  registrationQueue=registrationQueue.then(async()=>{
    const granted=await chrome.permissions.contains(orderSite);
    const registered=await chrome.scripting.getRegisteredContentScripts({ids:[orderEntry.id]});
    if(!granted){
      if(registered.length){
        await chrome.scripting.unregisterContentScripts({ids:[orderEntry.id]});
        // Revocation removes URLs from query results, but existing content scripts may still be alive.
        const tabs=await chrome.tabs.query({});
        await Promise.allSettled(tabs.map(tab=>chrome.tabs.sendMessage(tab.id,{type:'DUOHONG_ENTRY_GRANT',granted:false},{frameId:0})));
      }
      return;
    }
    if(registered.length)return;
    await chrome.scripting.registerContentScripts([orderEntry]);
    const existing=await chrome.tabs.query({url:orderEntry.matches});
    await Promise.allSettled(existing.map(tab=>chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},files:orderEntry.js})));
    await Promise.allSettled(existing.map(tab=>chrome.tabs.sendMessage(tab.id,{type:'DUOHONG_ENTRY_GRANT',granted:true},{frameId:0})));
  }).catch(error=>console.warn('星轨：多鸿页面入口注册失败',error.message));
  return registrationQueue;
}
chrome.runtime.onInstalled.addListener(syncOrderEntry);
chrome.runtime.onStartup?.addListener(syncOrderEntry);
chrome.permissions?.onAdded?.addListener(syncOrderEntry);
chrome.permissions?.onRemoved?.addListener(syncOrderEntry);
let appearanceBroadcast=Promise.resolve();
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local'&&Object.values(uiAppearanceKeys).some(key=>Object.hasOwn(changes,key))){
    // Send only normalized appearance values. PAGE_TOOLS_CHANGED tears down active tools.
    appearanceBroadcast=appearanceBroadcast.then(async()=>{
      const values=await chrome.storage.local.get(Object.values(uiAppearanceKeys));
      const message={type:'UI_APPEARANCE_CHANGED',appearance:readUiAppearance(values)};
      const tabs=await chrome.tabs.query({});
      await Promise.allSettled(tabs.filter(tab=>tab.id).map(tab=>chrome.tabs.sendMessage(tab.id,message,{frameId:0})));
    }).catch(()=>{});
  }
  if(area==='local'&&changes.pageTools)chrome.tabs.query({}).then(tabs=>{for(const tab of tabs)if(tab.id)chrome.tabs.sendMessage(tab.id,{type:'PAGE_TOOLS_CHANGED',flags:publicPageTools(changes.pageTools.newValue)},{frameId:0}).catch(()=>{});});
});
chrome.action.onClicked.addListener(async tab=>{
  if(!tab.id)return;
  const route=TKPagePolicy.resolve(tab.url||'');
  if(!route.canOpenMain){await chrome.tabs.create({url:chrome.runtime.getURL('app.html')});return;}
  try{
    if(route.platform==='duohong'&&!await chrome.permissions.request(orderSite))return;
    try{await chrome.tabs.sendMessage(tab.id,{type:'TOGGLE_PANEL'},{frameId:0});}
    catch{await chrome.scripting.executeScript({target:{tabId:tab.id},files:['page-policy.js','page-entry.js']});await chrome.tabs.sendMessage(tab.id,{type:'TOGGLE_PANEL'},{frameId:0});}
  }catch{await chrome.action.setTitle({tabId:tab.id,title:'星轨未能连接当前页面，请刷新页面后再打开'}).catch(()=>{});}
});
async function currentScope(sender){
  await epochsReady;
  if(!sender.tab?.id)return {connected:false,canReadProducts:false,epoch:0};
  const tab=await chrome.tabs.get(sender.tab.id);const route=TKPagePolicy.resolve(tab.url||'');
  return {connected:!!route.canOpenMain,platform:route.platform,canReadProducts:!!route.canReadProducts,canReadOpportunities:!!route.canReadOpportunities,epoch:epochs.get(tab.id)||0,scopeKey:route.contextKey,url:tab.url||''};
}
async function healthPageScope(sender,epoch){
  const before=await currentScope(sender).catch(()=>null);
  if(!before?.canReadProducts||before.epoch!==epoch)throw scopeError('页面或店铺已切换，请从当前商家后台重新打开。');
  const tabId=sender.tab.id;
  // App messages originate in a child frame. Only a seller's own top-frame
  // document ID can be used to pin scripts in the merchant page.
  const documentId=sender.frameId===0 ? sender.documentId : await sellerDocument(chrome,tabId,before.url);
  const sameDocument=async()=>documentId && await sellerDocument(chrome,tabId,before.url)===documentId;
  if(sender.frameId===0 && (sender.tab.url!==before.url || !await sameDocument()))throw scopeError('商家页面已切换，请等待新页面加载。');
  const assertCurrent=async()=>{
    const current=await currentScope(sender).catch(()=>null);
    if(current?.epoch!==epoch||current.url!==before.url||(documentId&&!await sameDocument()))throw scopeError('页面或店铺已切换，本次读取结果已丢弃。');
  };
  return {url:before.url,tabId,documentId,assertCurrent};
}
const healthTarget=({tabId,documentId})=>documentId?{tabId,documentIds:[documentId]}:{tabId};
async function healthPageQuery(page){
  let result;
  try{
    const [execution]=await chrome.scripting.executeScript({target:healthTarget(page),world:'MAIN',func:readSellerPageQuery,args:[page.url]});
    result=execution?.result;
  }catch{/* Optional merchant query fields. */}
  await page.assertCurrent();
  return result;
}
async function healthRead(bound,options,accountScope){
  const pageContext=bound.tabId ? await healthPageQuery(bound) : null;
  const readInPage=async(...args)=>{
    if(!bound.tabId)return fetchShopHealthRequestInPage('',args[1]);
    const [execution]=await chrome.scripting.executeScript({target:healthTarget(bound),world:'MAIN',func:fetchShopHealthRequestInPage,args});
    return execution?.result;
  };
  return readShopHealth(options,bound.url,pageContext,bound.assertCurrent,readInPage,{accountScope,tabless:bound.tabless===true});
}
async function bindOperationsSeller(page){
  const origin=new URL(page.url).origin;
  const assertPage=async()=>{
    await page.assertCurrent();
    if(page.tabId&&!await chrome.permissions.contains({origins:[origin+'/*']}))
      throw Object.assign(scopeError('商家站点权限已撤销。'),{sellerPermission:true});
  };
  await assertPage();
  const identity=await readMerchantIdentity(page.url,parseSellerJson,{includeShopName:true});
  if(!identity.bindingKey)throw new Error('无法获取当前店铺授权身份，请在商家后台正常加载后重试。');
  const shop={sellerId:identity.sellerId,region:identity.region,origin:merchantApiOrigin(identity),name:identity.name,
    bindingKey:identity.bindingKey,sellerType:identity.sellerType};
  const assertCurrent=async()=>{
    await assertPage();
    const actual=await readMerchantIdentity(page.url,parseSellerJson,{includeShopName:true});
    await assertPage();
    if(actual.sellerId!==shop.sellerId||actual.region!==shop.region||merchantApiOrigin(actual)!==shop.origin||actual.bindingKey!==shop.bindingKey||
        (shop.sellerType && actual.sellerType && actual.sellerType!==shop.sellerType))throw scopeError('店铺或地区已切换。');
    if(actual.sellerType)shop.sellerType=actual.sellerType;
  };
  await assertPage();
  const explicit=new URL(page.url).searchParams.get('oec_seller_id');
  if(explicit&&explicit!==shop.sellerId)throw scopeError('当前页面和店铺身份不一致。');
  return {...page,shop,assertCurrent,assertPage};
}
const isMerchant=url=>TKPagePolicy.resolve(url||'').canReadProducts;
const operationsBridge=createOperationsBridge({
  chrome,
  readUnread:readCustomerUnread,
  readHealth:(bound,options,accountScope)=>healthRead({...bound,assertCurrent:bound.assertPage},options,accountScope),
  isMerchant,
  discoverSellers:async()=>{await epochsReady;return discoverSellerPages(chrome,epochs,isMerchant);},
  bindSeller:async(sender,epoch)=>bindOperationsSeller(await healthPageScope(sender,epoch)),
  bindCachedSeller:bindOperationsSeller
});
async function assertOfficialSeller(url,expected){
  const merchant=await readMerchantIdentity(url,parseSellerJson);
  if(merchant.sellerId!==expected?.sellerId||merchant.region!==expected.region||merchantApiOrigin(merchant)!==expected.origin){
    throw new Error('店铺或地区已切换，请从当前商品管理重新打开。');
  }
}
async function runMiaoshouSync(options,assertCurrent){
  const expected=options.expected,key=`miaoshou-sync-pending:${expected.region}:${expected.sellerId}`;
  if(activeMiaoshouWrites.has(key))throw Object.assign(new Error('当前店铺正在同步妙手，请等待当前操作完成。'),{requestNotSent:true});
  activeMiaoshouWrites.add(key);
  try{
    const pending=(await chrome.storage.local.get(key))[key];
    if(pending)return {status:'unknown',stop:true,pending,message:'上次妙手同步仍有待核对记录，请先查看妙手采集箱。'};
    let marker,result;
    try{result=await syncMiaoshouRecords(options,{assertCurrent,signal:AbortSignal.timeout(120000),markPending:async({urls,runId})=>{
      await assertCurrent();marker={operationId:crypto.randomUUID(),startedAt:Date.now(),count:urls.length,runId,
        ...(Array.isArray(options.recordIds)?{recordIds:options.recordIds.filter(id=>typeof id==='string')}:{} )};
      await chrome.storage.local.set({[key]:marker});
    }});}catch(error){if(error.requestNotSent&&marker)await chrome.storage.local.remove(key);throw error;}
    if(result.status==='unknown')return {...result,pending:marker};
    if(result.status==='synced'){
      const receipt={...marker,status:'synced',syncedCount:result.syncedCount};
      try{await chrome.storage.local.set({[key]:receipt});return {...result,pending:receipt};}
      catch{return {...result,pending:marker,stop:true,message:'妙手已确认同步，但本地回执保存失败，请核对采集箱和本地同步记录。'};}
    }
    try{if(marker)await chrome.storage.local.remove(key);return result;}
    catch{return {...result,pending:marker,stop:true};}
  }finally{activeMiaoshouWrites.delete(key);}
}
async function ackMiaoshouSync(expected,pendingToken,assertCurrent){
  await assertCurrent();
  const key=`miaoshou-sync-pending:${expected.region}:${expected.sellerId}`;
  if(activeMiaoshouWrites.has(key))throw new Error('当前店铺正在同步妙手，请等待当前操作完成。');
  activeMiaoshouWrites.add(key);
  try{
    const pending=(await chrome.storage.local.get(key))[key];
    if(pending&&!pendingMatches(pending,pendingToken))throw new Error('同步核对记录已更新，请重新读取后核对。');
    await assertCurrent();await chrome.storage.local.remove(key);
  }finally{activeMiaoshouWrites.delete(key);}
}
async function withProductWriteLock(expected,operation){
  const key=JSON.stringify(expected?.sellerId);
  while(activeProductWrites.has(key))await new Promise(resolve=>setTimeout(resolve,25));
  activeProductWrites.add(key);
  try{return await operation();}finally{activeProductWrites.delete(key);}
}
async function bindAppMerchantScope(sender,epoch,expected){
  const before=await currentScope(sender);
  if(sender.id!==chrome.runtime.id||!sender.url?.startsWith(chrome.runtime.getURL('app.html'))||!sender.tab?.id||!before.canReadProducts||before.epoch!==epoch)throw scopeError('请在当前商家后台重新打开面板。');
  const [top]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id,frameIds:[0]},world:'MAIN',func:()=>location.href});
  if(top?.result!==before.url)throw scopeError('原商家页面已切换。');
  const target={tabId:sender.tab.id,...(top.documentId?{documentIds:[top.documentId]}:{frameIds:[0]})};
  const assertCurrent=async()=>{
    const current=await currentScope(sender);
    if(!current.canReadProducts||current.epoch!==epoch||current.url!==before.url)throw scopeError('页面或店铺已切换，本次图片任务已停止。');
    let result;try{[result]=await chrome.scripting.executeScript({target,world:'MAIN',func:url=>location.href===url,args:[before.url]});}catch{throw scopeError('原商家文档已关闭或刷新。');}
    if(result?.result!==true)throw scopeError('原商家页面已切换。');
  };
  const merchant=await readMerchantIdentity(before.url,parseSellerJson),context={sellerId:merchant.sellerId,region:merchant.region,origin:merchantApiOrigin(merchant)};
  const verifyCurrent=async()=>{
    await assertCurrent();const actual=await readMerchantIdentity(before.url,parseSellerJson);
    if(actual.sellerId!==context.sellerId||actual.region!==context.region||merchantApiOrigin(actual)!==context.origin)throw scopeError('店铺或地区已切换。');
    await assertCurrent();
  };
  const explicit=new URL(before.url).searchParams.get('oec_seller_id');
  if(!expected||expected.sellerId!==context.sellerId||expected.region!==context.region||expected.origin!==context.origin||explicit&&explicit!==context.sellerId)throw scopeError('图片所属店铺与当前商家会话不符。');
  await verifyCurrent();return {context,target,assertCurrent,verifyCurrent,scope:{...context,tabId:sender.tab.id,documentId:top.documentId,epoch,contextEpoch:epoch,pageUrl:before.url}};
}
async function bindNativeMerchantTool(sender,epoch,toolId,expected){
  const before=await currentScope(sender);
  const allowed=current=>current.canReadProducts&&TKPagePolicy.resolve(current.url).tools.some(tool=>tool.id===toolId);
  // Chrome retains the document's initial sender.url after a same-document SPA navigation.
  if(!sender.tab?.id||sender.frameId!==0||!samePageOrigin(sender.url,before.url)||before.epoch!==epoch||!allowed(before))throw scopeError('页面或店铺已切换，请在对应商家页面重新打开工具。');
  const target={tabId:sender.tab.id,...(sender.documentId?{documentIds:[sender.documentId]}:{frameIds:[0]})};
  const assertCurrent=async()=>{
    const after=await currentScope(sender);
    if(after.epoch!==epoch||after.url!==before.url||!allowed(after))throw scopeError('页面或店铺已切换，本次工具任务已停止。');
    let result;try{[result]=await chrome.scripting.executeScript({target,world:'MAIN',func:pageUrl=>location.href===pageUrl,args:[before.url]});}catch{throw scopeError('原商家文档已关闭或刷新，请重新打开工具。');}
    if(result?.result!==true)throw scopeError('原商家页面已切换，请重新打开工具。');
  };
  const merchant=await readMerchantIdentity(before.url,parseSellerJson),context={sellerId:merchant.sellerId,region:merchant.region,origin:merchantApiOrigin(merchant)};
  const check=identity=>identity.sellerId===context.sellerId&&identity.region===context.region&&merchantApiOrigin(identity)===context.origin;
  const explicit=new URL(before.url).searchParams.get('oec_seller_id');
  if(expected&&(expected.sellerId!==context.sellerId||expected.region!==context.region||expected.origin!==context.origin)||explicit&&explicit!==context.sellerId)throw scopeError('店铺或地区已切换，请重新读取。');
  await assertCurrent();
  const verifyCurrent=async()=>{await assertCurrent();if(!check(await readMerchantIdentity(before.url,parseSellerJson)))throw scopeError('店铺或地区已切换，请重新读取。');await assertCurrent();};
  return {context,target,assertCurrent,verifyCurrent,scope:{tabId:sender.tab.id,documentId:sender.documentId,epoch,pageUrl:before.url,origin:new URL(before.url).origin,apiOrigin:context.origin,sellerId:context.sellerId,region:context.region}};
}
async function bindNativePublicTool(sender,epoch,toolId){
  const before=await currentScope(sender);
  const allowed=current=>TKPagePolicy.resolve(current.url).tools.some(tool=>tool.id===toolId);
  const embedded=sender.frameId>0&&toolId==='miaoshou'&&before.platform==='miaoshou'&&trustedWorkbenchSender(chrome,sender);
  if(!sender.tab?.id||!(embedded||sender.frameId===0&&samePageOrigin(sender.url,before.url))||before.epoch!==epoch||!allowed(before))throw scopeError('页面已切换，请在对应页面重新打开工具。');
  let documentId=sender.documentId;
  if(embedded){
    const binding=await erpPanels.check(sender,'miaoshou');
    if(!binding)throw scopeError('妙手工作台已关闭，请从当前采集箱重新打开。');
    documentId=binding.topId;
  }
  const target={tabId:sender.tab.id,...(documentId?{documentIds:[documentId]}:{frameIds:[0]})};
  const assertCurrent=async()=>{
    const after=await currentScope(sender);
    if(after.epoch!==epoch||after.url!==before.url||!allowed(after))throw scopeError('页面已切换，下载任务已停止。');
    if(embedded){
      const result=await chrome.tabs.sendMessage(sender.tab.id,{type:'VERIFY_ERP_PANEL',panel:new URL(sender.url).searchParams.get('panel'),epoch},{documentId});
      if(!result?.ok)throw scopeError('妙手工作台已关闭。');
    }
    let result;try{[result]=await chrome.scripting.executeScript({target,world:'MAIN',func:pageUrl=>location.href===pageUrl,args:[before.url]});}catch{throw scopeError('原页面已关闭或刷新。');}
    if(result?.result!==true)throw scopeError('原页面已切换。');
  };
  await assertCurrent();
  return {target,assertCurrent,verifyCurrent:assertCurrent,scope:{tabId:sender.tab.id,documentId,epoch,pageUrl:before.url,origin:new URL(before.url).origin,
    ...(embedded?{panelDocumentId:sender.documentId}:{})}};
}
installProductRankingBridge({bindTool:bindNativeMerchantTool,runMiaoshouSync,ackMiaoshouSync,pendingMatches});
videoToolsBridge=installVideoDownloadBridge({bindMerchantTool:bindNativeMerchantTool,bindPublicTool:bindNativePublicTool});
creatorToolsBridge=installCreatorBridge({bindPublicTool:bindNativePublicTool});
installProductImageReplacementBridge({bindAppScope:bindAppMerchantScope,withProductWriteLock,invalidateProducts:async(_ids,expected)=>{await discardProductCache(expected);await invalidatePromotionSnapshot(expected);}});
let packagedUiPromise;
const packagedUi=()=>packagedUiPromise??=(async()=>{const response=await fetch(chrome.runtime.getURL('original-ui.json'));if(!response.ok)throw new Error('原控件配置读取失败。');return response.json();})();
const toolAi=createOwnToolAi({defaultTitlePrompt:async()=>(await packagedUi()).titleWorkspace.defaultPrompt,readStudioPage:async()=>(await packagedUi()).pages.studio});
const callNativeToolAi=(operation,input,bound)=>toolAi[operation](input,bound);
const qualificationToolsBridge=installQualificationToolsBridge({bindMerchantTool:bindNativeMerchantTool,assertOfficialSeller,withMerchantWrite:withProductWriteLock,
  resolveTitle:async(input,bound)=>{
    const titleConfig=(await packagedUi()).titleWorkspace,prompt=input.config.enableCustomPrompt?input.config.customPrompt:titleConfig.defaultPrompt;
    const result=await toolAi.generateText({prompt:input.originalTitle,system:[prompt,`目标市场：${input.titleRegion||input.expected.region}`,input.config.removeBrand?titleConfig.brandRemovalPrompt||'移除品牌词。':'',
      '仅输出优化后的商品标题，不要 JSON 或解释。长度为 30～255 个字符，不增加未提供的商品事实。'].filter(Boolean).join('\n'),
      product:{source:'tiktok-merchant',id:input.productId,...input.expected},workflow:'商家编辑页标题优化'},bound);
    return {title:result.text.trim(),taskId:result.taskId};
  }});
installMiaoshouPageToolsBridge({bindPublicTool:bindNativePublicTool,generateTitle:(input,bound)=>callNativeToolAi('generateTitle',input,bound),generateImage:(input,bound)=>callNativeToolAi('generateImage',input,bound),generateStudio:(input,bound)=>callNativeToolAi('generateStudio',input,bound),
  getAiDefaults:async()=>{const [ui,local]=await Promise.all([packagedUi(),chrome.storage.local.get('settings')]);return {titlePrompt:ui.titleWorkspace.defaultPrompt,studioPage:ui.pages.studio,imageModel:String(local.settings?.imageModel||''),imageIssue:!local.settings?.imageModel?'请在插件配置中填写图片模型。':local.settings?.type==='compatible'&&local.settings?.imageProtocol!=='openai-images'?'图片协议未启用，请在插件配置中明确选择服务商支持的 OpenAI Images 协议。':local.settings?.type==='anthropic'?'当前 Claude 协议不支持图片生成，请在插件配置中选择图片服务。':''};}});
installMercadoToolsBridge({bindPublicTool:bindNativePublicTool,generateText:(input,bound)=>callNativeToolAi('generateText',input,bound),
  getAiDefaults:async()=>({textModel:String((await chrome.storage.local.get('settings')).settings?.textModel||'')})});
installNativeOpportunityToolsBridge({bindMerchantTool:bindNativeMerchantTool,withMerchantWrite:withProductWriteLock,
  openWorkspace:async(sender,bound,intent)=>{await bound.verifyCurrent();const result=await chrome.tabs.sendMessage(sender.tab.id,{type:'TOGGLE_PANEL',...intent},{frameId:0,documentId:sender.documentId});if(!result?.ok)throw Object.assign(new Error(result?.error||'商品机会面板未打开。'),{requestNotSent:true});return {opened:true};},
  detectBannedWords:async(input,bound)=>{const result=await callNativeToolAi('generateText',{prompt:input.query,system:'检查这些商品标题中的违禁词和品牌词。仅返回 JSON 字符串数组，每项为实际出现的词；没有则返回 []。',workflow:'商品机会违禁词检测'},bound);let words;try{words=JSON.parse(result.text.trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,''));}catch{}if(!Array.isArray(words)||words.some(word=>typeof word!=='string'))throw Object.assign(new Error('本人 AI 未返回违禁词字符串数组，请核对任务实际输出。'),{knownResult:true,taskId:result.taskId});return words;},
  collectSimilar:(input,bound)=>collectNativeOpportunitySimilar(input,bound,{storage:chrome.storage.local,readAccount:readMiaoshouAccount,searchRaw:searchDomesticCollectionProductsRaw,sync:runMiaoshouSync,acknowledge:ackMiaoshouSync}),
  acknowledgeCollection:(pending,bound)=>ackMiaoshouSync(bound.context,JSON.stringify(pending),bound.verifyCurrent)});
installNativeProductBridge({bindTool:bindNativeMerchantTool,getConfigDefaults:async()=>({customPrompt:(await packagedUi()).titleWorkspace.defaultPrompt}),
  getPending:bound=>qualificationToolsBridge.getPending(bound.context),acknowledge:(_sender,bound,token)=>qualificationToolsBridge.acknowledge(bound.context,token,bound),
  stopWorkspace:(_sender,bound)=>qualificationToolsBridge.stopGroup(bound),openWorkspace:async(sender,bound,intent)=>{
  if(intent.action==='title')return qualificationToolsBridge.enqueueOfficialEditor({productIds:intent.targetIds,config:intent.config,titleRegion:intent.titleRegion,waitForResult:true},bound);
  await bound.verifyCurrent();const intentToken=crypto.randomUUID(),key='native-workspace:'+intentToken;
  await chrome.storage.session.set({[key]:{...intent,tabId:sender.tab.id,documentId:sender.documentId,epoch:bound.scope.epoch,pageUrl:bound.scope.pageUrl,createdAt:Date.now()}});
  try{await bound.verifyCurrent();const result=await chrome.tabs.sendMessage(sender.tab.id,{type:'TOGGLE_PANEL',view:'products',intentToken},{frameId:0,documentId:sender.documentId});
    if(!result?.ok)throw new Error(result?.error||'商品工作台未打开，请重试。');return {opened:true};
  }catch(error){await chrome.storage.session.remove(key);throw error;}
}});
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(sender.id!==chrome.runtime.id)return;
  if(typeof message?.type==='string'&&message.type.startsWith('OPERATIONS_')){
    if(message.type==='OPERATIONS_AUTO'&&!sameBrowserContext(chrome,sender.tab)){
      respond({ok:true,data:{skipped:'page'}});return;
    }
    operationsBridge(message,sender).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,status:error.status,scopeChanged:error.scopeChanged===true}));
    return true;
  }
  if (message?.type === 'OPEN_DESIGN_DIRECTORY' && trustedWorkbenchSender(chrome, sender) && sender.tab?.id) {
    chrome.sidePanel.open({tabId: sender.tab.id}).then(() => respond({ok:true}), () => respond({ok:false}));
    return true;
  }
  if(message?.type==='ATTACH_ERP_PANEL'&&trustedWorkbenchSender(chrome,sender)){
    erpPanels.attach(sender,message).then(ok=>respond({ok}),()=>respond({ok:false}));return true;
  }
  if(message?.type==='AFFILIATE_WORKSPACE_IDENTITY'){
    (async()=>{const bound=await bindNativePublicTool(sender,message.contextEpoch,'affiliate');await bound.assertCurrent();
      const [result]=await chrome.scripting.executeScript({target:bound.target,world:'MAIN',func:resolveAffiliateWorkspaceIdentity,args:[bound.scope.pageUrl,null,true]});
      await bound.assertCurrent();return result?.result??null;})().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:!!error.scopeChanged}));return true;
  }
  if(message?.type==='GET_PAGE_TOOLS'&&sender.tab?.id&&sender.frameId===0&&/^https:/.test(sender.url||'')){
    Promise.all([chrome.storage.local.get(['pageTools',...Object.values(uiAppearanceKeys)]),epochsReady]).then(([value])=>respond({ok:true,flags:publicPageTools(value.pageTools),appearance:readUiAppearance(value),epoch:epochs.get(sender.tab.id)||0}));return true;
  }
  if(message?.type==='PAGE_CONTEXT_CHANGED'&&sender.tab?.id&&sender.frameId===0&&/^https:/.test(sender.url||'')){
    epochsReady.then(()=>{const previous=epochs.get(sender.tab.id)||0;void videoToolsBridge?.cancelTab?.(sender.tab.id,previous);void creatorToolsBridge?.cancelTab?.(sender.tab.id,previous);const epoch=previous+1;epochs.set(sender.tab.id,epoch);dropMetrics(sender.tab.id);chrome.storage.session.set({pageEpochs:Object.fromEntries(epochs)});chrome.tabs.sendMessage(sender.tab.id,{type:'PAGE_CONTEXT_INVALIDATED',epoch}).catch(()=>{});respond({ok:true,epoch});});return true;
  }
  if(message?.type==='PANEL_OPEN_VIEW'&&sender.tab?.id&&sender.frameId===0&&
    TKPagePolicy.resolve(sender.url||'').canReadProducts&&message.view==='opportunities'&&typeof message.panelId==='string'){
    chrome.runtime.sendMessage({type:'PANEL_OPEN_VIEW',panelId:message.panelId,view:message.view,highlightCollect:message.highlightCollect===true})
      .then(()=>respond({ok:true}),()=>respond({ok:false}));
    return true;
  }
  if(message?.type==='PANEL_NATIVE_INTENT'&&sender.tab?.id&&sender.frameId===0&&TKPagePolicy.resolve(sender.url||'').canReadProducts&&typeof message.panelId==='string'&&typeof message.intentToken==='string'){
    chrome.runtime.sendMessage({type:'PANEL_NATIVE_INTENT',panelId:message.panelId,intentToken:message.intentToken}).then(()=>respond({ok:true}),()=>respond({ok:false}));return true;
  }
  if(['FLASH_END_LIST','FLASH_END_ONE','FLASH_END_PENDING','FLASH_END_ACK','FLASH_END_SAVE_KEYWORD'].includes(message?.type)){
    (async()=>{
      const bound=await bindNativeMerchantTool(sender,message.contextEpoch,'flashsales',message.options?.expected);
      const before={url:bound.scope.pageUrl,epoch:bound.scope.epoch},assertPage=bound.assertCurrent,context=bound.context;
      const expected=message.options?.expected,explicit=new URL(before.url).searchParams.get('oec_seller_id');
      if(explicit&&explicit!==context.sellerId||expected&&(expected.sellerId!==context.sellerId||expected.region!==context.region||expected.origin!==context.origin))throw scopeError('店铺或地区已切换。');
      await assertPage();
      const key=flashWriteKey(context),keywordKey='xg_flash_sale_end_title_keyword';
      if(message.type==='FLASH_END_SAVE_KEYWORD'){
        if(typeof message.keyword!=='string'||message.keyword.length>30)throw new Error('标题关键词无效。');
        await chrome.storage.local.set({[keywordKey]:message.keyword});return null;
      }
      if(message.type==='FLASH_END_PENDING'){
        const values=await chrome.storage.local.get([key,keywordKey,'jg_flash_sale_end_title_keyword']);await assertPage();
        return {context,pending:values[key]??null,keyword:values[keywordKey]??values.jg_flash_sale_end_title_keyword};
      }
      if(message.type==='FLASH_END_ACK'){
        if(activeFlashWrites.has(key))throw new Error('请等待当前活动操作完成。');
        activeFlashWrites.add(key);
        try{
          const pending=(await chrome.storage.local.get(key))[key];await assertPage();
          if(pending&&!pendingMatches(pending,message.options?.pendingToken))throw new Error('活动核对记录已更新，请重新读取后核对。');
          await chrome.storage.local.remove(key);return null;
        }finally{activeFlashWrites.delete(key);}
      }
      let pageContext;
      try{const [execution]=await chrome.scripting.executeScript({target:bound.target,world:'MAIN',func:readSellerPageQuery,args:[before.url]});pageContext=execution?.result;}catch{}
      const requestInPage=async(...args)=>{
        const [execution]=await chrome.scripting.executeScript({target:bound.target,world:'MAIN',func:fetchTitleRequestInPage,args});return execution?.result;
      };
      if(message.type==='FLASH_END_LIST'){
        const pending=(await chrome.storage.local.get(key))[key];
        if(pending)return {context,promotions:[],total:0,pending};
        return listFlashSalesPage({...message.options,expected:context},before.url,pageContext,assertPage,requestInPage);
      }
      if(activeFlashWrites.has(key))throw Object.assign(new Error('当前店铺有活动操作正在进行。'),{outcomeUnknown:false});
      activeFlashWrites.add(key);
      try{
        const pending=(await chrome.storage.local.get(key))[key];
        if(pending)return {status:'unknown',message:'有一笔活动操作结果待确认，请先核对活动记录。',pending,stop:true};
        const marker={operationId:crypto.randomUUID(),kind:'end',id:message.options?.promotionId,name:message.options?.name||'',startedAt:Date.now()};
        let intentSaved=false,preflightError;
        const endRequest=async(...args)=>{
          try{await chrome.storage.local.set({[key]:marker});intentSaved=true;await assertPage();}
          catch(error){preflightError=error;throw error;}
          await invalidatePromotionSnapshot(context).catch(()=>{});
          return requestInPage(...args);
        };
        const result=await destroyFlashSale({...message.options,expected:context},before.url,pageContext,assertPage,endRequest);
        if(preflightError){if(intentSaved)await chrome.storage.local.remove(key);throw Object.assign(preflightError,{outcomeUnknown:false});}
        if(result.status==='unknown')return {...result,pending:marker};
        try{if(intentSaved)await chrome.storage.local.remove(key);return result;}
        catch{return {...result,pending:marker,stop:true};}
      }finally{activeFlashWrites.delete(key);}
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:error.scopeChanged===true,outcomeUnknown:error.outcomeUnknown===true}));return true;
  }
  const ownPage=trustedWorkbenchSender(chrome,sender);
  if(!ownPage)return;
  if(['READ_MIAOSHOU_ACCOUNT','SYNC_MIAOSHOU_RECORDS','ACK_MIAOSHOU_SYNC'].includes(message?.type)){
    (async()=>{
      const before=await currentScope(sender),expected=message.options?.expected??message.expected;
      const assertCurrent=async()=>{
        const current=await currentScope(sender);
        if(!current.canReadProducts||current.epoch!==message.contextEpoch||current.url!==before.url)throw scopeError('页面或店铺已切换，请重新打开采集管理。');
        const merchant=await readMerchantIdentity(before.url,parseSellerJson);
        if(merchant.sellerId!==expected?.sellerId||merchant.region!==expected.region||merchantApiOrigin(merchant)!==expected.origin)throw scopeError('店铺或地区已切换，本次同步已停止。');
        const after=await currentScope(sender);
        if(after.epoch!==current.epoch||after.url!==current.url)throw scopeError('商家页面已切换。');
      };
      await assertCurrent();
      const key=`miaoshou-sync-pending:${expected.region}:${expected.sellerId}`;
      if(message.type==='READ_MIAOSHOU_ACCOUNT'){
        const account=await readMiaoshouAccount({assertCurrent,signal:AbortSignal.timeout(120000)});
        const values=await chrome.storage.local.get(key);await assertCurrent();return {...account,pending:values[key]??null};
      }
      if(message.type==='SYNC_MIAOSHOU_RECORDS')return runMiaoshouSync(message.options||{},assertCurrent);
      return ackMiaoshouSync(expected,message.pendingToken,assertCurrent);
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:error.scopeChanged===true,code:error.code,requestNotSent:error.requestNotSent===true}));return true;
  }
  if((message?.type==='PANEL_STATE'||message?.type==='PANEL_CLOSE')&&sender.tab?.id){
    (async()=>{
      const binding=await erpPanels.check(sender);
      if(binding&&binding.panel!==message.panelId)throw scopeError('工作台已切换。');
      await chrome.tabs.sendMessage(sender.tab.id,{type:message.type,panelId:message.panelId,busy:message.busy===true,sellerId:message.sellerId||'',apiOrigin:message.apiOrigin||'',region:message.region||''},binding?{documentId:binding.topId}:{frameId:0});
    })().then(()=>respond({ok:true}),()=>respond({ok:false}));return true;
  }
  if(message?.type==='CLAIM_NATIVE_WORKSPACE'){
    (async()=>{
      if(typeof message.intentToken!=='string'||!/^[-a-f0-9]{36}$/.test(message.intentToken))throw new Error('商品工作台入口无效。');
      const key='native-workspace:'+message.intentToken,intent=(await chrome.storage.session.get(key))[key];
      if(!intent||intent.tabId!==sender.tab?.id||Date.now()-intent.createdAt>120000)throw new Error('商品工作台入口已失效，请重新打开。');
      const bound=await bindAppMerchantScope(sender,message.contextEpoch,intent.expected);
      if(bound.scope.epoch!==intent.epoch||bound.scope.pageUrl!==intent.pageUrl||intent.documentId&&bound.scope.documentId!==intent.documentId)throw scopeError('原商品页面已切换，请重新打开。');
      await chrome.storage.session.remove(key);return intent;
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:!!error.scopeChanged}));return true;
  }
  if(message?.type==='CONTEXT'){
    (async()=>{const data=await currentScope(sender);if(['duohong','miaoshou'].includes(data.platform))await erpPanels.check(sender);return data;})().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;
  }
  if(message?.type==='READ_CURRENCY_REGION'){
    (async()=>{
      const before=await currentScope(sender);
      if(!before.canReadProducts||before.epoch!==message.contextEpoch)return '';
      const merchant=await readMerchantIdentity(before.url,parseSellerJson);
      const after=await currentScope(sender);
      return after.epoch===before.epoch&&after.url===before.url?merchant.region:'';
    })().then(region=>respond({ok:true,region}),()=>respond({ok:false}));
    return true;
  }
  if(message?.type==='SUBMIT_OPPORTUNITY_RELATION'){
    (async()=>{
      const before=await currentScope(sender);
      if(!before.canReadOpportunities||before.epoch!==message.contextEpoch)throw scopeError('页面或店铺已切换，请重新打开商品机会。');
      const expected=message.options?.expected,lock=JSON.stringify(expected?.sellerId),key=`opportunity-pending:${expected?.region}:${expected?.sellerId}`;
      if(activeProductWrites.has(lock))throw new Error('当前店铺有商品操作正在处理。');
      activeProductWrites.add(lock);
      try{
        if((await chrome.storage.local.get(key))[key])throw new Error('上次提报结果待确认，请在商家后台核对。');
        const assertCurrent=async()=>{
          const current=await currentScope(sender);
          if(current.epoch!==before.epoch||current.url!==before.url)throw scopeError('商家页面已切换。');
        };
        let pageContext;
        try{const [execution]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},world:'MAIN',func:readSellerPageQuery,args:[before.url]});pageContext=execution?.result;}catch{}
        const requestInPage=async(...args)=>{
          const [execution]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},world:'MAIN',func:fetchOpportunityRelationInPage,args});return execution?.result;
        };
        const result=await submitOpportunityRelation(message.options,before.url,pageContext,assertCurrent,requestInPage,
          ()=>chrome.storage.local.set({[key]:{operationId:crypto.randomUUID(),startedAt:Date.now(),clueId:message.options.clueId}}));
        if(result.status==='submitted'){
          try{await saveOpportunitySubmittedIds(expected,message.options.clueId,message.options.productItems.map(product=>product.product_id),chrome.storage.local);}
          catch{return {status:'unknown',stop:true,message:'平台已确认提交，但去重记录保存失败，请在商家后台核对后继续。'};}
        }
        if(result.status!=='unknown')await chrome.storage.local.remove(key);
        return result;
      }finally{activeProductWrites.delete(lock);}
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:error.scopeChanged===true}));
    return true;
  }
  if(message?.type==='ACK_OPPORTUNITY_RESULT'||message?.type==='SAVE_OPPORTUNITY_SUBMISSION_RECORD'){
    (async()=>{
      const before=await currentScope(sender),expected=message.expected;
      if(!before.canReadOpportunities||before.epoch!==message.contextEpoch)throw scopeError('页面或店铺已切换，请重新打开商品机会。');
      const merchant=await readMerchantIdentity(before.url,parseSellerJson);
      if(merchant.sellerId!==expected?.sellerId||merchant.region!==expected.region||merchantApiOrigin(merchant)!==expected.origin)throw scopeError('店铺或地区已切换。');
      const after=await currentScope(sender);
      if(after.url!==before.url||after.epoch!==before.epoch)throw scopeError('商家页面已切换。');
      if(message.type==='ACK_OPPORTUNITY_RESULT'){
        const lock=JSON.stringify(expected.sellerId),key=`opportunity-pending:${expected.region}:${expected.sellerId}`;
        if(activeProductWrites.has(lock))throw new Error('请等待当前商品操作完成。');
        activeProductWrites.add(lock);
        try{
          const pending=(await chrome.storage.local.get(key))[key];
          if(pending&&!pendingMatches(pending,message.pendingToken))throw new Error('提报核对记录已更新，请重新读取后核对。');
          await chrome.storage.local.remove(key);
        }finally{activeProductWrites.delete(lock);}
      }else await saveOpportunitySubmissionRecord(expected,message.record,chrome.storage.local);
    })().then(()=>respond({ok:true}),error=>respond({ok:false,error:error.message,scopeChanged:error.scopeChanged===true}));return true;
  }
  if(message?.type==='READ_SHOP_HEALTH'||message?.type==='SEARCH_OPPORTUNITY_COLLECTION'){
    (async()=>{
      const page=await healthPageScope(sender,message.contextEpoch);
      if(message.type==='READ_SHOP_HEALTH'){
        const operationsAccountSession=await readOperationsSession(chrome);
        return healthRead(page,message.options||{},operationsAccountSession?.credential||'');
      }
      if(message.options?.platform==='1688'&&message.options.uploadConfirmed!==true)throw new Error('请先确认上传商品主图至第三方 www.temaishuju.com。');
      await healthPageQuery(page);
      const {url,assertCurrent:assertPage}=page;
      const expected=message.expected;
      const verify=async()=>{
        await assertPage();
        const merchant=await readMerchantIdentity(url,parseSellerJson);
        if(merchant.sellerId!==expected?.sellerId||merchant.region!==expected.region||merchantApiOrigin(merchant)!==expected.origin)throw scopeError('店铺或地区已切换，本次采集结果已丢弃。');
        await assertPage();
      };
      await verify();
      const options=message.options||{};
      let imageUrl;try{imageUrl=new URL(options.imageUrl);}catch{throw new Error('商机图片地址无效。');}
      if(imageUrl.protocol!=='https:'||imageUrl.username||imageUrl.password||!Number.isFinite(options.maxResults)||options.maxResults<1||options.maxResults>50)throw new Error('商机图片或采集数量无效。');
      const data=await searchOpportunityCollection(options,{signal:AbortSignal.timeout(120000),
        fetchImpl:(url,init={})=>fetch(url,{...init,credentials:'omit'})});
      await verify();return data;
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:error.scopeChanged===true}));
    return true;
  }
  if(message?.type==='SAVE_FLASH_SNAPSHOT'){
    (async()=>{
      const before=await currentScope(sender);
      if(!before.canReadProducts||before.epoch!==message.contextEpoch)throw scopeError('商家页面已切换，本次快照未保存。');
      const {context,products,total,startedAt}=message;
      if(!context||!Number.isSafeInteger(startedAt)||startedAt<=clearedFlashSnapshotsAt||!Array.isArray(products)||!Number.isSafeInteger(total)||total<products.length)throw new Error('商品快照已失效，请重新同步。');
      const saved=await savePromotionSnapshot(context,{products,total,startedAt,readError:message.readError||''});
      if(!saved)throw new Error('商品快照已被更新或清除，请重新同步。');
      const after=await currentScope(sender);
      if(after.epoch!==before.epoch||after.scopeKey!==before.scopeKey)throw scopeError('商家页面已切换，本次快照结果已丢弃。');
    })().then(()=>respond({ok:true}),error=>respond({ok:false,error:error.message,scopeChanged:error.scopeChanged===true}));
    return true;
  }
  if(message?.type==='UPDATE_FLASH_EXCLUSIONS'){
    (async()=>{
      const before=await currentScope(sender);
      const assertCurrent=async()=>{
        const current=await currentScope(sender);
        if(!current.canReadProducts||current.epoch!==message.contextEpoch||current.scopeKey!==before.scopeKey)throw scopeError('商家页面已切换，排除列表未更新。');
      };
      const {context,action,products,ids}=message;
      if(!context||!/^\d+$/.test(context.sellerId)||!['exclude','restore','refresh'].includes(action)||
        !Array.isArray(products)||products.some(product=>typeof product?.id!=='string'||!/^\d+$/.test(product.id))||
        !Array.isArray(ids)||ids.some(id=>typeof id!=='string'||!/^\d+$/.test(id)))throw new Error('排除列表更新参数无效。');
      await updatePromotionExclusions(context,{action,products,ids},assertCurrent);
    })().then(()=>respond({ok:true}),error=>respond({ok:false,error:error.message,scopeChanged:error.scopeChanged===true}));
    return true;
  }
  if(message?.type==='CLEAR_FLASH_SNAPSHOTS'){
    clearedFlashSnapshotsAt=Date.now();
    clearProductSnapshots(new Set(['promotion'])).then(()=>respond({ok:true}),()=>respond({ok:false}));
    return true;
  }
  if(['READ_FLASH_SALE_PRODUCTS','READ_FLASH_SALE_SCHEDULE','CREATE_FLASH_SALE_BATCH','ACK_FLASH_SALE_RESULT'].includes(message?.type)){
    (async()=>{
      const before=await currentScope(sender);
      if(!before.canReadProducts||before.epoch!==message.contextEpoch)throw new Error('请从当前商家后台重新打开秒杀管理。');
      const assertPage=async()=>{
        const current=await currentScope(sender);
        if(current.epoch!==before.epoch||current.scopeKey!==before.scopeKey){
          throw Object.assign(new Error('商家页面已切换，本次秒杀商品结果已丢弃。'),{scopeChanged:true});
        }
      };
      let pageContext;
      try{
        const [result]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},world:'MAIN',func:readSellerPageQuery,args:[before.url,'timezone_name']});
        pageContext=result?.result;
      }catch{/* Page parameters are optional. */}
      if(message.type==='READ_FLASH_SALE_SCHEDULE'){
        const requestInPage=async(...args)=>{
          const [result]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},world:'MAIN',func:fetchTitleRequestInPage,args});
          return result?.result;
        };
        return listFlashSalesPage({index:message.index,expected:message.expected,scheduleStatus:message.status},
          before.url,pageContext,assertPage,requestInPage);
      }
      if(message.type==='READ_FLASH_SALE_PRODUCTS'){
        const readInPage=async(...args)=>{
          const [result]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},world:'MAIN',func:fetchFlashSaleProductsInPage,args});
          return result?.result;
        };
        const data=await readFlashSalePage({page:message.page,expected:message.expected,categoryId:message.categoryId,countOnly:message.countOnly===true,
          abnormalCheckPeriod:message.abnormalCheckPeriod},
          before.url,pageContext,assertPage,readInPage,message.preferSnapshot===true?getPromotionSnapshot:null);
        if(!data.context)return data;
        const key=flashWriteKey(data.context);
        return {...data,pending:(await chrome.storage.local.get(key))[key]??null};
      }
      const {sellerId,region}=message.expected??{};
      if(typeof sellerId!=='string'||!/^\d+$/.test(sellerId)||!(/^[A-Z]{2}$/).test(region))throw new Error('当前店铺或地区无效，请重新读取商品。');
      const key=flashWriteKey({sellerId,region});
      if(activeFlashWrites.has(key))throw new Error('当前店铺的秒杀创建请求仍在处理。');
      activeFlashWrites.add(key);
      try{
        if(message.type==='ACK_FLASH_SALE_RESULT'){
          await verifyFlashSaleSeller(message.expected,before.url,assertPage);
          const pending=(await chrome.storage.local.get(key))[key];await assertPage();
          if(pending&&!pendingMatches(pending,message.pendingToken))throw new Error('活动核对记录已更新，请重新读取后核对。');
          await chrome.storage.local.remove(key);
          return null;
        }
        const pending=(await chrome.storage.local.get(key))[key];
        if(pending)return {status:'unknown',message:'有一笔活动操作结果待确认，请先核对活动记录。',pending,stop:true};
        const marker={operationId:crypto.randomUUID(),name:message.name,start:message.start,end:message.end};
        let result,writeStarted=false;
        try{
          result=await createFlashSaleBatch(message,before.url,pageContext,assertPage,async()=>{
            await assertPage();
            await invalidatePromotionSnapshot(message.expected).catch(()=>{});
            await chrome.storage.local.set({[key]:marker});
            try{await assertPage();}catch(error){await chrome.storage.local.remove(key);throw error;}
            writeStarted=true;
          });
        }finally{
          if(writeStarted)await invalidatePromotionSnapshot(message.expected).catch(()=>{});
        }
        if(result.status==='unknown')return {...result,pending:marker};
        try{await chrome.storage.local.remove(key);return result;}
        catch{return {...result,pending:marker,stop:true};}
      }finally{activeFlashWrites.delete(key);}
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:error.scopeChanged===true}));
    return true;
  }
  if(message?.type==='OPEN_OFFICIAL_EDITOR'){
    (async()=>{
      const {expected,contextEpoch}=message,bound=await bindAppMerchantScope(sender,contextEpoch,expected);
      const productIds=Array.isArray(message.productIds)?message.productIds:[message.productId];
      return qualificationToolsBridge.enqueueOfficialEditor({productIds,config:{isAiTitle:false,nativeAi:true,closeSizeTable:true,enableCustomPrompt:false},persistConfig:true,waitForResult:message.waitForResult===true},bound);
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:!!error.scopeChanged}));
    return true;
  }
  if(message?.type==='ACK_NATIVE_EDITOR'){
    (async()=>{const bound=await bindAppMerchantScope(sender,message.contextEpoch,message.expected);await qualificationToolsBridge.acknowledge(message.expected,message.pendingToken,bound,message.correlation);})()
      .then(()=>respond({ok:true}),error=>respond({ok:false,error:error.message,scopeChanged:!!error.scopeChanged}));return true;
  }
  if(message?.type==='APPLY_TITLE_PREVIEW'){
    (async()=>{const {productId,title,promptConfig={},expected,requestId}=message.options??{},bound=await bindAppMerchantScope(sender,message.contextEpoch,expected);
      if(typeof productId!=='string'||!/^\d+$/.test(productId)||typeof title!=='string'||title.length<30||title.length>255)throw Object.assign(new Error('预览标题或商品ID无效，请重新生成预览。'),{requestNotSent:true});
      const result=await qualificationToolsBridge.enqueueOfficialEditor({productIds:[productId],previewTitles:{[productId]:title},config:{isAiTitle:true,nativeAi:false,closeSizeTable:true,
        enableCustomPrompt:promptConfig.enableCustomPrompt===true,...(typeof promptConfig.customPrompt==='string'?{customPrompt:promptConfig.customPrompt}:{}),...(typeof promptConfig.removeBrand==='boolean'?{removeBrand:promptConfig.removeBrand}:{})},callerRequestId:requestId,persistConfig:true},bound);
      if(result.succeededIds.length||result.pending)await discardProductCache(expected).catch(()=>{});
      return {status:result.pending?'unknown':result.succeededIds.includes(productId)?'applied':result.stop?'stopped':'failed',succeeded:result.succeededIds,
        failed:result.failed??(result.failCount?[{id:productId,reason:'原生编辑页修改失败。'}]:[]),unknown:result.pending?[productId]:[],
        pending:result.pending??null,stop:result.stop,...(result.message?{message:result.message}:{})};
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:!!error.scopeChanged,requestNotSent:!!error.requestNotSent,outcomeUnknown:!!error.outcomeUnknown}));return true;
  }
  if(message?.type==='WRITE_PRODUCTS'){
    (async()=>{
      const before=await currentScope(sender);
      if(!before.canReadProducts||before.epoch!==message.contextEpoch)throw new Error('店铺或页面已切换，请重新打开商品管理。');
      const lock=JSON.stringify(message.options?.expected?.sellerId);
      if(activeProductWrites.has(lock))throw new Error('当前店铺有商品操作正在处理。');
      activeProductWrites.add(lock);
      const assertPage=async()=>{
        const current=await currentScope(sender);
        if(current.epoch!==before.epoch||current.url!==before.url)throw new Error('店铺或页面已切换，请核验刚才的操作结果。');
      };
      try{
        let pageContext;
        try{
          const [result]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},world:'MAIN',func:readSellerPageQuery,args:[before.url]});
          pageContext=result?.result;
        }catch{/* Optional query parameters can be absent. */}
        await assertPage();
        const requestTitleInPage=async(...args)=>{
          const [execution]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},world:'MAIN',func:fetchTitleRequestInPage,args});
          return execution?.result;
        };
        const requestId=message.options?.requestId;
        const onDeactivateBatch=requestId?(batch,totalBatches)=>{
          void chrome.runtime.sendMessage({type:'PRODUCT_DEACTIVATE_PROGRESS',requestId,batch,totalBatches}).catch(()=>{});
        }:undefined;
        const result=await performProductAction(message.options,before.url,pageContext,assertPage,requestTitleInPage,onDeactivateBatch);
        await assertPage();
        return result;
      }finally{activeProductWrites.delete(lock);}
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));
    return true;
  }
  if(['READ_OPPORTUNITIES','READ_OPPORTUNITY_PRODUCT_CANDIDATES','READ_OPPORTUNITY_SUBMISSION_PRODUCTS'].includes(message?.type)){
    (async()=>{
      const before=await currentScope(sender);
      if(!before.canReadOpportunities)throw new Error('请在已登录的 TikTok Shop 商家后台打开商品机会。');
      const {contextEpoch,page,pageSize,keyword,categoryInfos,opportunityType,expectedSellerId,expectedRegion,expectedOrigin,categories,exportPage,opportunities,context}=message.options||{};
      if(contextEpoch!==before.epoch)throw scopeError('页面或店铺已切换，请重新打开网页内的 星轨入口。');
      const assertCurrent=async()=>{
        const current=await currentScope(sender);
        if(current.epoch!==before.epoch||current.url!==before.url)throw scopeError('页面或店铺已切换，本次旧商机结果已丢弃。');
      };
      let pageContext;
      try{
        const [result]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},world:'MAIN',func:readSellerPageQuery,args:[before.url]});
        pageContext=result?.result;
      }catch{/* Store identity can be resolved without optional page parameters. */}
      await assertCurrent();
      if(message.type==='READ_OPPORTUNITY_PRODUCT_CANDIDATES'||message.type==='READ_OPPORTUNITY_SUBMISSION_PRODUCTS'){
        const {productFetchSize}=await chrome.storage.local.get('productFetchSize');
        await assertCurrent();
        return readOpportunityProductCandidates({opportunities,context,productFetchSize,submissionInventory:message.type==='READ_OPPORTUNITY_SUBMISSION_PRODUCTS',
          selectionMetrics:message.options?.selectionMetrics===true},before.url,pageContext,assertCurrent);
      }
      const response=await readOpportunities({page,pageSize,keyword,categoryInfos,opportunityType,expectedSellerId,expectedRegion,expectedOrigin,categories},before.url,pageContext);
      await assertCurrent();
      if(response.ok!==true){
        if(response.scopeChanged)throw scopeError(response.error);
        if(response.listControls)return {...response.listControls,readError:response.error};
        throw new Error(response.error);
      }
      const {payload,...data}=response.data;
      if(categories===true)return {categories:parseOpportunityCategories(payload),nativeCategories:payload.categories.map(({id,parent_id,level,name})=>({id,parent_id,level,name}))};
      try{
        const {receivedCount,...list}=readOpportunityListPayload(payload,{deduplicate:exportPage!==true});
        return {...data,...list,receivedCount,hasMore:list.total===null?receivedCount>=data.pageSize:data.page*data.pageSize<list.total};
      }catch(error){return {...data,readError:error.message,businessRejected:error.businessRejected===true};}
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:error.scopeChanged===true}));
    return true;
  }
  if(message?.type==='READ_PRODUCTS'){
    (async()=>{
      const before=await currentScope(sender);
      if(!before.canReadProducts)throw new Error('请在已登录的 TikTok Shop 商家后台打开 星轨。');
      if(message.options?.contextEpoch!==before.epoch)throw scopeError('页面或店铺已切换，请重新打开网页内的 星轨入口。');
      const key=metricKey(sender);
      const {page,pageSize,dateRange,expectedSellerId,expectedRegion,expectedOrigin,includeMetrics,storeList,storeMetrics,metricsOnly,scopeOnly,countOnly,metricsPage,metricsProductIds}=message.options;
      const deferMetrics=includeMetrics!==false&&metricsOnly!==true;
      if(deferMetrics||metricsOnly===true)pendingMetrics.delete(key);
      const options={page,pageSize,dateRange,expectedSellerId,expectedRegion,expectedOrigin,includeMetrics,storeList:storeList===true,
        storeMetrics:storeMetrics===true,metricsOnly:metricsOnly===true,scopeOnly:scopeOnly===true,countOnly:countOnly===true,waitForList:false,deferMetrics,
        ...(metricsPage!==undefined?{metricsPage}:{}),...(metricsProductIds!==undefined?{metricsProductIds}:{})};
      const route=TKPagePolicy.resolve(before.url);
      // Only the store list opts in. Cache probes, media pickers, metrics and
      // subsequent pages must not trigger reporting or wait on the service.
      const summary=message.options.reportShopCount===true && options.storeList && page===1 &&
        !options.scopeOnly && !options.countOnly && !options.metricsOnly
        ? operationsBridge.beginProductList(sender,before.epoch).catch(()=>null) : null;
      options.reportShopCount=!!summary;
      if(summary) {
        productReports.get(key)?.discard();
        productReports.set(key,createProductPages({sender,epoch:before.epoch}));
      }
      const candidate=productReports.get(key);
      const reportPages=summary || (options.storeList && page>1 && !options.scopeOnly && !options.metricsOnly &&
        !options.countOnly && candidate?.matches(sender,before.epoch,message.options.productReportToken)) ? candidate : null;
      if(reportPages)options.captureCatalog=true;
      const hasNativeListRoute=!options.scopeOnly&&route.tools.some(tool=>tool.id==='products')&&new URL(before.url).origin!=='https://seller.tiktokshopglobalselling.com';
      let response;
      let pageContext;
      if(hasNativeListRoute){
        try {
          const results=await chrome.scripting.executeScript({
            target:{tabId:sender.tab.id},
            world:'MAIN',
            func:readProducts,
            args:[options]
          });
          response=results[0]?.result;
        } catch {
          throw new Error('扩展无法在当前商家页面运行商品读取。请重新加载扩展并刷新商家页面。');
        }
      }
      if(!hasNativeListRoute||response?.missingListContext===true){
        try{
          const [result]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},world:'MAIN',func:readSellerPageQuery,args:[before.url]});
          pageContext=result?.result;
        }catch{/* Store identity can be resolved without optional page parameters. */}
        const current=await currentScope(sender);
        if(current.epoch!==before.epoch||current.scopeKey!==before.scopeKey)throw scopeError('页面或店铺已切换，请重新打开网页内的 星轨入口。');
        response=await readProducts(options,before.url,pageContext);
      }
      const after=await currentScope(sender);
      if(after.epoch!==before.epoch||after.scopeKey!==before.scopeKey)throw scopeError('页面或店铺已切换，本次旧页面结果已丢弃。');
      if(response?.ok===false)throw response.scopeChanged?scopeError(response.error):Object.assign(new Error(response.error),{readBlocked:response.readBlocked===true});
      if((options.scopeOnly||options.countOnly)&&response?.ok===true&&response.data?.context)return response.data;
      if(options.metricsOnly&&response?.ok===true&&Array.isArray(response.data?.stats))return response.data;
      if(response?.ok!==true||!Array.isArray(response.data?.products)){
        throw new Error('商品读取脚本未能返回数据。请重新加载扩展并刷新商家页面。');
      }
      const {metricsRead,shopReceipt,...data}=response.data;
      if(reportPages) {
        reportPages.accept(data);
        if(page===1 && !reportPages.closed && data.hasMore)data.productReportToken=reportPages.token;
        for(const product of data.products){delete product.sku_count;delete product.seller_sku;}
        if(reportPages.closed && productReports.get(key)===reportPages)productReports.delete(key);
      }
      if(summary && shopReceipt && data.page===1){
        const {context,total}=data;
        void summary.then(report=>report ? report(shopReceipt,context,total,reportPages):reportPages.discard())
          .catch(()=>reportPages.discard());
      }
      if(!metricsRead){const ticket=pendingMetrics.get(key);if(ticket&&ticket.documentId===sender.documentId&&ticket.scope.epoch===before.epoch&&data.context?.sellerId===ticket.metricsRead.sellerId)for(const product of data.products)ticket.allowedProductIds.add(product.id);return data;}
      for(const [oldKey,entry] of pendingMetrics)if(entry.expiresAt<Date.now())pendingMetrics.delete(oldKey);
      const token=crypto.randomUUID();
      pendingMetrics.set(key,{token,tabId:sender.tab.id,documentId:sender.documentId,scope:before,metricsRead,
        dateRange:data.dateRange,pageContext,allowedProductIds:new Set(data.products.map(product=>product.id)),completedMetricPages:new Set(),expiresAt:Date.now()+60000});
      return {...data,metricsToken:token};
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:error.scopeChanged===true,readBlocked:error.readBlocked===true}));return true;
  }
  if(message?.type==='READ_PRODUCT_MEDIA'){
    (async()=>{
      const {productId,expected,contextEpoch,verifyOnly}=message;
      if(verifyOnly!==true&&(typeof productId!=='string'||!/^\d+$/.test(productId)||!/[1-9]/.test(productId)))throw new Error('商品 ID 无效。');
      const before=await currentScope(sender);
      const changed=()=>scopeError('店铺或地区已切换，请重新打开当前商品管理。');
      if(!before.canReadProducts||before.epoch!==contextEpoch)throw changed();
      const assertScope=async()=>{
        const merchant=await readMerchantIdentity(before.url,parseSellerJson);
        const explicitSeller=new URL(before.url).searchParams.get('oec_seller_id');
        const current=await currentScope(sender);
        if(current.epoch!==before.epoch||current.url!==before.url||
          merchant.sellerId!==expected?.sellerId||merchant.region!==expected.region||
          merchantApiOrigin(merchant)!==expected.origin||explicitSeller&&explicitSeller!==merchant.sellerId)throw changed();
      };
      await assertScope();
      if(verifyOnly===true)return null;
      const target={tabId:sender.tab.id};
      let pageContext;
      try{
        [pageContext]=await chrome.scripting.executeScript({target,world:'MAIN',func:readSellerPageQuery,args:[before.url]});
      }catch{/* Optional browsing query fields. */}
      const url=productMediaRequestUrl(expected,before.url,pageContext?.result,productId);
      const [execution]=await chrome.scripting.executeScript({target,world:'MAIN',func:fetchTitleRequestInPage,args:[before.url,url,expected.region,null]});
      const result=execution?.result;
      await assertScope();
      let payload;
      try{payload=parseSellerJson(result?.text);}catch{/* Check explicit challenge and HTTP codes first. */}
      if(result?.headerChallenge||[payload?.code,payload?.data?.code,payload?.base_resp?.code].some(code=>String(code)==='10000')){
        throw new Error('请在商家后台完成人工验证，再重新读取商品详情。');
      }
      if(!result?.ok)throw new Error(result?.status?`读取商品详情失败（HTTP ${result.status}）。`:'商家页面未返回商品详情。');
      return normalizeProductMedia(payload,productId);
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:error.scopeChanged===true}));
    return true;
  }
  if(message?.type==='READ_PRODUCT_METRICS'||message?.type==='READ_PRODUCT_METRICS_PAGE'){
    (async()=>{
      const key=metricKey(sender),ticket=pendingMetrics.get(key);
      if(!ticket||ticket.token!==message.token||ticket.documentId!==sender.documentId||ticket.expiresAt<Date.now()){
        throw new Error('曝光读取已过期，请重新加载本页商品。');
      }
      const progressive=message.type==='READ_PRODUCT_METRICS_PAGE';
      if(progressive){
        if(!Number.isSafeInteger(message.page)||message.page<0)throw new Error('曝光数据分页无效。');
        if(message.productIds!==undefined&&(!Array.isArray(message.productIds)||!message.productIds.length||message.productIds.some(id=>typeof id!=='string'||!ticket.allowedProductIds.has(id))))throw new Error('曝光优先读取仅适用于本次实际加载的商品。');
      }else pendingMetrics.delete(key);
      const assertScope=async()=>{
        const current=await currentScope(sender);
        if(current.epoch!==ticket.scope.epoch||current.url!==ticket.scope.url){
          throw Object.assign(new Error('页面或店铺已切换，本次曝光结果已丢弃。'),{scopeChanged:true});
        }
      };
      await assertScope();
      const options={metricsRead:ticket.metricsRead,dateRange:ticket.dateRange,...(progressive?{metricsPage:message.page,...(message.productIds?{metricsProductIds:message.productIds}:{})}:{})};
      let result;
      if(ticket.metricsRead.merchant){
        result=await readProducts(options,ticket.scope.url,ticket.pageContext);
      }else{
        const [execution]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},world:'MAIN',func:readProducts,args:[options]});
        result=execution?.result;
      }
      await assertScope();
      if(!result?.ok)throw Object.assign(new Error(result?.error||'曝光接口未返回结果。'),{scopeChanged:result?.scopeChanged===true,readBlocked:result?.readBlocked===true});
      if(progressive){ticket.expiresAt=Date.now()+60000;if(!message.productIds){ticket.completedMetricPages.add(message.page);if(ticket.completedMetricPages.size>=result.data.totalPages&&Array.from({length:result.data.totalPages},(_,page)=>page).every(page=>ticket.completedMetricPages.has(page))&&pendingMetrics.get(key)===ticket)pendingMetrics.delete(key);}}
      return result.data;
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:error.scopeChanged===true,readBlocked:error.readBlocked===true}));
    return true;
  }
});
