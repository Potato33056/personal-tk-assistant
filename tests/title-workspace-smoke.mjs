import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4399',merchant='https://seller-th.tiktok.com';
const fixture=`<!doctype html><meta charset="utf-8"><main></main><dialog></dialog><script type="module">
import {mountTitleWorkspace} from '/title-workspace.js';
self.calls=[];self.writes=[];self.cache={};self.preferences={};self.pending=[];self.busy=false;self.back=0;self.mode='success';self.acknowledgements=[];self.failSave=false;
self.products=Array.from({length:21},(_,index)=>({id:String(9007199254740993123n+BigInt(index)),title:'模拟原标题 '+index,order_30d:21-index,pv_30d:index,categoryName:'真实类目'}));
self.mount=(count=21)=>{self.runner?.destroy();self.runner=mountTitleWorkspace(document.querySelector('main'),{
products:self.products.slice(0,count),defaultPrompt:'原默认标题优化指令',region:'TH',exposureDays:7,modal:document.querySelector('dialog'),
loadRows:async()=>structuredClone(self.cache),saveRows:async rows=>{if(self.failSave)throw new Error('模拟核验缓存保存失败');self.cache=structuredClone(rows);},
loadPreferences:async()=>self.preferences,savePreferences:async prefs=>{self.preferences=structuredClone(prefs);},
onBack:()=>self.back++,onBusy:value=>self.busy=value,
generate:async request=>{self.calls.push(request);if(self.mode==='hold')await new Promise(resolve=>self.pending.push(resolve));
if(self.mode==='unknown')throw Object.assign(new Error('模拟服务结果未知'),{code:'NETWORK_ERROR',status:0});
return {t:'A real generated product title with unchanged properties '+request.product.id,zh:'中文模拟 '+request.product.title};},
apply:async request=>{self.writes.push(request);return self.writeUnknown?{status:'unknown',unknown:[request.productId],pending:{operationId:'actual-worker-marker',productId:request.productId,callerRequestId:request.requestId}}:{status:'updated',succeeded:[request.productId],unknown:[],failed:[]};},
acknowledgeUncertain:async request=>{self.acknowledgements.push(request);if(self.rejectAck)throw new Error('实际待核对回执已变化');},
openEditor:id=>window.open('${merchant}/product/edit/'+id,'_blank')});};
self.mount();self.ready=true;
</script>`;
const report={realNetworkRequests:0,realStore:false,realAI:false,checks:[]};
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
try{
  const context=await browser.newContext({viewport:{width:1440,height:900}}),files=new Set(await fs.readdir('src'));
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin===merchant)return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated native editor fixture</title>'});
    if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    if(url.pathname==='/fixture.html')return route.fulfill({contentType:'text/html',body:fixture});
    const file=url.pathname.slice(1);return files.has(file)?route.fulfill({path:path.resolve('src',file)}):route.fulfill({status:404});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/fixture.html');await page.waitForFunction(()=>self.ready&&self.runner.state.loaded);
  assert.equal(await page.locator('[data-title-id]').count(),20);assert.equal(await page.locator('[data-title-prompt]').count(),0);
  assert.equal(await page.getByText('AI 余额:',{exact:true}).count(),0,'no fabricated author credits');
  assert.equal(await page.locator('[data-title-action^="ack-"]').count(),0,'normal rows have no extra manual-review controls');
  assert.match(await page.locator('.title-workspace-tools').innerText(),/未勾选时按整个工作台批量处理/);
  await page.locator('[data-title-id]').first().check();await page.locator('[data-title-action="next"]').click();await page.locator('[data-title-id]').last().check();
  assert.equal(await page.evaluate(()=>self.runner.state.selected.size),2);
  assert.match(await page.locator('.title-workspace-tools').innerText(),/已勾选 2 个商品（含其他页 1 个）/);
  await page.locator('[data-title-action="generate"]').click();await page.waitForFunction(()=>!self.busy&&self.calls.length===2);
  assert.equal(await page.evaluate(()=>self.writes.length),0);
  assert.deepEqual(await page.evaluate(()=>self.calls.map(item=>item.product.id)),['9007199254740993123','9007199254740993143']);
  assert.ok(await page.locator('tbody').textContent().then(text=>text.includes('中文模拟')));
  assert.equal(await page.locator('tbody textarea,tbody input:not([type="checkbox"])').count(),0,'original title and translation cells are readonly');
  const popupPromise=context.waitForEvent('page');await page.locator('[data-title-action="editor"]').first().click();const popup=await popupPromise;
  await popup.waitForLoadState();assert.equal(popup.url(),merchant+'/product/edit/9007199254740993143');await popup.close();
  assert.equal(await page.evaluate(()=>self.writes.length),0,'row Immediate Modify opens native editor without writing');
  await page.locator('[data-title-action="apply"]').click();await page.waitForFunction(()=>!self.busy&&self.writes.length===2);
  assert.equal(await page.evaluate(()=>self.calls.length),2,'apply must reuse already generated previews');
  assert.equal(await page.locator('[data-title-action="apply"]').textContent(),'已全部修改');
  assert.equal(await page.locator('[data-title-action="apply"]').isDisabled(),true);
  report.checks.push('original 20-row pagination/cross-page selection, two-stage generate/apply, t/zh readonly cells and native editor popup isolation');

  await page.locator('[data-title-action="clear"]').click();await page.getByRole('heading',{name:'清除已勾选商品的生成结果？',exact:true}).waitFor();
  await page.getByRole('button',{name:'取消',exact:true}).click();assert.equal(await page.evaluate(()=>Object.values(self.cache).filter(row=>row.optimizedTitle).length),2);
  await page.locator('[data-title-action="clear"]').click();await page.getByRole('button',{name:'确认清除',exact:true}).click();
  await page.waitForFunction(()=>Object.values(self.cache).every(row=>!row.optimizedTitle));
  await page.locator('[data-title-custom]').check();
  const prompt=page.locator('[data-title-prompt]');await prompt.fill('');await prompt.pressSequentially('连续输入完整保留');
  assert.equal(await prompt.inputValue(),'连续输入完整保留');assert.equal(await prompt.evaluate(element=>document.activeElement===element),true);
  await page.locator('[data-title-action="restore"]').click();assert.equal(await page.locator('[data-title-prompt]').inputValue(),'原默认标题优化指令');
  assert.equal(await page.getByRole('checkbox',{name:/品牌/}).count(),0,'removeBrand has no source visible checkbox');
  await page.locator('[data-title-action="remove"]').click();assert.equal(await page.locator('dialog').isVisible(),false,'rows without generated results are removed without a new confirmation');
  assert.equal(await page.evaluate(()=>self.runner.state.ids.length),19);
  report.checks.push('source clear confirmation/cancel, local-only remove, original prompt switch/default, typing focus preserved and no invented brand checkbox');

  await page.evaluate(()=>{self.cache={};self.preferences={};self.calls=[];self.mode='hold';self.mount(5);});
  await page.waitForFunction(()=>self.runner.state.loaded);
  await page.locator('[data-title-action="generate"]').click();await page.waitForFunction(()=>self.pending.length===2);
  assert.equal(await page.locator('[data-title-action="back"]').isDisabled(),true);
  await page.locator('[data-title-action="stop"]').click();await page.evaluate(()=>{self.mode='success';self.pending.splice(0).forEach(resolve=>resolve());});
  await page.waitForFunction(()=>!self.busy);assert.equal(await page.evaluate(()=>self.calls.length),2);
  assert.equal(await page.locator('[data-title-action="back"]').isEnabled(),true);
  report.checks.push('two-worker generation, current requests finish after Stop and busy leave guard releases');

  await page.evaluate(()=>{self.cache={};self.calls=[];self.mode='unknown';self.mount(1);});await page.waitForFunction(()=>self.runner.state.loaded);
  await page.locator('[data-title-action="generate"]').click();await page.waitForFunction(()=>!self.busy&&self.calls.length===1);
  await page.locator('[data-title-action="generate"]').click();await page.getByText('请先核对本人 AI 服务记录，勿重复生成。',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>self.calls.length),1);
  await page.locator('[data-title-action="clear"]').click();await page.getByText('待核对的记录已保留。请先核对本人 AI 服务记录，勿重复生成。',{exact:true}).waitFor();
  await page.evaluate(()=>self.mount(1));await page.waitForFunction(()=>self.runner.state.loaded);
  assert.doesNotMatch(await page.locator('tbody').innerText(),/请重新生成后再应用|点击开始生成标题预览/);
  assert.match(await page.locator('tbody').innerText(),/请先核对本人 AI 服务记录/);
  await page.locator('[data-title-action="generate"]').click();assert.equal(await page.evaluate(()=>self.calls.length),1);
  report.checks.push('unknown persists paid request, cannot be cleared or automatically regenerated, and reopening retains the unresolved row');
  const originalClaim=await page.evaluate(()=>Object.values(self.cache)[0].previewRequestId);
  await page.evaluate(()=>self.failSave=true);await page.getByRole('button',{name:'已核对本人服务记录',exact:true}).click();
  await page.getByText('模拟核验缓存保存失败',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>Object.values(self.cache)[0].previewRequestId),originalClaim);
  assert.equal(await page.locator('[data-title-action="ack-preview"]').count(),1);assert.equal(await page.evaluate(()=>self.calls.length),1);
  await page.evaluate(()=>self.failSave=false);await page.getByRole('button',{name:'已核对本人服务记录',exact:true}).click();
  await page.waitForFunction(()=>!self.busy&&!Object.values(self.cache)[0].previewRequestId);
  assert.equal(await page.evaluate(()=>self.calls.length),1);assert.equal(await page.evaluate(()=>self.writes.length),2,'review did not submit any merchant update');
  assert.equal(await page.locator('[data-title-action^="ack-"]').count(),0);
  assert.equal(await page.evaluate(()=>Object.values(self.cache)[0].uncertainAcknowledgements.length),1);
  await page.evaluate(()=>self.mount(1));await page.waitForFunction(()=>self.runner.state.loaded);
  assert.equal(await page.evaluate(()=>self.calls.length),1,'reopen after manual release does not automatically call the provider');
  report.checks.push('exception-only own-service review survives cache failure, releases only after durable audit, and never automatically generates or writes');

  await page.evaluate(()=>{self.mode='success';self.writeUnknown=true;self.calls=[];self.writes=[];});
  await page.locator('[data-title-action="generate"]').click();await page.waitForFunction(()=>!self.busy&&self.calls.length===1);
  await page.locator('[data-title-action="apply"]').click();await page.waitForFunction(()=>!self.busy&&self.writes.length===1);
  const worker=await page.evaluate(()=>Object.values(self.cache)[0].applyPending);assert.equal(worker.operationId,'actual-worker-marker');
  await page.locator('[data-title-action="clear"]').click();
  await page.getByText('待核对的记录已保留。请先在商家后台核对商品标题，勿重复修改。',{exact:true}).waitFor();
  assert.equal(await page.locator('dialog').isVisible(),false);
  await page.evaluate(()=>self.mount(1));await page.waitForFunction(()=>self.runner.state.loaded);
  await page.getByRole('button',{name:'已在商家后台核对',exact:true}).click();
  await page.waitForFunction(()=>!self.busy&&!Object.values(self.cache)[0].applyRequestId);
  assert.deepEqual(await page.evaluate(()=>self.acknowledgements.at(-1).workerPendingToken),worker);
  assert.equal(await page.evaluate(()=>self.writes.length),1);assert.equal(await page.evaluate(()=>self.calls.length),1);
  assert.equal(await page.evaluate(()=>Object.values(self.cache)[0].applyStatus),'failed');
  assert.equal(await page.locator('[data-title-action="apply"]').isEnabled(),true);
  assert.equal(await page.locator('[data-title-action^="ack-"]').count(),0);
  report.checks.push('unknown merchant review restores exact worker token through remount, preserves actual preview and never fakes success or resubmits');
  await page.evaluate(()=>{
    const [first,second,third]=self.products.map(product=>product.id);
    self.cache[second]={...self.cache[first],previewRequestId:'unconfirmed-preview'};
    self.cache[third]={...self.cache[first],applyRequestId:'unconfirmed-title',applyStatus:'pending'};
    self.mount(3);
  });
  await page.waitForFunction(()=>self.runner.state.loaded);
  await page.locator('[data-title-action="clear"]').click();
  const confirmation=page.locator('dialog .modal-body');
  assert.match(await confirmation.innerText(),/将清除当前工作台 1 个商品的生成结果/);
  assert.match(await confirmation.innerText(),/另有 2 个商品待核对，将保留这些记录。请分别核对本人 AI 服务记录和商家后台的商品标题/);
  await page.getByRole('button',{name:'确认清除',exact:true}).click();
  await page.waitForFunction(()=>!self.cache[self.products[0].id].optimizedTitle);
  assert.deepEqual(await page.evaluate(()=>[self.cache[self.products[1].id].previewRequestId,self.cache[self.products[2].id].applyRequestId]),['unconfirmed-preview','unconfirmed-title']);
  assert.deepEqual(await page.evaluate(()=>[self.calls.length,self.writes.length]),[1,1]);
  report.checks.push('clear prompt distinguishes pending generation and merchant write, retains both unresolved records without calling either service');
  await page.screenshot({path:'reports/title-workspace-desktop.png'});
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'reports/title-workspace-mobile.png'});
  assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);
  await fs.writeFile('reports/title-workspace-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
