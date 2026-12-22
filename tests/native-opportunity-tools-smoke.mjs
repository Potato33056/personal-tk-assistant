import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4399';
const source=await fs.readFile(path.resolve(process.env.TK_AURORA_SOURCE_DIR||'../tk-aurora-analysis','project/common/chanceUtil__chance__dqPZU.js'),'utf8');
const fixture=`<!doctype html><meta charset="utf-8"><main></main><aside></aside><script type="module">
self.mod=await import('/native-opportunity-tools.js');self.ready=true;
self.makeFixture=({count=21,keyword=false,hot=false,hold=false,precision=false,allRepeat=false}={})=>{
 document.querySelector('main').innerHTML='<div id="GEC-main" class="core-tabs-content"><div class="core-tabs-header-title core-tabs-header-title-active">'+(hot?'Popular products':'Keywords')+'</div><table><tbody><tr><td>alpha beta</td><td><button type="button" class="core-btn core-btn-primary" id="native-entry">Match product</button></td></tr></tbody></table></div>';
 document.querySelector('aside').innerHTML='';self.clock=0;self.log=[];self.paid=0;self.marked=false;self.stopped=false;self.onWait=null;
 self.wait=async ms=>{self.clock+=ms;await self.onWait?.(ms);};
 self.watch=async(fn,timeout=30000)=>{const limit=self.clock+timeout;for(;;){const value=fn();if(Array.isArray(value)?value.length:value)return value;if(self.clock>=limit)return null;await self.wait(100);}};
 const open=()=>{const drawer=document.createElement('div');drawer.className='core-drawer';drawer.innerHTML='<button type="button" class="core-drawer-close-icon">X</button><form><input></form><table class="core-table"><tbody></tbody></table><div class="core-drawer-footer"><button type="button" class="core-btn core-btn-primary">Next</button><button type="button" class="core-switch core-switch-checked">Switch</button></div>';
 const rows=()=>{drawer.querySelector('tbody').innerHTML=Array.from({length:count},(_,index)=>'<tr><td><div class="core-checkbox"><input type="checkbox"></div></td><td><img src="${origin}/image/'+index+'.png"><div class="gs-table-cell-describe"><span class="arco-typography">Candidate '+index+'</span></div><div class="core-table-cell"><div class="ProseMirror" contenteditable="true">'+(allRepeat?' safe safe ':'base words')+'</div>'+(keyword?'<button type="button" class="searchTagSelect">'+(allRepeat?'safe':'words')+'</button><button type="button" class="searchTag">safe</button><button type="button" class="searchTag">Brand</button>':'')+'</div></td></tr>').join('');
  drawer.querySelectorAll('.core-checkbox').forEach((node,index)=>node.onclick=()=>self.log.push('select:'+index));drawer.querySelectorAll('[class^=searchTag]').forEach(node=>node.onclick=()=>self.log.push('tag:'+node.textContent));};
 rows();drawer.querySelector('input').addEventListener('keyup',event=>{if(event.key==='Enter'){self.log.push('search:'+event.target.value);if(precision&&event.target.value==='alpha beta')drawer.querySelector('tbody').innerHTML='';else if(!drawer.querySelector('tr'))rows();}});
 drawer.querySelector('.core-drawer-close-icon').onclick=()=>{self.log.push('close');drawer.remove();};drawer.querySelector('.core-switch').onclick=event=>{self.log.push('switch');event.currentTarget.classList.remove('core-switch-checked');};
 const action=drawer.querySelector('.core-drawer-footer .core-btn');action.onclick=()=>{if(action.textContent==='Next'){self.log.push('next');action.textContent='Submit';}else{self.log.push('submit');if(self.requireMark&&!self.marked)throw Error('missing durable claim');if(!hold)drawer.remove();}};
 document.querySelector('main').append(drawer);};document.querySelector('#native-entry').onclick=()=>{self.log.push('open');open();};
};
self.runOwn=async(config={},extra={},onlyTarget)=>{self.requireMark=true;return self.mod.runNativeOpportunity({onlyTarget,config:{...self.mod.NATIVE_OPPORTUNITY_DEFAULTS,count:1,...config}},
 {document,wait:self.wait,now:()=>self.clock,shouldStop:()=>self.stopped,begin:async()=>({token:'typed-run'}),assertCurrent:async()=>{},
 markPending:async()=>{self.marked=true;self.log.push('mark');return {operationId:'actual-claim',kind:'submit'};},reportResult:async options=>({status:options.status,pending:options.status==='pending'?{operationId:'actual-claim',kind:'submit'}:null}),finish:async()=>{},
 detectBannedWords:async()=>{self.paid++;return {bans:['Brand']};},...extra});};
self.sourceFactory=(source,config={})=>{for(const name of new Set(source.match(/\\ba\\d*_[a-z0-9]+\\b/g)))self[name]=()=>'';const exports={},settings={...self.mod.NATIVE_OPPORTUNITY_DEFAULTS,count:1,...config};
 const methods={sleep:self.wait,watchDoms:self.watch,uniqueArray:values=>[...new Set(values)],uniqueArrayByKey:(values,key)=>[...new Map(values.map(value=>[value[key],value])).values()],
 getErrorDOMs:root=>[...root.querySelectorAll('p[class^=FormErrorTips],p[class^=sc-],p.hoynti')],taskStop:()=>self.isJgStop=true,dispatchReactInputChangeEvent:()=>{},dispatchReactInputChangeEventNew:()=>{},dispatchReactInputChangeEvent2:()=>{}};
 const req=name=>name.includes('esmodule-helpers')?{defineInteropFlag(){},export:(object,key,get)=>Object.defineProperty(object,key,{get})}:name==='~common/methods'?methods:name==='~common/utils'||name==='./utils'?{uniqueArray:methods.uniqueArray,storageLocalGet:async()=>settings}:name==='./constant'?{JG_CONFIG_DEFAULT_DATA:settings,AI_MAX_QUERY_SIZE:2000}:name==='@arco-design/web-react'?{Message:{success(){},error(){},info(){}},Modal:{success:value=>self.sourceSummary=value}}:{};
 eval(source)(req,{},exports);return exports;};
</script>`;
const report={realNetworkRequests:0,realStore:false,realAI:false,checks:[]};
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
try{
  const context=await browser.newContext(),files=new Set(await fs.readdir('src'));await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    if(url.pathname.startsWith('/image/'))return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>'});
    if(url.pathname==='/product/opportunity')return route.fulfill({contentType:'text/html',body:fixture});const file=url.pathname.slice(1);return files.has(file)?route.fulfill({path:path.resolve('src',file)}):route.fulfill({status:404});});
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto(origin+'/product/opportunity');await page.waitForFunction(()=>self.ready);
  const oracle=await page.evaluate(source=>{self.makeFixture();const original=self.sourceFactory(source),own=self.mod.nativeOpportunityDom(document),titles=['first item','second item','first item'];return {
    originalTitles:original.getTiBaoButtons().map(button=>original.getKeyTitleInfo({buttonEle:button}).keyTitle),ownTitles:own.buttons().map(own.title),
    originalBatches:original.splitAIQueryBatches(titles,20),ownBatches:self.mod.splitNativeOpportunityAiQueries(titles,20),
    originalBans:original.normalizeAIStringList('[" A ","A","",2]'),ownBans:self.mod.normalizeNativeOpportunityBanList('[" A ","A","",2]')};},source);
  assert.deepEqual(oracle.originalTitles,oracle.ownTitles);assert.deepEqual(oracle.originalBatches,oracle.ownBatches);assert.deepEqual(oracle.originalBans,oracle.ownBans);
  const sourceRun=await page.evaluate(async source=>{self.makeFixture();self.requireMark=false;const original=self.sourceFactory(source);self.isJgStop=false;await original.LoopEntry({config:{...self.mod.NATIVE_OPPORTUNITY_DEFAULTS,count:1}});return {log:self.log,summary:self.sourceSummary};},source);
  const ownRun=await page.evaluate(async()=>{self.makeFixture();const result=await self.runOwn();return {result,log:self.log,paid:self.paid};});
  assert.deepEqual(ownRun.log.filter(value=>value!=='mark'),sourceRun.log);assert.equal(ownRun.result.status,'success');assert.equal(ownRun.result.success,20);assert.equal(ownRun.paid,0);assert.equal(ownRun.log.filter(item=>item.startsWith('select:')).length,20);assert.match(sourceRun.summary.content,/20/);
  report.checks.push('recovered factory oracle matches targets/query batches/ban normalization and the real default native drawer path; selects source first20 without own-AI calls');

  const precise=await page.evaluate(async()=>{self.makeFixture({precision:true,count:1});return {result:await self.runOwn({precision:true}),log:self.log};});assert.equal(precise.result.status,'success');assert.deepEqual(precise.log.filter(value=>value.startsWith('search:')),['search:alpha beta','search:beta']);
  const keywords=await page.evaluate(async()=>{self.makeFixture({keyword:true,count:1});return {result:await self.runOwn({keyword:true,repeat:true}),log:self.log,paid:self.paid};});assert.equal(keywords.result.status,'success');assert.equal(keywords.paid,1);assert.equal(keywords.log.filter(value=>value==='tag:safe').length,1);assert.equal(keywords.log.includes('tag:Brand'),false);
  const hot=await page.evaluate(async()=>{self.makeFixture({keyword:true,hot:true,count:1});return {result:await self.runOwn({keyword:true}),paid:self.paid};});assert.equal(hot.paid,0);assert.equal(hot.result.status,'success');
  report.checks.push('source precision fallback uses the last word; keyword detection is conditional, avoids confirmed banned terms, and hot products skip paid detection');

  const exclusions=await page.evaluate(async()=>{self.makeFixture({count:4});let edited=false;self.onWait=()=>{if(!edited&&self.log.includes('open')){edited=true;const rows=[...document.querySelectorAll('.core-drawer tr')];rows[0].querySelector('.core-checkbox').classList.add('core-checkbox-disabled');rows[1].insertAdjacentHTML('beforeend','<td><span class="pulse-tag-ng">Deactivated</span></td>');rows[2].insertAdjacentHTML('beforeend','<td><div class="content-title">'+ 'x'.repeat(251)+'</div></td>');}};return {result:await self.runOwn({keyword:true,ai:false}),log:self.log};});
  assert.equal(exclusions.result.success,1);assert.deepEqual(exclusions.log.filter(value=>value.startsWith('select:')),['select:3']);
  const repeated=await page.evaluate(async()=>{self.makeFixture({keyword:true,count:1});let edited=false;self.onWait=()=>{if(!edited&&self.log.includes('open')){edited=true;document.querySelector('.ProseMirror').textContent='base words middle words end';}};return {result:await self.runOwn({keyword:true,repeat:true}),log:self.log};});assert.equal(repeated.log.filter(value=>value==='tag:words').length,2);assert.equal(repeated.log.filter(value=>value==='tag:safe').length,1);assert.equal(repeated.log.includes('tag:Brand'),false);
  const already=await page.evaluate(async()=>{self.makeFixture({keyword:true,count:1,allRepeat:true});let edited=false;self.onWait=()=>{if(!edited&&self.log.includes('open')){edited=true;document.querySelectorAll('.searchTag').forEach(node=>node.remove());document.querySelector('.ProseMirror').textContent='base safe middle safe end';}};return {result:await self.runOwn({keyword:true}),log:self.log,paid:self.paid};});assert.equal(already.result.results[0].status,'already_applied');assert.equal(already.log.includes('submit'),false);assert.equal(already.log.includes('mark'),false);assert.equal(already.paid,0);
  const banned=await page.evaluate(async()=>{self.makeFixture({keyword:true,count:1});return {result:await self.runOwn({keyword:true},{detectBannedWords:async()=>({bans:['alpha','beta']})}),log:self.log};});assert.equal(banned.result.results[0].status,'skipped');assert.equal(banned.result.success,0);assert.equal(banned.log.includes('submit'),false);
  report.checks.push('source disabled/deactivated/long-title exclusions, exact double-toggle duplicate removal and already-applied branch perform no extra Submit');

  const paged=await page.evaluate(async()=>{
    self.makeFixture({count:1});const main=document.querySelector('#GEC-main'),next=document.createElement('button');next.className='core-pagination-item core-pagination-item-next';next.textContent='Next page';main.append(next);
    next.onclick=()=>{self.log.push('page-next');const spin=document.createElement('div');spin.className='core-spin core-spin-loading';main.append(spin);};
    self.onWait=()=>{const spin=main.querySelector('.core-spin-loading');if(spin){spin.remove();main.querySelector('td').textContent='second opportunity';next.classList.add('core-pagination-item-disabled');}};
    return {result:await self.runOwn(),log:self.log};
  });assert.equal(paged.result.success,2);assert.equal(paged.log.filter(value=>value==='page-next').length,1);assert.equal(paged.log.filter(value=>value==='submit').length,2);
  report.checks.push('source main-page Next/loading path processes the next actual opportunity and ends only on disabled Next');
  const duplicate=await page.evaluate(async()=>{self.makeFixture({count:1});const first=document.querySelector('#native-entry'),secondRow=first.closest('tr').cloneNode(true);first.closest('tbody').append(secondRow);const second=secondRow.querySelector('button'),open=first.onclick;first.onclick=()=>{self.log.push('first-identical-row');open();};second.onclick=()=>{self.log.push('second-identical-row');open();};const target=self.mod.nativeOpportunityDom(document).descriptor(second);return {result:await self.runOwn({}, {},target),log:self.log};});assert.equal(duplicate.result.status,'success');assert.equal(duplicate.log.includes('second-identical-row'),true);assert.equal(duplicate.log.includes('first-identical-row'),false);
  report.checks.push('single-row action retains the exact source ordinal when two opportunities share title and image');

  const unknown=await page.evaluate(async()=>{self.makeFixture({hold:true,count:1});return {result:await self.runOwn(),log:self.log};});assert.equal(unknown.result.status,'pending');assert.equal(unknown.result.pending.operationId,'actual-claim');assert.equal(unknown.log.filter(value=>value==='submit').length,1);
  const changed=await page.evaluate(async()=>{self.makeFixture({count:1});let valid=true;const result=await self.runOwn({}, {markPending:async()=>{valid=false;return {operationId:'known-unsent'};},assertCurrent:async()=>{if(!valid)throw Object.assign(new Error('source switched'),{scopeChanged:true});}});return {result,log:self.log};});assert.equal(changed.log.includes('submit'),false);
  const stopped=await page.evaluate(async()=>{self.makeFixture({count:1});self.onWait=()=>{if(self.log.includes('open'))self.stopped=true;};return {result:await self.runOwn(),log:self.log};});assert.equal(stopped.result.status,'stopped');assert.equal(stopped.log.includes('submit'),false);
  report.checks.push('ambiguous native Submit waits then stops without replay; post-claim source change and user stop never click Submit');

  await page.evaluate(async()=>{self.makeFixture({count:1});self.requests=[];self.ui=await self.mod.mountNativeOpportunityTools(document.querySelector('aside'),{document,wait:self.wait,now:()=>self.clock,request:async options=>{self.requests.push(structuredClone(options));if(options.action==='state')return {config:self.mod.NATIVE_OPPORTUNITY_DEFAULTS,context:{sellerId:'actual'},pending:null};if(options.action==='save')return options.config;return {opened:true};}});});
  assert.equal(await page.locator('[data-native-op-toggle]').count(),4);assert.equal(await page.locator('[data-native-op-row="single"]').count(),1);assert.equal(await page.locator('[data-native-op-row="collect"]').count(),0);
  assert.equal(await page.locator('[data-native-op-number]').getAttribute('step'),'any');await page.locator('[data-native-op-action="settings"]').click();await page.locator('[data-native-op-setting="singleGather"]').check();await page.locator('[data-native-op-action="cancel-settings"]').click();assert.equal(await page.evaluate(()=>self.ui.state.config.singleGather),false);
  await page.locator('[data-native-op-action="settings"]').click();await page.locator('[data-native-op-setting="singleGather"]').check();await page.locator('[data-native-op-setting="count"]').fill('2.5');await page.locator('[data-native-op-setting="count"]').press('ArrowUp');assert.equal(await page.locator('[data-native-op-setting="count"]').inputValue(),'3.5');await page.locator('[data-native-op-setting="count"]').fill('2.5');await page.locator('[data-native-op-action="save-settings"]').click();await page.waitForFunction(()=>self.ui.state.config.singleGather);assert.equal(await page.locator('[data-native-op-row="collect"]').count(),1);assert.equal(await page.evaluate(()=>self.ui.state.config.count),2.5);
  await page.locator('[data-native-op-action="open-collect"]').click();assert.equal(await page.evaluate(()=>self.requests.at(-1).action),'openCollect');assert.equal(await page.evaluate(()=>self.requests.some(request=>['begin','collect'].includes(request.action))),false);
  await page.evaluate(()=>document.querySelector('#native-entry').closest('tr').querySelector('td').insertAdjacentHTML('beforeend','<img src="/image/1.png">'));
  const collect=page.locator('[data-native-op-row="collect"]');
  for(const [approve,expected] of [[false,0],[true,1],[false,1]]){
    const prompt=page.waitForEvent('dialog');
    const click=collect.click();
    const dialog=await prompt;
    const text=dialog.message();
    if(approve)await dialog.accept();else await dialog.dismiss();
    await click;
    assert.equal(dialog.type(),'confirm');
    assert.match(text,/商品主图.*第三方 www\.temaishuju\.com.*1688.*商品链接.*妙手采集箱/);
    const uploads=await page.evaluate(()=>self.requests.filter(item=>item.action==='collect'));
    assert.equal(uploads.length,expected);
    if(approve){assert.equal(uploads[0].uploadConfirmed,true);assert.equal(uploads[0].target.image,origin+'/image/1.png');}
  }
  report.checks.push('native row asks every time before sending a product image for 1688 search and links to ERP; cancelling sends no request');
  await page.evaluate(()=>{document.querySelector('#GEC-main').insertAdjacentHTML('beforeend','<div id="rank-header" class="text-neutral-text1">商品卡片排名</div>');});await page.waitForFunction(()=>!document.querySelector('[data-native-op-action="start"]'));assert.equal(await page.locator('[data-native-op-number]').isDisabled(),true);
  await page.evaluate(()=>{document.querySelector('#rank-header').remove();history.replaceState(null,'','/product-supply/business-opportunity/list');});await page.waitForFunction(()=>document.querySelector('[data-native-op-action="start"]')&&document.querySelector('[data-native-op-toggle="precision"]').disabled);assert.equal(await page.locator('[data-native-op-toggle="qps"]').isDisabled(),false);
  await page.evaluate(()=>{self.ui.destroy();history.replaceState(null,'','/product/opportunity');});report.checks.push('original toolbar/settings defaults, decimal+Arrow step, cancel/save, dynamic ranking/all-store restrictions and row controls; page collection only opens the main collection entry');
  for(const [kind,label]of [['brand','已核对本人服务记录'],['collect','已在妙手采集箱核对'],['submit','已在商家后台核对']]){
    await page.evaluate(async kind=>{document.querySelector('aside').innerHTML='';self.ui=await self.mod.mountNativeOpportunityTools(document.querySelector('aside'),{document,request:async options=>options.action==='state'?{config:self.mod.NATIVE_OPPORTUNITY_DEFAULTS,context:{sellerId:'actual'},pending:{operationId:'real-marker',kind}}:null});},kind);
    assert.equal(await page.locator('[data-native-op-action="ack"]').textContent(),label);await page.evaluate(()=>self.ui.destroy());
  }report.checks.push('paid-brand, ERP collection and native-submit pending receipts have distinct truthful verification actions');
  const disposed=await page.evaluate(async()=>{
    self.makeFixture({count:1});let current=true,verifying=false,release;const held=new Promise(resolve=>release=resolve),cleanup=[];
    const controller=await self.mod.mountNativeOpportunityTools(document.querySelector('aside'),{document,isCurrent:()=>current,wait:self.wait,now:()=>self.clock,
      cleanup:async options=>cleanup.push(options.action),request:async options=>{if(!current)throw new Error('local UI retired');if(options.action==='state')return {context:{sellerId:'actual'},config:{...self.mod.NATIVE_OPPORTUNITY_DEFAULTS,count:1}};if(options.action==='begin')return {token:'typed-run'};if(options.action==='verify'){verifying=true;await held;}return null;}});
    const running=controller.start();for(let index=0;index<100&&!verifying;index++)await Promise.resolve();current=false;controller.destroy();release();await running;await Promise.resolve();return {cleanup,verifying,log:self.log};
  });assert.equal(disposed.verifying,true);assert.deepEqual(disposed.cleanup,['stop','finish']);assert.equal(disposed.log.includes('submit'),false);report.checks.push('retired local UI still invokes raw typed stop/finish cleanup and never submits, without a synchronous-finally rejection');
  assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);await fs.writeFile('reports/native-opportunity-tools-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
