import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='http://127.0.0.1:4388';
const fixture=`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/workbench-workspace.css"><style>#app{overflow:auto}main{padding:20px;overflow:auto;height:100vh}</style><div id="app"><main><div id="host"></div></main></div><dialog id="modal"></dialog><script type="module">
import {mountProductWorkbench,workbenchProductPage} from '/workbench-workspace.js';
self.calls=[];self.payloads=[];self.notifications=[];self.pendingStates=[];self.pendingDetails=[];self.account='fixture-account';self.revision=1;self.holdState=false;self.holdDetail=false;
self.settings={temporaryShop:'模拟改品店',latestModels:['iPhone 16'],modelsReferenceUrl:'https://example.test/models',modelsReviewedOn:new Date().toISOString().slice(0,10),maxApiCalls:30,maxCallsPerProduct:4};
self.run={id:'run-original',workflow:'collect_edit',status:'finished',quantity:50,sourceId:'900001',stage:'保存核验通过',stageKey:'save',stageStartedAt:Date.now(),updatedAt:Date.now(),progress:{processed:18,succeeded:15,review:2,skipped:1,discovery:{scanned:72,eligible:50,duplicate:12,skipped:10}}};
self.reset=count=>{self.rows=Array.from({length:count},(_,index)=>({id:'row-'+index,sid:String(900000+index),title:'Case '+index,status:index%4===0?'saved_verified':index%4===1?'needs_review':'collected',verified:index%4===0,updatedAt:Date.now()-index*1000,template:'TPU',issue:index%4===1?{kind:index%8===1?'review':'unknown',message:'模拟核对问题',retryable:index%8===1,runId:'run-original'}:undefined}));self.revision++;};self.reset(1000);
self.detail=id=>{const row=self.rows.find(row=>row.id===id);return {...row,sourceTitle:'Original source '+id,source:{text:'Original product details iPhone 16\\nTPU transparent',urls:[],sku:['iPhone 16']},analysis:{template_name:'TPU',material_evidence:'透明 TPU 的来源说明',supported_models:[{name:'iPhone 16',evidence:'iPhone 16'}]},draft:{title:'Funda protectora para iPhone 16',description:'Descripción de prueba sin escritura real.'},reuse:{analysis:{status:'compatible',reason:'来源、图片与当前模型配置一致'},copy:{status:'invalidated',reason:'模板机型发生变化'},nextCalls:1},verificationDifferences:[{field:'images',message:'重开后图片数量与预期不一致'}]};};
self.request=async(action,payload={})=>{self.calls.push({action,payload});
 if(action==='state'){const q=payload.query||{},result=workbenchProductPage(self.disconnected?[]:self.rows,q),selected=new Set(payload.selectedIds||[]),selectionRows=self.disconnected?[]:self.rows.filter(row=>selected.has(row.id)),queryKey=JSON.stringify([self.account,q,[...selected].sort()]);const base={revision:self.revision,queryKey,settings:self.settings,modelCatalog:self.modelCatalog,readiness:self.readiness,connection:{erp:self.disconnected?{connected:false,accountId:'',shops:[]}:{connected:true,accountId:self.account,shops:self.shops||[{id:'shop-mx',name:'模拟改品店',site:'MX'}]},source:{connected:true}},currentRun:self.disconnected?null:structuredClone(self.run),verificationAttention:self.disconnected?self.verificationAttention:null};
  const response=payload.knownRevision===self.revision&&payload.knownQueryKey===queryKey?{...base,unchanged:true}:{...base,products:result.rows,counts:result.counts,pageInfo:{page:result.page,pageSize:result.pageSize,total:result.matches.length,pages:result.pages},runs:[structuredClone(self.run)],runPageInfo:{page:1,pageSize:20,total:1,pages:1},selection:{ids:selectionRows.map(row=>row.id),readyIds:selectionRows.filter(row=>row.status==='saved_verified'&&row.verified&&!row.pending).map(row=>row.id),pendingIds:[],issueIds:selectionRows.filter(row=>row.issue?.retryable).map(row=>row.id)}};
  self.payloads.push({count:self.rows.length,bytes:JSON.stringify(response).length,rows:response.products?.length||0,unchanged:response.unchanged===true});if(self.holdState)await new Promise(resolve=>self.pendingStates.push(resolve));return structuredClone(response);
 }
 if(action==='detail'){const result={...self.detail(payload.id),...(self.detailOverride||{})};if(self.holdDetail)await new Promise(resolve=>self.pendingDetails.push(resolve));return result;}
 if(action==='catalog')return {entries:[{name:'TPU'}]};
 if(action==='records'){
  const items=self.batchPages?.[payload.itemPage-1]||self.batchItems||[];
  const calls=self.run.workflow==='collect'&&payload.runId?[]:self.batchCalls||[{id:'call-safe',kind:'analysis',status:'completed',model:'fixture-model',receipt:{usage:{total_tokens:123}}}];
  return {run:payload.runId?structuredClone(self.run):null,items,itemPageInfo:self.batchPages?{page:payload.itemPage,pages:self.batchPages.length,total:self.batchPages.flat().length,pendingTotal:3}:null,events:self.batchEvents||Array.from({length:20},(_,i)=>payload.runId&&i===0?{at:Date.now(),stage:'任务操作',message:'retry'}:{at:Date.now(),stage:'save',message:'模拟步骤 '+((payload.page-1)*20+i)}),calls,callTotal:calls.length,pageInfo:{page:payload.page,pageSize:20,pages:5,total:100}};
 }
 if(action==='verifyCollectionBatch')return {results:[{collectionCheck:'missing'}]};
 if(action==='shortcutChoices')return {choices:[{kind:'title',title:'Funda verificada para iPhone 16',ref:{kind:'title',site:'MX',receipt:'saved-title'}}]};
 if(action==='previewPublish'){
  const shop=(self.shops||[{id:'shop-mx',name:'模拟改品店',site:'MX'}]).find(item=>item.id===payload.shop);
  if(!shop)throw new Error('Unknown shop ID');
  const result={token:'fixture-publish-token',shop:shop.nick||shop.name,site:shop.site,expiresAt:Date.now()+600000,products:self.rows.filter(row=>payload.ids.includes(row.id))};
  if(self.holdPreview)await new Promise(resolve=>self.releasePreview=resolve);
  return result;
 }
 if(action==='resumeVerification'){self.run.status='queued';self.run.waiting=null;self.revision++;}
 return {accepted:true};
};
self.mount=(view,collection)=>{self.runner?.destroy();self.runner=mountProductWorkbench(document.querySelector('#host'),{view,collection,request:self.request,modal:document.querySelector('#modal'),notify:message=>self.notifications.push(message)});};self.mount('workbench');self.ready=true;
</script>`;
const report={realShop:false,realAI:false,externalRequests:0,checks:[],benchmarks:[]};
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
try{
 const context=await browser.newContext({viewport:{width:1600,height:1100}});
 await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin!==origin){report.externalRequests++;return route.abort();}if(url.pathname==='/fixture.html')return route.fulfill({contentType:'text/html',body:fixture});const name=url.pathname.slice(1);if(!/^[a-z0-9-]+\.(?:js|css)$/.test(name))return route.fulfill({status:404});return route.fulfill({path:path.resolve('src',name)});});
 const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto(origin+'/fixture.html');await page.locator('[data-wb-row="row-0"]').waitFor();
 for(const count of [1000,5000,10000]){const started=performance.now();await page.evaluate(count=>{self.reset(count);return self.runner.refresh();},count);await page.locator('[data-wb-row="row-0"]').waitFor();assert.equal(await page.locator('[data-wb-row]').count(),20);assert.match(await page.locator('[data-wb=range]').textContent(),new RegExp('共 '+count+' 项'));const measured=await page.evaluate(()=>self.payloads.at(-1));assert.ok(measured.bytes<22000,JSON.stringify(measured));assert.equal(await page.evaluate(()=>self.calls.some(call=>['detail','records','catalog','probe','start'].includes(call.action))),false);report.benchmarks.push({count,updateMs:Math.round((performance.now()-started)*10)/10,...measured});}
 report.checks.push('1k/5k/10k use bounded 20-row summary payloads and render 20 rows without lazy data or paid actions');
 await page.evaluate(()=>{self.retainedRow=document.querySelector('[data-wb-row="row-0"]');return self.runner.refresh();});assert.equal(await page.evaluate(()=>self.payloads.at(-1).unchanged),true);assert.equal(await page.evaluate(()=>self.retainedRow===document.querySelector('[data-wb-row="row-0"]')),true);assert.ok(await page.evaluate(()=>self.calls.filter(call=>call.action==='state').at(-1).payload.knownQueryKey));
 report.checks.push('unchanged revision/query handshake omits lists and retains mounted rows');
 await page.evaluate(async()=>{
   const {createUiAppearance}=await import('./ui-appearance.js');
   self.appearance=createUiAppearance({root:document.documentElement,external:true});
 });
 for(const id of ['row-0','row-4'])await page.locator('[data-wb-select="'+id+'"]').check();
 const preserve=await page.evaluate(()=>{
   const before=self.calls.length;
   const selected=[...document.querySelectorAll('[data-wb-select]:checked')];
   self.appearance.sync({theme:'dark',density:'compact'});
   return {ids:selected.filter(n=>n.isConnected&&n.checked).map(n=>n.dataset.wbSelect),requests:self.calls.length-before};
 });
 assert.deepEqual(preserve,{ids:['row-0','row-4'],requests:0});
 await page.locator('[data-wb-select="row-4"]').uncheck();
 await page.evaluate(()=>self.appearance.sync({theme:'light',density:'standard'}));
 report.checks.push('theme and density changes retain both selected records without a business request');
 await page.locator('[data-wb-select="row-0"]').check();await page.locator('[data-wb-action=next]').click();await page.locator('[data-wb-row="row-20"]').waitFor();await page.locator('[data-wb-select="row-20"]').check();
 await page.locator('[data-wb-action=preview-publish]').click();await page.locator('[data-wb-publish-shop]').selectOption('shop-mx');await page.locator('[data-wb-action=load-publish]').click();
 await page.locator('[data-wb-confirm-text]').waitFor();
 assert.deepEqual(await page.evaluate(()=>self.calls.find(call=>call.action==='previewPublish').payload),{ids:['row-0','row-20'],shop:'shop-mx'});
 assert.equal(await page.locator('[data-wb-confirm-text]').getAttribute('placeholder'),'发布到 模拟改品店');
 await page.keyboard.press('Escape');
 report.checks.push('cross-page selection retains exact eligible IDs and publication still requires explicit confirmation');
 await page.locator('[data-wb-action=previous]').click();await page.locator('[data-wb-row="row-0"]').waitFor();await page.evaluate(()=>{self.holdState=true;void self.runner.refresh();});await page.waitForFunction(()=>self.pendingStates.length===1);await page.locator('[data-wb=search]').fill('Case 9999');await page.waitForTimeout(210);await page.evaluate(()=>{self.holdState=false;self.pendingStates.splice(0).forEach(resolve=>resolve());});await page.locator('[data-wb-row="row-9999"]').waitFor();assert.equal(await page.locator('[data-wb-row]').count(),1);assert.equal(await page.locator('[data-wb=search]').inputValue(),'Case 9999');
 report.checks.push('a deferred old query cannot overwrite a newer search or its input');
 await page.locator('[data-wb=search]').fill('');await page.locator('[data-wb-row="row-0"]').waitFor();await page.locator('[data-wb-row="row-0"] [data-wb-action=detail]').click();await page.locator('[data-wb-reuse]').waitFor();assert.equal(await page.locator('[data-wb-mismatches]').innerText(), '保存核验差异\n描述图片：重开后图片数量与预期不一致');assert.match(await page.locator('.wb-original-copy').innerText(),/Original product details/);assert.match(await page.locator('[data-wb-reuse]').innerText(),/预计调用 1 次/);await page.screenshot({path:'reports/workbench-flow-ui-detail.png',animations:'disabled'});await page.keyboard.press('Escape');
 await page.locator('[data-wb-row="row-0"] [data-wb-action=more-row]').click();
 await page.locator('[data-wb-row="row-0"] [data-wb-action=product-records]').click();await page.getByText('模拟步骤 0',{exact:true}).waitFor();await page.locator('[data-wb-action=records-next]').click();await page.getByText('模拟步骤 20',{exact:true}).waitFor();assert.equal(await page.locator('.wb-events li').count(),20);await page.keyboard.press('Escape');
 await page.locator('[data-wb-action=more-tools]').click();
 await page.locator('[data-wb-action=templates]').click();await page.locator('[data-wb-template-grid] strong').filter({hasText:'TPU'}).waitFor();await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>self.calls.filter(call=>call.action==='catalog').length),1);
 report.checks.push('detail, mismatch/provenance review, 20-event record pages and catalog load only when explicitly opened');
 await page.evaluate(()=>{self.run.note='执行标签的网址已变化，请核对任务后重试。';self.revision++;return self.runner.refresh();});
 await page.locator('[data-wb-action=run-detail]').click();
 await page.locator('dialog[open]').getByText('执行标签的网址已变化，请核对任务后重试。',{exact:true}).waitFor();
 await page.locator('[data-wb-section=logs] > summary').click();
 await page.locator('dialog[open]').getByText('已请求重新核对',{exact:true}).waitFor();
 await page.keyboard.press('Escape');
 await page.evaluate(()=>{delete self.run.note;self.revision++;return self.runner.refresh();});
 await page.evaluate(()=>{self.holdPreview=true;});await page.locator('[data-wb-action=preview-publish]').click();await page.locator('[data-wb-publish-shop]').selectOption('shop-mx');await page.locator('[data-wb-action=load-publish]').click();await page.waitForFunction(()=>typeof self.releasePreview==='function');await page.keyboard.press('Escape');await page.evaluate(()=>{self.holdPreview=false;self.releasePreview();});await page.waitForFunction(()=>document.querySelector('[data-wb-action=preview-publish]').disabled===false);assert.equal(await page.locator('dialog[open]').count(),0);
 report.checks.push('canceling an in-flight publication preview prevents a late confirmation from reopening');
 await page.evaluate(()=>{self.detailOverride={status:'needs_review',pending:{id:'save-unknown',kind:'save'},saveExpected:{title:'Saved title'}};});await page.locator('[data-wb-row="row-0"] [data-wb-action=detail]').click();await page.locator('[data-wb-action=detail-check-save]').click();await page.waitForFunction(()=>self.calls.some(call=>call.action==='checkSave'));assert.deepEqual(await page.evaluate(()=>self.calls.find(call=>call.action==='checkSave').payload),{id:'row-0'});assert.equal(await page.evaluate(()=>self.calls.some(call=>['saveDraft','start'].includes(call.action))),false);await page.keyboard.press('Escape');await page.evaluate(()=>{self.detailOverride=null;});
 report.checks.push('unknown save offers its exact readonly result check without triggering AI or another save');
 await page.evaluate(()=>{
   self.shops=[{id:'old-shop',name:'Original shop',site:'MX'},{id:'final-shop',name:'Release shop',site:'MX'}];
   self.detailOverride={status:'publish_failed',verified:{title:'Saved title'},finalShopId:'final-shop',version:7};
   self.revision++;return self.runner.refresh();
 });
 await page.locator('[data-wb-row="row-0"] [data-wb-action=detail]').click();
 await page.locator('[data-wb-action=detail-reverify-publish]').click();
 assert.equal(await page.locator('[data-wb-reverify-shop]').inputValue(),'final-shop');
 await page.locator('[data-wb-reverify-shop]').selectOption('old-shop');
 await page.locator('[data-wb-action=confirm-reverify]').click();
 await page.waitForFunction(()=>self.calls.some(call=>call.action==='reverifyPublish'));
 assert.deepEqual(await page.evaluate(()=>self.calls.find(call=>call.action==='reverifyPublish').payload),{id:'row-0',shop:'old-shop',version:7});
 assert.equal(await page.evaluate(()=>self.calls.some(call=>call.action==='confirmPublish')),false);
 await page.locator('dialog[open]').waitFor({state:'hidden'});
 await page.evaluate(()=>{
   self.detailOverride={status:'needs_review',pending:{id:'prep-save',kind:'save'},publishPreparation:{phase:'save',shop:'Release shop',shopId:'final-shop',expected:{images:['https://fixture.test/photo.png']}}};
 });
 await page.locator('[data-wb-row="row-0"] [data-wb-action=detail]').click();
 await page.getByText('核验发布店铺保存结果',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-wb-action=detail-check-publish]').count(),0);
 assert.equal(await page.locator('[data-wb-action=ack-erp]').count(),1);
 assert.match(await page.locator('dialog[open]').innerText(),/发布准备核对店铺：Release shop/);
 await page.keyboard.press('Escape');
 await page.evaluate(()=>{self.detailOverride=null;self.shops=null;self.revision++;return self.runner.refresh();});
 report.checks.push('failure re-verification binds the chosen store and version, and cross-store recovery exposes save readback rather than publishing');
 const create=page.locator('dialog[data-wb=create]');
 const openCreate=async()=>{await page.locator('[data-wb-action=new-collection]').click();await create.waitFor();};
 const cancelCreate=async()=>{await create.locator('[data-wb-action=close-create]').first().click();await create.waitFor({state:'hidden'});};
 await openCreate();
 assert.equal(await create.locator('[data-wb=auto-edit]').isChecked(),false);
 await create.locator('[data-wb=auto-edit]').check();
 assert.equal(await create.locator('[data-wb=shop]').inputValue(),'shop-mx');
 await page.locator('[name=quantity]').fill('7');await page.evaluate(()=>{self.holdState=true;void self.runner.refresh();});await page.waitForFunction(()=>self.pendingStates.length===1);const startBox=await page.locator('[data-wb=start]').boundingBox();await page.mouse.move(startBox.x+startBox.width/2,startBox.y+startBox.height/2);await page.mouse.down();await page.evaluate(()=>{self.revision++;self.holdState=false;self.pendingStates.splice(0).forEach(resolve=>resolve());});await page.mouse.up();await page.waitForFunction(()=>self.calls.filter(call=>call.action==='start').length===1);assert.equal(await page.locator('[name=quantity]').inputValue(),'7');
 await create.waitFor({state:'hidden'});
 assert.deepEqual(await page.evaluate(()=>self.calls.filter(call=>call.action==='start').map(call=>call.payload)),[{workflow:'collect_edit',quantity:7,urls:[],temporaryShop:'shop-mx'}]);
 report.checks.push('paged state arrival between pointer down/up preserves the adjacent submit and dispatches once');
 const cardActions=page.locator('[data-wb="current-task"] .wb-task-actions button');
 const taskDialog=page.locator('dialog[open]');
 const more=taskDialog.locator('.wb-task-more > summary');
 const primary=taskDialog.locator('.wb-task-detail-actions > .primary');
 await page.evaluate(()=>{self.run.status='waiting_verification';self.run.stage='等待采集结果';self.run.stageKey='collect';self.run.waiting={site:'SHEIN',url:'https://www.shein.com.mx/risk/challenge',sourceId:'900001',phase:'collect_result',startedAt:Date.now()-12000};self.revision++;return self.runner.refresh();});
 await page.getByText('等待你完成安全验证',{exact:true}).waitFor();
 assert.match(await page.locator('.wb-progress-counts').first().innerText(),/目标 50\s+已选 50\s+已尝试 18 件/);
 assert.match(await page.locator('.wb-progress-counts').first().innerText(),/成功 15/);
 assert.deepEqual(await cardActions.allTextContents(),['去验证','任务详情']);
 await page.screenshot({path:'reports/workbench-flow-ui-waiting.png',animations:'disabled'});
 await page.locator('[data-wb-action=open-verification]').click();
 await page.waitForFunction(()=>self.calls.some(call=>call.action==='openVerification'));
 await page.locator('[data-wb-action=run-detail]').click();
 assert.equal(await primary.textContent(),'去验证');
 await more.click();
 await taskDialog.getByRole('button',{name:'停止任务',exact:true}).waitFor();
 await taskDialog.locator('[data-wb-action=resume-verification]').click();
 await page.waitForFunction(()=>self.calls.some(call=>call.action==='resumeVerification'));
 assert.deepEqual(await page.evaluate(()=>self.calls.find(call=>call.action==='resumeVerification').payload),{runId:'run-original'});
 await taskDialog.getByRole('button',{name:'暂停',exact:true}).waitFor();
 await page.keyboard.press('Escape');
 report.checks.push('manual validation buttons bind exact task, and processed/success/review/skipped counters remain distinct');
 await page.evaluate(()=>{self.run.status='finished';self.revision++;return self.runner.refresh();});await page.locator('[data-wb-select="row-1"]').check();await page.locator('[data-wb-action=retry-selected]').click();await page.getByRole('button',{name:'重试问题商品',exact:true}).click();await page.waitForFunction(()=>self.calls.some(call=>call.action==='retryIssues'));assert.deepEqual(await page.evaluate(()=>self.calls.find(call=>call.action==='retryIssues').payload),{runId:'run-original',ids:['row-1']});
 report.checks.push('selected issue recovery sends only the eligible issue IDs and its original task, retaining successful selections');
 await page.evaluate(()=>{
   const now=Date.now();
   Object.assign(self.run,{workflow:'collect',status:'blocked',quantity:2,remaining:0,collectionQuota:{target:2,success:1,shortfall:1,active:0,unknown:1,claim:0,available:0,failed:0},collectionActions:{verify:1,claim:0,retry:0}});
   self.batchItems=[{id:'row-1',sid:'900001',title:'Título muy largo '.repeat(70),outcome:'review',collectionPending:true,collectionSlot:'unknown',collectionStartedAt:now-360000,collectionQueryCount:4}];
   self.batchEvents=Array.from({length:4},(_,i)=>({productId:'row-1',at:now-i*30000,stage:'入箱结果核验',message:'尚未在当前账号确认入箱。'}));
   self.revision++;return self.runner.refresh();
 });
 await page.locator('[data-wb-action=verify-run-collection]').click();
 await page.waitForFunction(()=>self.calls.some(call=>call.action==='verifyCollectionBatch'));
 assert.equal(await page.locator('[data-wb-action=retry-run-issues]').count(),0);
 await page.locator('[data-wb-action=run-detail]').click();
 await page.getByText('自动核验已结束，结果仍未确认 · 已查 4 次',{exact:true}).waitFor();
 assert.equal(await taskDialog.locator('.wb-task-pending > .wb-batch-items').count(),1);
 assert.equal(await taskDialog.locator('[data-wb-section][open]').count(),0);
 assert.equal(await taskDialog.locator('[data-wb-section=ai]').count(),0);
 await taskDialog.locator('[data-wb-section=logs] > summary').click();
 assert.equal(await page.locator('dialog .wb-events > li').count(),1);
 await page.locator('dialog .wb-batch-title summary').click();
 assert.match(await page.locator('dialog .wb-batch-title[open] p').textContent(),/Título muy largo/);
 await taskDialog.getByRole('button',{name:'核验这件',exact:true}).click();
 await page.waitForFunction(()=>self.calls.some(call=>call.action==='verifyCollection'));
 assert.deepEqual(await page.evaluate(()=>self.calls.find(call=>call.action==='verifyCollection').payload),{id:'row-1',runId:'run-original'});
 await taskDialog.locator('[data-wb-section=logs][open]').waitFor();
 await page.keyboard.press('Escape');
 await page.evaluate(()=>{
   Object.assign(self.run,{status:'stopped',collectionQuota:{target:10,success:6,shortfall:4,active:0,unknown:1,claim:1,available:2,failed:1},
     collectionActions:{verify:1,claim:1,retry:1}});
   self.batchPages=[[
     {...self.batchItems[0],title:'Funda transparente para iPhone 16 Pro'},
     {id:'row-2',sid:'900002',title:'Funda mate para iPhone 15',outcome:'review',collectionSlot:'failed',retryable:true},
     {id:'row-3',sid:'900003',title:'Funda delgada para iPhone 16',outcome:'review',collectionSlot:'claim'},
     {id:'row-4',sid:'900004',title:'Already collected case',outcome:'success'},
   ],[{id:'row-5',sid:'900005',title:'Processed on page two',outcome:'skip'}]];
   self.revision++;return self.runner.refresh();
 });
 assert.deepEqual(await cardActions.allTextContents(),['核验入箱','任务详情']);
 await page.locator('[data-wb-action=run-detail]').click();
 assert.equal(await primary.textContent(),'核验入箱');
 await page.screenshot({path:'reports/workbench-task-detail.png',animations:'disabled'});
 await page.setViewportSize({width:390,height:520});
 assert.equal(await taskDialog.evaluate(node=>node.scrollWidth<=node.clientWidth+1),true);
 await more.click();
 const mobileMenu=await taskDialog.locator('.wb-task-more ul').boundingBox(),mobileDialog=await taskDialog.boundingBox();
 assert.ok(mobileMenu.x>=mobileDialog.x&&mobileMenu.x+mobileMenu.width<=mobileDialog.x+mobileDialog.width);
 await page.keyboard.press('Escape');
 assert.equal(await taskDialog.locator('.wb-task-more[open]').count(),0);
 await page.setViewportSize({width:1600,height:1100});
 assert.equal(await taskDialog.getByRole('button',{name:'继续认领',exact:true}).isVisible(),false);
 assert.equal(await taskDialog.getByText('Already collected case',{exact:true}).isVisible(),false);
 await taskDialog.locator('[data-wb-section=processed] > summary').click();
 await taskDialog.getByText('Already collected case',{exact:true}).waitFor();
 await taskDialog.getByRole('button',{name:'下一页商品',exact:true}).click();
 await taskDialog.getByText('Processed on page two',{exact:true}).waitFor();
 await taskDialog.getByText('本页无待处理事项。',{exact:true}).waitFor();
 await taskDialog.getByRole('button',{name:'上一页商品',exact:true}).click();
 await taskDialog.getByText('Already collected case',{exact:true}).waitFor();
 await more.click();
 assert.deepEqual(await taskDialog.locator('.wb-task-more button').allTextContents(),['继续补采','继续认领','重试问题商品']);
 await page.keyboard.press('Escape');
 assert.equal(await taskDialog.locator('.wb-task-more[open]').count(),0);
 await more.click();
 const recordsBeforeResume=await page.evaluate(()=>self.calls.filter(call=>call.action==='records').length);
 await taskDialog.getByRole('button',{name:'继续补采',exact:true}).click();
 await page.waitForFunction(count=>self.calls.filter(call=>call.action==='records').length>count,recordsBeforeResume);
 assert.deepEqual(await page.evaluate(()=>self.calls.find(call=>call.action==='control').payload),{runId:'run-original',command:'resume'});
 const recordsBeforeClaim=await page.evaluate(()=>self.calls.filter(call=>call.action==='records').length);
 await more.click();
 await taskDialog.getByRole('button',{name:'继续认领',exact:true}).click();
 await page.waitForFunction(count=>self.calls.filter(call=>call.action==='records').length>count,recordsBeforeClaim);
 assert.deepEqual(await page.evaluate(()=>self.calls.filter(call=>call.action==='retryIssues').at(-1).payload),{runId:'run-original',claim:true});
 await taskDialog.getByRole('button',{name:'重试这件',exact:true}).click();
 await taskDialog.getByRole('button',{name:'重试问题商品',exact:true}).click();
 await page.waitForFunction(()=>self.calls.filter(call=>call.action==='retryIssues').length===3);
 assert.deepEqual(await page.evaluate(()=>self.calls.filter(call=>call.action==='retryIssues').at(-1).payload),{runId:'run-original',ids:['row-2']});
 await page.locator('[data-wb-action=run-detail]').click();
 await more.click();
 await taskDialog.getByRole('button',{name:'重试问题商品',exact:true}).click();
 await taskDialog.getByRole('button',{name:'重试问题商品',exact:true}).click();
 await page.waitForFunction(()=>self.calls.filter(call=>call.action==='retryIssues').length===4);
 assert.deepEqual(await page.evaluate(()=>self.calls.filter(call=>call.action==='retryIssues').at(-1).payload),{runId:'run-original'});
 const cardStates=[
   [{status:'running',waiting:null},['暂停','任务详情']],
   [{status:'running',waiting:{automatic:true,site:'SHEIN'}},['去验证','任务详情']],
   [{status:'pausing',waiting:null},['任务详情']],
   [{status:'paused'},['继续','任务详情']],
   [{status:'stopped',collectionActions:{verify:0},collectionQuota:{available:2,shortfall:2}},['继续','任务详情']],
   [{status:'finished',collectionActions:{verify:0},collectionQuota:{available:0,shortfall:0}},['任务详情']]
 ];
 for(const [state,labels] of cardStates){
   await page.evaluate(state=>{Object.assign(self.run,state);self.revision++;return self.runner.refresh();},state);
   assert.deepEqual(await cardActions.allTextContents(),labels);
 }
 await page.evaluate(()=>{self.batchPages=null;self.batchItems=[{id:'row-4',sid:'900004',title:'Collected case',outcome:'success'}];});
 await page.locator('[data-wb-action=run-detail]').click();
 await taskDialog.getByText('本批无待处理事项。',{exact:true}).waitFor();
 assert.equal(await primary.count(),0);
 assert.equal(await more.count(),0);
 await taskDialog.getByRole('button',{name:'关闭弹窗',exact:true}).click();
 await page.evaluate(()=>{
   Object.assign(self.run,{status:'blocked',collectionActions:{verify:0,claim:1},collectionQuota:{shortfall:1,claim:1,available:0}});
   self.batchItems=[{id:'row-3',sid:'900003',title:'Pending claim case',outcome:'review',collectionSlot:'claim'}];
   self.revision++;return self.runner.refresh();
 });
 await page.locator('[data-wb-action=run-detail]').click();
 await taskDialog.getByText('已在公用采集箱',{exact:true}).waitFor();
 assert.equal(await primary.textContent(),'继续认领');
 await page.keyboard.press('Escape');
 await page.evaluate(()=>{
   Object.assign(self.run,{workflow:'edit',status:'finished',collectionQuota:null,collectionActions:{retry:0}});
   self.batchItems=[{id:'row-1',sid:'900001',title:'Review case',outcome:'review'}];
   self.batchCalls=[{kind:'analysis',status:'unknown',diagnostic:{stage:'STAGE_RECEIVE_RESPONSE',httpStatus:504}}];
   self.revision++;return self.runner.refresh();
 });
 await page.locator('[data-wb-action=run-detail]').click();
 assert.equal(await taskDialog.getByText(/HTTP 504/).isVisible(),false);
 await taskDialog.locator('[data-wb-section=ai] > summary').click();
 await taskDialog.getByText('接收响应阶段 · HTTP 504',{exact:true}).waitFor();
 await page.keyboard.press('Escape');
 await page.evaluate(()=>{
   Object.assign(self.run,{workflow:'probe',status:'blocked',pending:{kind:'ai',id:'fixture-pending-ai'}});
   self.revision++;return self.runner.refresh();
 });
 assert.deepEqual(await cardActions.allTextContents(),['任务详情']);
 await page.locator('[data-wb-action=run-detail]').click();
 await taskDialog.getByRole('button',{name:'核对 AI 请求',exact:true}).click();
 await taskDialog.getByRole('button',{name:'我已核对服务记录',exact:true}).click();
 await page.waitForFunction(()=>self.calls.some(call=>call.action==='acknowledge'));
 assert.deepEqual(await page.evaluate(()=>self.calls.find(call=>call.action==='acknowledge').payload),{runId:'run-original',pendingId:'fixture-pending-ai'});
 await page.evaluate(()=>{delete self.run.pending;self.revision++;return self.runner.refresh();});
 report.checks.push('task details prioritize pending items, keep secondary operations and records collapsed, preserve pagination, and bind targeted retry to its original item');
 await openCreate();
 await create.locator('[data-wb=auto-edit]').uncheck();
 assert.equal(await page.locator('[name=shop]').isVisible(),false);
 assert.equal(await create.locator('[data-wb=shop]').isDisabled(),true);
 assert.match(await create.locator('[data-wb=mode-help]').innerText(),/本次不调用 AI/);
 await create.locator('[data-wb=auto-edit]').check();
 assert.equal(await create.locator('[data-wb=shop]').isVisible(),true);
 await cancelCreate();
 await page.evaluate(()=>{delete self.run.collectionQuota;delete self.run.collectionActions;self.run.workflow='collect_edit';self.run.status='finished';self.revision++;return self.runner.refresh();});
 report.checks.push('full collection quota offers only readback, shows expired automatic checks and retains collapsible item titles and audit events');
 await page.evaluate(()=>{self.holdDetail=true;});await page.locator('[data-wb-row="row-0"] [data-wb-action=detail]').click();await page.waitForFunction(()=>self.pendingDetails.length===1);await page.evaluate(()=>{self.account='other-fixture-account';self.revision++;return self.runner.refresh();});await page.evaluate(()=>{self.holdDetail=false;self.pendingDetails.splice(0).forEach(resolve=>resolve());});assert.equal(await page.locator('dialog[open]').count(),0);
 report.checks.push('a deferred old-account detail response cannot reopen its modal');
 const refreshFrom=await page.evaluate(()=>{self.holdState=true;void self.runner.refresh();return self.calls.length;});
 await page.waitForFunction(()=>self.pendingStates.length===1);await page.locator('[data-wb=stats] [data-wb-action=refresh]').click();await page.evaluate(()=>{self.holdState=false;self.pendingStates.splice(0).forEach(resolve=>resolve());});await page.waitForFunction(from=>self.calls.slice(from).some(call=>call.action==='state'&&call.payload.refreshConnection===true),refreshFrom);
 report.checks.push('an explicit connection refresh is retained even when an ordinary state read is already pending');
 for(const viewport of [{width:1100,height:900},{width:700,height:650},{width:390,height:844}]){await page.setViewportSize(viewport);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);await page.locator('[data-wb-row="row-0"] [data-wb-action=detail]').click();await page.locator('[data-wb-detail-form]').waitFor();assert.equal(await page.locator('[data-wb-action=save-detail]').isVisible(),true);assert.equal(await page.locator('dialog[open]').evaluate(node=>node.scrollWidth<=node.clientWidth+1),true);await page.keyboard.press('Escape');}
 report.checks.push('wide/tablet/mobile summary, stage panel and comparison drawer stay contained with usable footer');assert.deepEqual(errors,[]);assert.equal(report.externalRequests,0);
 await page.evaluate(()=>{self.disconnected=true;self.verificationAttention={runId:'redacted-waiting-run',site:'妙手',phase:'save',canOpen:true,canContinue:true};self.revision++;return self.runner.refresh();});await page.getByText('当前任务等待登录或安全验证',{exact:true}).waitFor();assert.equal(await page.locator('[data-wb-row]').count(),0);const attentionText=await page.locator('[data-wb=verification-attention]').innerText();assert.equal(/Case|900001|fixture-account|模拟改品店/.test(attentionText),false);await page.locator('[data-wb=verification-attention] [data-wb-action=open-verification]').click();assert.deepEqual(await page.evaluate(()=>self.calls.filter(call=>call.action==='openVerification').at(-1).payload),{runId:'redacted-waiting-run'});
 report.checks.push('disconnected ERP still exposes redacted verification recovery while account products remain hidden');assert.deepEqual(errors,[]);
 await page.evaluate(()=>{
   self.disconnected=false;self.settings.modelsMode='auto';self.settings.latestModels=[];self.settings.modelsReferenceUrl='';self.settings.modelsReviewedOn='';
   self.modelCatalog={version:1,sources:[{id:'apple',name:'Apple',url:'https://support.apple.com/en-us/108044',checkedAt:Date.now(),models:['iPhone 18 Pro','iPhone 17 Pro','iPhone 16']}]};
   self.shops=[{id:'id-a',name:'Platform A',nick:'SY-71',site:'MX'},{id:'id-b',name:'Platform B',nick:'SY-72',site:'MX'}];self.revision++;return self.runner.refresh();
 });
 await openCreate();
 await page.locator('[name=shop]').selectOption('id-b');
 assert.equal(await page.locator('[name=shop]').locator('option:checked').textContent(),'SY-72 · MX');
 await cancelCreate();
 await page.evaluate(()=>{const marker=document.createElement('div');marker.className='shell embedded';marker.hidden=true;document.body.append(marker);});
 await page.locator('[data-wb-action=settings]').click();
 const settingsBox=await page.locator('dialog[open]').boundingBox();assert.ok(settingsBox.y>=64&&settingsBox.y+settingsBox.height<=844);
 assert.equal(await page.locator('[name=modelsMode]').inputValue(),'auto');
 assert.equal(await page.locator('[name=latestModels]').isVisible(),false);
 assert.equal(await page.locator('[name=latestModels]').isDisabled(),true);
 await page.locator('summary').filter({hasText:'查看机型与核对来源'}).click();
 await page.getByText(/已核对 3 个/).first().waitFor();
 await page.locator('[name=modelsMode]').selectOption('manual');
 assert.equal(await page.locator('[name=latestModels]').isVisible(),true);
 await page.locator('[name=latestModels]').fill('iPhone 17 Pro');
 assert.equal(await page.locator('[name=modelsReferenceUrl], [name=modelsReviewedOn]').count(),0);
 await page.locator('[name=modelsMode]').selectOption('auto');
 await page.locator('[name=temporaryShop]').selectOption('id-b');
 await page.locator('[data-wb-action=refresh-models]').click();
 await page.waitForFunction(()=>self.calls.some(call=>call.action==='refreshModels'));
 await page.locator('[data-wb-action=refresh-models]:enabled').waitFor();
 assert.equal(await page.locator('[name=temporaryShop]').inputValue(),'id-b');
 assert.equal(await page.locator('[name=latestModels]').inputValue(),'iPhone 17 Pro');
 const before=await page.evaluate(()=>self.calls.filter(call=>call.action==='start'||call.action==='probe').length);
 await page.locator('[data-wb-action=save-settings]').click();
 await page.waitForFunction(()=>self.calls.some(call=>call.action==='settings'&&call.payload.settings.modelsMode==='auto'));
 const saved=await page.evaluate(()=>self.calls.filter(call=>call.action==='settings').at(-1).payload.settings);
 assert.equal(saved.temporaryShop,'id-b');assert.deepEqual(saved.latestModels,['iPhone 17 Pro']);
 assert.equal(await page.evaluate(()=>self.calls.filter(call=>call.action==='start'||call.action==='probe').length),before);
 report.checks.push('automatic official catalogue hides manual fields, preserves overrides and saves actual nickname-selected shop ID without starting paid work');
 await page.locator('dialog[open]').waitFor({state:'hidden'});
 await page.evaluate(()=>{
   const item={id:'777001',sid:'888001',accountId:self.account,site:'MX',shopId:'id-b',sourceUrl:'https://www.shein.com.mx/p-p-888001.html'};
   const selection={items:[item],ready:true,accountId:self.account,source:'tiktok'};
   self.modelCatalog=null;self.readiness={providerReady:true,capabilityReady:false};
   self.mount('workbench',{source:'tiktok',sources:{tiktok:'TikTok 采集箱',store:'店铺产品'},mount(host,_change,select){
     const edit=document.createElement('button');edit.type='button';edit.textContent='勾选改品';
     edit.addEventListener('click',()=>select(selection));host.append(edit);
     const button=document.createElement('button');button.textContent='复用快捷结果';button.type='button';
     button.addEventListener('click',()=>select(selection,{reuseShortcuts:true}));host.append(button);
     return {getSelection:()=>selection,selectSource:()=>true,destroy:()=>{button.remove();edit.remove();},refresh:async()=>{}};
   }});
 });
 await page.locator('[data-wb-action=settings]:enabled').waitFor();
 await page.getByRole('button',{name:'勾选改品',exact:true}).click();
 await create.locator('[data-wb=edit-review]').waitFor();
 assert.match(await create.locator('[data-wb=edit-review]').innerText(),/已选 1 件[\s\S]*实际处理 1 件/);
 await page.locator('[name=shop]').selectOption('id-b');
 await page.locator('[data-wb=start]:enabled').waitFor();
 await cancelCreate();
 assert.equal(await page.evaluate(()=>self.calls.filter(call=>call.action==='start'||call.action==='probe').length),before);
 report.checks.push('configured AI allows edit start without a capability test or model catalogue');
 await page.getByRole('button',{name:'复用快捷结果',exact:true}).click();
 await page.locator('[data-wb-shortcut-ref]').waitFor();
 assert.equal(await page.locator('[data-wb-shortcut-shop]').inputValue(),'id-b');
 await page.locator('[data-wb-shortcut-ref]').check();
 await page.getByRole('button',{name:'开始完整改品',exact:true}).click();
 await page.waitForFunction(()=>self.calls.some(call=>call.action==='start'&&call.payload.shortcutRefs));
 const promotion=await page.evaluate(()=>self.calls.find(call=>call.action==='start'&&call.payload.shortcutRefs).payload);
 assert.equal(promotion.workflow,'edit');assert.equal(promotion.quantity,1);assert.equal(promotion.temporaryShop,'id-b');
 assert.equal(promotion.nativeItems[0].id,'777001');
 assert.deepEqual(promotion.shortcutRefs,[{kind:'title',site:'MX',receipt:'saved-title'}]);
 assert.equal(await page.evaluate(()=>self.calls.some(call=>call.action==='confirmPublish')),false);
 report.checks.push('shortcut promotion submits only selected receipt references, native identity and actual shop to complete edit');
 await taskDialog.waitFor({state:'hidden'});
 const card=page.locator('[data-wb=current-task]');
 const cardState=card.locator('.wb-current-title .wb-state');
 const dialogState=taskDialog.locator('.wb-task-dialog-state .wb-state');
 const callStart=await page.evaluate(()=>{
   const start=self.calls.length,now=Date.now();
   // Old runs can still carry the previous release's "ended" note after an upgrade.
   self.run={id:'late-inbox',accountId:self.account,workflow:'collect',status:'incomplete',quantity:1,remaining:0,
     collectionClosed:true,collectionAwaitingSince:now,updatedAt:now,progress:{processed:1,succeeded:0},
     collectionQuota:{target:1,success:0,shortfall:1,active:0,allocating:1,unknown:0,claim:0,available:0,failed:0},
     collectionActions:{verify:0,claim:0,retry:0},note:'已结束，已确认入箱 0 / 1 件。1 件由后台继续核验。'};
   self.batchItems=[{id:'late-row',sid:'900017',title:'Funda de TPU',collectionPending:true,collectionSlot:'allocating',
     awaitingAllocation:true,clickReadback:true,collectionCheck:'allocation_pending'}];
   self.batchEvents=[];self.revision++;
   return self.runner.refresh().then(()=>start);
 });
 assert.equal(await cardState.innerText(),'等待入箱核验');
 assert.match(await card.locator('.wb-progress-counts').innerText(),/0\s*\/\s*1[\s\S]*核验中\s*1/);
 assert.doesNotMatch(await card.innerText(),/已结束|未达目标/);
 assert.deepEqual(await cardActions.allTextContents(),['任务详情']);
 await card.locator('[data-wb-action=run-detail]').click();
 assert.equal(await dialogState.innerText(),'等待入箱核验');
 assert.doesNotMatch(await taskDialog.innerText(),/已结束|未达目标/);
 assert.equal(await taskDialog.locator('.wb-task-pending button').count(),0);
 assert.equal(await primary.count(),0);
 const pendingState=await dialogState.elementHandle();
 await page.evaluate(()=>self.appearance.sync({theme:'dark',density:'compact'}));
 assert.equal(await pendingState.evaluate(node=>node.isConnected&&!!node.closest('dialog[open]')),true);
 assert.equal(await dialogState.innerText(),'等待入箱核验');
 assert.equal(await taskDialog.evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(23, 36, 58)');
 await page.evaluate(()=>{
   Object.assign(self.run,{status:'finished',updatedAt:Date.now(),progress:{processed:1,succeeded:1},note:'已确认入箱 1 / 1 件。'});
   delete self.run.collectionAwaitingSince;
   Object.assign(self.run.collectionQuota,{success:1,shortfall:0,allocating:0});
   self.batchItems=[{id:'late-row',sid:'900017',title:'Funda de TPU',outcome:'success',collectionSlot:'success',collectionCheck:'tiktok_pending',erpId:'700017'}];
   self.revision++;return self.runner.refresh();
 });
 await dialogState.filter({hasText:'采集完成'}).waitFor({timeout:6000});
 assert.equal(await cardState.innerText(),'采集完成');
 assert.match(await card.locator('.wb-progress-counts').innerText(),/1\s*\/\s*1/);
 assert.equal(await taskDialog.locator('.wb-task-pending').count(),0);
 await taskDialog.locator('[data-wb-section=processed] > summary').click();
 await taskDialog.getByText(/妙手 ID 700017/).waitFor();
 await page.keyboard.press('Escape');
 const inboxCalls=await page.evaluate(from=>self.calls.slice(from),callStart);
 assert.ok(inboxCalls.filter(call=>call.action==='records').length>=2);
 assert.ok(inboxCalls.every(({action,payload})=>action==='state'||action==='records'&&payload.runId==='late-inbox'));
 report.checks.push('a late inbox receipt updates the same open task and card from 0/1 to 1/1 using only state and record reads');
 await page.evaluate(()=>{
   Object.assign(self.run,{status:'incomplete',collectionAwaitingSince:Date.now()-360000,note:'',progress:{processed:1,succeeded:0}});
   Object.assign(self.run.collectionQuota,{success:0,shortfall:1,allocating:1});
   self.revision++;self.mount('workbench-tasks');
 });
 const historyState=page.locator('.wb-runs-table tbody tr td:nth-child(2)');
 await historyState.waitFor();
 assert.equal(await historyState.innerText(),'待核对');
 assert.equal(await cardState.innerText(),'待核对');
 for(const [status,quota,label] of [
   ['incomplete',{allocating:1},'等待入箱核验'],
   ['stopped',{allocating:1},'已停止'],
   ['incomplete',{allocating:0,unknown:1},'待核对'],
   ['incomplete',{allocating:0,unknown:0,failed:1,available:1},null]
 ]){
   await page.evaluate(({status,quota})=>{
     self.run.status=status;delete self.run.collectionAwaitingSince;Object.assign(self.run.collectionQuota,quota);
     self.revision++;return self.runner.refresh();
   },{status,quota});
   const title=await cardState.innerText();
   assert.equal(await historyState.innerText(),title);
   if(label)assert.equal(title,label);
   else assert.doesNotMatch(title,/等待入箱核验|待核对|采集完成/);
 }
 assert.deepEqual(errors,[]);
 assert.equal(report.externalRequests,0);
 report.checks.push('task history distinguishes pending allocation, long waits, stopped runs, unresolved submission and actual shortfall');
report.passed=true;
}catch(error){report.failure=error.stack;throw error;}finally{await browser.close();await fs.mkdir('reports',{recursive:true});await fs.writeFile('reports/workbench-flow-ui-smoke.json',JSON.stringify(report,null,2));}
console.log(JSON.stringify(report));
