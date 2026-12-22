import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4402',merchant='https://seller-th.tiktok.com';
const sellerId='7496314056348436617',ids=['1737519993283206281','1737519993283206282','1737519993283206283'];
const platform=`import {merchantEditorPendingStorageKey} from './merchant-editor-tools.js';
export const isExtension=true;
const ids=${JSON.stringify(ids)},sellerId=${JSON.stringify(sellerId)},merchant=${JSON.stringify(merchant)};
const values=()=>JSON.parse(localStorage.getItem('title-fixture-storage')||'{}');
const scope=()=>({sellerId:localStorage.getItem('title-fixture-seller')||sellerId,region:'TH',origin:merchant,pageUrl:merchant+'/product/opportunity'});
const readLog=key=>JSON.parse(localStorage.getItem(key)||'[]');const log=(key,item)=>{const list=readLog(key);list.push(item);localStorage.setItem(key,JSON.stringify(list));return list.length;};
self.fixtureAICalls=readLog('title-fixture-ai');self.fixtureWrites=readLog('title-fixture-writes');self.fixtureHolds=[];self.fixtureOfficial=0;self.fixtureNativeAcks=[];self.fixtureCacheHolds=[];
self.fixtureAiMode=self.initialTitleAiMode||'success';self.fixtureHoldAI=false;
export const loadSaved=async()=>({settings:{preset:'openai',type:'openai',baseUrl:'https://own-ai.example.invalid/v1',textModel:'own-text',imageModel:'own-images'},apiKey:'fixture-private-key-not-on-disk',preferences:{view:'products'}});
export const readLocal=async keys=>{const data=self.fixtureReadSharedStorage?await self.fixtureReadSharedStorage():values();return Object.fromEntries(keys.filter(key=>key in data).map(key=>[key,data[key]]));};
export const saveLocal=async data=>{const cacheWrite=Object.keys(data).some(key=>/^(xg|jg)_title_optimize_result_cache:/.test(key));
if(self.fixtureFailCache&&cacheWrite)throw new Error('模拟标题缓存保存失败');
if(self.fixtureHoldCache&&cacheWrite){self.fixtureCacheSaveWaiting=true;await new Promise(resolve=>self.fixtureCacheHolds.push(resolve));}
if(self.fixtureWriteSharedStorage)await self.fixtureWriteSharedStorage(data);
else localStorage.setItem('title-fixture-storage',JSON.stringify({...values(),...data}));};
export const context=async()=>({connected:true,canReadProducts:true,canReadOpportunities:true,epoch:0});
export const readProducts=async options=>{const current=scope();if(options.scopeOnly)return {context:current};
const titles=values()['fixture-titles:'+current.sellerId]||{};
return {products:ids.map((id,index)=>({id,title:titles[id]||'模拟原标题 '+(index+1),stock:10,categoryId:'77',categoryName:'真实类目',update_time:1700000000,create_time:1690000000,gmvInfos:{stats:{unit_sold_cnt:3-index,impression_cnt:index}}})),total:3,page:1,pageSize:50,hasMore:false,context:current,warnings:[],metricsLoaded:true};};
export const allowProvider=async()=>{};
export const callAI=async(operation,config,input,signal)=>{if(operation!=='generateText')throw new Error('Unexpected AI operation');
const call={operation,baseUrl:config.baseUrl,model:config.textModel,input};const number=log('title-fixture-ai',call);self.fixtureAICalls=readLog('title-fixture-ai');
if(self.fixtureHoldAI)await new Promise((resolve,reject)=>{self.fixtureHolds.push(resolve);signal?.addEventListener('abort',()=>reject(Object.assign(new Error('request aborted'),{code:'NETWORK_ERROR'})),{once:true});});
if(self.fixtureAiMode==='unknown')throw Object.assign(new Error('模拟本人服务回执丢失'),{code:'NETWORK_ERROR',status:0});
return {text:JSON.stringify({t:'A real optimized product title preserving all provided attributes '+input.prompt,zh:'中文意思 '+input.prompt}),id:'actual-provider-reply-'+number};};
export const writeProducts=async()=>{throw new Error('preview apply must use the registered native editor, not the direct title-only HTTP path');};
export const applyTitlePreview=async(options,epoch)=>{const id=options.productId,data=values();
if(!Object.entries(data).some(([key,cache])=>key.startsWith('xg_title_optimize_result_cache:')&&cache.items?.[id]?.applyStatus==='applying'&&cache.items[id].applyRequestId))throw new Error('write preceded durable title claim');
log('title-fixture-writes',{options,epoch});self.fixtureWrites=readLog('title-fixture-writes');
if(self.fixtureWriteUnknown){const pending={operationId:'actual-native-marker-'+self.fixtureWrites.length,productId:id,callerRequestId:options.requestId,expected:scope(),kind:'update'};
await saveLocal({[merchantEditorPendingStorageKey(scope())]:pending});return {status:'unknown',succeeded:[],failed:[],unknown:[id],reason:'模拟商家回执未知',pending};}
const key='fixture-titles:'+scope().sellerId;await saveLocal({[key]:{...(data[key]||{}),[id]:options.title}});
return {status:'applied',succeeded:[id],failed:[],unknown:[]};};
export const openOfficialEditor=async()=>{self.fixtureOfficial++;};
export const acknowledgeNativeEditor=async(expected,epoch,pending,claim)=>{
const key=merchantEditorPendingStorageKey(expected),data=values(),actual=data[key];
if(expected.sellerId!==scope().sellerId||!actual||actual.operationId!==pending.operationId||actual.productId!==claim?.productId||actual.callerRequestId!==claim?.requestId)throw new Error('模拟实际worker拒绝旧核对回执');
self.fixtureNativeAcks.push({expected,epoch,pending,claim});delete data[key];localStorage.setItem('title-fixture-storage',JSON.stringify(data));};
export const download=()=>{};export const readVersionList=async()=>[];`;

const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
const report={realNetworkRequests:0,realAI:false,realStore:false,checks:[]};
const files=new Set(await fs.readdir('src'));
async function environment({mode='success',failCache=false,sharedStorage=false}={}){
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  if(sharedStorage){
    // chrome.storage.local resolves after the central store has committed the change.
    // A renderer-local localStorage snapshot may still be stale when another tab acquires the Web Lock.
    const storage={};
    await context.exposeBinding('fixtureReadSharedStorage',()=>structuredClone(storage));
    await context.exposeBinding('fixtureWriteSharedStorage',(_sender,data)=>{Object.assign(storage,data);});
  }
  await context.addInitScript(({mode,failCache})=>{
    self.initialTitleAiMode=mode;self.fixtureFailCache=failCache;self.fixtureListeners=[];self.fixturePanelStates=[];
    self.chrome={runtime:{id:'title-app-fixture',getManifest:()=>({version:'0.2.37-fixture'}),getURL:path=>'chrome-extension://title-app-fixture/'+path,
      onMessage:{addListener:listener=>self.fixtureListeners.push(listener)},sendMessage:async message=>{
        if(message.type==='PANEL_STATE')self.fixturePanelStates.push(message);
        if(message.type==='CLAIM_NATIVE_WORKSPACE')return {ok:true,data:{action:'title',targetIds:['1737519993283206283'],expected:{sellerId:localStorage.getItem('title-fixture-seller')||'7496314056348436617',region:'TH',origin:'https://seller-th.tiktok.com'}}};
        return {ok:true};}},permissions:{request:async()=>true}};
  },{mode,failCache});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin===merchant)return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated merchant editor</title>'});
    if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    if(url.pathname==='/platform.js')return route.fulfill({contentType:'text/javascript',body:platform});
    const filename=url.pathname.slice(1);return files.has(filename)?route.fulfill({path:path.resolve('src',filename)}):route.fulfill({status:404});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  return {context,page,errors};
}
async function openOwn(page){
  await page.locator('[data-action="optimize-selected"]').click();
  await page.locator('[name="mode"][value="ai"]').check();await page.locator('[data-action="enter-title"]').click();
  await page.locator('[data-title-workspace]').waitFor();
}
try{
  const {context,page,errors}=await environment();
  await page.goto(origin+'/app.html?panel=title-fixture');await page.getByText('模拟原标题 1',{exact:true}).first().waitFor();
  await page.locator('[data-select-all]').check();await page.evaluate(()=>self.fixtureHoldAI=true);await openOwn(page);
  await page.waitForFunction(()=>self.fixtureHolds.length===2);
  await page.locator('[data-nav="settings"]').click();assert.equal(await page.locator('[data-title-workspace]').count(),1,'busy title work cannot navigate away');
  await page.evaluate(()=>{self.savedTitleHost=document.querySelector('[data-title-workspace]');});
  await page.locator('[data-action="nav-collapse"]').click();
  assert.equal(await page.evaluate(()=>self.savedTitleHost===document.querySelector('[data-title-workspace]')),true);
  assert.equal(await page.evaluate(()=>self.fixtureAICalls.length),2,'global render must preserve the controller and auto-generation');
  await page.locator('[data-title-action="stop"]').click();
  await page.evaluate(()=>{self.fixtureHoldAI=false;self.fixtureHolds.splice(0).forEach(resolve=>resolve());});
  await page.locator('[data-title-action="generate"]').waitFor({state:'visible'});await page.waitForFunction(()=>document.querySelector('[data-title-action="generate"]')?.disabled===false);
  assert.equal(await page.evaluate(()=>self.fixtureAICalls.length),2);
  await page.locator('[data-title-action="generate"]').click();await page.waitForFunction(()=>self.fixtureAICalls.length===3&&!document.querySelector('[data-title-action="generate"]').disabled);
  assert.equal(await page.evaluate(()=>self.fixtureWrites.length),0);assert.equal(await page.locator('tbody').textContent().then(text=>text.includes('中文意思 模拟原标题')),true);
  const popupPromise=context.waitForEvent('page');await page.locator('[data-title-action="editor"]').first().click();const popup=await popupPromise;await popup.waitForLoadState();
  assert.equal(popup.url(),merchant+'/product/edit/'+ids[0]);await popup.close();
  assert.equal(await page.evaluate(()=>self.fixtureOfficial),0);assert.equal(await page.evaluate(()=>self.fixtureWrites.length),0);
  await page.locator('[data-title-id="'+ids[0]+'"]').check();await page.locator('[data-title-id="'+ids[1]+'"]').check();
  await page.locator('[data-title-action="apply"]').click();await page.waitForFunction(()=>self.fixtureWrites.length===2&&!document.querySelector('[data-title-action="stop"]'));
  assert.equal(await page.locator('[data-title-action="apply"]').isDisabled(),true);
  const writes=await page.evaluate(()=>self.fixtureWrites);assert.deepEqual(writes.map(item=>item.options.productId),ids.slice(0,2));
  assert.ok(writes.every(item=>typeof item.options.title==='string'&&item.options.promptConfig.removeBrand===true&&item.options.expected.sellerId===sellerId&&item.epoch===0));
  assert.equal(writes[0].options.previousTitle,'模拟原标题 1');assert.equal(await page.evaluate(()=>self.fixtureAICalls.length),3);
  assert.equal(await page.locator('#modal').isVisible(),false,'source batch apply has no additional personal-version confirmation');
  await page.locator('[data-title-custom]').check();await page.locator('[data-title-prompt]').fill('实际保存的草稿');
  await page.evaluate(()=>{const input=document.querySelector('[data-title-prompt]');input.focus();input.setSelectionRange(2,4);document.querySelector('[data-action="nav-collapse"]').dispatchEvent(new MouseEvent('click',{bubbles:true}));});
  assert.equal(await page.locator('[data-title-prompt]').inputValue(),'实际保存的草稿');assert.equal(await page.locator('[data-title-prompt]').evaluate(input=>document.activeElement===input),true);
  const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('title-fixture-storage')));
  const cacheEntries=Object.entries(stored).filter(([key])=>key.startsWith('xg_title_optimize_result_cache:'));
  assert.equal(cacheEntries.length,1);assert.ok(!JSON.stringify(stored).includes('fixture-private-key-not-on-disk'));assert.equal(cacheEntries[0][1].items[ids[0]].applyStatus,'success');
  report.checks.push('actual app mode picker enters source workspace, own one-call t/zh, busy guard/Stop and persistent DOM through global renders, ordinary native editor popup with zero writes, selected cached previews use registered-editor API with original prompt config and durable pre-write claims; title-only HTTP path is forbidden');

  await page.locator('[data-title-action="back"]').click();await page.locator('[data-select-all]').check();await openOwn(page);
  await page.waitForFunction(()=>document.querySelector('[data-title-action="generate"]')?.disabled===false);
  assert.equal(await page.evaluate(()=>self.fixtureAICalls.length),3,'verified cache restores without paying again');
  await page.locator('[data-title-id="'+ids[2]+'"]').check();await page.evaluate(()=>self.fixtureHoldAI=true);await page.locator('[data-title-action="generate"]').click();
  await page.waitForFunction(()=>self.fixtureHolds.length===1);
  await page.evaluate(()=>{localStorage.setItem('title-fixture-seller','7496314056348436618');for(const listener of self.fixtureListeners)listener({type:'PAGE_CONTEXT_INVALIDATED',epoch:1},{id:'title-app-fixture'});});
  await page.getByText('页面或店铺已切换，旧页面数据已清除。请从网页内入口重新打开。',{exact:true}).waitFor();
  assert.equal(await page.locator('[data-title-workspace]').count(),0);
  await page.reload();await page.getByText('模拟原标题 1',{exact:true}).first().waitFor();
  await page.locator('[data-select="'+ids[0]+'"]').check();await openOwn(page);
  await page.waitForFunction(()=>self.fixtureAICalls.length===5&&!document.querySelector('[data-title-action="generate"]').disabled);
  const scoped=await page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('title-fixture-storage'))).filter(key=>key.startsWith('xg_title_optimize_result_cache:')));
  assert.equal(scoped.length,2);assert.ok(scoped.some(key=>key.includes('7496314056348436617')));assert.ok(scoped.some(key=>key.includes('7496314056348436618')));
  report.checks.push('actual same-shop cache reuse, runtime shop invalidation stops/detaches old work and a new seller gets a separate verified cache');
  assert.deepEqual(errors,[]);await context.close();

  const pending=await environment({mode:'unknown'});
  await pending.page.goto(origin+'/app.html?panel=title-fixture');await pending.page.getByText('模拟原标题 1',{exact:true}).first().waitFor();
  await pending.page.locator('[data-select="'+ids[2]+'"]').check();await openOwn(pending.page);
  await pending.page.waitForFunction(()=>self.fixtureAICalls.length===1&&document.querySelector('[data-title-action="generate"]')?.disabled===false);
  // Simulate opening a pre-upgrade profile with a still-unconfirmed paid request.
  await pending.page.evaluate(()=>{
    const data=JSON.parse(localStorage.getItem('title-fixture-storage'));
    const key=Object.keys(data).find(key=>key.startsWith('xg_title_optimize_result_cache:'));
    data[key.replace(/^xg_/,'jg_')]=data[key];
    delete data[key];
    localStorage.setItem('title-fixture-storage',JSON.stringify(data));
  });
  await pending.page.locator('[data-title-action="back"]').click();await pending.page.locator('[data-select="'+ids[2]+'"]').check();await openOwn(pending.page);
  await pending.page.getByText('请先核对本人 AI 服务记录，勿重复生成。',{exact:true}).waitFor();
  assert.equal(await pending.page.evaluate(()=>self.fixtureAICalls.length),1);
  await pending.page.reload();await pending.page.getByText('模拟原标题 1',{exact:true}).first().waitFor();await pending.page.locator('[data-select="'+ids[2]+'"]').check();await openOwn(pending.page);
  await pending.page.waitForFunction(()=>document.querySelector('[data-title-action="generate"]')?.disabled===false);
  assert.equal(await pending.page.evaluate(()=>self.fixtureAICalls.length),1,'reopening after reload must not retry an unresolved own-service payment');
  assert.equal(await pending.page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('title-fixture-storage'))).some(key=>key.startsWith('xg_title_optimize_result_cache:'))),false);
  assert.equal(await pending.page.evaluate(()=>self.fixtureWrites.length),0);assert.deepEqual(pending.errors,[]);
  report.checks.push('unknown own-service request remains blocked through the actual mode picker, re-entry and reload');
  const pendingRequest=await pending.page.locator('[data-title-action="ack-preview"]').getAttribute('data-request-id');
  await pending.page.evaluate(id=>{const data=JSON.parse(localStorage.getItem('title-fixture-storage')),key=Object.keys(data).find(key=>key.startsWith('jg_title_optimize_result_cache:'));data[key].items[id].previewRequestId='newer-paid-request';localStorage.setItem('title-fixture-storage',JSON.stringify(data));},ids[2]);
  await pending.page.getByRole('button',{name:'已核对本人服务记录',exact:true}).click();
  await pending.page.getByRole('alert').filter({hasText:'这条标题任务已变化，请重新读取后核对。'}).waitFor();
  assert.equal(await pending.page.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('title-fixture-storage'))).find(value=>value?.items)?.items['1737519993283206283'].previewRequestId),'newer-paid-request');
  await pending.page.evaluate(({id,requestId})=>{const data=JSON.parse(localStorage.getItem('title-fixture-storage')),key=Object.keys(data).find(key=>key.startsWith('jg_title_optimize_result_cache:'));data[key].items[id].previewRequestId=requestId;localStorage.setItem('title-fixture-storage',JSON.stringify(data));},{id:ids[2],requestId:pendingRequest});
  await pending.page.evaluate(()=>self.fixtureFailCache=true);await pending.page.getByRole('button',{name:'已核对本人服务记录',exact:true}).click();
  await pending.page.getByRole('alert').filter({hasText:'模拟标题缓存保存失败'}).waitFor();
  assert.equal(await pending.page.locator('[data-title-action="ack-preview"]').getAttribute('data-request-id'),pendingRequest);
  assert.equal(await pending.page.evaluate(()=>self.fixtureAICalls.length),1);
  await pending.page.evaluate(()=>self.fixtureFailCache=false);await pending.page.getByRole('button',{name:'已核对本人服务记录',exact:true}).click();
  await pending.page.waitForFunction(()=>!document.querySelector('[data-title-action="ack-preview"]'));
  assert.equal(await pending.page.evaluate(()=>self.fixtureAICalls.length),1);assert.equal(await pending.page.evaluate(()=>self.fixtureWrites.length),0);
  const reviewed=await pending.page.evaluate(async id=>{const {readAiHistoryTask}=await import('/ai-history.js');return readAiHistoryTask(id);},pendingRequest);
  assert.equal(reviewed.status,'待核对');assert.equal(reviewed.acknowledgedUnknownRequestId,pendingRequest);assert.ok(reviewed.uncertaintyAcknowledgedAt);
  const reviewedCache=await pending.page.evaluate(id=>Object.entries(JSON.parse(localStorage.getItem('title-fixture-storage'))).find(([key])=>key.startsWith('jg_title_optimize_result_cache:'))[1].items[id],ids[2]);
  assert.equal(reviewedCache.previewRequestId,undefined);assert.equal(reviewedCache.status,'failed');assert.equal(reviewedCache.uncertainAcknowledgements.length,1);
  await pending.page.reload();await pending.page.getByText('模拟原标题 1',{exact:true}).first().waitFor();
  await pending.page.locator('[data-select="'+ids[2]+'"]').check();await openOwn(pending.page);
  await pending.page.waitForFunction(()=>document.querySelector('[data-title-action="generate"]')?.disabled===false);
  assert.equal(await pending.page.evaluate(()=>self.fixtureAICalls.length),1,'re-entering after manual review cannot silently retry a paid unknown request');
  assert.equal(await pending.page.locator('[data-title-action="ack-preview"]').count(),0);
  assert.deepEqual(pending.errors,[]);report.checks.push('actual app own-service exception review preserves unknown IDB audit, cache failure retains the claim and retry releases it without another paid request or merchant write');await pending.context.close();

  const merchantPending=await environment();
  await merchantPending.page.goto(origin+'/app.html?panel=title-fixture');await merchantPending.page.getByText('模拟原标题 1',{exact:true}).first().waitFor();
  await merchantPending.page.locator('[data-select="'+ids[0]+'"]').check();await openOwn(merchantPending.page);
  await merchantPending.page.waitForFunction(()=>self.fixtureAICalls.length===1&&!document.querySelector('[data-title-action="generate"]').disabled);
  await merchantPending.page.evaluate(()=>self.fixtureWriteUnknown=true);await merchantPending.page.locator('[data-title-action="apply"]').click();
  await merchantPending.page.getByRole('button',{name:'已在商家后台核对',exact:true}).waitFor();
  const marker=await merchantPending.page.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('title-fixture-storage'))).find(value=>value?.operationId));
  assert.match(marker.callerRequestId,/^title-apply-/);
  await merchantPending.page.reload();await merchantPending.page.getByText('模拟原标题 1',{exact:true}).first().waitFor();
  await merchantPending.page.locator('[data-select="'+ids[0]+'"]').check();await openOwn(merchantPending.page);
  await merchantPending.page.getByRole('button',{name:'已在商家后台核对',exact:true}).waitFor();
  await merchantPending.page.evaluate(()=>{const data=JSON.parse(localStorage.getItem('title-fixture-storage')),key=Object.keys(data).find(key=>data[key]?.operationId);data[key].operationId='newer-worker-marker';localStorage.setItem('title-fixture-storage',JSON.stringify(data));});
  await merchantPending.page.getByRole('button',{name:'已在商家后台核对',exact:true}).click();
  await merchantPending.page.getByRole('alert').filter({hasText:'当前回执属于另一条商品修改任务，不能用此记录核对。'}).waitFor();
  assert.equal(await merchantPending.page.evaluate(()=>self.fixtureNativeAcks.length),0);
  await merchantPending.page.evaluate(marker=>{const data=JSON.parse(localStorage.getItem('title-fixture-storage')),key=Object.keys(data).find(key=>data[key]?.operationId);data[key]=marker;localStorage.setItem('title-fixture-storage',JSON.stringify(data));},marker);
  await merchantPending.page.getByRole('button',{name:'已在商家后台核对',exact:true}).click();
  await merchantPending.page.waitForFunction(()=>!document.querySelector('[data-title-action="ack-apply"]'));
  assert.equal(await merchantPending.page.evaluate(()=>self.fixtureNativeAcks.length),1);
  assert.equal(await merchantPending.page.evaluate(()=>self.fixtureWrites.length),1);assert.equal(await merchantPending.page.evaluate(()=>self.fixtureAICalls.length),1);
  assert.equal(await merchantPending.page.locator('[data-title-action="apply"]').isEnabled(),true);
  const applyRow=await merchantPending.page.evaluate(id=>Object.entries(JSON.parse(localStorage.getItem('title-fixture-storage'))).find(([key])=>key.startsWith('xg_title_optimize_result_cache:'))[1].items[id],ids[0]);
  assert.equal(applyRow.applyStatus,'failed');assert.equal(applyRow.originalTitle,'模拟原标题 1');assert.equal(applyRow.applyRequestId,undefined);
  assert.equal(applyRow.uncertainAcknowledgements[0].workerPendingToken.operationId,marker.operationId);
  assert.deepEqual(merchantPending.errors,[]);report.checks.push('actual app reload restores unknown native marker, stale operation is rejected, exact linked worker ACK releases the local apply claim without success fabrication or another editor submit');await merchantPending.context.close();

  const completedPreview=await environment({mode:'unknown'});
  await completedPreview.page.goto(origin+'/app.html?panel=title-fixture');await completedPreview.page.getByText('模拟原标题 1',{exact:true}).first().waitFor();
  await completedPreview.page.locator('[data-select="'+ids[0]+'"]').check();await openOwn(completedPreview.page);
  await completedPreview.page.getByRole('button',{name:'已核对本人服务记录',exact:true}).waitFor();
  const completedRequest=await completedPreview.page.locator('[data-title-action="ack-preview"]').getAttribute('data-request-id');
  const actualTitle='An actual completed provider title recovered without paying twice';
  await completedPreview.page.evaluate(async({requestId,title})=>{const {readAiHistoryTask,putAiTask}=await import('/ai-history.js'),task=await readAiHistoryTask(requestId);await putAiTask({...task,status:'已完成',text:title,titleZh:'真实已完成响应的中文'});},{requestId:completedRequest,title:actualTitle});
  await completedPreview.page.getByRole('button',{name:'已核对本人服务记录',exact:true}).click();
  await completedPreview.page.getByText(actualTitle,{exact:true}).waitFor();
  assert.equal(await completedPreview.page.evaluate(()=>self.fixtureAICalls.length),1);assert.equal(await completedPreview.page.evaluate(()=>self.fixtureWrites.length),0);
  const actualTask=await completedPreview.page.evaluate(async requestId=>{const {readAiHistoryTask}=await import('/ai-history.js');return readAiHistoryTask(requestId);},completedRequest);
  assert.equal(actualTask.status,'已完成');assert.equal(actualTask.text,actualTitle);assert.ok(actualTask.uncertaintyAcknowledgedAt);
  assert.equal(await completedPreview.page.locator('[data-title-action="apply"]').isEnabled(),true);
  assert.deepEqual(completedPreview.errors,[]);report.checks.push('same-scope actual completed IDB output is restored by manual review with t/zh validation, without another paid request, fabricated result or automatic merchant write');await completedPreview.context.close();

  const racing=await environment({mode:'unknown',sharedStorage:true});
  await racing.page.goto(origin+'/app.html?panel=title-fixture');await racing.page.getByText('模拟原标题 1',{exact:true}).first().waitFor();
  await racing.page.locator('[data-select="'+ids[0]+'"]').check();await openOwn(racing.page);
  await racing.page.getByRole('button',{name:'已核对本人服务记录',exact:true}).waitFor();
  const raceKey=await racing.page.evaluate(async()=>Object.keys(await self.fixtureReadSharedStorage()).find(key=>key.startsWith('xg_title_optimize_result_cache:')));
  const oldClaim=await racing.page.locator('[data-title-action="ack-preview"]').getAttribute('data-request-id'),newClaim='title-preview-new-cooperative-panel-claim';
  await racing.page.evaluate(()=>self.fixtureHoldCache=true);
  await racing.page.getByRole('button',{name:'已核对本人服务记录',exact:true}).click();
  await racing.page.waitForFunction(()=>self.fixtureCacheSaveWaiting&&self.fixtureCacheHolds.length===1);
  const writer=await racing.context.newPage(),writerErrors=[];writer.on('pageerror',error=>writerErrors.push(error.message));
  await writer.goto(origin+'/app.html?panel=title-fixture');await writer.getByText('模拟原标题 1',{exact:true}).first().waitFor();
  const lock='personal-tk-title-cache:'+raceKey.replace(/^xg_/,'jg_');
  await writer.evaluate(({key,id,requestId,lock})=>{
    self.fixtureWriterEntered=false;self.fixtureWriterFinished=false;
    self.fixtureWriterPromise=navigator.locks.request(lock,async()=>{
      self.fixtureWriterEntered=true;
      const platform=await import('/platform.js'),data=(await platform.readLocal([key]))[key];
      self.fixtureWriterObservedClaim=data.items[id].previewRequestId??null;
      await platform.saveLocal({[key]:{...data,items:{...data.items,[id]:{...data.items[id],status:'stale',previewRequestId:requestId,error:'A new actual pending request'}}}});
      self.fixtureWriterFinished=true;
    });
  },{key:raceKey,id:ids[0],requestId:newClaim,lock});
  await writer.waitForFunction(async name=>(await navigator.locks.query()).pending.some(lock=>lock.name===name),lock);
  assert.equal(await writer.evaluate(()=>self.fixtureWriterEntered),false,'same-origin new claim must wait while the real app ACK is inside saveLocal');
  const held=await racing.page.evaluate(async name=>(await navigator.locks.query()).held.filter(lock=>lock.name===name).length,lock);
  assert.equal(held,1);
  await racing.page.evaluate(()=>{self.fixtureHoldCache=false;self.fixtureCacheHolds.splice(0).forEach(resolve=>resolve());});
  await racing.page.waitForFunction(()=>!document.querySelector('[data-title-action="ack-preview"]'));
  await writer.waitForFunction(()=>self.fixtureWriterFinished);
  assert.equal(await writer.evaluate(()=>self.fixtureWriterObservedClaim),null,'the next writer must read the committed acknowledgement under the same lock');
  const finalRaceRow=await writer.evaluate(async({key,id})=>(await self.fixtureReadSharedStorage())[key].items[id],{key:raceKey,id:ids[0]});
  assert.equal(finalRaceRow.previewRequestId,newClaim,'the newer claim remains after the older ACK finishes');
  assert.equal(finalRaceRow.uncertainAcknowledgements.at(-1).requestId,oldClaim);assert.equal(finalRaceRow.uncertainAcknowledgements.length,1);
  assert.equal(await racing.page.evaluate(()=>self.fixtureAICalls.length),1);assert.equal(await writer.evaluate(()=>self.fixtureAICalls.length),1);
  assert.equal(await racing.page.evaluate(()=>self.fixtureWrites.length),0);assert.equal(await writer.evaluate(()=>self.fixtureWrites.length),0);
  assert.deepEqual(racing.errors,[]);assert.deepEqual(writerErrors,[]);
  report.checks.push('real same-origin two-page Web Locks: app ACK holds read/compare/save while a cooperative new-claim writer waits, then reads the committed release and persists its newer claim without erasure by the old ACK');await racing.context.close();

  const failed=await environment({failCache:true});await failed.page.goto(origin+'/app.html?panel=title-fixture');await failed.page.getByText('模拟原标题 1',{exact:true}).first().waitFor();
  await failed.page.locator('[data-select="'+ids[0]+'"]').check();await openOwn(failed.page);
  await failed.page.getByText('无法保存标题任务，已暂停提交；请恢复存储后继续原任务',{exact:true}).waitFor();
  assert.equal(await failed.page.evaluate(()=>self.fixtureAICalls.length),0);assert.equal(await failed.page.evaluate(()=>self.fixtureWrites.length),0);assert.deepEqual(failed.errors,[]);
  report.checks.push('actual title cache failure prevents both own-provider calls and merchant writes');await failed.context.close();
  assert.equal(report.realNetworkRequests,0);await fs.writeFile('reports/title-app-integration-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
