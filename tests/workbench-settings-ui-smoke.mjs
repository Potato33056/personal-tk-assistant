// Exercise the ERP drawer with in-memory configuration, pending records and a local model list.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='https://settings.invalid', reports=path.resolve('reports');
const widths=[1440,1366,1024,768,390,320], sections=['外观设置','基础设置','AI 模型','页面工具','清除缓存'];
const errors=[],unexpected=[];
let modelReads=0;
await fs.mkdir(reports,{recursive:true});
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
try{
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  await context.addInitScript(()=>{
    const local=self.settingsLocal={},session=self.settingsSession={};
    const area=data=>({
      get:async keys=>structuredClone(keys==null?data:Object.fromEntries([keys].flat().filter(key=>key in data).map(key=>[key,data[key]]))),
      set:async patch=>Object.assign(data,structuredClone(patch)),
      remove:async keys=>[keys].flat().forEach(key=>delete data[key])
    });
    self.chrome={
      runtime:{id:'settings-fixture',getURL:file=>location.origin+'/'+file,getManifest:()=>({version:'0.2.118'}),onMessage:{addListener(){}},
        sendMessage:async({type,action})=>{
          if(type==='CONTEXT')return {ok:true,data:{connected:false,platform:'miaoshou',epoch:1}};
          if(type==='PANEL_STATE')return {ok:true};
          if(type==='WORKBENCH'&&action==='state')return {ok:true,data:{settings:{},products:[],runs:[],connection:{}}};
          throw new Error('Unexpected message '+type);
        }},
      storage:{local:area(local),session:area(session),onChanged:{addListener(){},removeListener(){}}}
    };
  });
  await context.route('**/*',route=>{
    const url=new URL(route.request().url()), file=url.pathname.slice(1);
    if(url.href===origin+'/v1/models'&&route.request().method()==='GET'){
      modelReads++;
      return route.fulfill({json:{data:[{id:'offline-model'}]}});
    }
    if(url.origin!==origin||route.request().method()!=='GET'){
      unexpected.push(url.href);return route.abort();
    }
    if(!/^[a-z0-9-]+\.(js|css|json|html)$/.test(file))return route.fulfill({status:404});
    return route.fulfill({path:path.resolve('src',file)});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(7000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/app.html?panel=settings-fixture');
  await page.locator('[data-nav=settings]').click();
  const index=page.locator('.settings-index');
  assert.deepEqual(await index.locator('a').allTextContents(),sections);
  const jump=async name=>{
    const link=index.getByRole('link',{name,exact:true});
    await link.click();
    await page.waitForFunction(name=>{
      const active=document.querySelector('.settings-index [aria-current=location]');
      const section=document.activeElement,rect=section.getBoundingClientRect();
      const nav=document.querySelector('.settings-index').getBoundingClientRect();
      return active?.textContent===name&&section.matches('.settings-card')&&rect.top>=nav.bottom-1&&rect.top<innerHeight-48;
    },name);
  };
  const choose=async (kind,value)=>{
    await page.locator('[data-xg-pref="'+kind+'"][value="'+value+'"]').check();
    await page.locator('html[data-xg-'+kind+'="'+value+'"]').waitFor({state:'attached'});
  };
  const snap=name=>page.screenshot({path:path.join(reports,'workbench-settings-'+name+'.png'),animations:'disabled'});
  const count=page.locator('[name=hotSales]'),model=page.locator('[name=textModel]'),key=page.locator('[name=apiKey]');
  const tools=page.locator('[data-page-tool]'),cache=page.locator('#cache-settings'),save=page.locator('button[form=product-fetch-settings]');
  await snap('light');
  await jump('基础设置');
  assert.equal(await page.locator('.settings-original-fields, [name=productDataLoadMode], [name=submitVerifyMode], [name=shopHealthEnabled]').count(),0);
  assert.equal(await page.locator('#product-fetch-settings input:enabled').count(),3);
  await count.fill('2.5');
  await jump('AI 模型');
  await model.fill('draft-model');
  await jump('页面工具');
  assert.equal(await tools.count(),9);
  await tools.first().uncheck();
  assert.equal(await page.evaluate(()=>settingsLocal.pageTools.showTikTokSellerBtn),false);
  await jump('清除缓存');
  assert.equal(await cache.locator('[name=cache]').count(),7);
  await cache.getByRole('button',{name:'全选',exact:true}).click();
  assert.equal(await cache.locator('input:checked').count(),6);
  assert.equal(await cache.locator('[value=global]').isDisabled(),true);
  await jump('外观设置');
  await choose('theme','dark');
  await page.mouse.move(0,0);
  await page.locator('#toast').waitFor({state:'hidden'});
  await snap('dark');
  await choose('density','compact');
  assert.equal(await model.inputValue(),'draft-model');
  assert.equal(await count.inputValue(),'2.5');
  assert.equal(await cache.locator('input:checked').count(),6);
  assert.equal(await page.evaluate(()=>settingsLocal.hotSales||settingsLocal.settings),undefined);
  await jump('基础设置');
  await save.click();
  assert.equal(await page.evaluate(()=>settingsLocal.hotSales),2.5);
  await page.locator('[data-action=reset-plugin-config]').click();
  assert.equal(await count.inputValue(),'1');
  assert.equal(await page.evaluate(()=>settingsLocal.pageTools.showTikTokSellerBtn),true);
  assert.equal(await page.evaluate(()=>settingsLocal.hotSales),2.5);
  await jump('AI 模型');
  assert.equal(await model.inputValue(),'draft-model');
  await key.fill('fixture-key');
  await page.locator('#provider-preset').selectOption('deepseek');
  assert.equal(await key.inputValue(),'');
  assert.equal(await model.inputValue(),'');
  await page.locator('[name=imageProtocol]').selectOption('openai-images');
  await key.fill('before-address-change');
  await page.locator('[name=baseUrl]').fill(origin+'/v1');
  assert.equal(await key.inputValue(),'');
  await key.fill('fixture-key');
  await page.locator('[data-action=models]').click();
  await page.locator('#model-options option[value=offline-model]').waitFor({state:'attached'});
  await model.fill('offline-model');
  await page.locator('#ai-settings button[type=submit]').click();
  assert.equal(await page.evaluate(()=>settingsLocal.settings.imageProtocol),'openai-images');
  assert.equal(await page.evaluate(()=>JSON.stringify(settingsLocal).includes('fixture-key')),false);
  assert.equal(await page.evaluate(()=>settingsSession.aiCredential.key),'fixture-key');
  await page.locator('[data-action=clear-key]').click();
  assert.equal(await page.evaluate(()=>settingsSession.aiCredential),undefined);
  await jump('清除缓存');
  await cache.getByRole('button',{name:'取消全选',exact:true}).click();
  await page.evaluate(()=>{
    settingsLocal['jg_title_optimize_result_cache:settings']={version:1,cacheScope:'settings',items:{old:{optimizedTitle:'stale'},pending:{previewRequestId:'keep'}}};
    settingsLocal['xg_title_optimize_result_cache:new']={version:1,cacheScope:'new',items:{old:{optimizedTitle:'stale'},pending:{applyRequestId:'keep'}}};
  });
  await cache.locator('input[value=product]').check();
  await cache.locator('[type=submit]').click();
  await page.waitForFunction(()=>!document.querySelector('#cache-settings input:checked'));
  assert.deepEqual(await page.evaluate(()=>settingsLocal['jg_title_optimize_result_cache:settings'].items),{pending:{previewRequestId:'keep'}});
  assert.deepEqual(await page.evaluate(()=>settingsLocal['xg_title_optimize_result_cache:new'].items),{pending:{applyRequestId:'keep'}});
  await page.locator('[data-nav=workbench-publish]').click();
  await page.locator('[data-wb-action=settings]').click();
  await page.locator('[data-wb-action=ai-settings]').click();
  await page.locator('.settings-index [aria-current=location][href="#settings-models"]').waitFor();
  assert.equal(await model.inputValue(),'offline-model');
  assert.equal(await model.evaluate(input=>input.getBoundingClientRect().bottom<innerHeight),true);
  await index.getByRole('link',{name:'页面工具'}).press('Enter');
  await page.keyboard.press('Tab');
  assert.equal(await tools.first().evaluate(input=>input===document.activeElement),true);
  for(const width of widths){
    await page.setViewportSize({width,height:width<600?640:800});
    for(const theme of ['light','dark']){
      await jump('外观设置');
      await choose('theme',theme);
      await choose('density',theme==='light'?'standard':'compact');
      for(const section of sections.slice(1))await jump(section);
      const overflow=await page.evaluate(()=>[...document.querySelectorAll('.main,.settings-index,.settings-workspace,.settings-card,.settings-card-body,.settings-card-actions,.settings-cache-grid')].filter(node=>node.scrollWidth>node.clientWidth+1).map(node=>node.className));
      assert.deepEqual(overflow,[],theme+' settings overflow at '+width);
    }
  }
  assert.equal(modelReads,1);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log(JSON.stringify({passed:true,simulated:true,sections,widths,modelReads,realRequests:0}));
}finally{await browser.close();}
