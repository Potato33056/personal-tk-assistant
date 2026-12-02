import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

// Actual unpacked MV3 extension. Only native fixture pages/responses are substituted.
const reports=path.resolve('reports'),dist=path.resolve('dist'),profile=path.join(reports,'extra-tools-extension-'+Date.now());
const erp='https://erp.91miaoshou.com',seller='https://seller-th.tiktok.com',crossborder='https://seller.tiktokglobalshop.com',apiOrigin='https://api16-normal-sg.tiktokshopglobalselling.com';
const id='9007199254740993456',sellerId='7496314056348436617',accountId='9007199254740993999';
const listPath='/api/platform/mercadolibre/move/collect_box/searchCollectBoxDetail';
const report={realNetworkRequests:0,realStore:false,realWrites:false,realAI:false,checks:[],errors:[],calls:[],fixtureUpdates:0,fixtureEditorSubmissions:[]};
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
let context,holdList=false,releaseList,unknownDelete=false;
const record=value=>JSON.stringify(value).replaceAll('"'+id+'"',id).replaceAll('"'+accountId+'"',accountId);
const fixtureResponse=(url,body='')=>{
  if(url.pathname==='/api/auth/account/getAccountInfo')return {result:'success',accountId,accountName:'offline fixture account'};
  if(url.pathname==='/api/v3/seller/common/get')return {code:0,data:{seller:{seller_id:sellerId,shop_region:'TH',seller_type:url.origin===crossborder?1:2}}};
  if(url.pathname==='/api/v1/product/local/products/list')return {code:0,data:{total_product_count:1,products:[{product_id:id,product_name:'Actual cached-preview source item',total_available_stock:1,categories:[]}]}};
  if(url.pathname==='/api/v2/insights/seller/ttp/product/list')return {code:0,data:{items:[]}};
  if(url.pathname.endsWith('/getGroupList'))return {result:'success',group:[{commonCollectBoxGroupId:'g1',name:'原分组'}]};
  if(url.pathname.endsWith('/getGroupIdAndDetailCountMap'))return {result:'success',groupIdAndDetailCountMap:{g1:1}};
  if(url.pathname.endsWith('/getAccountShopList'))return {result:'success',shopList:[{shopId:'s1',siteName:'泰国',platformShopName:'原店铺'}]};
  const raw={title:'真实夹具原标题 offline original item',price:12,stock:2,listThumbnail:erp+'/fixture-image.png',sourceShopName:'fixture source',source:'fixture',authShopId:'s1'};
  if(url.pathname==='/api/move/common_collect_box/searchDetailList')return {result:'success',total:1,detailList:[{...raw,commonCollectBoxDetailId:id}]};
  if(url.pathname==='/api/move/common_collect_box/getCommonCollectBoxDetailList')return {result:'success',commonCollectItemInfoList:[{commonCollectBoxDetailId:id,title:'Actual fixture source title with real item facts'}]};
  if(url.pathname==='/api/platform/tiktok/move/collect_box/searchCollectBoxDetail')return {result:'success',total:1,detailList:[{...raw,collectBoxDetailId:id,site:'TIKTOKGLOBAL'}]};
  if(url.pathname==='/api/platform/tiktok/item/item/searchItemList')return {result:'success',total:1,itemList:[{platformItemId:id,shopId:'s1',title:'店铺源真实夹具商品',originalPrice:10,sellCnt:1,listThumbnail:erp+'/fixture-image.png',shopInfo:{platformShopName:'原店铺'}}]};
  if(url.pathname===listPath)return {result:'success',total:1,detailList:new URLSearchParams(body).get('pageNo')==='2'?[]:[{collectBoxDetailId:id,sourceItemId:'native-source-1',title:'Mercado original title',notes:'Original actual description'}]};
  if(url.pathname==='/api/platform/mercadolibre/move/collect_box/getSiteCollectItemInfo')return {result:'success'};
  if(url.pathname.endsWith('/deleteItemByDetailIds'))return unknownDelete?{}:{result:'success'};
  return null;
};
const editorFixture=`<form><div contenteditable="true">Original description</div><input data-id="product.publish.product_name" value="Original legitimate product title with actual details"><div id="preview-product-legal-properties"><div class="core-radio-group"><label>No</label></div></div><section id="productlisting_CB_size_chart_title"><button type="button" class="core-switch core-switch-checked">Size chart</button><input id="rows-0" value="" style="width:100px;height:24px"></section><div><label>*Region Of Origin</label><div class="core-select"></div></div><div class="core-trigger-position-bottom"><span class="core-select-option">Mainland China</span><span class="core-select-option">Japan</span></div><div id="attribute"><label>material</label><button type="button" id="attr-apply" class="core-btn-secondary core-btn-size-small">AI 建议</button></div><button type="button" id="native-update" class="core-btn-primary"><span>Update</span></button></form><script>
window.fixtureUpdateCount=0;window.fixtureSuggestionCount=0;window.fixtureEditorActions=[];window.fixtureTitleEvents=[];
document.querySelector('#preview-product-legal-properties label').onclick=event=>{event.target.classList.add('core-radio-checked');fixtureEditorActions.push('legal:No');};
document.querySelector('.core-switch').onclick=event=>{event.target.classList.remove('core-switch-checked');fixtureEditorActions.push('size:closed');};
document.querySelector('.core-select').onclick=()=>fixtureEditorActions.push('origin:open');
for(const option of document.querySelectorAll('.core-select-option'))option.onclick=()=>{document.querySelector('.core-select').textContent=option.textContent;fixtureEditorActions.push('origin:'+option.textContent);};
for(const type of ['input','change','keydown','keypress','keyup','blur','focusout'])document.querySelector('input[data-id]').addEventListener(type,()=>fixtureTitleEvents.push(type));
document.querySelector('#attr-apply').onclick=()=>window.fixtureSuggestionCount++;
document.querySelector('#native-update').onclick=()=>{window.fixtureUpdateCount++;fetch('/fixture-native-update',{method:'POST',body:JSON.stringify({title:document.querySelector('input[data-id]').value,actions:fixtureEditorActions,events:fixtureTitleEvents,suggestions:fixtureSuggestionCount})});document.querySelector('#native-update').remove();};
</script>`;
const qualificationFixture=`<main id="GEC-main"><table><tbody><tr><td><div class="text-neutral-text3 text-sm flex items-center leading-sm mt-2">ID: ${id}</div><span class="theme-arco-tag-content">Live</span></td></tr></tbody></table><button class="theme-arco-pagination-item theme-arco-pagination-item-active">1</button><button class="theme-arco-pagination-item theme-arco-pagination-item-next theme-arco-pagination-item-disabled">next</button></main>`;
try{
  await fs.mkdir(reports,{recursive:true});
  context=await chromium.launchPersistentContext(profile,{executablePath:testChromeExecutable(reports),headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--disable-extensions-except='+dist,'--load-extension='+dist,'--enable-unsafe-extension-debugging'],viewport:{width:1440,height:1000}});
  await context.route('https://**/*',async route=>{
    const request=route.request(),url=new URL(request.url()),body=request.postData()||'';
    if([erp,seller,crossborder,apiOrigin].includes(url.origin)&&url.pathname.startsWith('/api/')){
      report.calls.push({url:url.origin+url.pathname,method:request.method(),body});
      if(holdList&&url.pathname==='/api/move/common_collect_box/searchDetailList')await new Promise(resolve=>releaseList=resolve);
      const response=fixtureResponse(url,body);if(response!==null)return route.fulfill({contentType:'application/json',body:record(response)});
    }
    if(url.origin===erp&&url.pathname==='/fixture-image.png')return route.fulfill({contentType:'image/png',body:pixel});
    if([seller,crossborder].includes(url.origin)&&url.pathname==='/fixture-native-update'){report.fixtureUpdates++;report.fixtureEditorSubmissions.push(JSON.parse(body));return route.fulfill({json:{fixture:true}});}
    if([erp,seller,crossborder].includes(url.origin)&&request.isNavigationRequest()){
      let body='<!doctype html><html><meta charset="utf-8"><title>Offline extra tools fixture</title><main>只使用离线夹具</main>';
      if(url.pathname.includes('qualification'))body+=qualificationFixture;
      if(/^\/product\/edit\/\d+$/.test(url.pathname))body+=editorFixture;
      if(url.pathname.includes('/mercadolibre/collect_box/items'))body+=`<script>window.captureEvents=[];window.addEventListener('tk-personal-mercado-context',event=>captureEvents.push(event.detail));window.nativeSearch=()=>fetch('${listPath}?nativeToken=PRIVATE-NATIVE-QUERY',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded','x-requested-with':'XMLHttpRequest',authorization:'PRIVATE-NATIVE-AUTH'},body:new URLSearchParams({pageNo:'8',pageSize:'100',status:'notPublished'})});nativeSearch();</script>`;
      return route.fulfill({contentType:'text/html; charset=utf-8',body});
    }
    report.realNetworkRequests++;report.unexpectedUrls??=[];report.unexpectedUrls.push(url.href);return route.abort();
  });
  let worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:2000}).catch(()=>null);
  if(!worker){const cdp=await context.newCDPSession(context.pages()[0]);await cdp.send('Extensions.loadUnpacked',{path:dist});worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');}
  const extensionId=new URL(worker.url()).hostname;
  await worker.evaluate(()=>{self.fixtureEditorTitleRequests=0;chrome.runtime.onMessage.addListener(message=>{if(message?.type==='MERCHANT_EDITOR_TITLE')self.fixtureEditorTitleRequests++;});});
  // Default settings are deliberately contaminated: public/native defaults must expose only safe fields.
  await worker.evaluate(async()=>{await chrome.storage.local.set({settings:{type:'openai',baseUrl:'https://private-provider.fixture.invalid/v1',apiKey:'PRIVATE-LOCAL-KEY',textModel:'safe-text-model',imageModel:'safe-image-model'}});await chrome.storage.session.set({aiCredential:{key:'PRIVATE-SESSION-KEY',scope:'private-scope'}});});
  context.on('page',page=>page.on('pageerror',error=>report.errors.push(error.message)));
  const page=await context.newPage();page.setDefaultTimeout(60000);
  const tool=key=>page.locator(`[data-page-tool="${key}"]`);
  const rpc=async(page,type,options={},extra={})=>{
    const url=page.url();return worker.evaluate(async({url,type,options,extra})=>{
      const tab=(await chrome.tabs.query({})).find(tab=>tab.url===url);if(!tab)throw Error('fixture tab missing');
      const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',func:async({type,options,extra})=>{
        const scope=await chrome.runtime.sendMessage({type:'GET_PAGE_TOOLS'});
        return chrome.runtime.sendMessage({type,options,contextEpoch:scope.epoch,...extra});
      },args:[{type,options,extra}]});return result.result;
    },{url,type,options,extra});
  };
  // The standalone native surface remains on store inventory; the collect-box drawer
  // is exercised in platform-drawer-smoke against the same page-bound bridge.
  await page.goto(erp+'/tiktok/item/item');
  await tool('miaoshou').getByText('共 1 件',{exact:true}).waitFor();
  await tool('miaoshou').locator('[data-ms-source=public]').click();
  await tool('miaoshou').getByText('共 1 件',{exact:true}).waitFor();
  assert.ok((await tool('miaoshou').locator('[data-ms-row]').first().getAttribute('data-ms-row')).includes(id));
  const publicState=await rpc(page,'MIAOSHOU_PAGE_REQUEST',{action:'state',source:'public'});
  assert.equal(publicState.ok,true,JSON.stringify(publicState));assert.equal(publicState.data.account.accountId,accountId);
  assert.equal(publicState.data.aiDefaults.imageModel,'safe-image-model');assert.ok(publicState.data.aiDefaults.studioPage);
  assert.equal(/PRIVATE-|private-provider|apiKey|aiCredential/.test(JSON.stringify(publicState)),false);
  await tool('miaoshou').locator('[data-ms-action=ai-title]').click();
  await page.locator('[data-ms-ai-region]').waitFor();assert.equal(await page.locator('[data-ms-ai-region]').inputValue(),'US');
  assert.equal(await page.locator('[data-ms-ai-autosave]').isChecked(),false);await page.locator('[data-ms-ai-action=close]').click();
  for(const source of ['tiktok','store','public']){await tool('miaoshou').locator('[data-ms-source='+source+']').click();await tool('miaoshou').getByText('共 1 件',{exact:true}).waitFor();assert.ok((await tool('miaoshou').locator('[data-ms-row]').first().getAttribute('data-ms-row')).includes(id));}
  const listCalls=report.calls.filter(call=>/searchDetailList|searchCollectBoxDetail|searchItemList/.test(call.url));
  for(const target of ['common_collect_box/searchDetailList','tiktok/move/collect_box/searchCollectBoxDetail','tiktok/item/item/searchItemList'])assert.ok(listCalls.some(call=>call.url.endsWith(target)&&new URLSearchParams(call.body).get('pageSize')==='100'));
  report.checks.push('actual manifest/WAR+page-entry+MIA worker read all three ERP sources with native long IDs; getAiDefaults exposes safe model/schema and opens actual own-AI config without a provider call');

  const guarded=await rpc(page,'MIAOSHOU_PAGE_REQUEST',{action:'generateTitle',source:'public',items:[{id,shopId:'s1'}],region:'US',expected:publicState.data.account});
  assert.equal(guarded.ok,false);assert.equal(guarded.requestNotSent,true);assert.equal(guarded.outcomeUnknown,false);
  assert.equal(/PRIVATE-|private-provider|apiKey|aiCredential/.test(JSON.stringify(guarded)),false);
  const afterGuard=await rpc(page,'MIAOSHOU_PAGE_REQUEST',{action:'state',source:'public'});assert.deepEqual(afterGuard.data.generationPending,[]);
  report.checks.push('actual MIA generateTitle reads the trusted native title then shared own-AI configuration rejects mismatched credential scope before any provider call; not-sent claim is removed and keys are absent from response');

  unknownDelete=true;await tool('miaoshou').locator('[data-ms-row]').first().check();await tool('miaoshou').locator('[data-ms-action=delete]').click();await tool('miaoshou').locator('[data-ms-action=confirm-mutation]').click();
  await tool('miaoshou').getByText('妙手操作结果待核对，请先查看对应商品。',{exact:true}).waitFor();
  const deletes=report.calls.filter(call=>call.url.endsWith('/deleteItemByDetailIds')).length;await page.reload();await tool('miaoshou').getByText('妙手操作结果待核对，请先查看对应商品。',{exact:true}).waitFor();
  await tool('miaoshou').locator('[data-ms-source=public]').click();
  assert.equal(await tool('miaoshou').locator('[data-ms-action=ai-title]').isDisabled(),true);assert.equal(report.calls.filter(call=>call.url.endsWith('/deleteItemByDetailIds')).length,deletes);
  await tool('miaoshou').locator('[data-ms-action=ack]').click();
  await tool('miaoshou').getByText('妙手操作结果待核对，请先查看对应商品。',{exact:true}).waitFor({state:'hidden'});
  await tool('miaoshou').getByText('共 1 件',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('#tk-personal-page-root')?.shadowRoot.querySelector('[data-ms-action=refresh]')?.disabled===false);unknownDelete=false;
  report.checks.push('ambiguous fixture ERP write persists a real worker marker across full document reload, blocks AI/write, and does not retry before an exact manual ACK');

  // A late response must not paint an abandoned route or accept its old epoch.
  holdList=true;await tool('miaoshou').locator('[data-ms-action=refresh]').click();
  for(let attempt=0;!releaseList&&attempt<100;attempt++)await page.waitForTimeout(20);
  assert.equal(typeof releaseList,'function','actual delayed native list must be in flight');await page.evaluate(()=>history.pushState({},'','/not-a-tool'));
  await page.waitForTimeout(700);releaseList?.();holdList=false;await page.waitForTimeout(400);
  assert.equal(await page.locator('[data-page-tool=miaoshou]').count(),0);
  const invalid=await rpc(page,'MIAOSHOU_PAGE_REQUEST',{action:'list',source:'public',page:1,pageSize:100},{contextEpoch:0});assert.equal(invalid.ok,false);assert.equal(invalid.scopeChanged,true);
  report.checks.push('route epoch invalidation removes the actual page tool and rejects old-scope ERP reads after a delayed response');

  // Keep the same ERP document: Chrome sender.url remains its creation URL after this SPA switch.
  await page.evaluate(async listPath=>{
    history.pushState({},'','/mercadolibre/collect_box/items');window.captureEvents=[];
    window.addEventListener('tk-personal-mercado-context',event=>captureEvents.push(event.detail));
    await fetch(listPath+'?nativeToken=PRIVATE-NATIVE-QUERY',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded','x-requested-with':'XMLHttpRequest',authorization:'PRIVATE-NATIVE-AUTH'},body:new URLSearchParams({pageNo:'8',pageSize:'100',status:'notPublished'})});
  },listPath);
  await tool('mercado').locator('[data-mercado-action=config]').waitFor();
  await page.waitForFunction(()=>!!window.__TK_PERSONAL_MERCADO_CONTEXT_V1__?.capture);
  const captured=await page.evaluate(()=>({capture:window.__TK_PERSONAL_MERCADO_CONTEXT_V1__.capture,events:window.captureEvents}));
  assert.equal(new URL(captured.capture.url).search,'');assert.equal(/PRIVATE-|authorization/i.test(JSON.stringify(captured.capture)),false);assert.ok(captured.events.every(value=>!String(value).includes('PRIVATE-NATIVE-QUERY')));
  const ml=await rpc(page,'MERCADO_TOOL_REQUEST',{action:'state'});assert.equal(ml.ok,true,JSON.stringify(ml));assert.equal(ml.data.captured,true);assert.equal(ml.data.accountVerified,true);assert.equal(ml.data.ai.model,'safe-text-model');
  assert.equal(/PRIVATE-|private-provider|apiKey|aiCredential/.test(JSON.stringify(ml)),false);
  await tool('mercado').locator('[data-mercado-action=refresh]').click();await tool('mercado').getByRole('button',{name:'刷新 (1)',exact:true}).waitFor();
  assert.ok(report.calls.some(call=>call.url.endsWith(listPath)&&new URLSearchParams(call.body).get('pageSize')==='100'&&new URLSearchParams(call.body).get('pageNo')==='8'));
  await tool('mercado').locator('[data-mercado-action=config]').click();assert.equal(await page.getByRole('switch',{name:'品牌填充'}).getAttribute('aria-checked'),'false');
  await page.locator('[name=mercadoBrandName]').fill('实际本地品牌');await page.getByRole('button',{name:'保存并关闭',exact:true}).click();
  await page.locator('[data-mercado-dialog][open]').waitFor({state:'hidden'});
  await page.reload();await tool('mercado').getByText(/已捕获妙手采集箱请求/).waitFor();
  await tool('mercado').locator('[data-mercado-action=config]').click();assert.equal(await page.locator('[name=mercadoBrandName]').inputValue(),'实际本地品牌');await page.getByRole('button',{name:'保存并关闭',exact:true}).click();
  await tool('mercado').locator('[data-mercado-action=start]').click();await tool('mercado').getByText('全部完成',{exact:false}).first().waitFor();
  assert.ok(report.calls.some(call=>call.url.endsWith(listPath)&&new URLSearchParams(call.body).get('pageSize')==='20'&&new URLSearchParams(call.body).get('pageNo')==='1'));
  report.checks.push('document_start real MAIN Mercado fetch capture reaches actual bridge/state, strips query/event payload, replays native page20, and persists original config via real storage without AI');

  const ordinary=await context.newPage();await ordinary.goto(seller+'/product/edit/'+id);await ordinary.waitForTimeout(1200);
  assert.equal(await ordinary.evaluate(()=>window.fixtureUpdateCount),0);assert.equal(await ordinary.locator('.official-editor-status').count(),0);
  const denied=await rpc(ordinary,'MERCHANT_EDITOR_CLAIM');assert.equal(denied.ok,false);await ordinary.close();
  report.checks.push('ordinary merchant editor has no registered intent: actual claim listener rejects and native Update stays untouched');

  await page.goto(crossborder+'/product/qualification');await tool('qualification').getByRole('button',{name:'开始优化',exact:true}).waitFor();
  const editorPromise=context.waitForEvent('page');await tool('qualification').getByRole('button',{name:'开始优化',exact:true}).click();
  const editor=await editorPromise;editor.setDefaultTimeout(60000);await editor.waitForURL(crossborder+'/product/edit/'+id);
  await editor.locator('.official-editor-status').waitFor();
  await tool('qualification').getByText(/成功：1 个/).waitFor();assert.equal(report.fixtureUpdates,1);
  const durable=await worker.evaluate(()=>chrome.storage.local.get(null));assert.equal(Object.keys(durable).filter(key=>key.startsWith('merchant-editor-pending:')).length,0);
  const tickets=await worker.evaluate(()=>chrome.storage.session.get(null));assert.ok(Object.values(tickets).some(value=>value?.productId===id&&value.status==='done'&&value.result?.status==='success'&&value.expected.origin==='https://api16-normal-sg.tiktokshopglobalselling.com'&&value.source.origin===crossborder));
  assert.equal(report.calls.some(call=>/private-provider/.test(call.url)),false);
  report.checks.push('cross-border qualification actual typed listener registers a new editor tab with distinct front/API origins; claimed source/doc/epoch, durable MARK, native suggestions+Update and RESULT succeed once and clear pending; zero own-provider calls');

  await worker.evaluate(()=>chrome.storage.local.set({'jg_product_manage_config-new-2':{originPreset:'日本',removeBrand:false,titlePreviewTaskId:'obsolete-task-id',customPrompt:'old draft'}}));
  await page.locator('#tk-personal-page-root [data-open-main]').click();
  const app=page.frameLocator('#tk-personal-page-root iframe');await app.locator('main').waitFor();
  const appFrame=page.frames().find(frame=>frame.url().startsWith('chrome-extension://'+extensionId+'/app.html?'));
  const cachedTitle='Actual cached English title preserving source product facts for native editing';
  const oldTitles=await worker.evaluate(()=>self.fixtureEditorTitleRequests);
  const historyBefore=await appFrame.evaluate(async()=>{const {loadAiHistory}=await import('./ai-history.js');return (await loadAiHistory()).map(task=>task.id).sort();});
  const cachedEditorPromise=context.waitForEvent('page');
  const applying=appFrame.evaluate(async({id,title,expected})=>chrome.runtime.sendMessage({type:'APPLY_TITLE_PREVIEW',contextEpoch:Number(new URLSearchParams(location.search).get('epoch')),options:{productId:id,title,requestId:'actual-cached-preview-claim',promptConfig:{enableCustomPrompt:false,customPrompt:'saved original prompt',removeBrand:true},expected}}),{id,title:cachedTitle,expected:{sellerId,region:'TH',origin:apiOrigin}});
  const cachedEditor=await cachedEditorPromise;await cachedEditor.waitForURL(crossborder+'/product/edit/'+id);await cachedEditor.locator('.official-editor-status').waitFor();
  const applied=await applying;assert.equal(applied.ok,true,JSON.stringify(applied));assert.equal(applied.data.status,'applied');assert.deepEqual(applied.data.succeeded,[id]);assert.deepEqual(applied.data.failed,[]);assert.deepEqual(applied.data.unknown,[]);assert.equal(applied.data.pending,null);
  assert.equal(report.fixtureUpdates,2);const submitted=report.fixtureEditorSubmissions.at(-1);assert.equal(submitted.title,cachedTitle);assert.equal(submitted.suggestions,0);assert.ok(submitted.actions.includes('size:closed'));assert.ok(submitted.actions.includes('legal:No'));assert.ok(submitted.actions.includes('origin:Japan'));
  for(const type of ['input','change','keydown','keypress','keyup','blur','focusout'])assert.ok(submitted.events.includes(type));
  assert.equal(await worker.evaluate(()=>self.fixtureEditorTitleRequests),oldTitles);
  assert.ok(Object.values(await worker.evaluate(()=>chrome.storage.session.get(null))).some(ticket=>ticket?.callerRequestId==='actual-cached-preview-claim'&&ticket.productId===id&&ticket.status==='done'&&ticket.result?.status==='success'));
  assert.deepEqual(await appFrame.evaluate(async()=>{const {loadAiHistory}=await import('./ai-history.js');return (await loadAiHistory()).map(task=>task.id).sort();}),historyBefore);
  const persisted=(await worker.evaluate(()=>chrome.storage.local.get('jg_product_manage_config-new-2')))['jg_product_manage_config-new-2'];assert.equal(persisted.originPreset,'日本');assert.equal(persisted.removeBrand,true);assert.equal(persisted.customPrompt,'saved original prompt');assert.equal(persisted.enableCustomPrompt,false);assert.equal(persisted.isAiTitle,true);assert.equal(persisted.nativeAi,false);assert.equal(persisted.closeSizeTable,true);assert.equal(Object.hasOwn(persisted,'titlePreviewTaskId'),false);
  report.checks.push('cached title preview actual app RPC registers native edit, closes missing size chart, fills legal/origin, dispatches original title events and Update; actual succeeded ID only, zero title-generation callbacks/provider/new AI tasks, native preferences persisted without stale preview task');

  const other=await context.newPage();await other.goto(seller+'/home');await other.locator('#tk-personal-page-root [data-open-main]').click();await other.frameLocator('#tk-personal-page-root iframe').locator('main').waitFor();
  const otherApp=other.frames().find(frame=>frame.url().startsWith('chrome-extension://'+extensionId+'/app.html?'));assert.ok(otherApp);await otherApp.locator('main').waitFor();
  const lockName='personal-tk-title-cache:actual-cross-site-fixture';
  await appFrame.evaluate(name=>{self.fixtureCacheLockHeld=false;self.fixtureCacheLock=navigator.locks.request(name,()=>new Promise(resolve=>{self.fixtureCacheLockHeld=true;self.fixtureReleaseCacheLock=resolve;}));},lockName);
  await appFrame.waitForFunction(()=>self.fixtureCacheLockHeld===true);
  await otherApp.evaluate(name=>{self.fixtureOtherLockEntered=false;self.fixtureOtherLock=navigator.locks.request(name,()=>{self.fixtureOtherLockEntered=true;});},lockName);
  const locks=await otherApp.evaluate(()=>navigator.locks.query());assert.equal(locks.held.filter(lock=>lock.name===lockName).length,1);assert.equal(locks.pending.filter(lock=>lock.name===lockName).length,1);assert.equal(await otherApp.evaluate(()=>self.fixtureOtherLockEntered),false);
  await appFrame.evaluate(()=>self.fixtureReleaseCacheLock());await otherApp.evaluate(()=>self.fixtureOtherLock);assert.equal(await otherApp.evaluate(()=>self.fixtureOtherLockEntered),true);await other.close();
  report.checks.push('actual extension app iframes embedded under distinct seller sites share the same origin-wide Web Lock: second writer waits, then enters only after the first releases');

  await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(reports,'extra-tools-mobile.png')});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.deepEqual(report.errors,[]);assert.equal(report.realNetworkRequests,0,JSON.stringify(report.unexpectedUrls));
  report.passed=true;report.fixtureApiCalls=report.calls.length;await fs.writeFile(path.join(reports,'extra-tools-integration-check.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({...report,calls:undefined}));
}catch(error){report.failure=error.stack;await fs.writeFile(path.join(reports,'extra-tools-integration-check.json'),JSON.stringify(report,null,2));throw error;}
finally{releaseList?.();await context?.close();}
