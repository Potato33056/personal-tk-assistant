import {readProducts,readSellerPageQuery,readMerchantIdentity,merchantApiOrigin} from './product-adapter.js';
import {readOpportunities,readOpportunityProductCandidates} from './opportunity-adapter.js';
import {parseOpportunityCategories,readOpportunityListPayload} from './opportunity-model.js';
import {performProductAction,parseSellerJson,fetchTitleRequestInPage} from './product-actions.js';
import {normalizeProductMedia,productMediaRequestUrl} from './product-media.js';
import {createFlashSaleBatch,fetchFlashSaleProductsInPage,readFlashSalePage,verifyFlashSaleSeller} from './flash-sale-adapter.js';
import {getPromotionSnapshot,savePromotionSnapshot,invalidatePromotionSnapshot,clearProductSnapshots} from './product-cache.js';
import {createPromotionExclusionStore} from './promotion-exclusions.js';
import './page-policy.js';
const epochs=new Map();
const pendingMetrics=new Map();
const activeProductWrites=new Set();
const activeFlashWrites=new Set();
const updatePromotionExclusions=createPromotionExclusionStore(chrome.storage.local);
let clearedFlashSnapshotsAt=0;
const flashWriteKey=({region,sellerId})=>`flash-sale-pending:${region}:${sellerId}`;
const officialEditorKey=id=>`official-editor:${id}`;
const scopeError=message=>Object.assign(new Error(message),{scopeChanged:true});
const metricKey=sender=>`${sender.tab?.id}:${sender.frameId}`;
function dropMetrics(tabId){for(const [key,entry] of pendingMetrics)if(entry.tabId===tabId)pendingMetrics.delete(key);}
const epochsReady=chrome.storage.session.get('pageEpochs').then(data=>{for(const [id,epoch] of Object.entries(data.pageEpochs||{}))epochs.set(Number(id),epoch);});
chrome.runtime.onInstalled.addListener(()=>{
  chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
  chrome.storage.session.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
});
chrome.tabs.onRemoved.addListener(tabId=>{epochs.delete(tabId);dropMetrics(tabId);chrome.storage.session.set({pageEpochs:Object.fromEntries(epochs)});void chrome.storage.session.remove(officialEditorKey(tabId));});
function publicPageTools(value={}){return Object.fromEntries(Object.entries(TKPagePolicy.defaults).map(([key,fallback])=>[key,typeof value[key]==='boolean'?value[key]:fallback]));}
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local'&&changes.pageTools)chrome.tabs.query({}).then(tabs=>{for(const tab of tabs)if(tab.id)chrome.tabs.sendMessage(tab.id,{type:'PAGE_TOOLS_CHANGED',flags:publicPageTools(changes.pageTools.newValue)},{frameId:0}).catch(()=>{});});
});
chrome.action.onClicked.addListener(async tab=>{
  if(!tab.id)return;
  if(!TKPagePolicy.resolve(tab.url||'').canOpenMain){await chrome.tabs.create({url:chrome.runtime.getURL('app.html')});return;}
  try{
    try{await chrome.tabs.sendMessage(tab.id,{type:'TOGGLE_PANEL'},{frameId:0});}
    catch{await chrome.scripting.executeScript({target:{tabId:tab.id},files:['page-policy.js','page-entry.js']});await chrome.tabs.sendMessage(tab.id,{type:'TOGGLE_PANEL'},{frameId:0});}
  }catch{await chrome.tabs.create({url:chrome.runtime.getURL('app.html')});}
});
async function currentScope(sender){
  await epochsReady;
  if(!sender.tab?.id)return {connected:false,canReadProducts:false,epoch:0};
  const tab=await chrome.tabs.get(sender.tab.id);const route=TKPagePolicy.resolve(tab.url||'');
  return {connected:!!route.canOpenMain,canReadProducts:!!route.canOpenMain,canReadOpportunities:!!route.canReadOpportunities,epoch:epochs.get(tab.id)||0,scopeKey:route.contextKey,url:tab.url||''};
}
async function assertOfficialSeller(url,expected){
  const merchant=await readMerchantIdentity(url,parseSellerJson);
  if(merchant.sellerId!==expected?.sellerId||merchant.region!==expected.region||merchantApiOrigin(merchant)!==expected.origin){
    throw new Error('店铺或地区已切换，请从当前商品管理重新打开。');
  }
}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(sender.id!==chrome.runtime.id)return;
  if(message?.type==='GET_PAGE_TOOLS'&&sender.tab?.id&&sender.frameId===0&&/^https:/.test(sender.url||'')){
    chrome.storage.local.get('pageTools').then(value=>respond({ok:true,flags:publicPageTools(value.pageTools)}));return true;
  }
  if(message?.type==='PAGE_CONTEXT_CHANGED'&&sender.tab?.id&&sender.frameId===0&&/^https:/.test(sender.url||'')){
    epochsReady.then(()=>{const epoch=(epochs.get(sender.tab.id)||0)+1;epochs.set(sender.tab.id,epoch);dropMetrics(sender.tab.id);chrome.storage.session.set({pageEpochs:Object.fromEntries(epochs)});chrome.tabs.sendMessage(sender.tab.id,{type:'PAGE_CONTEXT_INVALIDATED',epoch}).catch(()=>{});respond({ok:true});});return true;
  }
  if(message?.type==='PANEL_OPEN_VIEW'&&sender.tab?.id&&sender.frameId===0&&
    TKPagePolicy.resolve(sender.url||'').canOpenMain&&message.view==='opportunities'&&typeof message.panelId==='string'){
    chrome.runtime.sendMessage({type:'PANEL_OPEN_VIEW',panelId:message.panelId,view:message.view})
      .then(()=>respond({ok:true}),()=>respond({ok:false}));
    return true;
  }
  if(message?.type==='CLAIM_OFFICIAL_EDITOR'&&sender.tab?.id&&sender.frameId===0&&/^https:/.test(sender.url||'')){
    (async()=>{
      const key=officialEditorKey(sender.tab.id);
      const intent=(await chrome.storage.session.get(key))[key];
      if(!intent||sender.url!==sender.tab.url)return null;
      const actual=new URL(sender.url),target=new URL(intent.url);
      const editId=url=>url.pathname.match(/^\/product\/(?:local\/)?edit\/(\d+)$/)?.[1];
      if(actual.origin!==target.origin||!editId(actual)||editId(actual)!==editId(target))return null;
      await chrome.storage.session.remove(key);
      if(Date.now()-intent.startedAt>120000)throw new Error('官方建议入口已过期，请从商品管理重新打开。');
      await assertOfficialSeller(actual.href,intent.expected);
      return {url:actual.href};
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));
    return true;
  }
  const ownPage=sender.url?.startsWith(chrome.runtime.getURL('app.html'));
  if(!ownPage)return;
  if((message?.type==='PANEL_STATE'||message?.type==='PANEL_CLOSE')&&sender.tab?.id){
    chrome.tabs.sendMessage(sender.tab.id,{type:message.type,panelId:message.panelId,busy:message.busy===true,sellerId:message.sellerId||'',apiOrigin:message.apiOrigin||'',region:message.region||''},{frameId:0}).then(()=>respond({ok:true}),()=>respond({ok:false}));return true;
  }
  if(message?.type==='CONTEXT'){
    currentScope(sender).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;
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
  if(['READ_FLASH_SALE_PRODUCTS','CREATE_FLASH_SALE_BATCH','ACK_FLASH_SALE_RESULT'].includes(message?.type)){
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
      if(message.type==='READ_FLASH_SALE_PRODUCTS'){
        const readInPage=async(...args)=>{
          const [result]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},world:'MAIN',func:fetchFlashSaleProductsInPage,args});
          return result?.result;
        };
        const data=await readFlashSalePage({page:message.page,expected:message.expected,categoryId:message.categoryId,countOnly:message.countOnly===true},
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
          await chrome.storage.local.remove(key);
          return null;
        }
        const pending=(await chrome.storage.local.get(key))[key];
        if(pending)return {status:'unknown',message:'有一笔创建结果待确认，请先核对活动记录。',pending,stop:true};
        const marker={name:message.name,start:message.start,end:message.end};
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
      const before=await currentScope(sender);
      const {productId,expected,contextEpoch}=message;
      if(!before.canReadProducts||before.epoch!==contextEpoch)throw new Error('请在当前店铺的商品管理中打开。');
      if(typeof productId!=='string'||!/^\d+$/.test(productId))throw new Error('商品 ID 无效。');
      await assertOfficialSeller(before.url,expected);
      const after=await currentScope(sender);
      if(after.epoch!==before.epoch||after.url!==before.url)throw new Error('页面或店铺已切换，请重新打开商品管理。');
      const url=new URL(`/product/edit/${productId}`,before.url).href;
      const tab=await chrome.tabs.create({active:false,openerTabId:sender.tab.id});
      const key=officialEditorKey(tab.id);
      try{
        await chrome.storage.session.set({[key]:{url,expected,startedAt:Date.now()}});
        await chrome.tabs.update(tab.id,{url,active:true});
      }catch(error){
        await chrome.storage.session.remove(key).catch(()=>{});
        await chrome.tabs.remove(tab.id).catch(()=>{});
        throw error;
      }
    })().then(()=>respond({ok:true}),error=>respond({ok:false,error:error.message}));
    return true;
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
        const result=await performProductAction(message.options,before.url,pageContext,assertPage,requestTitleInPage);
        await assertPage();
        return result;
      }finally{activeProductWrites.delete(lock);}
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));
    return true;
  }
  if(message?.type==='READ_OPPORTUNITIES'||message?.type==='READ_OPPORTUNITY_PRODUCT_CANDIDATES'){
    (async()=>{
      const before=await currentScope(sender);
      if(!before.canReadOpportunities)throw new Error('请在已登录的 TikTok Shop 商家后台打开商品机会。');
      const {contextEpoch,page,pageSize,keyword,categoryInfos,opportunityType,expectedSellerId,expectedRegion,expectedOrigin,categories,exportPage,opportunities,context}=message.options||{};
      if(contextEpoch!==before.epoch)throw scopeError('页面或店铺已切换，请重新打开网页内的 TK极光入口。');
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
      if(message.type==='READ_OPPORTUNITY_PRODUCT_CANDIDATES'){
        const {productFetchSize}=await chrome.storage.local.get('productFetchSize');
        await assertCurrent();
        return readOpportunityProductCandidates({opportunities,context,productFetchSize},before.url,pageContext,assertCurrent);
      }
      const response=await readOpportunities({page,pageSize,keyword,categoryInfos,opportunityType,expectedSellerId,expectedRegion,expectedOrigin,categories},before.url,pageContext);
      await assertCurrent();
      if(response.ok!==true){
        if(response.scopeChanged)throw scopeError(response.error);
        if(response.listControls)return {...response.listControls,readError:response.error};
        throw new Error(response.error);
      }
      const {payload,...data}=response.data;
      if(categories===true)return {categories:parseOpportunityCategories(payload)};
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
      if(!before.canReadProducts)throw new Error('请在已登录的 TikTok Shop 商家后台打开 TK极光。');
      if(message.options?.contextEpoch!==before.epoch)throw scopeError('页面或店铺已切换，请重新打开网页内的 TK极光入口。');
      const key=metricKey(sender);
      const {page,pageSize,dateRange,expectedSellerId,expectedRegion,expectedOrigin,includeMetrics,storeList,storeMetrics,metricsOnly,scopeOnly,countOnly}=message.options;
      const deferMetrics=includeMetrics!==false&&metricsOnly!==true;
      if(deferMetrics||metricsOnly===true)pendingMetrics.delete(key);
      const options={page,pageSize,dateRange,expectedSellerId,expectedRegion,expectedOrigin,includeMetrics,storeList:storeList===true,
        storeMetrics:storeMetrics===true,metricsOnly:metricsOnly===true,scopeOnly:scopeOnly===true,countOnly:countOnly===true,waitForList:false,deferMetrics};
      const route=TKPagePolicy.resolve(before.url);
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
        if(current.epoch!==before.epoch||current.scopeKey!==before.scopeKey)throw scopeError('页面或店铺已切换，请重新打开网页内的 TK极光入口。');
        response=await readProducts(options,before.url,pageContext);
      }
      const after=await currentScope(sender);
      if(after.epoch!==before.epoch||after.scopeKey!==before.scopeKey)throw scopeError('页面或店铺已切换，本次旧页面结果已丢弃。');
      if(response?.ok===false)throw response.scopeChanged?scopeError(response.error):new Error(response.error);
      if((options.scopeOnly||options.countOnly)&&response?.ok===true&&response.data?.context)return response.data;
      if(options.metricsOnly&&response?.ok===true&&Array.isArray(response.data?.stats))return response.data;
      if(response?.ok!==true||!Array.isArray(response.data?.products)){
        throw new Error('商品读取脚本未能返回数据。请重新加载扩展并刷新商家页面。');
      }
      const {metricsRead,...data}=response.data;
      if(!metricsRead)return data;
      for(const [oldKey,entry] of pendingMetrics)if(entry.expiresAt<Date.now())pendingMetrics.delete(oldKey);
      const token=crypto.randomUUID();
      pendingMetrics.set(key,{token,tabId:sender.tab.id,documentId:sender.documentId,scope:before,metricsRead,
        dateRange:data.dateRange,pageContext,expiresAt:Date.now()+60000});
      return {...data,metricsToken:token};
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:error.scopeChanged===true}));return true;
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
  if(message?.type==='READ_PRODUCT_METRICS'){
    (async()=>{
      const key=metricKey(sender),ticket=pendingMetrics.get(key);
      if(!ticket||ticket.token!==message.token||ticket.documentId!==sender.documentId||ticket.expiresAt<Date.now()){
        throw new Error('曝光读取已过期，请重新加载本页商品。');
      }
      pendingMetrics.delete(key);
      const assertScope=async()=>{
        const current=await currentScope(sender);
        if(current.epoch!==ticket.scope.epoch||current.url!==ticket.scope.url){
          throw Object.assign(new Error('页面或店铺已切换，本次曝光结果已丢弃。'),{scopeChanged:true});
        }
      };
      await assertScope();
      const options={metricsRead:ticket.metricsRead,dateRange:ticket.dateRange};
      let result;
      if(ticket.metricsRead.merchant){
        result=await readProducts(options,ticket.scope.url,ticket.pageContext);
      }else{
        const [execution]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},world:'MAIN',func:readProducts,args:[options]});
        result=execution?.result;
      }
      await assertScope();
      if(!result?.ok)throw Object.assign(new Error(result?.error||'曝光接口未返回结果。'),{scopeChanged:result?.scopeChanged===true});
      return result.data;
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:error.scopeChanged===true}));
    return true;
  }
});
