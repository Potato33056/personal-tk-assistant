import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='http://127.0.0.1:4387';
const fixture=`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/workbench-workspace.css"><style>main{padding:20px;overflow:auto;height:100vh}#app{overflow:auto}</style><div id="app"><main><div id="host"></div></main></div><dialog id="modal"></dialog><script type="module">
import {mountProductWorkbench} from '/workbench-workspace.js';
self.calls=[];self.notifications=[];self.holdState=true;self.pending=[];self.grants=[];
self.state={settings:{temporaryShop:'模拟改品店',latestModels:['iPhone 16'],maxApiCalls:30,maxCallsPerProduct:4},products:[],runs:[],catalog:{entries:[{name:'大孔仿液态TPU'}]},connection:{erp:{connected:true,accountId:'fixture-account',shops:[{id:'fixture-shop',name:'模拟改品店',site:'MX'}]},source:{connected:true}}};
self.request=async(action,payload)=>{
  self.calls.push({action,payload});
  if(action==='state'){if(self.holdState)await new Promise(resolve=>self.pending.push(resolve));return structuredClone(self.state);}
  if(action==='previewPublish'){
    const shop=self.state.connection.erp.shops.find(item=>item.id===payload.shop);
    if(!shop)throw new Error('Unknown shop ID');
    return {token:'actual-fixture-token',shop:shop.nick||shop.name,site:shop.site,expiresAt:Date.now()+600000,products:self.state.products.filter(row=>payload.ids.includes(row.id))};
  }
  if(action==='saveDraft'){const row=self.state.products.find(row=>row.id===payload.id);row.manualDraft={title:payload.title,description:payload.description};row.status='collected';row.verified=null;}
  if(action==='probe')self.state.capability={passed:true,testedAt:Date.now()};
  return {accepted:true};
};
self.mount=view=>{self.runner?.destroy();self.runner=mountProductWorkbench(document.querySelector('#host'),{view,request:self.request,modal:document.querySelector('#modal'),notify:message=>self.notifications.push(message),onNavigate:view=>self.mount(view),onGrantPermissions:async origins=>self.grants.push(origins)});};self.mount('workbench');self.ready=true;
</script>`;
const report={realShop:false,realAI:false,externalRequests:0,checks:[]};
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
try{
  const context=await browser.newContext({viewport:{width:1600,height:1100}});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());if(url.origin!==origin){report.externalRequests++;return route.abort();}
    if(url.pathname==='/fixture.html')return route.fulfill({contentType:'text/html',body:fixture});
    const name=url.pathname.slice(1);if(!/^[a-z0-9-]+\.(?:js|css)$/.test(name))return route.fulfill({status:404});
    return route.fulfill({path:path.resolve('src',name)});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/fixture.html');await page.waitForFunction(()=>self.ready&&self.pending.length===1);
  await page.getByText('正在读取工作台…',{exact:true}).waitFor();
  await page.evaluate(()=>{self.holdState=false;self.pending.splice(0).forEach(resolve=>resolve());});
  await page.getByText('暂无商品记录',{exact:true}).waitFor();
  const create=page.locator('dialog[data-wb=create]');
  assert.equal(await create.isVisible(),false);
  await page.locator('[data-wb-action=new-collection]').click();
  await create.locator('[data-wb=start]:enabled').waitFor();
  assert.equal(await create.locator('[data-wb=auto-edit]').isChecked(),false);
  assert.equal(await page.locator('[data-wb-row]').count(),0);
  assert.equal(await page.locator('[data-wb=stats] strong').first().textContent(),'0');
  assert.equal(await page.locator('[data-wb=start-form] input[name=quantity]').inputValue(),'');
  assert.equal(await page.evaluate(()=>self.calls.some(call=>call.action!=='state')),false);
  report.checks.push('production mount has no sample records, required quantity starts empty and no automatic paid or write action');
  await page.evaluate(()=>{self.state.products=[{id:'ready-1',sid:'700001',title:'Case saved',template:'大孔仿液态TPU',status:'saved_verified',verified:{title:'Saved title',description:'Saved description'},updatedAt:4},{id:'collected-1',sid:'700002',title:'Case draft',status:'collected',updatedAt:3},{id:'unknown-1',sid:'700003',title:'Case uncertain',status:'publish_unknown',updatedAt:2},{id:'ai-1',sid:'700004',title:'Case AI pending',status:'needs_review',pending:{id:'paid-claim-1',kind:'ai'},error:'AI 请求结果未知',updatedAt:1}];return self.runner.refresh();});
  await page.waitForSelector('[data-wb-row="ready-1"]');
  assert.equal(await page.locator('[data-wb-row="ready-1"] .wb-state').textContent(),'待上架');
  assert.equal(await page.locator('[data-wb-row="unknown-1"] .wb-state').textContent(),'上架待核对');
  const quantity=create.locator('[name=quantity]');await quantity.fill('7');
  await create.locator('[data-wb-action=close-create]').first().click();
  await create.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>self.calls.some(call=>call.action==='start')),false);
  await page.locator('[data-wb-action=new-collection]').click();
  assert.equal(await quantity.inputValue(),'7');
  await create.locator('[data-wb=auto-edit]').check();
  await page.evaluate(()=>{self.holdState=true;void self.runner.refresh();});await page.waitForFunction(()=>self.pending.length===1);
  const start=page.locator('[data-wb=start]'),box=await start.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
  await page.evaluate(()=>{self.state.products[0].updatedAt=9;self.holdState=false;self.pending.splice(0).forEach(resolve=>resolve());});
  await page.mouse.up();await page.waitForFunction(()=>self.calls.filter(call=>call.action==='start').length===1);
  assert.equal(await quantity.inputValue(),'7');
  assert.equal(await page.evaluate(()=>self.calls.find(call=>call.action==='start').payload.quantity),7);
  await create.waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>self.calls.filter(call=>call.action==='start').map(call=>call.payload.workflow)),['collect_edit']);
  report.checks.push('input and adjacent submit survive a state response between pointer down/up; first click submits once');

  await page.locator('[data-wb-select="ready-1"]').check();await page.locator('[data-wb-action=preview-publish]').click();
  await page.locator('[data-wb-publish-shop]').selectOption('fixture-shop');await page.locator('[data-wb-action=load-publish]').click();
  await page.getByRole('heading',{name:'上架预览',exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>self.calls.find(call=>call.action==='previewPublish').payload),{ids:['ready-1'],shop:'fixture-shop'});
  const confirm=page.locator('[data-wb-confirm-text]'),submit=page.locator('[data-wb-action=confirm-publish]');
  assert.equal(await submit.isDisabled(),true);await confirm.fill('wrong shop');assert.equal(await submit.isDisabled(),true);
  await confirm.fill('发布到 fixture-shop');assert.equal(await submit.isDisabled(),true);
  assert.equal(await page.evaluate(()=>self.calls.some(call=>call.action==='confirmPublish')),false);
  await confirm.fill('发布到 模拟改品店');assert.equal(await submit.isEnabled(),true);await submit.click();
  await page.waitForFunction(()=>self.calls.some(call=>call.action==='confirmPublish'));
  await page.locator('#modal').waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>self.calls.filter(call=>call.action==='confirmPublish').map(call=>call.payload)),[{token:'actual-fixture-token',typed:'发布到 模拟改品店'}]);
  report.checks.push('only verified row is previewed and exact shop confirmation sends the actual returned token');

  await page.locator('[data-wb-row="ready-1"] [data-wb-action=detail]').click();
  await page.locator('[data-wb-detail-form] [name=title]').fill('Edited Spanish title');
  await page.locator('[data-wb-detail-form] [name=description]').fill('Edited Spanish description');
  await page.locator('[data-wb-action=save-detail]').click();
  await page.waitForFunction(()=>self.calls.some(call=>call.action==='saveDraft'));
  await page.waitForFunction(()=>self.calls.filter(call=>call.action==='start').length===2);
  const save=await page.evaluate(()=>self.calls.find(call=>call.action==='saveDraft').payload);
  assert.equal(save.title,'Edited Spanish title');assert.equal(save.description,'Edited Spanish description');
  const selectedEdit=await page.evaluate(()=>self.calls.filter(call=>call.action==='start').at(-1).payload);assert.deepEqual(selectedEdit.ids,['ready-1']);
  report.checks.push('manual draft is saved before the selected single-item edit/save-verification task');

  await page.locator('[data-wb-action=settings]').click();await page.locator('[data-wb-action=probe]').click();
  await page.getByRole('heading',{name:'测试本人 AI',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>self.calls.some(call=>call.action==='probe')),false);
  await page.getByRole('button',{name:'取消',exact:true}).click();
  assert.equal(await page.evaluate(()=>self.calls.some(call=>call.action==='probe')),false);
  report.checks.push('own-provider probe remains explicitly confirmed; cancel sends no paid request');

  await page.locator('[data-wb-row="ai-1"] [data-wb-action=detail]').click();await page.locator('[data-wb-action=ack-ai]').click();
  await page.getByRole('button',{name:'我已核对服务记录',exact:true}).click();await page.waitForFunction(()=>self.calls.some(call=>call.action==='acknowledge'));
  assert.deepEqual(await page.evaluate(()=>self.calls.find(call=>call.action==='acknowledge').payload),{id:'ai-1',pendingId:'paid-claim-1'});
  assert.equal(await page.evaluate(()=>self.calls.filter(call=>call.action==='start').length),2);
  report.checks.push('unknown AI acknowledgement is bound to its actual pending ID and does not regenerate');

  await page.evaluate(()=>{const row=self.state.products.find(row=>row.id==='ready-1');row.status='saved_verified';row.verified={title:'Freshly verified title',description:'Freshly verified description'};self.originalState=structuredClone(self.state);self.state.products.push({id:'imported-1',sid:'700099',title:'Historical Spanish title',status:'needs_review',historicalDraft:{title:'Historical Spanish title',description:'Historical Spanish description'}});return self.runner.refresh();});
  await page.locator('[data-wb-row="imported-1"] [data-wb-action=detail]').click();
  await page.getByRole('heading',{name:'导入的历史文案（仅供参考）',exact:true}).waitFor();
  assert.equal(await page.locator('[data-wb-historical-draft] textarea').first().inputValue(),'Historical Spanish title');
  assert.equal(await page.locator('[data-wb-historical-draft] textarea').first().getAttribute('readonly'),'');
  assert.equal(await page.locator('[data-wb-detail-form] [name=title]').inputValue(),'');
  assert.equal(await page.locator('[data-wb-detail-form] [name=description]').inputValue(),'');
  await page.getByRole('button',{name:'关闭弹窗',exact:true}).click();
  report.checks.push('imported historical copy is readonly reference and never silently fills the active draft');

  await page.locator('[data-wb-row="ready-1"] [data-wb-action=detail]').click();
  await page.evaluate(()=>{self.holdState=true;void self.runner.refresh();});await page.waitForFunction(()=>self.pending.length===1);
  await page.evaluate(()=>{self.state.connection.erp.accountId='account-b';self.state.products=[];self.holdState=false;self.pending.splice(0).forEach(resolve=>resolve());});
  await page.waitForFunction(()=>!document.querySelector('#modal').open);await page.getByText('暂无商品记录',{exact:true}).waitFor();
  assert.equal(await page.locator('[data-wb=selected]').textContent(),'已选 0 件');
  assert.equal(await page.locator('#modal').textContent(),'');
  await page.evaluate(()=>{self.state=structuredClone(self.originalState);return self.runner.refresh();});
  await page.locator('[data-wb-select="ready-1"]').check();await page.locator('[data-wb-action=preview-publish]').click();
  await page.locator('[data-wb-publish-shop]').selectOption('fixture-shop');await page.locator('[data-wb-action=load-publish]').click();
  await page.getByRole('heading',{name:'上架预览',exact:true}).waitFor();
  await page.evaluate(()=>{self.state.connection.erp.accountId='account-b';self.state.products=[];return self.runner.refresh();});
  assert.equal(await page.locator('#modal').evaluate(node=>node.open),false);
  await page.evaluate(()=>{self.state=structuredClone(self.originalState);return self.runner.refresh();});
  await page.locator('[data-wb-select="ready-1"]').check();await page.locator('[data-wb-action=remove]').click();
  await page.getByRole('heading',{name:'移入回收站',exact:true}).waitFor();
  await page.evaluate(()=>{self.state.connection.erp.accountId='account-b';self.state.products=[];return self.runner.refresh();});
  assert.equal(await page.locator('#modal').evaluate(node=>node.open),false);
  assert.equal(await page.evaluate(()=>self.calls.some(call=>call.action==='remove')),false);
  await page.evaluate(()=>{const modal=document.querySelector('#modal');modal.innerHTML='<p>Other module dialog</p>';modal.showModal();self.state.connection.erp.accountId='account-c';return self.runner.refresh();});
  assert.equal(await page.locator('#modal').evaluate(node=>node.open),true);await page.getByText('Other module dialog',{exact:true}).waitFor();
  await page.evaluate(()=>{document.querySelector('#modal').close();self.state=structuredClone(self.originalState);return self.runner.refresh();});
  report.checks.push('deferred account change clears selected records and owned detail/preview/confirmation dialogs, cancels confirmation writes, and preserves another module dialog');

  await page.evaluate(()=>self.mount('workbench-tasks'));await page.getByText('暂无任务记录',{exact:true}).waitFor();
  await page.evaluate(()=>{self.state.runs=[{id:'run-fixture',workflow:'collect',status:'paused',quantity:3,done:['700001'],updatedAt:10,events:[{at:10,message:'Fixture source verified'}]}];return self.runner.refresh();});
  await page.locator('[data-wb=tasks]').getByRole('button',{name:'继续',exact:true}).click();await page.waitForFunction(()=>self.calls.some(call=>call.action==='control'));
  assert.deepEqual(await page.evaluate(()=>self.calls.find(call=>call.action==='control').payload),{runId:'run-fixture',command:'resume'});
  await page.getByRole('button',{name:'查看记录',exact:true}).click();
  await page.locator('#modal [data-wb-section=logs] > summary').click();
  await page.getByText('Fixture source verified',{exact:true}).waitFor();
  await page.getByRole('button',{name:'关闭弹窗',exact:true}).click();
  report.checks.push('task page displays durable events and addresses pause/resume to the correct run');

  for(const viewport of [{width:1100,height:900},{width:700,height:650},{width:390,height:844}]){
    await page.setViewportSize(viewport);await page.evaluate(()=>self.mount('workbench'));await page.waitForSelector('[data-wb-row="ready-1"]');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'no page-wide horizontal spill');
    await page.locator('[data-wb-row="ready-1"] [data-wb-action=detail]').click();
    assert.equal(await page.locator('[data-wb-action=save-detail]').isVisible(),true);await page.getByRole('button',{name:'关闭弹窗',exact:true}).click();
  }
  report.checks.push('wide/narrow/mobile page containment and internal detail footer remain usable');
  assert.deepEqual(errors,[]);assert.equal(report.externalRequests,0);
  await page.evaluate(()=>self.runner.destroy());await context.close();
  await fs.mkdir('reports',{recursive:true});await fs.writeFile('reports/workbench-workspace-smoke.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
