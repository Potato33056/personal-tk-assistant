import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),reports=path.join(root,'reports'),origin='https://erp.91miaoshou.com',pixel='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';fs.mkdirSync(reports,{recursive:true});
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true}),page=await browser.newPage({viewport:{width:1320,height:1000}}),checks=[],errors=[],unexpected=[];
const pointerClick=async locator=>{await locator.scrollIntoViewIfNeeded();const box=await locator.boundingBox();assert.ok(box);await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.up();};
page.on('pageerror',error=>errors.push(error.message));
await page.route('**/*',async route=>{const url=new URL(route.request().url());if(url.origin===origin&&url.pathname.startsWith('/src/')){const file=path.join(root,url.pathname.slice(1));if(file.startsWith(path.join(root,'src')+path.sep)&&fs.existsSync(file))return route.fulfill({contentType:file.endsWith('.json')?'application/json':'text/javascript',body:fs.readFileSync(file)});}if(url.hostname==='images.example.test')return route.fulfill({contentType:'image/png',body:Buffer.from(pixel,'base64')});if(url.origin===origin&&url.pathname==='/common_collect_box')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>body{font:14px system-ui;color:#142236;background:#f4f7fa;margin:0;padding:24px}main{max-width:1180px;margin:auto}#host{border:1px solid #dce3ed;border-radius:12px;padding:20px;background:white}button,select,input,textarea{font:inherit;color:inherit;border:1px solid #dce3ed;border-radius:6px;padding:7px 9px;background:white;max-width:100%;box-sizing:border-box}button{cursor:pointer}button:disabled{opacity:.45}button:hover:not(:disabled){background:#f0f5fc}button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid #286acb;outline-offset:2px}button[aria-pressed=true]{color:#2564c4;border-color:#2564c4}h2{margin-top:0}dialog::backdrop{background:#15233966}@media(max-width:600px){body{padding:12px}#host{padding:12px}.ms-personal-row nav{max-width:80px}}</style><main><h2>妙手商品工具 · 模拟</h2><div id="host"></div></main></html>'});unexpected.push(route.request().url());await route.abort();});
try{
  await page.goto(origin+'/common_collect_box');await page.evaluate(async pixel=>{
    const module=await import('/src/miaoshou-page-tools.js'),ai=await import('/src/miaoshou-page-tools-ai.js'),schema=await(await fetch('/src/original-ui.json')).json();
    const account={accountId:'erp-a',accountName:'测试***账号',accountScope:'real-fixture-hash',identityKnown:true},products=[{id:'1',shopId:'s1',title:'Actual same ERP product title',price:12,stock:0,image:'https://images.example.test/a.png',source:'原来源',itemUrl:'https://images.example.test/item',titleSites:['TIKTOKGLOBAL'],imageTargets:[{site:'TH',shopId:'s1'}]},{id:'2',shopId:'s1',title:'Actual same ERP product title',price:15,stock:2,image:'https://images.example.test/b.png',source:'原来源',titleSites:['TIKTOKGLOBAL'],imageTargets:[{site:'TH',shopId:'s1'}]},{id:'3',shopId:'s2',title:'Different original ERP product',price:20,stock:0,image:'https://images.example.test/c.png',source:'原来源',titleSites:['TIKTOKGLOBAL'],imageTargets:[{site:'TH',shopId:'s2'}]}];
    window.fixture={module,ai,account,products,requests:[],prefs:{},pending:null,unknownWrite:false,unknownPaid:false,output:'data:image/png;base64,'+pixel,active:0,max:0,busy:false,valid:true,paidHold:false};const f=fixture;
    f.request=async options=>{f.requests.push(structuredClone(options));const {action,source}=options;if(action==='state')return {account,pending:f.pending,groups:[{commonCollectBoxGroupId:'g1',name:'原分组【3】'}],shops:[{shopId:'s1',siteName:'泰国',platformShopName:'真实店一'},{shopId:'s2',siteName:'美国',platformShopName:'真实店二'}],aiDefaults:{titlePrompt:'原默认提示词',imageModel:'own-fixture-model',studioPage:schema.pages.studio}};if(action==='recoverTitle')return {status:'empty'};if(action==='aiPrefs')return f.prefs[options.kind]||{};if(action==='saveAiPrefs'){f.prefs[options.kind]=structuredClone(options.value);return options.value;}if(action==='list')return {products:f.products.map(row=>({...row,...(source==='store'?{platformItemId:row.id,currency:'฿'}:{})})),total:f.products.length};if(action==='ack'){if(f.pending&&options.pendingToken!==JSON.stringify(f.pending))throw new Error('stale token');f.pending=null;return null;}
      if(action==='delete'||action==='offsale'){if(f.unknownWrite){f.pending={operationId:'unknown-op',source,action};return {status:'unknown',pending:f.pending,message:'实际写入结果待核对'};}f.pending={operationId:'confirmed-op',source,action,status:'confirmed'};return {status:'success',pending:f.pending};}
      if(action==='generateTitle'){f.active++;f.max=Math.max(f.active,f.max);if(f.paidHold)await new Promise(resolve=>f.release=resolve);else await new Promise(resolve=>setTimeout(resolve,30));f.active--;if(f.unknownPaid)throw Object.assign(new Error('本人服务结果待核对'),{outcomeUnknown:true});return {t:'x'.repeat(25),zh:'真实返回的中文'};}
      if(action==='saveTitles'){f.pending={operationId:'titles-'+f.requests.length,status:'confirmed'};return {status:'success',pending:f.pending,results:options.items.map(item=>({id:item.id,ok:true}))};}
      if(action==='images')return {items:options.items.map(item=>{const row=f.products.find(row=>row.id===item.id);return {id:item.id,title:row.title,...(source==='tiktok'?{site:'TH',shopId:row.shopId}:{}),main:['https://images.example.test/a.png','https://images.example.test/b.png'],sku:[{url:'https://images.example.test/sku.png',label:'红'}],detail:['https://images.example.test/detail.png']};})};
      if(action==='generateImage'&&f.imageReadFailure)throw Object.assign(new Error('参考图读取失败'),{requestNotSent:true});if(action==='generateImage'&&f.imageHold){f.imageHold=false;await new Promise(resolve=>f.imageRelease=resolve);}if(action==='generateImage')return {images:[f.output]};if(action==='generateStudio')return {images:Array.from({length:options.studio.count},()=>f.output)};if(action==='replaceImages'){f.pending={operationId:'images-'+f.requests.length,status:'confirmed'};return {status:'success',pending:f.pending,results:options.replacements.map(item=>({kind:item.kind,index:item.index,mode:item.mode,ok:true,url:'https://images.example.test/saved.png'}))};}throw new Error('Unexpected fixture action '+action);
    };
    f.mount=()=>f.ui=module.mountMiaoshouPageTools(document.querySelector('#host'),{request:f.request,isCurrent:()=>f.valid,onBusy:value=>f.busy=value});f.mount();
  },pixel);
  await page.getByText('共 3 件',{exact:true}).waitFor();assert.equal(await page.locator('[data-ms-size]').inputValue(),'100');assert.equal(await page.locator('[data-ms-groups]').count(),1);assert.equal(await page.locator('[data-ms-action=delete]').isDisabled(),true);assert.equal(await page.locator('[data-ms-action=ai-title]').isEnabled(),true);checks.push('原三个数据源/100默认/真实分组/未选本页AI与已选删除规则');
  await page.evaluate(()=>{
    const f=fixture;f.ui.destroy();
    f.ui=f.module.mountMiaoshouPageTools(document.querySelector('#host'),{request:f.request,pageUrl:'https://erp.91miaoshou.com/#/tiktok/collect_box',
      onSelectionChange:snapshot=>{f.selection=snapshot;},onEditSelection:(snapshot,options)=>{f.workbenchSelection=snapshot;f.workbenchOptions=options;},openAi:options=>{f.singleEdit=options;}});
  });
  await page.locator('[data-ms-source=tiktok][aria-pressed=true]').waitFor();
  await page.locator('[data-ms-row]').nth(1).check();
  assert.deepEqual(await page.evaluate(()=>[fixture.selection.total,fixture.selection.ready,fixture.selection.items.map(row=>row.id)]),[3,false,['2']]);
  await page.locator('[data-ms-duplicates]').check();
  assert.equal(await page.evaluate(()=>fixture.ui.getSelection().count),0);
  await page.locator('[data-ms-action=export]').click();
  assert.match(await page.locator('.ms-export-preview').innerText(),/2 行/);
  const downloading=page.waitForEvent('download');await page.locator('[data-ms-action=export-current]').click();
  const download=await downloading;assert.match(download.suggestedFilename(),/筛选结果_2件.xlsx$/);
  const xlsx=fs.readFileSync(await download.path()).toString();assert.match(xlsx,/<row r="3">/);assert.doesNotMatch(xlsx,/<row r="4">/);
  await page.locator('[data-ms-row]').nth(1).check();await page.locator('[data-ms-action=duplicate-mutation]').click();
  assert.match(await page.locator('.ms-preview-table tbody tr').first().innerText(),/保留/);
  assert.match(await page.locator('.ms-preview-table tbody tr').last().innerText(),/将删除/);
  await page.locator('[data-ms-action=cancel]').click();await page.locator('[data-ms-duplicates]').uncheck();
  await page.locator('[data-ms-search]').fill('Different');await page.locator('[data-ms-search]').press('Enter');
  assert.equal(await page.locator('[data-ms-row]').count(),1);
  await page.locator('[data-ms-single=detail]').click();await page.locator('[data-ms-detail-edit=workbench]').click();
  assert.deepEqual(await page.evaluate(()=>fixture.workbenchSelection.items.map(row=>row.id)),['3']);
  await page.locator('[data-ms-single=detail]').click();await page.locator('[data-ms-detail-edit=promote]').click();
  assert.deepEqual(await page.evaluate(()=>({items:fixture.workbenchSelection.items.map(row=>row.id),...fixture.workbenchOptions})),{items:['3'],reuseShortcuts:true});
  await page.evaluate(()=>fixture.ui.clearSelection());assert.equal(await page.locator('[data-ms-row]:checked').count(),0);
  await page.locator('[data-ms-action=clear-filter]').click();
  checks.push('当前筛选两件的实际 XLSX 两行；删除重复项展示保留与删除清单；缺失来源的明确勾选仍保留并阻断改品；清空与单行范围同步');
  await page.locator('[data-ms-single=detail]').nth(1).click();
  const detail=page.locator('dialog[open] .ms-detail-values');
  assert.equal(await detail.locator('dd').nth(1).textContent(),'2');
  assert.equal(await page.locator('dialog[open] .ms-detail-image').getAttribute('src'),'https://images.example.test/b.png');
  await page.locator('[data-ms-detail-edit=ai-title]').click();
  assert.deepEqual(await page.evaluate(()=>fixture.singleEdit.items.map(row=>row.id)),['2']);
  assert.equal(await page.evaluate(()=>fixture.singleEdit.source),'tiktok');
  await page.locator('[data-ms-search]').fill('Different');await page.locator('[data-ms-search]').press('Enter');
  await page.locator('[data-ms-row]').first().check();
  await page.evaluate(async()=>{
    const f=fixture,offset=f.requests.length;f.account.accountId='erp-b';f.account.accountScope='scope-b';
    await f.ui.refresh({refreshState:true});
    const requests=f.requests.slice(offset),state=requests.find(request=>request.action==='state'),list=requests.find(request=>request.action==='list');
    if(state.expected!==undefined||list.expected.accountId!=='erp-b')throw new Error('重新绑定使用了旧账号');
    const snapshot=f.ui.getSelection();if(snapshot.count||snapshot.total!==3||snapshot.accountId!=='erp-b')throw new Error('切换账号时未重置选择');
    f.account.accountId='erp-a';f.account.accountScope='real-fixture-hash';await f.ui.refresh({refreshState:true});
  });
  assert.equal(await page.locator('[data-ms-search]').inputValue(),'');assert.equal(await page.locator('[data-ms-row]').count(),3);
  checks.push('切换妙手账号后重新获取身份，清空旧选择和筛选，后续列表请求绑定新账号');
  await page.evaluate(()=>{
    const f=fixture; f.ui.destroy();
    f.ui=f.module.mountMiaoshouPageTools(document.querySelector('#host'),{
      request:message=>message.action==='aiPrefs'?new Promise(resolve=>{f.finishPreferences=()=>resolve({});}):f.request(message)
    });
  });
  await page.locator('[data-ms-single=ai-title]').nth(1).click();
  await page.waitForFunction(()=>typeof fixture.finishPreferences==='function');
  await page.evaluate(async()=>{
    fixture.ui.destroy();
    fixture.finishPreferences();
    await new Promise(resolve=>setTimeout(resolve,0));
    if(document.querySelector('dialog.ms-ai-dialog'))throw new Error('stale editor opened after unmount');
    fixture.mount();
  });
  await page.locator('[data-ms-source=public][aria-pressed=true]').waitFor();
  checks.push('按来源页面 URL 定位采集箱，重名商品的详情、图片、改标题只绑定所点的第二行');
  const titleDialog=page.locator('.ms-ai-title-table');
  await page.locator('[data-ms-action=ai-title]').click();
  await titleDialog.waitFor();
  const market=page.locator('[data-ms-ai-region]');
  assert.equal(await market.inputValue(),'US');
  await page.locator('[data-ms-ai-brand]').uncheck();
  await page.waitForFunction(()=>fixture.prefs.title?.removeBrand===false);
  assert.equal(await page.evaluate(()=>fixture.prefs.title.regionExplicit),false);
  await page.locator('[data-ms-ai-brand]').check();
  await market.selectOption('TH');
  await page.waitForFunction(()=>fixture.prefs.title?.region==='TH'&&fixture.prefs.title.regionExplicit);
  await page.locator('[data-ms-ai-action=close]').click();
  await page.waitForFunction(()=>!fixture.busy);
  await page.locator('[data-ms-action=ai-title]').click();
  await titleDialog.waitFor();
  assert.equal(await market.inputValue(),'TH');
  checks.push('公用箱首次使用 US，切换品牌选项不会写入默认市场，用户改选 TH 后重新打开保留 TH');
  await page.evaluate(()=>{document.querySelector('.ms-ai-source-title').textContent='Funda para teléfono Apple '.repeat(18);});
  const titleLayout=await titleDialog.evaluate(table=>{
    const row=table.querySelector('.ms-ai-title-row'),title=row.querySelector('.ms-ai-source-title'),column=row.firstElementChild;
    return {fits:title.getBoundingClientRect().right<=column.getBoundingClientRect().right+1,
      truncates:title.scrollWidth>title.clientWidth,ellipsis:getComputedStyle(title).textOverflow};
  });
  assert.deepEqual(titleLayout,{fits:true,truncates:true,ellipsis:'ellipsis'});
  await page.setViewportSize({width:390,height:844});
  assert.equal(await titleDialog.locator('.ms-ai-title-row>div').nth(2).evaluate(cell=>getComputedStyle(cell).gridColumnStart),'1');
  await page.setViewportSize({width:1440,height:960});
  await page.locator('[data-ms-ai-action=close]').click();
  await page.locator('[data-ms-row]').first().check();await page.locator('[data-ms-action=delete]').click();await page.locator('[data-ms-action=cancel]').click();assert.equal(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='delete').length),0);await page.locator('[data-ms-action=delete]').click();await page.locator('[data-ms-action=confirm-mutation]').click();await page.waitForFunction(()=>fixture.requests.some(item=>item.action==='ack'));checks.push('原删除确认取消零写入，已知回执内部ACK后刷新');
  await page.locator('[data-ms-source=store]').click();await page.locator('[data-ms-shops]').waitFor();assert.equal(await page.locator('[data-ms-action=ai-title]').isDisabled(),true);assert.equal(await page.locator('[data-ms-action=offsale]').count(),1);assert.equal(await page.locator('[data-ms-action=delete]').count(),0);await page.locator('[data-ms-source=tiktok]').click();assert.equal(await page.locator('[data-ms-groups]').count(),0);await page.locator('[data-ms-source=public]').click();checks.push('店铺源实际店铺筛选/下架入口；不添加无客户端证据的调价/上架/直接AI编辑');
  await page.locator('[data-ms-duplicates]').check();assert.equal(await page.locator('.ms-personal-row').count(),2);await page.locator('[data-ms-action=duplicate-mutation]').click();assert.equal(await page.locator('[data-ms-strategy]').inputValue(),'keep-one-per-shop');await page.locator('[data-ms-action=cancel]').click();await page.locator('[data-ms-duplicates]').uncheck();checks.push('原trim区分大小写重复组与默认同店保留一个策略');
  await page.locator('[data-ms-action=ai-title]').click();await market.waitFor();
  assert.equal(await market.inputValue(),'TH');
  const beforeClear=await page.evaluate(()=>fixture.requests.filter(item=>item.action==='generateTitle').length);
  await market.selectOption('');
  await page.locator('[data-ms-ai-action=generate]').click();
  await page.getByText('请选择生成目标市场',{exact:true}).waitFor();
  assert.equal(await market.inputValue(),'');
  assert.equal(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='generateTitle').length),beforeClear);
  checks.push('公用箱手动清空地区后不自动回填，不发送生成请求');
  await market.selectOption('US');assert.equal(await page.locator('[data-ms-ai-brand]').isChecked(),true);assert.equal(await page.locator('[data-ms-ai-autosave]').isChecked(),false);await page.locator('[data-ms-ai-custom]').check();assert.equal(await page.locator('[data-ms-ai-prompt]').getAttribute('maxlength'),'1500');const typedPrompt='Keep original product details and use natural English for this item.';await page.locator('[data-ms-ai-prompt]').fill(typedPrompt);assert.equal(await page.locator('[data-ms-ai-prompt]').evaluate(node=>node===document.activeElement),true);const beforePointerGenerate=await page.evaluate(()=>fixture.requests.filter(item=>item.action==='generateTitle').length);await pointerClick(page.locator('[data-ms-ai-action=generate]'));await page.waitForFunction(count=>fixture.requests.filter(item=>item.action==='generateTitle').length===count+3,beforePointerGenerate,{timeout:1500});assert.ok(await page.evaluate(prompt=>fixture.requests.filter(item=>item.action==='generateTitle').slice(-3).every(item=>item.customPrompt===prompt),typedPrompt));await page.getByText('真实返回的中文',{exact:true}).first().waitFor();await page.waitForFunction(()=>!fixture.busy);assert.equal(await page.locator('[data-ms-ai-title]').first().inputValue(),'x'.repeat(25));assert.equal(await page.evaluate(()=>fixture.max),3);assert.equal(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='saveTitles').length),0);await page.locator('[data-ms-ai-action=save]').click();await page.getByText('已保存',{exact:true}).first().waitFor();assert.equal(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='saveTitles').at(-1).items.length),3);assert.equal(await page.locator('[data-ms-ai-action=save-one]').count(),0);assert.equal(await page.locator('[data-ms-ai-action=generate]').isDisabled(),true);const editedTitle='Edited actual original product title for direct save';await page.locator('[data-ms-ai-title="0"]').fill(editedTitle);assert.equal(await page.locator('[data-ms-ai-action=save]').isEnabled(),true);const editedSaves=await page.evaluate(()=>fixture.requests.filter(item=>item.action==='saveTitles').length);await pointerClick(page.locator('[data-ms-ai-action=save]'));await page.waitForFunction(count=>fixture.requests.filter(item=>item.action==='saveTitles').length===count+1,editedSaves);assert.deepEqual(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='saveTitles').at(-1).items.map(item=>[item.id,item.title])),[['1',editedTitle]]);await page.waitForFunction(()=>!fixture.busy);await page.locator('[data-ms-ai-row="2"]').uncheck();const uncheckedGenerated=await page.evaluate(()=>fixture.requests.filter(item=>item.action==='generateTitle').length);await pointerClick(page.locator('[data-ms-ai-action=generate-one][data-ms-ai-index="2"]'));await page.waitForFunction(count=>fixture.requests.filter(item=>item.action==='generateTitle').length===count+1,uncheckedGenerated);await page.waitForFunction(()=>!fixture.busy);assert.equal(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='generateTitle').at(-1).items[0].id),'3');assert.equal(await page.locator('[data-ms-ai-action=save]').isDisabled(),true);await page.locator('[data-ms-ai-row="2"]').check();await pointerClick(page.locator('[data-ms-ai-action=save]'));await page.waitForFunction(()=>!fixture.busy);assert.deepEqual(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='saveTitles').at(-1).items.map(item=>item.id)),['3']);checks.push('原标题全局生成只处理剩余、单行重生成不受保存勾选限制、手工改已保存标题首次pointer保存且不新增行保存按钮');await page.locator('dialog[open]').evaluate(element=>element.scrollTop=0);await page.screenshot({path:path.join(reports,'miaoshou-title-desktop.png'),fullPage:true});await page.locator('[data-ms-ai-action=close]').click();checks.push('原标题25字符/目标站点/去品牌/1500提示/3worker/编辑后保存，默认不自动写');
  await page.evaluate(()=>{fixture.products=Array.from({length:21},(_,index)=>({...fixture.products[0],id:String(index+1),title:'Actual product '+index}));return fixture.ui.refresh();});await page.locator('[data-ms-action=ai-title]').click();await page.locator('[data-ms-ai-action=generate]').click();await page.waitForFunction(()=>!fixture.busy);const beforeSaves=await page.evaluate(()=>fixture.requests.filter(item=>item.action==='saveTitles').length);await page.locator('[data-ms-ai-action=save]').click();await page.waitForFunction(count=>fixture.requests.filter(item=>item.action==='saveTitles').length===count+2,beforeSaves);assert.deepEqual(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='saveTitles').slice(-2).map(item=>item.items.length)),[20,1]);await page.locator('[data-ms-ai-action=close]').click();checks.push('原标题保存20一批，21条真实UI触发20+1');
  await page.evaluate(()=>{fixture.products=[{...fixture.products[0],id:'site-product',titleSites:['TH','US']}];return fixture.ui.refresh();});await page.locator('[data-ms-source=tiktok]').click();await page.locator('[data-ms-action=ai-title]').click();await page.locator('[data-ms-ai-region]').selectOption('TH');await page.locator('[data-ms-ai-row="0"]').uncheck();await pointerClick(page.locator('[data-ms-ai-action=generate]'));await page.waitForFunction(()=>!fixture.busy);assert.equal(await page.locator('[data-ms-ai-title]').inputValue(),'x'.repeat(25));await page.locator('[data-ms-ai-region]').selectOption('US');await page.locator('[data-ms-ai-row="0"]').check();await pointerClick(page.locator('[data-ms-ai-action=save]'));await page.waitForFunction(()=>!fixture.busy);assert.equal(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='saveTitles').at(-1).items[0].site),'TH');await page.locator('[data-ms-ai-row="0"]').uncheck();await page.locator('[data-ms-ai-autosave]').check();assert.equal(await page.locator('[data-ms-ai-action=save]').count(),0);await page.locator('[data-ms-ai-region]').selectOption('TH');const uncheckedAutoSaves=await page.evaluate(()=>fixture.requests.filter(item=>item.action==='saveTitles').length);await pointerClick(page.locator('[data-ms-ai-action=generate-one]'));await page.waitForFunction(count=>fixture.requests.filter(item=>item.action==='saveTitles').length===count+1,uncheckedAutoSaves);await page.waitForFunction(()=>!fixture.busy);assert.equal(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='saveTitles').at(-1).items[0].site),'TH');await page.locator('[data-ms-ai-autosave]').uncheck();await page.locator('[data-ms-ai-action=close]').click();checks.push('TikTok生成时锁定真实站点，切市场后仍保存TH；未勾选生成/自动保存遵原语义，自动保存时不显示手动保存');
  await page.evaluate(()=>{fixture.products=fixture.products.slice(0,1);return fixture.ui.refresh();});await page.locator('[data-ms-action=ai-image]').click();await page.locator('[data-ms-ai-original]').first().waitFor();assert.equal(await page.locator('[data-ms-ai-preset]').inputValue(),'hot');assert.equal(await page.locator('[data-ms-ai-scope=main]').isChecked(),true);assert.equal(await page.locator('[data-ms-ai-count=main]').inputValue(),'1');assert.equal(await page.locator('[data-ms-ai-scope=sku]').isChecked(),false);assert.equal(await page.locator('[data-ms-ai-count=sku]').count(),0);assert.equal(await page.locator('[data-ms-ai-all=sku]').count(),0);await page.locator('[data-ms-ai-all=main]').check();assert.equal(await page.locator('[data-ms-ai-count=main]').count(),0);await page.locator('[data-ms-ai-all=main]').uncheck();assert.equal(await page.locator('[data-ms-ai-original]:checked').count(),1);assert.equal(await page.getByRole('button',{name:'删除原图'}).count(),0);const beforeCountClick=await page.evaluate(()=>fixture.requests.filter(item=>item.action==='generateImage').length);await page.locator('[data-ms-ai-count=main]').fill('2');await pointerClick(page.locator('[data-ms-ai-action=generate-images]'));await page.waitForFunction(count=>fixture.requests.filter(item=>item.action==='generateImage').length===count+2,beforeCountClick,{timeout:1500});await page.getByText(/当前结果为本机位图/).first().waitFor();assert.equal(await page.locator('[data-ms-ai-action=replace]').last().isDisabled(),true);assert.equal(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='replaceImages').length),0);checks.push('原10修图预设/真实主图SKU详情选择；本机位图预览不假装ERP支持base64写回');
  await page.locator('[data-ms-ai-preset]').selectOption('translate');await page.locator('[data-ms-ai-country]').selectOption('CUSTOM');assert.equal(await page.locator('[data-ms-ai-action=generate-images]').isDisabled(),true);await page.getByText('请填写目标市场',{exact:true}).waitFor();await page.locator('[data-ms-ai-custom-market]').fill('Saudi Arabia Arabic');const beforeMarketClick=await page.evaluate(()=>{fixture.imageHold=true;return fixture.requests.filter(item=>item.action==='generateImage').length;});await pointerClick(page.locator('[data-ms-ai-action=generate-images]'));await page.waitForFunction(()=>!!fixture.imageRelease);assert.equal(await page.locator('[data-ms-ai-country]').isDisabled(),true);assert.equal(await page.locator('[data-ms-ai-custom-market]').isDisabled(),true);await page.evaluate(()=>fixture.imageRelease());await page.waitForFunction(()=>!fixture.busy);assert.equal(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='generateImage').length),beforeMarketClick+2);assert.ok(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='generateImage').slice(-2).every(item=>item.prompt.includes('Saudi Arabia Arabic'))));await page.locator('[data-ms-ai-preset]').selectOption('custom');const imageDraft='Preserve this actual product and remove background text.';await page.locator('[data-ms-ai-image-prompt]').fill(imageDraft);const beforeImagePrompt=await page.evaluate(()=>fixture.requests.filter(item=>item.action==='generateImage').length);await pointerClick(page.locator('[data-ms-ai-action=generate-images]'));await page.waitForFunction(()=>!fixture.busy);assert.equal(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='generateImage').length),beforeImagePrompt+2);assert.ok(await page.evaluate(prompt=>fixture.requests.filter(item=>item.action==='generateImage').slice(-2).every(item=>item.prompt===prompt),imageDraft));await page.locator('[data-ms-ai-preset]').selectOption('hot');checks.push('修图数量/自定义市场/修图提示词真实pointer首击；空自定义市场零生成、执行中市场锁定');await page.evaluate(()=>fixture.imageReadFailure=true);
  await page.locator('[data-ms-ai-action=generate-images]').click();
  await page.waitForFunction(()=>!fixture.busy);
  await page.getByText(/参考图读取失败/).first().waitFor();
  assert.equal(await page.locator('[data-ms-ai-action=authorize]').count(),0);
  await page.evaluate(()=>{fixture.imageReadFailure=false;fixture.output='https://images.example.test/generated.png';});
  checks.push('参考图读取失败只显示原因，无图片授权入口');await page.locator('[data-ms-ai-original]').nth(0).uncheck();await page.locator('[data-ms-ai-original]').nth(1).check();await page.locator('[data-ms-ai-action=generate-images]').click();await page.waitForFunction(()=>!fixture.busy);await page.locator('[data-ms-ai-action=replace]').last().click();await page.getByText(/已写入妙手/).waitFor();const sent=await page.evaluate(()=>fixture.requests.filter(item=>item.action==='generateImage').at(-1));assert.equal(sent.index,1);await page.locator('[data-ms-ai-action=restore]').click();await page.getByText(/已恢复原图/).waitFor();checks.push('原按图勾选/真实index写入与还原，HTTP结果才可转存');
  await page.locator('[data-ms-ai-original]').first().check();await page.evaluate(()=>fixture.imageHold=true);const stopAttempts=await page.evaluate(()=>fixture.requests.filter(item=>item.action==='generateImage').length);await page.locator('[data-ms-ai-action=generate-images]').click();await page.waitForFunction(()=>!!fixture.imageRelease);await page.locator('[data-ms-ai-action=stop]').click();await page.evaluate(()=>fixture.imageRelease());await page.waitForFunction(()=>!fixture.busy);assert.equal(await page.evaluate(()=>fixture.requests.filter(item=>item.action==='generateImage').length),stopAttempts+1);await page.getByText(/已停止，尚未发送/).waitFor();checks.push('修图停止后在途实结果保留，未发送计划退出queued且不再发送');await page.locator('[data-ms-ai-job]').selectOption('studio');assert.equal(await page.locator('[data-ms-ai-studio-mode] option').count(),4);await page.locator('[data-ms-ai-studio-mode]').selectOption('six-grid');assert.deepEqual(await page.locator('[data-ms-ai-studio-count] option').allTextContents(),['1 张','2 张']);assert.equal(await page.locator('[data-ms-ai-studio-placement]').inputValue(),'append');assert.equal(await page.locator('[data-ms-ai-country]').count(),0);await page.locator('[data-ms-ai-studio-mode]').selectOption('a-plus');await page.locator('[data-ms-ai-studio-refs]').fill('1');await pointerClick(page.locator('[data-ms-ai-action=generate-studio]'));await page.waitForFunction(()=>!fixture.busy);assert.equal(await page.getByText('停止中，已发送请求会等待真实结果',{exact:true}).count(),0);const studio=await page.evaluate(()=>fixture.requests.filter(item=>item.action==='generateStudio').at(-1));assert.equal(studio.studio.mode,'a-plus');assert.equal(studio.sourceUrls.length,1);assert.equal(studio.studio.referenceCount,1);await page.locator('dialog[open]').evaluate(element=>element.scrollTop=0);await page.screenshot({path:path.join(reports,'miaoshou-image-desktop.png'),fullPage:true});await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(reports,'miaoshou-image-mobile.png'),fullPage:true});const modal=await page.locator('dialog[open]').boundingBox();assert.ok(modal.x>=0&&modal.x+modal.width<=391);checks.push('原4套图模式/六宫格1或2/默认placement/主图参考；390px弹窗无横向溢出');await page.locator('[data-ms-ai-action=close]').click();
  await page.evaluate(()=>{fixture.unknownWrite=true;});await page.locator('[data-ms-row]').first().check();await page.locator('[data-ms-action=delete]').click();await page.locator('[data-ms-action=confirm-mutation]').click();await page.getByText('实际写入结果待核对',{exact:true}).waitFor();await page.evaluate(()=>{fixture.ui.destroy();fixture.mount();});await page.getByText('妙手操作结果待核对，请先查看对应商品。',{exact:true}).waitFor();assert.equal(await page.locator('[data-ms-action=ai-title]').isDisabled(),true);await page.locator('[data-ms-action=ack]').click();await page.waitForFunction(()=>fixture.pending===null);checks.push('未知ERP写持久fixture→重挂阻断→实际token人工核对恢复，无自动重写');

  await page.evaluate(()=>{fixture.unknownWrite=false;fixture.products=Array.from({length:3},(_,index)=>({...fixture.products[0],id:String(index+1)}));return fixture.ui.refresh();});
  for(const count of [1,2]){
    for(let index=0;index<count;index++)await page.locator('[data-ms-row]').nth(index).check();
    await page.locator('[data-ms-action=ai-title]').click();
    await page.locator('[data-ms-ai-action=close]').click();
    await page.waitForFunction(()=>!fixture.busy);
    assert.equal(await page.locator('[data-ms-row]:checked').count(),count);
    await page.locator('[data-ms-action=ai-image]').click();
    await page.locator('[data-ms-ai-original]').first().waitFor();
    await page.locator('[data-ms-ai-action=close]').click();
    await page.waitForFunction(()=>!fixture.busy);
    assert.equal(await page.locator('[data-ms-row]:checked').count(),count);
    await page.locator('[data-ms-select-all]').uncheck();
  }
  await page.locator('[data-ms-row]').first().check();
  await page.locator('[data-ms-action=ai-title]').click();
  await page.evaluate(()=>fixture.products=fixture.products.slice(1));
  await page.locator('[data-ms-ai-action=close]').click();
  await page.waitForFunction(()=>!fixture.busy);
  assert.equal(await page.locator('[data-ms-action=ai-title]').isDisabled(),true);
  await page.getByText('原选商品已变化，请重新勾选并核对处理范围。',{exact:true}).waitFor();
  checks.push('1/2件关闭标题及修图后保留勾选；目标消失阻止默认扩大整页');
  await page.setViewportSize({width:1320,height:810});
  for(const file of ['ui-theme.css','miaoshou-workspace.css'])await page.addStyleTag({path:path.join(root,'src',file)});
  await page.evaluate(()=>{
    const f=fixture;
    f.ui.destroy();
    const host=document.querySelector('#host');
    host.style.container='workbench / inline-size';
    f.pending=null;
    f.counts={};f.edits=[];f.shortcuts=[];f.requests=[];
    f.products=Array.from({length:12},(_,index)=>({
      id:String(index+1),sourceId:String(123456+index),source:'shein',shopId:'s1',title:index<2?'相同标题':'商品 '+index,
      itemUrl:'https://www.shein.com.mx/p-p-'+(123456+index)+'.html',imageTargets:[{site:'TH',shopId:'s1'}]
    }));
    f.ui=f.module.mountMiaoshouPageTools(host,{
      request:f.request,initialSource:'tiktok',externalTabs:true,
      onSourceCount:(name,total)=>f.counts[name]=total,
      onEditSelection:(selection,opts)=>f.edits.push([selection.items.map(item=>item.id),opts.reuseShortcuts]),
      openAi:({action,items})=>f.shortcuts.push([action,items.map(row=>row.id)])
    });
  });
  const embedded=page.locator('.ms-embedded'),bulk=embedded.locator('[data-ms-action=workbench]');
  await embedded.locator('[data-ms-row]').first().waitFor();
  assert.equal(await bulk.isVisible(),false);
  assert.equal(await bulk.isDisabled(),true);
  await embedded.getByText('勾选商品后可批量改品').waitFor();
  await embedded.locator('[data-ms-action=more]').click();
  await embedded.locator('[data-ms-action=image-history]').click();
  assert.deepEqual(await page.evaluate(()=>fixture.shortcuts),[['ai-image',[]]]);
  await embedded.locator('[data-ms-row]').nth(0).check();
  await embedded.locator('[data-ms-row]').nth(1).check();
  assert.match(await bulk.textContent(),/2 件/);
  await bulk.click();
  await embedded.locator('[data-ms-action=ai-title]').click();
  assert.deepEqual(await page.evaluate(()=>fixture.shortcuts.at(-1)),['ai-title',['1','2']]);
  const lastNativeRow=embedded.locator('.ms-personal-row').last();
  const rowTrigger=lastNativeRow.locator('[data-ms-row-more]');
  await rowTrigger.click();
  const panel=lastNativeRow.locator('[data-ms-panel=row]');
  const bounds=await panel.boundingBox();
  assert.ok(bounds&&bounds.y>=0&&bounds.y+bounds.height<=810);
  await page.keyboard.press('Escape');
  assert.equal(await panel.isVisible(),false);
  assert.equal(await rowTrigger.evaluate(el=>el===document.activeElement),true);
  await rowTrigger.click();
  await panel.locator('[data-ms-single=promote]').click();
  assert.deepEqual(await page.evaluate(()=>fixture.edits),[[['1','2'],false],[['12'],true]]);
  await embedded.locator('[data-ms-action=clear-selection]').click();
  await embedded.locator('[data-ms-action=duplicate-filters]').click();
  await embedded.locator('[data-ms-duplicates]').check();
  assert.equal(await embedded.locator('[data-ms-row]').count(),2);
  assert.equal(await page.evaluate(()=>fixture.counts.tiktok),12);
  await embedded.locator('[data-ms-action=reset]').click();
  checks.push('内嵌采集箱空选提示、快捷修图记录、勾选改品、单件复用、查重、滚动菜单与 Esc 焦点');
  await page.evaluate(()=>{
    document.documentElement.dataset.xgTheme='dark';
    fixture.ui.selectSource('store');
  });
  await embedded.locator('.ms-listed').first().waitFor();
  assert.equal(await page.evaluate(()=>fixture.counts.store),12);
  assert.equal(await bulk.count(),0);
  await embedded.locator('[data-ms-shops]').selectOption('s1');
  await embedded.locator('[data-ms-row]').first().check();
  assert.equal(await page.evaluate(()=>fixture.counts.store),null);
  await embedded.locator('[data-ms-action=offsale]').click();
  await page.locator('dialog[open] [data-ms-action=cancel]').click();
  assert.equal(await page.evaluate(()=>fixture.requests.some(r=>r.action==='offsale')),false);
  await embedded.locator('[data-ms-action=clear-selection]').click();
  await page.evaluate(()=>fixture.account.accountScope='other-account');
  await embedded.locator('[data-ms-action=refresh]').click();
  await embedded.locator('.ms-listed').first().waitFor();
  assert.deepEqual(await page.evaluate(()=>fixture.counts),{tiktok:null,store:12});
  await page.setViewportSize({width:390,height:740});
  await embedded.locator('[data-ms-row-more]').first().click();
  assert.equal(await embedded.locator('[data-ms-panel=row]').first().isVisible(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.keyboard.press('Escape');
  checks.push('深色店铺商品、部分店铺不冒充全部、取消下架不写入、切号清除数量、窄屏行内菜单');
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);fs.writeFileSync(path.join(reports,'miaoshou-page-tools-check.json'),JSON.stringify({passed:true,checks,pageErrors:errors,unexpectedRequests:unexpected,scope:'真实Miaoshou native/AI renderer+dynamic imports；ERP/provider桥均离线fixture，无实店、ERP写入、AI计费或网络请求。独立bridge/source测试另记。',screenshots:['miaoshou-title-desktop.png','miaoshou-image-desktop.png','miaoshou-image-mobile.png']},null,2));console.log(JSON.stringify({passed:true,checks:checks.length,report:'reports/miaoshou-page-tools-check.json'}));
}finally{await browser.close();}
