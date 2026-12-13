// Actual AI main renderers with local task/product fixtures; no provider or merchant calls.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4409',reports=path.resolve('reports'),files=new Set(await fs.readdir('src'));
const report={passed:false,realAI:false,realStore:false,unexpectedRequests:[],errors:[],layouts:[]};
const pixel='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=';
const platform=`export const isExtension=false;export const download=async()=>{};export const saveLocal=async()=>{};
export const context=async()=>({connected:false,canReadProducts:false,epoch:0});export const providerScope=settings=>JSON.stringify([settings.type,settings.baseUrl]);
export const allowProvider=async()=>{};export const callAI=async()=>{throw new Error('No AI request is permitted in layout fixture');};
export const loadSaved=async()=>({settings:{preset:'openai',type:'openai',baseUrl:'https://own.example.invalid/v1',imageModel:'actual-fixture-model'},preferences:{view:'studio'},tasks:Array.from({length:8},(_,index)=>({id:'actual-local-task-'+index,kind:'image',workflow:'模拟商品主图 '+index,prompt:'实际本地模拟提示词 '+index,model:'actual-fixture-model',createdAt:Date.now()-index*60000,status:index===2?'待核对':'已完成',images:index===2?[]:Array.from({length:index===0?3:1},(_,image)=>({url:'${origin}/fixture-image.svg?image='+image}))}))});`;
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
try{
  const context=await browser.newContext();await context.route('**/*',async route=>{
    const url=new URL(route.request().url()),file=url.pathname.slice(1);if(url.origin!==origin){report.unexpectedRequests.push(route.request().url());return route.abort();}
    if(file==='platform.js')return route.fulfill({contentType:'text/javascript',body:platform});
    if(file==='fixture-image.svg'){
      const shade=['#8e5864','#477078','#4e568a'][Number(url.searchParams.get('image'))]||'#8e5864';
      return route.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180">
        <rect width="180" height="180" fill="#f1e9df"/><g transform="rotate(14 90 90)">
        <rect x="54" y="16" width="78" height="152" rx="14" fill="#d9cdc0"/>
        <rect x="50" y="12" width="78" height="152" rx="14" fill="${shade}"/>
        <rect x="58" y="20" width="30" height="34" rx="8" fill="#f1e9df"/>
        <circle cx="90" cy="93" r="24" fill="none" stroke="white" stroke-width="4"/>
        <path d="M90 126v12" stroke="white" stroke-width="4" stroke-linecap="round"/></g></svg>`});
    }
    if(file==='title-fixture.html')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><link rel="stylesheet" href="app.css"><link rel="stylesheet" href="studio-workspace.css"><style>body{overflow:auto;padding:24px}</style><main id="title-fixture"></main></html>'});
    if(file==='app.html')return route.fulfill({contentType:'text/html',path:path.resolve('src/app.html')});
    return files.has(file)?route.fulfill({path:path.resolve('src',file)}):route.fulfill({status:404});
  });
  const page=await context.newPage({viewport:{width:1440,height:900}});page.on('pageerror',error=>report.errors.push(error.message));
  await page.goto(origin+'/app.html?view=studio');await page.locator('#image-form').waitFor();await page.locator('[data-studio-history-list] .task').nth(7).waitFor();
  const sellerHelp=page.locator('#studio-replacement-help');
  assert.equal(await sellerHelp.count(),1);
  assert.match(await sellerHelp.innerText(),/已登录的商家后台/);
  assert.equal(await page.locator('[data-action=replace-ai-images][disabled][aria-describedby=studio-replacement-help]').count(),7);
  const pending=page.locator('.studio-task-row').filter({hasText:'模拟商品主图 2'});
  assert.match(await pending.innerText(),/查看生成记录.*避免重复生成/);
  await page.locator('#image-form [name=prompt]').fill('保留商品原有颜色、材质与结构，在温暖的浅色桌面上呈现主体，使用自然光和干净背景。');
  await page.locator('#image-form [name=image]').setInputFiles({name:'actual-reference.png',mimeType:'image/png',buffer:Buffer.from(pixel,'base64')});await page.locator('.preview-image').waitFor();
  const firstTask=page.locator('[data-studio-history-list] .task').first();assert.equal(await firstTask.locator('img').count(),3);assert.equal(await firstTask.locator('[data-action=preview-ai-result]').count(),3);assert.equal(await firstTask.locator('[data-action=download-result]').count(),3);await firstTask.locator('[data-action=preview-ai-result]').nth(2).click();await page.locator('dialog[open] .studio-result-preview').waitFor();assert.ok((await page.locator('dialog[open] img').getAttribute('src')).endsWith('?image=2'));await page.getByRole('button',{name:'关闭',exact:true}).click();
  async function measure(kind){for(const width of [1440,1024,768,390,320]){await page.setViewportSize({width,height:900});await page.locator('.main').evaluate(node=>node.scrollTop=0);const data=await page.evaluate(()=>{const panes=document.querySelector('.studio-main-panes'),compose=document.querySelector('.studio-compose'),history=document.querySelector('.studio-task-panel'),body=compose.querySelector('.studio-compose-body'),foot=compose.querySelector('.studio-compose-foot'),box=node=>{const r=node.getBoundingClientRect();return {x:r.x,right:r.right,width:r.width,height:r.height};};return {width:innerWidth,documentWidth:document.documentElement.scrollWidth,columns:getComputedStyle(panes).gridTemplateColumns.split(' ').length,compose:box(compose),history:box(history),bodyClient:body.clientHeight,bodyScroll:body.scrollHeight,footer:box(foot),submit:box(foot.querySelector('[type=submit]'))};});assert.equal(data.documentWidth,width);assert.equal(data.columns,width>1050?2:1);assert.ok(data.compose.x>=0&&data.compose.right<=width);assert.ok(data.history.x>=0&&data.history.right<=width);assert.ok(data.bodyClient>0&&data.submit.width>0);report.layouts.push({kind,...data});if([1440,390].includes(width))await page.screenshot({path:path.join(reports,`0.2.40-studio-${kind}-${width}.png`)});}}
  async function checkAppearance(kind,field){
    const before=await field.inputValue();
    await field.evaluate(el=>{el.focus({preventScroll:true});el.setSelectionRange(2,5);});
    const fills=[];
    for(const theme of ['dark','light']){
      if(kind==='titles')await page.evaluate(value=>document.documentElement.dataset.xgTheme=value,theme);
      else{
        await page.locator('[data-xg-toggle='+theme+']').evaluate(el=>el.click());
        await page.locator('html[data-xg-theme='+theme+']').waitFor();
        await page.locator('#toast.visible').waitFor({state:'detached',timeout:8000});
      }
      fills.push(await page.locator(kind==='titles'?'.title-workspace-catalog':'.studio-task-panel').evaluate(el=>getComputedStyle(el).backgroundColor));
      for(const density of ['compact','standard']){
        await page.evaluate(value=>document.documentElement.dataset.xgDensity=value,density);
        for(const width of [1366,1024,768,390,320,1440]){
          await page.setViewportSize({width,height:width===1366?768:900});
          const overflow=await page.evaluate(()=>[...document.querySelectorAll('.ai-studio-page,.studio-mode-panel,.studio-compose,.studio-task-panel,.studio-history-filters,.studio-task-row,.title-workspace,.title-workspace-controls,.title-workspace-catalog')]
            .filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className));
          assert.deepEqual(overflow,[],[kind,theme,density,width,overflow].join(' '));
        }
        assert.deepEqual(await field.evaluate(el=>[el.value,el.selectionStart,el.selectionEnd,el===document.activeElement]),[before,2,5,true]);
      }
      await page.evaluate(()=>{window.scrollTo(0,0);for(const node of document.querySelectorAll('.main,.studio-compose-body,.task-list'))node.scrollTop=0;});
      await page.mouse.move(0,0);
      await page.screenshot({path:path.join(reports,'ai-'+kind+'-'+theme+'.png'),animations:'disabled',caret:'hide'});
    }
    assert.notEqual(fills[0],fills[1]);
  }
  await checkAppearance('studio',page.locator('#image-form [name=prompt]'));
  assert.deepEqual(await firstTask.locator('.studio-result-label').allTextContents(),['结果 1','结果 2','结果 3']);
  assert.equal(await page.locator('[data-studio-tone=warning]').innerText(),'待核对');
  const status=page.locator('[data-studio-history-status]');
  await status.selectOption('待核对');
  await sellerHelp.waitFor({state:'detached'});
  assert.equal(await page.locator('[data-action=replace-ai-images]').count(),0);
  await status.selectOption('');
  await sellerHelp.waitFor();
  await measure('free');await page.locator('[data-studio-history-query]').fill('提示词 7');
  // Query changes debounce an indexed read; require the matching task rather
  // than asserting against the eight cards from the previous query.
  await page.waitForFunction(()=>{const tasks=[...document.querySelectorAll('[data-studio-history-list] .task')];return tasks.length===1&&tasks[0].textContent.includes('模拟商品主图 7');});
  assert.equal(await page.locator('[data-studio-history-list] .task').count(),1);
  assert.match(await page.locator('[data-studio-history-list] .task').innerText(),/模拟商品主图 7/);
  await page.locator('[data-studio-history-query]').fill('');
  await page.locator('[data-studio-history-list] .task').nth(7).waitFor();
  assert.equal(await page.locator('[data-studio-history-list] .task').count(),8);
  assert.deepEqual(await page.locator('[data-studio-history-list] .task .task-title > span:first-child').allTextContents(),Array.from({length:8},(_,index)=>'模拟商品主图 '+index));
  await page.setViewportSize({width:1440,height:900});await page.locator('[data-studio-type=product-set]').click();const form=page.locator('[data-image-studio-form]');await form.waitFor();await form.locator('[name=sourceImages]').setInputFiles({name:'actual-product-reference.png',mimeType:'image/png',buffer:Buffer.from(pixel,'base64')});await form.locator('.studio-reference').first().waitFor();await measure('product-set');
  for(const mode of ['a-plus','style-copy','six-grid','retouch','multi-angle','ad-creative','social-post','batch-set']){await page.locator(`[data-studio-type="${mode}"]`).click();await form.waitFor();assert.equal(await form.locator('.studio-compose-head h2').count(),1);assert.equal(await form.locator('.studio-compose-foot [type=submit]').count(),1);assert.equal(await form.locator('[name=description]').count(),1);}
  await page.evaluate(async()=>{
    const {putAiTask}=await import('/ai-history.js');
    await putAiTask({id:'known-next-step',kind:'image',status:'待核对',createdAt:Date.now(),prompt:'恢复任务',error:'页面已关闭或重载，请先检查服务商记录。'});
  });
  await status.selectOption('待核对');
  const recovered=page.locator('.studio-task-row').filter({hasText:'恢复任务'});
  await recovered.waitFor();
  assert.equal(await recovered.locator('.notice').innerText(),'页面已关闭或重载，请先检查服务商记录。');
  await page.goto(origin+'/title-fixture.html');await page.evaluate(async origin=>{const {mountTitleWorkspace}=await import('/title-workspace.js');const products=Array.from({length:25},(_,index)=>({id:String(9007199254740993001n+BigInt(index)),title:'Actual Thai product '+index+' '+('ของเล่นเสริมพัฒนาการสำหรับเด็ก ตัวต่อสีสันสดใส ').repeat(3),image:origin+'/fixture-image.svg',pv_30d:500-index,order_30d:20-index,categoryName:'实际模拟商品类目'}));window.titleLayout=mountTitleWorkspace(document.querySelector('#title-fixture'),{products,autoGenerate:false,loadRows:async()=>({[products[0].id]:{optimizedTitle:'Actual cached useful product title from a local completed fixture',titleZh:'本机模拟任务的中文释义',status:'ready'}}),loadPreferences:async()=>({enableCustomPrompt:false}),defaultPrompt:'实际默认指令',saveRows:async()=>{},savePreferences:async()=>{},generate:async()=>{throw Error('No paid generation permitted');}});await titleLayout.initialized;},origin);
  await page.locator('[data-title-id]').first().waitFor();await page.locator('[data-title-custom]').check();await page.locator('[data-title-prompt]').fill('保留商品核心词和真实属性，避免品牌词；按当前市场语言输出自然商品标题。');assert.equal(await page.locator('[data-title-prompt]').evaluate(node=>node.matches(':focus')),true);
  for(const width of [1440,1024,768,390,320]){await page.setViewportSize({width,height:900});await page.evaluate(()=>{document.body.scrollTop=0;document.documentElement.scrollTop=0;window.scrollTo(0,0);});const data=await page.locator('.title-workspace').evaluate(node=>{const wrap=node.querySelector('.table-wrap'),rect=node.getBoundingClientRect();return {width:innerWidth,documentWidth:document.documentElement.scrollWidth,x:rect.x,right:rect.right,tableClient:wrap.clientWidth,tableScroll:wrap.scrollWidth,firstId:node.querySelector('[data-title-id]').dataset.titleId};});assert.equal(data.documentWidth,width);assert.ok(data.x>=0&&data.right<=width);assert.equal(data.firstId,'9007199254740993001');report.layouts.push({kind:'title',...data});if([1440,390].includes(width))await page.screenshot({path:path.join(reports,`0.2.40-title-workspace-${width}.png`)});}
  await page.setViewportSize({width:1440,height:900});
  await page.locator('[data-title-id]').first().check();
  assert.ok(await page.locator('[data-title-id]').first().evaluate(node=>node===document.activeElement));
  await checkAppearance('titles',page.locator('[data-title-prompt]'));
  assert.ok(await page.locator('[data-title-id]').first().isChecked());
  assert.equal(await page.locator('[data-title-all]').evaluate(el=>el.indeterminate),true);
  await page.locator('[data-title-action=next]').click();
  assert.match(await page.locator('.title-workspace-tools').innerText(),/已勾选 1 个商品/);
  await page.locator('[data-title-action=prev]').click();
  assert.equal(await page.locator('[data-title-id]').first().isChecked(),true);
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.unexpectedRequests,[]);report.passed=true;await fs.writeFile(path.join(reports,'0.2.40-studio-layout-check.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:true,layouts:report.layouts.length,realAI:false,realStore:false}));
}catch(error){report.failure={message:error.message,stack:error.stack};await fs.writeFile(path.join(reports,'0.2.40-studio-layout-check.json'),JSON.stringify(report,null,2));throw error;}
finally{await browser.close();}
